use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct OpenClawStatus {
    pub installed: bool,
    pub version: String,
    pub gateway_running: bool,
    pub gateway_output: String,
    pub mcp_tools: Vec<String>,
    pub openrouter_configured: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct OpenClawCliResult {
    pub success: bool,
    pub exit_code: i32,
    pub command: String,
    pub stdout: String,
    pub stderr: String,
}

/// Tokenizes CLI arguments safely, preserving quoted strings while rejecting shell chaining.
pub fn tokenize_openclaw_args(raw: &str) -> Result<Vec<String>, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Empty OpenClaw CLI command".to_string());
    }
    for forbidden in ["&&", "||", ";", "|", ">", "<", "`", "$("] {
        if trimmed.contains(forbidden) {
            return Err(format!("Unsupported shell operator '{forbidden}' in OpenClaw command"));
        }
    }

    let mut args = Vec::new();
    let mut current = String::new();
    let mut quote: Option<char> = None;

    for ch in trimmed.chars() {
        match quote {
            Some(q) if ch == q => {
                quote = None;
            }
            Some(_) => current.push(ch),
            None if ch == '"' || ch == '\'' => {
                quote = Some(ch);
            }
            None if ch.is_whitespace() => {
                if !current.is_empty() {
                    args.push(std::mem::take(&mut current));
                }
            }
            None => current.push(ch),
        }
    }
    if quote.is_some() {
        return Err("Unclosed quote in OpenClaw CLI arguments".to_string());
    }
    if !current.is_empty() {
        args.push(current);
    }
    // Strip leading "openclaw" if the user or agent included it
    if args.first().map(|s| s.eq_ignore_ascii_case("openclaw")).unwrap_or(false) {
        args.remove(0);
    }
    if args.is_empty() {
        return Err("Missing OpenClaw subcommand".to_string());
    }
    Ok(args)
}

fn build_openclaw_command(args: &[String], working_dir: Option<&str>) -> std::process::Command {
    #[cfg(target_os = "windows")]
    let mut cmd = {
        let mut c = crate::commands::hide_console(std::process::Command::new("cmd"));
        c.arg("/C").arg("openclaw");
        for a in args {
            c.arg(a);
        }
        let fresh = crate::commands::ai_fs_commands::resolve_fresh_windows_path();
        if !fresh.is_empty() {
            c.env("PATH", fresh);
        }
        c
    };
    #[cfg(not(target_os = "windows"))]
    let mut cmd = {
        let mut c = crate::commands::hide_console(std::process::Command::new("openclaw"));
        c.args(args);
        c
    };

    if let Some(dir) = working_dir.map(str::trim).filter(|s| !s.is_empty()) {
        if std::path::Path::new(dir).exists() {
            cmd.current_dir(dir);
        }
    }

    if let Ok(Some(or_key)) = crate::services::ai_service::get_api_key("openrouter") {
        cmd.env("OPENROUTER_API_KEY", or_key);
    }
    cmd
}

async fn exec_openclaw(args: Vec<String>, working_dir: Option<String>) -> OpenClawCliResult {
    let display_cmd = format!("openclaw {}", args.join(" "));
    let res = tokio::task::spawn_blocking(move || {
        let out = build_openclaw_command(&args, working_dir.as_deref()).output();
        match out {
            Ok(o) => OpenClawCliResult {
                success: o.status.success(),
                exit_code: o.status.code().unwrap_or(-1),
                command: display_cmd,
                stdout: String::from_utf8_lossy(&o.stdout).trim().to_string(),
                stderr: String::from_utf8_lossy(&o.stderr).trim().to_string(),
            },
            Err(e) => OpenClawCliResult {
                success: false,
                exit_code: -1,
                command: display_cmd,
                stdout: String::new(),
                stderr: format!("Failed launching openclaw: {e}"),
            },
        }
    })
    .await;

    match res {
        Ok(r) => r,
        Err(e) => OpenClawCliResult {
            success: false,
            exit_code: -1,
            command: "openclaw".to_string(),
            stdout: String::new(),
            stderr: format!("Task join error: {e}"),
        },
    }
}

pub async fn check_openclaw_status() -> OpenClawStatus {
    let openrouter_configured = crate::services::ai_service::has_api_key("openrouter");
    let ver = exec_openclaw(vec!["--version".to_string()], None).await;
    if !ver.success || ver.stdout.is_empty() {
        return OpenClawStatus {
            installed: false,
            version: String::new(),
            gateway_running: false,
            gateway_output: String::new(),
            mcp_tools: Vec::new(),
            openrouter_configured,
        };
    }

    let gw = exec_openclaw(vec!["gateway".to_string(), "status".to_string()], None).await;
    let gw_text = if gw.stdout.is_empty() { gw.stderr.clone() } else { gw.stdout.clone() };
    let lower_gw = gw_text.to_lowercase();
    let gateway_running = gw.success && (lower_gw.contains("running") || lower_gw.contains("online") || lower_gw.contains("active"));

    let mcp = exec_openclaw(vec!["mcp".to_string(), "tools".to_string()], None).await;
    let mcp_tools = if mcp.success {
        mcp.stdout
            .lines()
            .map(str::trim)
            .filter(|l| !l.is_empty() && !l.starts_with("---"))
            .take(40)
            .map(String::from)
            .collect()
    } else {
        Vec::new()
    };

    OpenClawStatus {
        installed: true,
        version: ver.stdout.lines().next().unwrap_or("Installed").trim().to_string(),
        gateway_running,
        gateway_output: gw_text,
        mcp_tools,
        openrouter_configured,
    }
}

pub async fn install_openclaw_cli() -> Result<OpenClawCliResult, String> {
    let res = tokio::task::spawn_blocking(|| {
        #[cfg(target_os = "windows")]
        let run_npm = |with_allow_scripts: bool| {
            let mut c = crate::commands::hide_console(std::process::Command::new("cmd"));
            if with_allow_scripts {
                c.args(["/C", "npm", "install", "-g", "openclaw@latest", "--allow-scripts=openclaw"]);
            } else {
                c.args(["/C", "npm", "install", "-g", "openclaw@latest"]);
            }
            let fresh = crate::commands::ai_fs_commands::resolve_fresh_windows_path();
            if !fresh.is_empty() {
                c.env("PATH", fresh);
            }
            c.output()
        };
        #[cfg(not(target_os = "windows"))]
        let run_npm = |with_allow_scripts: bool| {
            let mut c = crate::commands::hide_console(std::process::Command::new("npm"));
            if with_allow_scripts {
                c.args(["install", "-g", "openclaw@latest", "--allow-scripts=openclaw"]);
            } else {
                c.args(["install", "-g", "openclaw@latest"]);
            }
            c.output()
        };

        let first = run_npm(true).map_err(|e| format!("Failed invoking npm: {e}"))?;
        let out = if !first.status.success()
            && String::from_utf8_lossy(&first.stderr).contains("allow-scripts")
        {
            run_npm(false).map_err(|e| format!("Failed invoking npm: {e}"))?
        } else {
            first
        };

        Ok::<OpenClawCliResult, String>(OpenClawCliResult {
            success: out.status.success(),
            exit_code: out.status.code().unwrap_or(-1),
            command: "npm install -g openclaw@latest".to_string(),
            stdout: String::from_utf8_lossy(&out.stdout).trim().to_string(),
            stderr: String::from_utf8_lossy(&out.stderr).trim().to_string(),
        })
    })
    .await
    .map_err(|e| e.to_string())??;

    if !res.success {
        return Err(if res.stderr.is_empty() { res.stdout } else { res.stderr });
    }
    Ok(res)
}

pub async fn onboard_openclaw_openrouter(
    api_key: Option<String>,
    model: Option<String>,
) -> Result<OpenClawCliResult, String> {
    let key = match api_key.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(k) => {
            crate::services::ai_service::store_api_key("openrouter", k)?;
            k.to_string()
        }
        None => crate::services::ai_service::get_api_key("openrouter")?
            .ok_or_else(|| "No OpenRouter API key found. Paste an OpenRouter key first.".to_string())?,
    };

    let onboard = exec_openclaw(
        vec![
            "onboard".to_string(),
            "--auth-choice".to_string(),
            "apiKey".to_string(),
            "--token-provider".to_string(),
            "openrouter".to_string(),
            "--token".to_string(),
            key,
        ],
        None,
    )
    .await;

    if !onboard.success {
        return Err(if onboard.stderr.is_empty() { onboard.stdout } else { onboard.stderr });
    }

    if let Some(m) = model.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let model_id = if m.starts_with("openrouter/") {
            m.to_string()
        } else {
            format!("openrouter/{m}")
        };
        let _ = exec_openclaw(
            vec!["models".to_string(), "set".to_string(), model_id],
            None,
        )
        .await;
    }

    Ok(OpenClawCliResult {
        success: true,
        exit_code: 0,
        command: "openclaw onboard --auth-choice apiKey --token-provider openrouter".to_string(),
        stdout: onboard.stdout,
        stderr: onboard.stderr,
    })
}

pub async fn control_openclaw_gateway(action: &str) -> Result<OpenClawCliResult, String> {
    let clean = action.trim().to_lowercase();
    let args = match clean.as_str() {
        "start" | "stop" | "restart" | "status" | "health" | "probe" | "install" => {
            vec!["gateway".to_string(), clean]
        }
        "doctor" => vec!["doctor".to_string()],
        _ => return Err(format!("Unsupported OpenClaw gateway action '{action}'")),
    };
    Ok(exec_openclaw(args, None).await)
}

pub async fn run_openclaw_cli(raw_args: &str, working_dir: Option<String>) -> Result<OpenClawCliResult, String> {
    let args = tokenize_openclaw_args(raw_args)?;
    Ok(exec_openclaw(args, working_dir).await)
}

pub async fn run_openclaw_agent(
    message: &str,
    profile: Option<String>,
    working_dir: Option<String>,
) -> Result<OpenClawCliResult, String> {
    let trimmed = message.trim();
    if trimmed.is_empty() {
        return Err("Agent message cannot be empty".to_string());
    }
    let mut args = vec!["agent".to_string(), "--message".to_string(), trimmed.to_string(), "--json".to_string()];
    if let Some(p) = profile.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        args.push("--profile".to_string());
        args.push(p.to_string());
    }
    Ok(exec_openclaw(args, working_dir).await)
}

#[cfg(test)]
mod tests {
    use super::tokenize_openclaw_args;

    #[test]
    fn test_tokenize_openclaw_args_preserves_quotes_and_blocks_chains() {
        let parsed = tokenize_openclaw_args("openclaw agent --message \"hello world\" --json").unwrap();
        assert_eq!(parsed, vec!["agent", "--message", "hello world", "--json"]);
        assert!(tokenize_openclaw_args("status && rm -rf /").is_err());
        assert!(tokenize_openclaw_args("status | cat").is_err());
    }
}
