use serde::{Deserialize, Serialize};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StockQuote {
    pub symbol: String,
    pub name: String,
    pub price: f64,
    pub change: f64,
    pub change_percent: f64,
    pub currency: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketQuotesPayload {
    pub quotes: Vec<StockQuote>,
    pub updated_at: String,
    pub cached: bool,
}

struct QuotesCache {
    payload: MarketQuotesPayload,
    fetched_at: Option<Instant>,
}

static QUOTES_CACHE: OnceLock<Mutex<QuotesCache>> = OnceLock::new();

fn cache() -> &'static Mutex<QuotesCache> {
    QUOTES_CACHE.get_or_init(|| {
        Mutex::new(QuotesCache {
            payload: MarketQuotesPayload {
                quotes: Vec::new(),
                updated_at: chrono::Utc::now().to_rfc3339(),
                cached: false,
            },
            fetched_at: None,
        })
    })
}

const WATCHLIST: &[(&str, &str)] = &[
    ("NVDA", "NVIDIA"),
    ("AAPL", "Apple"),
    ("MSFT", "Microsoft"),
    ("GOOGL", "Alphabet"),
    ("AMZN", "Amazon"),
    ("META", "Meta"),
    ("TSLA", "Tesla"),
    ("^NSEI", "NIFTY 50"),
];

#[derive(Deserialize)]
struct YahooChartResp {
    chart: Option<YahooChartBody>,
}

#[derive(Deserialize)]
struct YahooChartBody {
    result: Option<Vec<YahooChartResult>>,
}

#[derive(Deserialize)]
struct YahooChartResult {
    meta: Option<YahooChartMeta>,
}

#[derive(Deserialize)]
struct YahooChartMeta {
    #[serde(rename = "regularMarketPrice")]
    regular_market_price: Option<f64>,
    #[serde(rename = "chartPreviousClose")]
    chart_previous_close: Option<f64>,
    #[serde(rename = "previousClose")]
    previous_close: Option<f64>,
    currency: Option<String>,
}

pub fn compute_change(price: f64, prev_close: f64) -> (f64, f64) {
    if prev_close <= 0.0 {
        return (0.0, 0.0);
    }
    let diff = price - prev_close;
    let pct = (diff / prev_close) * 100.0;
    ((diff * 100.0).round() / 100.0, (pct * 100.0).round() / 100.0)
}

async fn fetch_one_quote(client: &reqwest::Client, symbol: &str, name: &str) -> Option<StockQuote> {
    let url = format!(
        "https://query1.finance.yahoo.com/v8/finance/chart/{}?interval=1d&range=2d",
        symbol
    );
    let resp = client.get(&url).send().await.ok()?;
    if !resp.status().is_success() {
        return None;
    }
    let parsed = resp.json::<YahooChartResp>().await.ok()?;
    let meta = parsed.chart?.result?.into_iter().next()?.meta?;
    let price = meta.regular_market_price?;
    let prev = meta.chart_previous_close.or(meta.previous_close).unwrap_or(price);
    let (change, change_percent) = compute_change(price, prev);
    Some(StockQuote {
        symbol: if symbol == "^NSEI" {
            "NIFTY 50".to_string()
        } else {
            symbol.to_string()
        },
        name: name.to_string(),
        price: (price * 100.0).round() / 100.0,
        change,
        change_percent,
        currency: meta.currency.unwrap_or_else(|| "USD".to_string()),
    })
}

async fn fetch_all_quotes_http() -> Result<Vec<StockQuote>, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(4))
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Cauldron/0.1")
        .build()
        .map_err(|e| e.to_string())?;

    let futures = WATCHLIST
        .iter()
        .map(|(sym, name)| fetch_one_quote(&client, sym, name));

    let mut quotes = Vec::new();
    for fut in futures {
        if let Some(q) = fut.await {
            quotes.push(q);
        }
    }

    if quotes.is_empty() {
        return Err("Unable to fetch live market quotes right now".to_string());
    }
    Ok(quotes)
}

pub async fn get_live_market_quotes_async(force_refresh: bool) -> Result<MarketQuotesPayload, String> {
    if !force_refresh {
        if let Ok(guard) = cache().lock() {
            if let Some(ts) = guard.fetched_at {
                if ts.elapsed() < Duration::from_secs(60) && !guard.payload.quotes.is_empty() {
                    let mut cached = guard.payload.clone();
                    cached.cached = true;
                    return Ok(cached);
                }
            }
        }
    }

    let quotes = fetch_all_quotes_http().await?;
    let payload = MarketQuotesPayload {
        quotes,
        updated_at: chrono::Utc::now().to_rfc3339(),
        cached: false,
    };

    if let Ok(mut guard) = cache().lock() {
        guard.payload = payload.clone();
        guard.fetched_at = Some(Instant::now());
    }

    Ok(payload)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_compute_change() {
        assert_eq!(compute_change(140.0, 100.0), (40.0, 40.0));
        assert_eq!(compute_change(95.0, 100.0), (-5.0, -5.0));
        assert_eq!(compute_change(100.0, 0.0), (0.0, 0.0));
    }
}
