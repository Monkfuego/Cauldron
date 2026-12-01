use serde::{Deserialize, Serialize};
use std::time::Duration;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LocalLlamaStatus {
    pub ollama_installed: bool,
    pub server_running: bool,
    pub version: String,
    pub installed_models: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LocalLlamaGateResponse {
    pub used_local_llama: bool,
    pub intent: String,
    pub reply: Option<String>,
    pub model: String,
}

/// Validates a model tag (e.g., "llama3.2:1b") to prevent shell injection.
pub fn sanitize_ollama_model_tag(tag: &str) -> Result<String, String> {
    let trimmed = tag.trim();
    if trimmed.is_empty() || trimmed.len() > 64 {
        return Err("Invalid local model name".to_string());
    }
    if !trimmed
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | ':' | '-' | '_'))
    {
        return Err("Model tag contains unsupported characters".to_string());
    }
    Ok(trimmed.to_string())
}

pub fn parse_ollama_tags_json(raw: &str) -> Vec<String> {
    serde_json::from_str::<serde_json::Value>(raw)
        .ok()
        .and_then(|v| v.get("models")?.as_array().cloned())
        .map(|arr| {
            arr.into_iter()
                .filter_map(|m| m.get("name")?.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default()
}

async fn probe_ollama_tags() -> (bool, Vec<String>) {
    if let Ok(client) = reqwest::Client::builder()
        .timeout(Duration::from_millis(1200))
        .build()
    {
        if let Ok(resp) = client.get("http://127.0.0.1:11434/api/tags").send().await {
            if resp.status().is_success() {
                let models = resp
                    .text()
                    .await
                    .map(|txt| parse_ollama_tags_json(&txt))
                    .unwrap_or_default();
                return (true, models);
            }
        }
    }
    (false, Vec::new())
}

async fn spawn_ollama_serve() {
    let _ = tokio::task::spawn_blocking(|| {
        #[cfg(target_os = "windows")]
        {
            let mut c = crate::commands::hide_console(std::process::Command::new("cmd"));
            c.args(["/C", "ollama", "serve"]);
            let fresh = crate::commands::ai_fs_commands::resolve_fresh_windows_path();
            if !fresh.is_empty() {
                c.env("PATH", fresh);
            }
            let _ = c.spawn();
        }
        #[cfg(not(target_os = "windows"))]
        {
            let _ = crate::commands::hide_console(std::process::Command::new("ollama"))
                .arg("serve")
                .spawn();
        }
    })
    .await;
}

pub async fn get_local_llama_status() -> LocalLlamaStatus {
    let version_check = tokio::task::spawn_blocking(|| {
        #[cfg(target_os = "windows")]
        let out = {
            let mut c = crate::commands::hide_console(std::process::Command::new("cmd"));
            c.args(["/C", "ollama", "--version"]);
            let fresh = crate::commands::ai_fs_commands::resolve_fresh_windows_path();
            if !fresh.is_empty() {
                c.env("PATH", fresh);
            }
            c.output()
        };
        #[cfg(not(target_os = "windows"))]
        let out = crate::commands::hide_console(std::process::Command::new("ollama"))
            .arg("--version")
            .output();

        match out {
            Ok(o) if o.status.success() => (
                true,
                String::from_utf8_lossy(&o.stdout)
                    .lines()
                    .next()
                    .unwrap_or("Installed")
                    .trim()
                    .to_string(),
            ),
            _ => (false, String::new()),
        }
    })
    .await
    .unwrap_or((false, String::new()));

    let (mut server_running, mut installed_models) = probe_ollama_tags().await;
    // Auto-start Ollama daemon when installed so the Stage-1 Llama wrapper is ready on app load.
    if version_check.0 && !server_running {
        spawn_ollama_serve().await;
        tokio::time::sleep(Duration::from_millis(800)).await;
        let (running_now, models_now) = probe_ollama_tags().await;
        server_running = running_now;
        installed_models = models_now;
    }

    LocalLlamaStatus {
        ollama_installed: version_check.0,
        server_running,
        version: version_check.1,
        installed_models,
    }
}

pub async fn install_and_pull_llama(model_tag: &str) -> Result<String, String> {
    let clean_tag = sanitize_ollama_model_tag(model_tag)?;
    let status = get_local_llama_status().await;

    if !status.ollama_installed {
        tokio::task::spawn_blocking(|| {
            #[cfg(target_os = "windows")]
            let out = crate::commands::hide_console(std::process::Command::new("cmd"))
                .args([
                    "/C",
                    "winget",
                    "install",
                    "-e",
                    "--id",
                    "Ollama.Ollama",
                    "--accept-source-agreements",
                    "--accept-package-agreements",
                ])
                .output();
            #[cfg(target_os = "macos")]
            let out = crate::commands::hide_console(std::process::Command::new("brew"))
                .args(["install", "ollama"])
                .output();
            #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
            let out = Err(std::io::Error::new(
                std::io::ErrorKind::Other,
                "Install Ollama from https://ollama.com/download",
            ));

            let res = out.map_err(|e| format!("Failed to install Ollama: {e}"))?;
            if !res.status.success() {
                let err = String::from_utf8_lossy(&res.stderr).to_string();
                return Err(format!("Ollama installation failed: {err}"));
            }
            Ok::<(), String>(())
        })
        .await
        .map_err(|e| e.to_string())??;
    }

    // Ensure ollama daemon is running before pulling
    let check_after = get_local_llama_status().await;
    if !check_after.server_running {
        let _ = tokio::task::spawn_blocking(|| {
            #[cfg(target_os = "windows")]
            {
                let mut c = crate::commands::hide_console(std::process::Command::new("cmd"));
                c.args(["/C", "ollama", "serve"]);
                let fresh = crate::commands::ai_fs_commands::resolve_fresh_windows_path();
                if !fresh.is_empty() {
                    c.env("PATH", fresh);
                }
                let _ = c.spawn();
            }
            #[cfg(not(target_os = "windows"))]
            {
                let _ = crate::commands::hide_console(std::process::Command::new("ollama"))
                    .arg("serve")
                    .spawn();
            }
        })
        .await;
        tokio::time::sleep(Duration::from_millis(1800)).await;
    }

    let pull_tag = clean_tag.clone();
    tokio::task::spawn_blocking(move || {
        #[cfg(target_os = "windows")]
        let out = {
            let mut c = crate::commands::hide_console(std::process::Command::new("cmd"));
            c.args(["/C", "ollama", "pull", &pull_tag]);
            let fresh = crate::commands::ai_fs_commands::resolve_fresh_windows_path();
            if !fresh.is_empty() {
                c.env("PATH", fresh);
            }
            c.output()
        };
        #[cfg(not(target_os = "windows"))]
        let out = crate::commands::hide_console(std::process::Command::new("ollama"))
            .args(["pull", &pull_tag])
            .output();

        let res = out.map_err(|e| format!("Failed to pull '{pull_tag}': {e}"))?;
        if !res.status.success() {
            let err = String::from_utf8_lossy(&res.stderr).to_string();
            return Err(format!("ollama pull failed: {err}"));
        }
        Ok(format!("Local model '{pull_tag}' is ready."))
    })
    .await
    .map_err(|e| e.to_string())?
}

pub async fn run_local_llama_intent_gate(
    model_tag: &str,
    prompt: &str,
    history_summary: &str,
) -> Result<LocalLlamaGateResponse, String> {
    let clean_tag = sanitize_ollama_model_tag(model_tag)?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(8))
        .build()
        .map_err(|e| e.to_string())?;

    let sys = "You are the lightweight local intent router for Blue Wizard. Classify if the message is 'chat' (greeting, vague remark, or question NOT asking to build/architect a project) or 'build' (concrete request to build/architect/scaffold an app or service). Never use em dashes. Return ONLY valid JSON: {\"intent\":\"chat\"|\"build\",\"reply\":\"short helpful reply if chat\"}.";
    let usr = if history_summary.trim().is_empty() {
        format!("Message: {}", prompt.trim())
    } else {
        format!("Context:\n{}\nMessage: {}", history_summary.trim(), prompt.trim())
    };

    let body = serde_json::json!({
        "model": clean_tag,
        "stream": false,
        "format": "json",
        "messages": [
            { "role": "system", "content": sys },
            { "role": "user", "content": usr }
        ]
    });

    let resp = client
        .post("http://127.0.0.1:11434/api/chat")
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Ollama unreachable: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("Ollama status {}", resp.status()));
    }

    let raw_json: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
    let content = raw_json["message"]["content"].as_str().unwrap_or("{}");
    let parsed: serde_json::Value = serde_json::from_str(content).unwrap_or_default();
    let intent = if parsed["intent"].as_str() == Some("chat") {
        "chat".to_string()
    } else {
        "build".to_string()
    };
    let reply = parsed["reply"].as_str().map(String::from);

    Ok(LocalLlamaGateResponse {
        used_local_llama: true,
        intent,
        reply,
        model: clean_tag,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sanitize_and_parse_ollama() {
        assert_eq!(sanitize_ollama_model_tag("llama3.2:1b").unwrap(), "llama3.2:1b");
        assert!(sanitize_ollama_model_tag("llama3; rm -rf /").is_err());

        let sample = r#"{"models":[{"name":"llama3.2:1b"},{"name":"qwen2.5:1.5b"}]}"#;
        assert_eq!(parse_ollama_tags_json(sample), vec!["llama3.2:1b", "qwen2.5:1.5b"]);
    }
}
