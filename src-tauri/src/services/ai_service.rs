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
pub struct AiImageAttachment {
    pub mime_type: String,
    pub data_base64: String,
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
    #[serde(default)]
    pub images: Option<Vec<AiImageAttachment>>,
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
    let raw_base = req.base_url.trim().trim_end_matches('/');
    let base = if raw_base.is_empty() && req.provider == "openrouter" {
        "https://openrouter.ai/api/v1"
    } else if raw_base.is_empty() && req.provider == "nvidia" {
        "https://integrate.api.nvidia.com/v1"
    } else if raw_base.is_empty() {
        "https://api.openai.com/v1"
    } else {
        raw_base
    };
    let url = format!("{base}/chat/completions");

    let user_content: serde_json::Value = match &req.images {
        Some(imgs) if !imgs.is_empty() => {
            let mut parts = vec![serde_json::json!({ "type": "text", "text": req.user_prompt })];
            for img in imgs {
                parts.push(serde_json::json!({
                    "type": "image_url",
                    "image_url": { "url": format!("data:{};base64,{}", img.mime_type, img.data_base64) }
                }));
            }
            serde_json::Value::Array(parts)
        }
        _ => serde_json::Value::String(req.user_prompt.clone()),
    };

    let mut body = serde_json::json!({
        "model": req.model,
        "temperature": req.temperature.unwrap_or(0.2),
        "messages": [
            { "role": "system", "content": req.system_prompt },
            { "role": "user", "content": user_content }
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

    let user_content: serde_json::Value = match &req.images {
        Some(imgs) if !imgs.is_empty() => {
            let mut parts: Vec<serde_json::Value> = imgs
                .iter()
                .map(|img| {
                    serde_json::json!({
                        "type": "image",
                        "source": {
                            "type": "base64",
                            "media_type": img.mime_type,
                            "data": img.data_base64
                        }
                    })
                })
                .collect();
            parts.push(serde_json::json!({ "type": "text", "text": req.user_prompt }));
            serde_json::Value::Array(parts)
        }
        _ => serde_json::Value::String(req.user_prompt.clone()),
    };

    let body = serde_json::json!({
        "model": req.model,
        "max_tokens": 4096,
        "temperature": req.temperature.unwrap_or(0.2),
        "system": req.system_prompt,
        "messages": [
            { "role": "user", "content": user_content }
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

    let mut user_parts = vec![serde_json::json!({ "text": req.user_prompt })];
    if let Some(imgs) = &req.images {
        for img in imgs {
            user_parts.push(serde_json::json!({
                "inlineData": {
                    "mimeType": img.mime_type,
                    "data": img.data_base64
                }
            }));
        }
    }

    let body = serde_json::json!({
        "systemInstruction": { "parts": [{ "text": req.system_prompt }] },
        "contents": [{ "role": "user", "parts": user_parts }],
        "generationConfig": gen_config
    });

    let resp = client
        .post(&url)
        .header("x-goog-api-key", api_key)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Network error calling Gemini: {e:?}"))?;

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

pub async fn list_models_for_provider(provider: &str, base_url: &str) -> Result<Vec<String>, String> {
    let api_key = get_api_key(provider)?
        .ok_or_else(|| format!("No API key configured for '{provider}'"))?;

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(12))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    match provider {
        "gemini" => {
            let raw_base = base_url.trim().trim_end_matches('/');
            let base = if raw_base.is_empty() || raw_base == "https://generativelanguage.googleapis.com" {
                "https://generativelanguage.googleapis.com/v1beta"
            } else {
                raw_base
            };
            let url = format!("{base}/models");
            let resp = client
                .get(&url)
                .header("x-goog-api-key", &api_key)
                .send()
                .await
                .map_err(|e| format!("Gemini models list error: {e}"))?;
            if !resp.status().is_success() {
                return Err(format!("Gemini models HTTP {}", resp.status()));
            }
            let json: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
            let mut out = Vec::new();
            if let Some(arr) = json["models"].as_array() {
                for m in arr {
                    let methods = m["supportedGenerationMethods"].as_array();
                    let supports_gen = methods
                        .map(|ms| ms.iter().any(|v| v.as_str() == Some("generateContent")))
                        .unwrap_or(true);
                    if !supports_gen {
                        continue;
                    }
                    if let Some(name) = m["name"].as_str() {
                        out.push(name.trim_start_matches("models/").to_string());
                    }
                }
            }
            Ok(out)
        }
        "anthropic" => {
            let base = if base_url.trim().is_empty() {
                "https://api.anthropic.com/v1"
            } else {
                base_url.trim_end_matches('/')
            };
            let url = format!("{base}/models");
            let resp = client
                .get(&url)
                .header("x-api-key", &api_key)
                .header("anthropic-version", "2023-06-01")
                .send()
                .await
                .map_err(|e| format!("Anthropic models list error: {e}"))?;
            if !resp.status().is_success() {
                return Err(format!("Anthropic models HTTP {}", resp.status()));
            }
            let json: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
            let mut out = Vec::new();
            if let Some(arr) = json["data"].as_array() {
                for m in arr {
                    if let Some(id) = m["id"].as_str() {
                        out.push(id.to_string());
                    }
                }
            }
            Ok(out)
        }
        _ => {
            let base = if base_url.trim().is_empty() && provider == "openrouter" {
                "https://openrouter.ai/api/v1"
            } else if base_url.trim().is_empty() && provider == "nvidia" {
                "https://integrate.api.nvidia.com/v1"
            } else if base_url.trim().is_empty() {
                "https://api.openai.com/v1"
            } else {
                base_url.trim_end_matches('/')
            };
            let url = format!("{base}/models");
            let resp = client
                .get(&url)
                .bearer_auth(&api_key)
                .send()
                .await
                .map_err(|e| format!("Models list error: {e}"))?;
            if !resp.status().is_success() {
                return Err(format!("Models HTTP {}", resp.status()));
            }
            let json: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
            let mut out = Vec::new();
            if let Some(arr) = json["data"].as_array() {
                for m in arr {
                    if let Some(id) = m["id"].as_str() {
                        out.push(id.to_string());
                    }
                }
            }
            Ok(out)
        }
    }
}

pub async fn generate_ai_image_base64(
    prompt: &str,
    preferred_provider: Option<&str>,
) -> Result<(String, String, String), String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(60))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    let order: Vec<&str> = match preferred_provider {
        Some("openai") => vec!["openai", "gemini"],
        Some("gemini") => vec!["gemini", "openai"],
        _ => vec!["gemini", "openai"],
    };

    let mut errors = Vec::new();

    for prov in order {
        let Ok(Some(api_key)) = get_api_key(prov) else {
            continue;
        };

        if prov == "openai" {
            for model_name in ["gpt-image-1", "dall-e-3"] {
                let body = serde_json::json!({
                    "model": model_name,
                    "prompt": prompt,
                    "n": 1,
                    "size": "1024x1024",
                    "response_format": "b64_json"
                });
                let resp = client
                    .post("https://api.openai.com/v1/images/generations")
                    .bearer_auth(&api_key)
                    .json(&body)
                    .send()
                    .await;
                if let Ok(r) = resp {
                    if r.status().is_success() {
                        if let Ok(json) = r.json::<serde_json::Value>().await {
                            if let Some(b64) = json["data"][0]["b64_json"].as_str() {
                                return Ok((b64.to_string(), "image/png".to_string(), format!("openai:{model_name}")));
                            }
                        }
                    } else {
                        errors.push(format!("openai/{model_name}: HTTP {}", r.status()));
                    }
                }
            }
        } else if prov == "gemini" {
            // Discover any imagen / image-generation models unlocked on this Gemini API key
            let mut imagen_models: Vec<String> = vec![
                "imagen-4.0-generate-001".to_string(),
                "imagen-3.0-generate-002".to_string(),
            ];
            let mut flash_img_models: Vec<String> = vec![
                "gemini-2.5-flash-image".to_string(),
                "gemini-2.0-flash-exp-image-generation".to_string(),
            ];
            if let Ok(live_models) = list_models_for_provider("gemini", "https://generativelanguage.googleapis.com/v1beta").await {
                for lm in live_models {
                    let low = lm.to_ascii_lowercase();
                    if low.contains("imagen") && !imagen_models.contains(&lm) {
                        imagen_models.insert(0, lm);
                    } else if low.contains("image") && !flash_img_models.contains(&lm) {
                        flash_img_models.insert(0, lm);
                    }
                }
            }

            let imagen_body = serde_json::json!({
                "instances": [{ "prompt": prompt }],
                "parameters": { "sampleCount": 1 }
            });
            for im in imagen_models {
                let url = format!("https://generativelanguage.googleapis.com/v1beta/models/{im}:predict");
                if let Ok(r) = client
                    .post(&url)
                    .header("x-goog-api-key", &api_key)
                    .json(&imagen_body)
                    .send()
                    .await
                {
                    if r.status().is_success() {
                        if let Ok(json) = r.json::<serde_json::Value>().await {
                            if let Some(b64) = json["predictions"][0]["bytesBase64Encoded"].as_str() {
                                return Ok((b64.to_string(), "image/png".to_string(), format!("gemini:{im}")));
                            }
                        }
                    } else {
                        errors.push(format!("gemini/{im}: HTTP {}", r.status()));
                    }
                }
            }

            let flash_body = serde_json::json!({
                "contents": [{ "parts": [{ "text": format!("Generate a high-quality image: {prompt}") }] }],
                "generationConfig": { "responseModalities": ["IMAGE", "TEXT"] }
            });
            for g_model in flash_img_models {
                let url = format!(
                    "https://generativelanguage.googleapis.com/v1beta/models/{g_model}:generateContent"
                );
                if let Ok(r) = client
                    .post(&url)
                    .header("x-goog-api-key", &api_key)
                    .json(&flash_body)
                    .send()
                    .await
                {
                    if r.status().is_success() {
                        if let Ok(json) = r.json::<serde_json::Value>().await {
                            if let Some(parts) = json["candidates"][0]["content"]["parts"].as_array() {
                                for p in parts {
                                    if let Some(b64) = p["inlineData"]["data"].as_str() {
                                        let mime = p["inlineData"]["mimeType"]
                                            .as_str()
                                            .unwrap_or("image/png")
                                            .to_string();
                                        return Ok((b64.to_string(), mime, format!("gemini:{g_model}")));
                                    }
                                }
                            }
                        }
                    } else {
                        errors.push(format!("gemini/{g_model}: HTTP {}", r.status()));
                    }
                }
            }
        }
    }

    // Fallback 1: Hugging Face Inference API (FLUX.1-schnell / SDXL) if huggingface key is stored
    if let Ok(Some(hf_key)) = get_api_key("huggingface") {
        for hf_model in [
            "black-forest-labs/FLUX.1-schnell",
            "stabilityai/stable-diffusion-xl-base-1.0",
        ] {
            let hf_url = format!("https://router.huggingface.co/hf-inference/models/{hf_model}");
            let body = serde_json::json!({ "inputs": prompt });
            if let Ok(r) = client.post(&hf_url).bearer_auth(&hf_key).json(&body).send().await {
                if r.status().is_success() {
                    let mime = r
                        .headers()
                        .get(reqwest::header::CONTENT_TYPE)
                        .and_then(|v| v.to_str().ok())
                        .unwrap_or("image/png")
                        .split(';')
                        .next()
                        .unwrap_or("image/png")
                        .to_string();
                    if mime.starts_with("image/") {
                        if let Ok(bytes) = r.bytes().await {
                            if !bytes.is_empty() {
                                return Ok((encode_base64_bytes(&bytes), mime, format!("hf:{hf_model}")));
                            }
                        }
                    }
                } else {
                    errors.push(format!("hf/{hf_model}: HTTP {}", r.status()));
                }
            }
        }
    }

    // Fallback 2: Pollinations Flux / Turbo (free open endpoint)
    let encoded_prompt: String = prompt
        .bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' => (b as char).to_string(),
            b' ' => "%20".to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect();
    for p_model in ["flux", "turbo"] {
        let poll_url = format!(
            "https://image.pollinations.ai/prompt/{encoded_prompt}?width=1024&height=1024&nologo=true&model={p_model}"
        );
        if let Ok(r) = client.get(&poll_url).send().await {
            if r.status().is_success() {
                let mime = r
                    .headers()
                    .get(reqwest::header::CONTENT_TYPE)
                    .and_then(|v| v.to_str().ok())
                    .unwrap_or("image/jpeg")
                    .split(';')
                    .next()
                    .unwrap_or("image/jpeg")
                    .to_string();
                if mime.starts_with("image/") {
                    if let Ok(bytes) = r.bytes().await {
                        if !bytes.is_empty() {
                            return Ok((encode_base64_bytes(&bytes), mime, format!("pollinations:{p_model}")));
                        }
                    }
                }
            } else {
                errors.push(format!("pollinations/{p_model}: HTTP {}", r.status()));
            }
        }
    }

    // Fallback 3: AI Horde open-source distributed Stable Diffusion / Flux (no API key required)
    let horde_req = serde_json::json!({
        "prompt": prompt,
        "params": { "n": 1, "width": 512, "height": 512, "steps": 20 },
        "nsfw": false,
        "censor_nsfw": true,
        "r2": true
    });
    if let Ok(init_r) = client
        .post("https://stablehorde.net/api/v2/generate/async")
        .header("apikey", "0000000000")
        .header("Client-Agent", "Cauldron:0.1.0:local")
        .json(&horde_req)
        .send()
        .await
    {
        if init_r.status().is_success() {
            if let Ok(init_json) = init_r.json::<serde_json::Value>().await {
                if let Some(job_id) = init_json["id"].as_str() {
                    let status_url = format!("https://stablehorde.net/api/v2/generate/status/{job_id}");
                    for _ in 0..18 {
                        tokio::time::sleep(Duration::from_secs(3)).await;
                        if let Ok(st_r) = client
                            .get(&status_url)
                            .header("Client-Agent", "Cauldron:0.1.0:local")
                            .send()
                            .await
                        {
                            if let Ok(st_json) = st_r.json::<serde_json::Value>().await {
                                if st_json["done"].as_bool() == Some(true) {
                                    if let Some(img_url) = st_json["generations"][0]["img"].as_str() {
                                        if let Ok(img_r) = client.get(img_url).send().await {
                                            if let Ok(bytes) = img_r.bytes().await {
                                                if !bytes.is_empty() {
                                                    return Ok((
                                                        encode_base64_bytes(&bytes),
                                                        "image/webp".to_string(),
                                                        "aihorde:open-sd".to_string(),
                                                    ));
                                                }
                                            }
                                        }
                                    }
                                    break;
                                }
                            }
                        }
                    }
                }
            }
        } else {
            errors.push(format!("aihorde: HTTP {}", init_r.status()));
        }
    }

    Err(if errors.is_empty() {
        "No image generation provider succeeded.".to_string()
    } else {
        format!("Image generation failed: {}", errors.join("; "))
    })
}

fn encode_base64_bytes(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity((input.len() + 2) / 3 * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        out.push(if chunk.len() > 1 { TABLE[((n >> 6) & 63) as usize] as char } else { '=' });
        out.push(if chunk.len() > 2 { TABLE[(n & 63) as usize] as char } else { '=' });
    }
    out
}
