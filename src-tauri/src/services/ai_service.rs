use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

const KEYRING_SERVICE: &str = "com.rexxos.desktop";

static MEMORY_KEY_CACHE: OnceLock<Mutex<HashMap<String, String>>> = OnceLock::new();

fn key_cache() -> &'static Mutex<HashMap<String, String>> {
    MEMORY_KEY_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AiCompletionRequest {
    pub provider: String,
    pub model: String,
    pub base_url: String,
    pub system_prompt: String,
    pub user_prompt: String,
    pub temperature: Option<f32>,
    pub json_mode: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AiCompletionResponse {
    pub content: String,
    pub model: String,
    pub tokens_used: i64,
}

pub fn store_api_key(provider: &str, api_key: &str) -> Result<(), String> {
    let trimmed = api_key.trim().to_string();
    let p = provider.trim().to_string();
    if let Ok(mut guard) = key_cache().lock() {
        if trimmed.is_empty() {
            guard.remove(&p);
        } else {
            guard.insert(p.clone(), trimmed.clone());
        }
    }

    let entry = keyring::Entry::new(KEYRING_SERVICE, &format!("ai_key_{p}"))
        .map_err(|e| format!("Keyring init failed: {e}"))?;
    if trimmed.is_empty() {
        let _ = entry.delete_credential();
        return Ok(());
    }
    entry
        .set_password(&trimmed)
        .map_err(|e| format!("Failed to store API key in OS credential store: {e}"))
}

pub fn get_api_key(provider: &str) -> Result<Option<String>, String> {
    let p = provider.trim().to_string();
    if let Ok(guard) = key_cache().lock() {
        if let Some(cached) = guard.get(&p) {
            if !cached.trim().is_empty() {
                return Ok(Some(cached.clone()));
            }
        }
    }

    let entry = keyring::Entry::new(KEYRING_SERVICE, &format!("ai_key_{p}"))
        .map_err(|e| format!("Keyring init failed: {e}"))?;
    match entry.get_password() {
        Ok(secret) if !secret.trim().is_empty() => {
            if let Ok(mut guard) = key_cache().lock() {
                guard.insert(p, secret.clone());
            }
            Ok(Some(secret))
        }
        Ok(_) => Ok(None),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(format!("Failed to read API key from OS credential store: {e}")),
    }
}

pub fn has_api_key(provider: &str) -> bool {
    matches!(get_api_key(provider), Ok(Some(_)))
}

pub async fn execute_completion(req: AiCompletionRequest) -> Result<AiCompletionResponse, String> {
    let api_key = get_api_key(&req.provider)?
        .ok_or_else(|| format!("No API key configured for provider '{}'. Open Settings -> AI Provider to configure it.", req.provider))?;

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(60))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    let mut last_err = String::new();
    for attempt in 0..2 {
        let res = match req.provider.as_str() {
            "anthropic" => call_anthropic(&client, &api_key, &req).await,
            "gemini" => call_gemini(&client, &api_key, &req).await,
            _ => call_openai_compatible(&client, &api_key, &req).await,
        };
        match res {
            Ok(ok) => return Ok(ok),
            Err(err) => {
                last_err = err.clone();
                // Retry once on transient rate limit / 5xx
                if attempt == 0 && (err.contains("429") || err.contains("503") || err.contains("502")) {
                    tokio::time::sleep(Duration::from_millis(900)).await;
                    continue;
                }
                return Err(err);
            }
        }
    }
    Err(last_err)
}

async fn call_openai_compatible(
    client: &reqwest::Client,
    api_key: &str,
    req: &AiCompletionRequest,
) -> Result<AiCompletionResponse, String> {
    let base = req.base_url.trim_end_matches('/');
    let url = format!("{base}/chat/completions");

    let mut body = serde_json::json!({
        "model": req.model,
        "temperature": req.temperature.unwrap_or(0.2),
        "messages": [
            { "role": "system", "content": req.system_prompt },
            { "role": "user", "content": req.user_prompt }
        ]
    });

    if req.json_mode {
        body["response_format"] = serde_json::json!({ "type": "json_object" });
    }

    let resp = client
        .post(&url)
        .bearer_auth(api_key)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Network error calling AI provider: {e}"))?;

    let status = resp.status();
    let text = resp.text().await.unwrap_or_default();
    if !status.is_success() {
        return Err(format!("AI provider error ({status}): {text}"));
    }

    let parsed: serde_json::Value =
        serde_json::from_str(&text).map_err(|e| format!("Invalid JSON from AI provider: {e}"))?;
    let content = parsed["choices"][0]["message"]["content"]
        .as_str()
        .ok_or_else(|| "AI response missing message content".to_string())?
        .to_string();
    let tokens_used = parsed["usage"]["total_tokens"].as_i64().unwrap_or(0);

    Ok(AiCompletionResponse {
        content,
        model: req.model.clone(),
        tokens_used,
    })
}

async fn call_anthropic(
    client: &reqwest::Client,
    api_key: &str,
    req: &AiCompletionRequest,
) -> Result<AiCompletionResponse, String> {
    let base = if req.base_url.trim().is_empty() {
        "https://api.anthropic.com/v1"
    } else {
        req.base_url.trim_end_matches('/')
    };
    let url = format!("{base}/messages");

    let body = serde_json::json!({
        "model": req.model,
        "max_tokens": 4096,
        "temperature": req.temperature.unwrap_or(0.2),
        "system": req.system_prompt,
        "messages": [
            { "role": "user", "content": req.user_prompt }
        ]
    });

    let resp = client
        .post(&url)
        .header("x-api-key", api_key)
        .header("anthropic-version", "2023-06-01")
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Network error calling Anthropic: {e}"))?;

    let status = resp.status();
    let text = resp.text().await.unwrap_or_default();
    if !status.is_success() {
        return Err(format!("Anthropic error ({status}): {text}"));
    }

    let parsed: serde_json::Value =
        serde_json::from_str(&text).map_err(|e| format!("Invalid JSON from Anthropic: {e}"))?;
    let content = parsed["content"][0]["text"]
        .as_str()
        .ok_or_else(|| "Anthropic response missing text content".to_string())?
        .to_string();
    let input_tok = parsed["usage"]["input_tokens"].as_i64().unwrap_or(0);
    let output_tok = parsed["usage"]["output_tokens"].as_i64().unwrap_or(0);

    Ok(AiCompletionResponse {
        content,
        model: req.model.clone(),
        tokens_used: input_tok + output_tok,
    })
}

async fn call_gemini(
    client: &reqwest::Client,
    api_key: &str,
    req: &AiCompletionRequest,
) -> Result<AiCompletionResponse, String> {
    let raw_base = req.base_url.trim().trim_end_matches('/');
    let base = if raw_base.is_empty() {
        "https://generativelanguage.googleapis.com/v1beta".to_string()
    } else if raw_base == "https://generativelanguage.googleapis.com" {
        "https://generativelanguage.googleapis.com/v1beta".to_string()
    } else {
        raw_base.to_string()
    };
    let clean_model = req
        .model
        .trim()
        .to_lowercase()
        .trim_start_matches("models/")
        .replace(' ', "-");
    let url = format!("{base}/models/{clean_model}:generateContent");

    let mut gen_config = serde_json::json!({
        "temperature": req.temperature.unwrap_or(0.2)
    });
    if req.json_mode {
        gen_config["responseMimeType"] = serde_json::json!("application/json");
    }

    let body = serde_json::json!({
        "systemInstruction": { "parts": [{ "text": req.system_prompt }] },
        "contents": [{ "role": "user", "parts": [{ "text": req.user_prompt }] }],
        "generationConfig": gen_config
    });

    let resp = client
        .post(&url)
        .header("x-goog-api-key", api_key)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Network error calling Gemini: {e}"))?;

    let status = resp.status();
    let text = resp.text().await.unwrap_or_default();
    if !status.is_success() {
        return Err(format!("Gemini error ({status}): {text}"));
    }

    let parsed: serde_json::Value =
        serde_json::from_str(&text).map_err(|e| format!("Invalid JSON from Gemini: {e}"))?;
    let content = parsed["candidates"][0]["content"]["parts"][0]["text"]
        .as_str()
        .ok_or_else(|| "Gemini response missing text content".to_string())?
        .to_string();
    let tokens_used = parsed["usageMetadata"]["totalTokenCount"].as_i64().unwrap_or(0);

    Ok(AiCompletionResponse {
        content,
        model: req.model.clone(),
        tokens_used,
    })
}
