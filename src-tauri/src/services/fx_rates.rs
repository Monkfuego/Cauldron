use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExchangeRatesPayload {
    pub base: String,
    pub rates: HashMap<String, f64>,
    pub source: String,
    pub updated_at: String,
}

struct FxCache {
    payload: ExchangeRatesPayload,
    fetched_at: Option<Instant>,
}

static FX_CACHE: OnceLock<Mutex<FxCache>> = OnceLock::new();

fn default_fallback_rates() -> HashMap<String, f64> {
    HashMap::from([
        ("USD".to_string(), 1.0),
        ("INR".to_string(), 85.0),
        ("EUR".to_string(), 0.92),
        ("GBP".to_string(), 0.79),
        ("SGD".to_string(), 1.34),
        ("AED".to_string(), 3.67),
        ("CAD".to_string(), 1.40),
        ("AUD".to_string(), 1.54),
    ])
}

fn cache() -> &'static Mutex<FxCache> {
    FX_CACHE.get_or_init(|| {
        Mutex::new(FxCache {
            payload: ExchangeRatesPayload {
                base: "USD".to_string(),
                rates: default_fallback_rates(),
                source: "fallback".to_string(),
                updated_at: chrono::Utc::now().to_rfc3339(),
            },
            fetched_at: None,
        })
    })
}

#[derive(Deserialize)]
struct OpenErApiResp {
    result: Option<String>,
    rates: Option<HashMap<String, f64>>,
}

#[derive(Deserialize)]
struct FrankfurterResp {
    rates: Option<HashMap<String, f64>>,
}

async fn fetch_live_rates_http() -> Result<ExchangeRatesPayload, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(3))
        .build()
        .map_err(|e| e.to_string())?;

    // Primary: open.er-api.com (no API key, supports INR, USD, EUR, GBP, etc.)
    if let Ok(resp) = client.get("https://open.er-api.com/v6/latest/USD").send().await {
        if resp.status().is_success() {
            if let Ok(parsed) = resp.json::<OpenErApiResp>().await {
                if parsed.result.as_deref() == Some("success") {
                    if let Some(mut rates) = parsed.rates {
                        rates.insert("USD".to_string(), 1.0);
                        return Ok(ExchangeRatesPayload {
                            base: "USD".to_string(),
                            rates,
                            source: "live:open.er-api.com".to_string(),
                            updated_at: chrono::Utc::now().to_rfc3339(),
                        });
                    }
                }
            }
        }
    }

    // Secondary: api.frankfurter.app (ECB rates)
    if let Ok(resp) = client
        .get("https://api.frankfurter.app/latest?from=USD")
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(parsed) = resp.json::<FrankfurterResp>().await {
                if let Some(mut rates) = parsed.rates {
                    rates.insert("USD".to_string(), 1.0);
                    return Ok(ExchangeRatesPayload {
                        base: "USD".to_string(),
                        rates,
                        source: "live:frankfurter.app".to_string(),
                        updated_at: chrono::Utc::now().to_rfc3339(),
                    });
                }
            }
        }
    }

    Err("Unable to reach live FX APIs".to_string())
}

pub async fn get_live_rates_async(force_refresh: bool) -> ExchangeRatesPayload {
    if !force_refresh {
        if let Ok(guard) = cache().lock() {
            if let Some(ts) = guard.fetched_at {
                if ts.elapsed() < Duration::from_secs(3600) {
                    let mut cached = guard.payload.clone();
                    if !cached.source.starts_with("cached") {
                        cached.source = format!("cached ({})", cached.source);
                    }
                    return cached;
                }
            }
        }
    }

    match fetch_live_rates_http().await {
        Ok(live) => {
            if let Ok(mut guard) = cache().lock() {
                guard.payload = live.clone();
                guard.fetched_at = Some(Instant::now());
            }
            live
        }
        Err(_) => cache()
            .lock()
            .map(|g| g.payload.clone())
            .unwrap_or_else(|_| ExchangeRatesPayload {
                base: "USD".to_string(),
                rates: default_fallback_rates(),
                source: "fallback".to_string(),
                updated_at: chrono::Utc::now().to_rfc3339(),
            }),
    }
}

/// Synchronous helper for SQLite-backed summary commands. Uses cached live rates
/// if fresh, otherwise performs a single bounded fetch on a helper thread.
pub fn get_rates_map_sync() -> HashMap<String, f64> {
    if let Ok(guard) = cache().lock() {
        if let Some(ts) = guard.fetched_at {
            if ts.elapsed() < Duration::from_secs(3600) {
                return guard.payload.rates.clone();
            }
        }
    }

    // Run async fetch on an isolated thread with its own small runtime so we never
    // conflict with Tauri's Tokio runtime.
    let handle = std::thread::spawn(|| {
        tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .ok()
            .map(|rt| rt.block_on(get_live_rates_async(false)))
    });

    if let Ok(Some(payload)) = handle.join() {
        return payload.rates;
    }

    cache()
        .lock()
        .map(|g| g.payload.rates.clone())
        .unwrap_or_else(|_| default_fallback_rates())
}

pub fn convert_amount(
    amount: f64,
    from_currency: &str,
    to_currency: &str,
    rates: &HashMap<String, f64>,
) -> f64 {
    if amount == 0.0 {
        return 0.0;
    }
    let from = if from_currency.trim().is_empty() {
        "INR".to_string()
    } else {
        from_currency.trim().to_uppercase()
    };
    let to = if to_currency.trim().is_empty() {
        "INR".to_string()
    } else {
        to_currency.trim().to_uppercase()
    };
    if from == to {
        return amount;
    }
    let Some(&from_rate) = rates.get(&from) else {
        return amount;
    };
    let Some(&to_rate) = rates.get(&to) else {
        return amount;
    };
    if from_rate <= 0.0 || to_rate <= 0.0 {
        return amount;
    }
    let converted = (amount / from_rate) * to_rate;
    if to == "INR" {
        converted.round()
    } else {
        (converted * 100.0).round() / 100.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_currency_conversion_math() {
        let rates = default_fallback_rates();
        assert_eq!(convert_amount(85000.0, "INR", "USD", &rates), 1000.0);
        assert_eq!(convert_amount(1000.0, "USD", "INR", &rates), 85000.0);
        assert_eq!(convert_amount(51990.0, "", "USD", &rates), 611.65);
        assert_eq!(convert_amount(100.0, "USD", "USD", &rates), 100.0);
    }
}
