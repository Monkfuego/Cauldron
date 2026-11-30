use serde::{Deserialize, Serialize};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TechNewsItem {
    pub id: String,
    pub title: String,
    pub url: String,
    pub source: String,
    pub category: String,
    pub score: i64,
    pub comments: i64,
    pub published_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TechNewsPayload {
    pub items: Vec<TechNewsItem>,
    pub updated_at: String,
    pub cached: bool,
}

struct NewsCache {
    payload: TechNewsPayload,
    fetched_at: Option<Instant>,
}

static NEWS_CACHE: OnceLock<Mutex<NewsCache>> = OnceLock::new();

fn cache() -> &'static Mutex<NewsCache> {
    NEWS_CACHE.get_or_init(|| {
        Mutex::new(NewsCache {
            payload: TechNewsPayload {
                items: Vec::new(),
                updated_at: chrono::Utc::now().to_rfc3339(),
                cached: false,
            },
            fetched_at: None,
        })
    })
}

#[derive(Deserialize)]
struct HnHit {
    #[serde(rename = "objectID")]
    object_id: String,
    title: Option<String>,
    url: Option<String>,
    points: Option<i64>,
    num_comments: Option<i64>,
    created_at: Option<String>,
}

#[derive(Deserialize)]
struct HnResp {
    hits: Vec<HnHit>,
}

#[derive(Deserialize)]
struct DevToArticle {
    id: i64,
    title: String,
    url: String,
    public_reactions_count: Option<i64>,
    comments_count: Option<i64>,
    published_at: Option<String>,
    tag_list: Option<Vec<String>>,
}

#[derive(Deserialize)]
struct LobstersItem {
    short_id: String,
    title: String,
    url: String,
    comments_url: String,
    score: Option<i64>,
    comment_count: Option<i64>,
    created_at: Option<String>,
}

pub fn classify_tech_category(title: &str, default_cat: &str) -> String {
    let t = title.to_lowercase();
    if t.contains("rais")
        || t.contains("fund")
        || t.contains("series a")
        || t.contains("series b")
        || t.contains("seed")
        || t.contains("invest")
        || t.contains("acquir")
        || t.contains("valuation")
        || t.contains("ipo")
        || t.contains("yc ")
        || t.contains("billion")
        || t.contains("million")
    {
        return "Investments".to_string();
    }
    if t.contains("ai")
        || t.contains("llm")
        || t.contains("gpt")
        || t.contains("claude")
        || t.contains("gemini")
        || t.contains("model")
        || t.contains("agent")
        || t.contains("neural")
        || t.contains("inference")
        || t.contains("nvidia")
        || t.contains("chip")
    {
        return "AI & Tech".to_string();
    }
    default_cat.to_string()
}

async fn fetch_news_http() -> Result<Vec<TechNewsItem>, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(5))
        .user_agent("Cauldron-OS/0.1 (TechNewsReader)")
        .build()
        .map_err(|e| e.to_string())?;

    let mut items: Vec<TechNewsItem> = Vec::new();

    // 1. Hacker News Front Page (Algolia open JSON API)
    if let Ok(resp) = client
        .get("https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=12")
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(hn) = resp.json::<HnResp>().await {
                for h in hn.hits {
                    if let Some(title) = h.title {
                        let url = h
                            .url
                            .filter(|u| !u.is_empty())
                            .unwrap_or_else(|| format!("https://news.ycombinator.com/item?id={}", h.object_id));
                        let cat = classify_tech_category(&title, "Engineering");
                        items.push(TechNewsItem {
                            id: format!("hn_{}", h.object_id),
                            title,
                            url,
                            source: "Hacker News".to_string(),
                            category: cat,
                            score: h.points.unwrap_or(0),
                            comments: h.num_comments.unwrap_or(0),
                            published_at: h.created_at.unwrap_or_default(),
                        });
                    }
                }
            }
        }
    }

    // 2. Hacker News Startups, Investments & AI Launches
    if let Ok(resp) = client
        .get("https://hn.algolia.com/api/v1/search_by_date?query=raises%20OR%20funding%20OR%20acquisition%20OR%20seed%20OR%20AI&tags=story&numericFilters=points%3E=20&hitsPerPage=10")
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(hn) = resp.json::<HnResp>().await {
                for h in hn.hits {
                    let id = format!("hn_{}", h.object_id);
                    if items.iter().any(|x| x.id == id) {
                        continue;
                    }
                    if let Some(title) = h.title {
                        let url = h
                            .url
                            .filter(|u| !u.is_empty())
                            .unwrap_or_else(|| format!("https://news.ycombinator.com/item?id={}", h.object_id));
                        let cat = classify_tech_category(&title, "Investments");
                        items.push(TechNewsItem {
                            id,
                            title,
                            url,
                            source: "HN · Startups".to_string(),
                            category: cat,
                            score: h.points.unwrap_or(0),
                            comments: h.num_comments.unwrap_or(0),
                            published_at: h.created_at.unwrap_or_default(),
                        });
                    }
                }
            }
        }
    }

    // 3. Dev.to Top Engineering Articles (public JSON API)
    if let Ok(resp) = client
        .get("https://dev.to/api/articles?top=1&per_page=8")
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(articles) = resp.json::<Vec<DevToArticle>>().await {
                for a in articles {
                    let tags_str = a.tag_list.unwrap_or_default().join(" ");
                    let cat = classify_tech_category(&format!("{} {}", a.title, tags_str), "Engineering");
                    items.push(TechNewsItem {
                        id: format!("devto_{}", a.id),
                        title: a.title,
                        url: a.url,
                        source: "Dev.to".to_string(),
                        category: cat,
                        score: a.public_reactions_count.unwrap_or(0),
                        comments: a.comments_count.unwrap_or(0),
                        published_at: a.published_at.unwrap_or_default(),
                    });
                }
            }
        }
    }

    // 4. Lobste.rs Hottest Engineering Stories (public JSON API)
    if let Ok(resp) = client.get("https://lobste.rs/hottest.json").send().await {
        if resp.status().is_success() {
            if let Ok(stories) = resp.json::<Vec<LobstersItem>>().await {
                for s in stories.into_iter().take(6) {
                    let url = if s.url.is_empty() { s.comments_url } else { s.url };
                    let cat = classify_tech_category(&s.title, "Engineering");
                    items.push(TechNewsItem {
                        id: format!("lobsters_{}", s.short_id),
                        title: s.title,
                        url,
                        source: "Lobste.rs".to_string(),
                        category: cat,
                        score: s.score.unwrap_or(0),
                        comments: s.comment_count.unwrap_or(0),
                        published_at: s.created_at.unwrap_or_default(),
                    });
                }
            }
        }
    }

    if items.is_empty() {
        return Err("No open tech feeds reachable right now".to_string());
    }

    items.sort_by(|a, b| b.score.cmp(&a.score));
    Ok(items)
}

pub async fn get_live_tech_news_async(force_refresh: bool) -> Result<TechNewsPayload, String> {
    if !force_refresh {
        if let Ok(guard) = cache().lock() {
            if let Some(ts) = guard.fetched_at {
                if ts.elapsed() < Duration::from_secs(900) && !guard.payload.items.is_empty() {
                    let mut cached = guard.payload.clone();
                    cached.cached = true;
                    return Ok(cached);
                }
            }
        }
    }

    let items = fetch_news_http().await?;
    let payload = TechNewsPayload {
        items,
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
    fn test_classify_tech_category() {
        assert_eq!(
            classify_tech_category("Anthropic raises $3.5B Series E funding", "Engineering"),
            "Investments"
        );
        assert_eq!(
            classify_tech_category("New open-weight LLM inference engine in Rust", "Engineering"),
            "AI & Tech"
        );
        assert_eq!(
            classify_tech_category("PostgreSQL 18 query planner deep dive", "Engineering"),
            "Engineering"
        );
    }
}
