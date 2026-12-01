use crate::database::log_activity;
use crate::database::DbState;
use crate::filesystem::{
    create_project_workspace, list_project_directory, preview_workspace, FileTreeNode,
    StarterFileInput, WorkspaceCreationResult,
};
use crate::services::ai_service::{
    execute_completion, has_api_key, store_api_key, AiCompletionRequest, AiCompletionResponse,
};
use rusqlite::params;
use serde::{Deserialize, Serialize};
use tauri::{Manager, State};

#[tauri::command]
pub fn set_ai_api_key(provider: String, api_key: String) -> Result<(), String> {
    store_api_key(&provider, &api_key)
}

#[tauri::command]
pub fn check_ai_api_key(provider: String) -> bool {
    has_api_key(&provider)
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AiModelUsageRow {
    pub provider: String,
    pub model: String,
    pub calls: i64,
    pub total_tokens: i64,
    pub last_used_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AiUsageSummary {
    pub total_calls: i64,
    pub total_tokens: i64,
    pub by_model: Vec<AiModelUsageRow>,
}

fn ensure_ai_usage_table(conn: &rusqlite::Connection) {
    let _ = conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS ai_usage_logs (
            id TEXT PRIMARY KEY,
            provider TEXT NOT NULL,
            model TEXT NOT NULL,
            tokens_used INTEGER NOT NULL DEFAULT 0,
            source TEXT NOT NULL DEFAULT 'completion',
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );",
    );
}

fn record_ai_usage(state: &State<'_, DbState>, provider: &str, model: &str, tokens_used: i64, source: &str) {
    if let Ok(conn) = state.conn.lock() {
        ensure_ai_usage_table(&conn);
        let id = uuid::Uuid::new_v4().to_string();
        let _ = conn.execute(
            "INSERT INTO ai_usage_logs (id, provider, model, tokens_used, source) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![id, provider, model, tokens_used, source],
        );
    }
}

#[tauri::command]
pub async fn run_ai_completion(
    state: State<'_, DbState>,
    req: AiCompletionRequest,
) -> Result<AiCompletionResponse, String> {
    let provider = req.provider.clone();
    let res = execute_completion(req).await?;
    record_ai_usage(&state, &provider, &res.model, res.tokens_used, "completion");
    Ok(res)
}

#[tauri::command]
pub async fn test_ai_connection(
    state: State<'_, DbState>,
    provider: String,
    model: String,
    base_url: String,
) -> Result<String, String> {
    let res = execute_completion(AiCompletionRequest {
        provider: provider.clone(),
        model,
        base_url,
        system_prompt: "You are a connectivity test. Reply with 'OK'.".to_string(),
        user_prompt: "Respond with OK".to_string(),
        temperature: Some(0.0),
        json_mode: false,
    })
    .await?;
    record_ai_usage(&state, &provider, &res.model, res.tokens_used, "connection_test");
    Ok(format!("Connected ({} tokens used): {}", res.tokens_used, res.content))
}

#[tauri::command]
pub fn get_ai_usage_summary(state: State<'_, DbState>) -> Result<AiUsageSummary, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    ensure_ai_usage_table(&conn);

    let (total_calls, total_tokens): (i64, i64) = conn
        .query_row(
            "SELECT COUNT(1), COALESCE(SUM(tokens_used), 0) FROM ai_usage_logs",
            [],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .unwrap_or((0, 0));

    let mut stmt = conn
        .prepare(
            "SELECT provider, model, COUNT(1) as calls, COALESCE(SUM(tokens_used), 0) as tokens, MAX(created_at) as last_used
             FROM ai_usage_logs
             GROUP BY provider, model
             ORDER BY tokens DESC, calls DESC",
        )
        .map_err(|e| e.to_string())?;

    let by_model = stmt
        .query_map([], |r| {
            Ok(AiModelUsageRow {
                provider: r.get(0)?,
                model: r.get(1)?,
                calls: r.get(2)?,
                total_tokens: r.get(3)?,
                last_used_at: r.get(4)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(AiUsageSummary {
        total_calls,
        total_tokens,
        by_model,
    })
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AiMessageRecord {
    pub id: String,
    pub conversation_id: String,
    pub role: String,
    pub content: String,
    pub tokens_used: i64,
    pub model: String,
    pub created_at: String,
}

#[tauri::command]
pub fn list_project_ai_messages(
    state: State<'_, DbState>,
    project_id: String,
) -> Result<Vec<AiMessageRecord>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT m.id, m.conversation_id, m.role, m.content, m.tokens_used, m.model, m.created_at
             FROM ai_messages m
             JOIN ai_conversations c ON c.id = m.conversation_id
             WHERE c.project_id = ?1
             ORDER BY m.created_at ASC",
        )
        .map_err(|e| e.to_string())?;
    let items = stmt
        .query_map([project_id], |r| {
            Ok(AiMessageRecord {
                id: r.get(0)?,
                conversation_id: r.get(1)?,
                role: r.get(2)?,
                content: r.get(3)?,
                tokens_used: r.get(4)?,
                model: r.get(5)?,
                created_at: r.get(6)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    Ok(items)
}

#[tauri::command]
pub fn save_project_ai_message(
    state: State<'_, DbState>,
    project_id: String,
    role: String,
    content: String,
    tokens_used: i64,
    model: String,
) -> Result<AiMessageRecord, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let conv_id: String = match conn.query_row(
        "SELECT id FROM ai_conversations WHERE project_id = ?1 LIMIT 1",
        [&project_id],
        |r| r.get(0),
    ) {
        Ok(id) => id,
        Err(_) => {
            let cid = uuid::Uuid::new_v4().to_string();
            conn.execute(
                "INSERT INTO ai_conversations (id, project_id, title, purpose) VALUES (?1, ?2, 'Project Assistant', 'assistant')",
                params![cid, project_id],
            )
            .map_err(|e| e.to_string())?;
            cid
        }
    };

    let msg_id = uuid::Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO ai_messages (id, conversation_id, role, content, tokens_used, model) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![msg_id, conv_id, role, content, tokens_used, model],
    )
    .map_err(|e| e.to_string())?;

    Ok(AiMessageRecord {
        id: msg_id,
        conversation_id: conv_id,
        role,
        content,
        tokens_used,
        model,
        created_at: chrono::Utc::now().to_rfc3339(),
    })
}

#[derive(Debug, Serialize)]
pub struct WorkspacePreviewResponse {
    pub project_folder_path: String,
    pub nodes: Vec<FileTreeNode>,
}

#[tauri::command]
pub fn preview_project_workspace(
    workspace_root: String,
    project_folder_name: String,
    folders: Vec<String>,
    files: Vec<StarterFileInput>,
) -> Result<WorkspacePreviewResponse, String> {
    let (project_folder_path, nodes) =
        preview_workspace(&workspace_root, &project_folder_name, &folders, &files)?;
    Ok(WorkspacePreviewResponse {
        project_folder_path,
        nodes,
    })
}

#[tauri::command]
pub fn get_default_workspace_root(app: tauri::AppHandle) -> Result<String, String> {
    let base = app
        .path()
        .document_dir()
        .or_else(|_| app.path().home_dir())
        .map_err(|e| format!("Could not resolve Documents directory: {e}"))?;
    let root = base.join("RexxOS_Projects");
    std::fs::create_dir_all(&root)
        .map_err(|e| format!("Failed to create default workspace root: {e}"))?;
    Ok(root.to_string_lossy().to_string())
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub fn create_project_workspace_cmd(
    app: tauri::AppHandle,
    state: State<'_, DbState>,
    project_id: String,
    workspace_root: String,
    project_folder_name: String,
    folders: Vec<String>,
    files: Vec<StarterFileInput>,
    overwrite_existing: bool,
) -> Result<WorkspaceCreationResult, String> {
    let resolved_root = if workspace_root.trim().is_empty() {
        get_default_workspace_root(app)?
    } else {
        let p = std::path::PathBuf::from(workspace_root.trim());
        if !p.exists() {
            std::fs::create_dir_all(&p)
                .map_err(|e| format!("Failed to create workspace root '{}': {e}", p.display()))?;
        }
        p.to_string_lossy().to_string()
    };

    let result = create_project_workspace(
        &resolved_root,
        &project_folder_name,
        &folders,
        &files,
        overwrite_existing,
    )?;

    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let _ = conn.execute(
        "INSERT INTO app_settings (key, value, updated_at) VALUES ('workspace_root', ?1, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value = CASE WHEN value = '' THEN excluded.value ELSE value END",
        params![resolved_root],
    );
    conn.execute(
        "UPDATE projects SET folder_path = ?2, updated_at = datetime('now') WHERE id = ?1",
        params![project_id, result.project_folder_path],
    )
    .map_err(|e| e.to_string())?;

    for f in &result.created_files {
        let fid = uuid::Uuid::new_v4().to_string();
        let _ = conn.execute(
            "INSERT INTO project_files (id, project_id, relative_path, file_type, size_bytes) VALUES (?1, ?2, ?3, 'markdown', 0)",
            params![fid, project_id, f],
        );
    }

    let _ = log_activity(
        &conn,
        Some(&project_id),
        None,
        "filesystem",
        &project_id,
        "workspace_created",
        &format!(
            "Created workspace at {} ({} folders, {} files)",
            result.project_folder_path,
            result.created_dirs.len(),
            result.created_files.len()
        ),
    );

    Ok(result)
}

#[tauri::command]
pub fn list_project_files_cmd(project_folder: String) -> Result<Vec<FileTreeNode>, String> {
    list_project_directory(&project_folder)
}

#[tauri::command]
pub fn read_project_file_cmd(folder_path: String, relative_path: String) -> Result<String, String> {
    let project_dir = std::path::Path::new(&folder_path);
    if !project_dir.exists() || !project_dir.is_dir() {
        return Err("Project folder does not exist on disk".to_string());
    }
    let rel = crate::filesystem::validate_relative_path(&relative_path)?;
    let target = crate::filesystem::ensure_within_workspace(project_dir, &project_dir.join(&rel))?;
    if !target.exists() || !target.is_file() {
        return Err(format!("File '{}' not found", relative_path));
    }
    let meta = std::fs::metadata(&target).map_err(|e| e.to_string())?;
    if meta.len() > 512 * 1024 {
        return Err("File exceeds 512 KB preview limit".to_string());
    }
    std::fs::read_to_string(&target).map_err(|e| format!("Cannot read text file: {e}"))
}

#[tauri::command]
pub fn open_project_folder(app: tauri::AppHandle, folder_path: String) -> Result<(), String> {
    if !std::path::Path::new(&folder_path).exists() {
        return Err("Folder does not exist on disk".to_string());
    }
    tauri_plugin_opener::OpenerExt::opener(&app)
        .open_path(&folder_path, None::<&str>)
        .map_err(|e| format!("Failed to open folder: {e}"))
}

#[tauri::command]
pub fn open_in_editor(folder_path: String, editor: String) -> Result<(), String> {
    let path = std::path::Path::new(&folder_path);
    if !path.exists() || !path.is_dir() {
        return Err("Project folder does not exist on disk".to_string());
    }
    let canon = path
        .canonicalize()
        .map_err(|e| format!("Failed to resolve folder path: {e}"))?;
    let clean_path = canon.to_string_lossy().trim_start_matches(r"\\?\").to_string();

    let (cli_cmd, fallback_paths): (&str, Vec<String>) = match editor.as_str() {
        "antigravity" => {
            let local = std::env::var("LOCALAPPDATA").unwrap_or_default();
            (
                "agy",
                vec![
                    format!(r"{local}\Programs\Antigravity\Antigravity.exe"),
                    format!(r"{local}\Programs\antigravity\Antigravity.exe"),
                ],
            )
        }
        "vscode" => {
            let local = std::env::var("LOCALAPPDATA").unwrap_or_default();
            (
                "code",
                vec![
                    format!(r"{local}\Programs\Microsoft VS Code\Code.exe"),
                    r"C:\Program Files\Microsoft VS Code\Code.exe".to_string(),
                ],
            )
        }
        _ => return Err(format!("Unsupported editor '{editor}'")),
    };

    // 1. Try direct executable paths first (no console window flash)
    for exe in &fallback_paths {
        if std::path::Path::new(exe).exists() {
            std::process::Command::new(exe)
                .arg(&clean_path)
                .spawn()
                .map_err(|e| format!("Failed to launch {editor}: {e}"))?;
            return Ok(());
        }
    }

    // 2. Fallback to CLI shim on PATH (agy.cmd / code.cmd on Windows)
    #[cfg(target_os = "windows")]
    {
        let mut c = crate::commands::hide_console(std::process::Command::new("cmd"));
        c.args(["/C", cli_cmd, &clean_path])
            .spawn()
            .map_err(|e| format!("Failed to launch '{cli_cmd}': {e}. Make sure {editor} is installed and on PATH."))?;
        Ok(())
    }

    #[cfg(not(target_os = "windows"))]
    {
        std::process::Command::new(cli_cmd)
            .arg(&clean_path)
            .spawn()
            .map_err(|e| format!("Failed to launch '{cli_cmd}': {e}"))?;
        Ok(())
    }
}

#[derive(Debug, Deserialize)]
pub struct HttpToolkitRequest {
    pub method: String,
    pub url: String,
    pub headers: std::collections::HashMap<String, String>,
    pub body: Option<String>,
    pub timeout_ms: Option<u64>,
}

#[derive(Debug, Serialize)]
pub struct HttpToolkitResponse {
    pub status: u16,
    pub status_text: String,
    pub duration_ms: u128,
    pub size_bytes: usize,
    pub headers: std::collections::HashMap<String, String>,
    pub body: String,
}

#[tauri::command]
pub async fn execute_http_request(req: HttpToolkitRequest) -> Result<HttpToolkitResponse, String> {
    let url = req.url.trim();
    if !(url.starts_with("http://") || url.starts_with("https://")) {
        return Err("Only http:// and https:// URLs are supported.".to_string());
    }
    let method = req
        .method
        .trim()
        .to_uppercase()
        .parse::<reqwest::Method>()
        .map_err(|e| format!("Invalid HTTP method '{}': {e}", req.method))?;

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_millis(req.timeout_ms.unwrap_or(30000)))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {e}"))?;

    let mut builder = client.request(method, url);
    for (k, v) in &req.headers {
        if !k.trim().is_empty() {
            builder = builder.header(k.trim(), v.as_str());
        }
    }
    if let Some(b) = req.body {
        if !b.is_empty() {
            builder = builder.body(b);
        }
    }

    let started = std::time::Instant::now();
    let resp = builder
        .send()
        .await
        .map_err(|e| format!("HTTP request failed: {e}"))?;

    let status = resp.status().as_u16();
    let status_text = resp
        .status()
        .canonical_reason()
        .unwrap_or("")
        .to_string();

    let mut resp_headers = std::collections::HashMap::new();
    for (name, val) in resp.headers() {
        resp_headers.insert(
            name.to_string(),
            val.to_str().unwrap_or("<binary>").to_string(),
        );
    }

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("Failed to read response body: {e}"))?;
    const MAX_HTTP_BODY_BYTES: usize = 10 * 1024 * 1024;
    if bytes.len() > MAX_HTTP_BODY_BYTES {
        return Err(format!("Response body exceeds 10 MB safety limit ({} bytes)", bytes.len()));
    }
    let duration_ms = started.elapsed().as_millis();
    let size_bytes = bytes.len();
    let body = String::from_utf8_lossy(&bytes).to_string();

    Ok(HttpToolkitResponse {
        status,
        status_text,
        duration_ms,
        size_bytes,
        headers: resp_headers,
        body,
    })
}

#[derive(Debug, Serialize)]
pub struct TestCommandResult {
    pub exit_code: i32,
    pub success: bool,
    pub stdout: String,
    pub stderr: String,
    pub duration_ms: u128,
}

#[tauri::command]
pub async fn run_project_test_command(
    folder_path: String,
    runner: String,
    args: Vec<String>,
) -> Result<TestCommandResult, String> {
    tokio::task::spawn_blocking(move || {
        let dir = std::path::Path::new(&folder_path);
        if !dir.exists() || !dir.is_dir() {
            return Err("Project folder does not exist on disk".to_string());
        }

        // Strict allowlist of test runner binaries — never execute arbitrary shell strings
        let allowed = ["npm", "npx", "pnpm", "pytest", "python", "cargo", "newman", "go"];
        if !allowed.contains(&runner.as_str()) {
            return Err(format!("Test runner '{runner}' is not in the safe allowlist"));
        }

        let started = std::time::Instant::now();
        #[cfg(target_os = "windows")]
        let output = {
            let mut cmd = crate::commands::hide_console(std::process::Command::new("cmd"));
            cmd.arg("/C").arg(&runner).args(&args).current_dir(dir);
            cmd.output()
        };

        #[cfg(not(target_os = "windows"))]
        let output = std::process::Command::new(&runner)
            .args(&args)
            .current_dir(dir)
            .output();

        let out = output.map_err(|e| format!("Failed to run '{runner}': {e}"))?;
        let duration_ms = started.elapsed().as_millis();

        Ok(TestCommandResult {
            exit_code: out.status.code().unwrap_or(-1),
            success: out.status.success(),
            stdout: String::from_utf8_lossy(&out.stdout).to_string(),
            stderr: String::from_utf8_lossy(&out.stderr).to_string(),
            duration_ms,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn write_project_files_batch(
    folder_path: String,
    files: Vec<StarterFileInput>,
    overwrite_existing: bool,
) -> Result<WorkspaceCreationResult, String> {
    let project_dir = std::path::Path::new(&folder_path);
    if !project_dir.exists() || !project_dir.is_dir() {
        return Err("Target project folder does not exist on disk".to_string());
    }
    let mut created_files = Vec::new();
    let mut skipped_existing_files = Vec::new();

    for f in files {
        let rel = crate::filesystem::validate_relative_path(&f.relative_path)?;
        let target = crate::filesystem::ensure_within_workspace(project_dir, &project_dir.join(&rel))?;
        if let Some(parent) = target.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create parent folder: {e}"))?;
        }
        if target.exists() && !overwrite_existing {
            skipped_existing_files.push(rel.to_string_lossy().replace('\\', "/"));
            continue;
        }
        std::fs::write(&target, &f.content)
            .map_err(|e| format!("Failed to write '{}': {e}", target.display()))?;
        created_files.push(rel.to_string_lossy().replace('\\', "/"));
    }

    Ok(WorkspaceCreationResult {
        project_folder_path: folder_path,
        created_dirs: Vec::new(),
        created_files,
        skipped_existing_files,
    })
}

#[tauri::command]
pub fn create_project_folder(folder_path: String, relative_path: String) -> Result<(), String> {
    let project_dir = std::path::Path::new(&folder_path);
    if !project_dir.exists() || !project_dir.is_dir() {
        return Err("Target project folder does not exist on disk".to_string());
    }
    let rel = crate::filesystem::validate_relative_path(&relative_path)?;
    let target = crate::filesystem::ensure_within_workspace(project_dir, &project_dir.join(&rel))?;
    std::fs::create_dir_all(&target)
        .map_err(|e| format!("Failed to create folder '{}': {e}", target.display()))
}

#[tauri::command]
pub fn rename_project_path(
    folder_path: String,
    old_relative_path: String,
    new_relative_path: String,
) -> Result<(), String> {
    let project_dir = std::path::Path::new(&folder_path);
    if !project_dir.exists() || !project_dir.is_dir() {
        return Err("Target project folder does not exist on disk".to_string());
    }
    let old_rel = crate::filesystem::validate_relative_path(&old_relative_path)?;
    let new_rel = crate::filesystem::validate_relative_path(&new_relative_path)?;
    let src = crate::filesystem::ensure_within_workspace(project_dir, &project_dir.join(&old_rel))?;
    let dst = crate::filesystem::ensure_within_workspace(project_dir, &project_dir.join(&new_rel))?;
    if !src.exists() {
        return Err("Source file or folder does not exist".to_string());
    }
    if dst.exists() {
        return Err("Destination path already exists".to_string());
    }
    if let Some(parent) = dst.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create destination parent folder: {e}"))?;
    }
    std::fs::rename(&src, &dst).map_err(|e| format!("Failed to rename: {e}"))
}

#[tauri::command]
pub fn delete_project_path(folder_path: String, relative_path: String) -> Result<(), String> {
    let project_dir = std::path::Path::new(&folder_path);
    if !project_dir.exists() || !project_dir.is_dir() {
        return Err("Target project folder does not exist on disk".to_string());
    }
    let rel = crate::filesystem::validate_relative_path(&relative_path)?;
    let target = crate::filesystem::ensure_within_workspace(project_dir, &project_dir.join(&rel))?;
    if !target.exists() {
        return Ok(());
    }
    if target.is_dir() {
        std::fs::remove_dir_all(&target).map_err(|e| format!("Failed to delete folder: {e}"))
    } else {
        std::fs::remove_file(&target).map_err(|e| format!("Failed to delete file: {e}"))
    }
}

#[derive(Debug, Serialize)]
pub struct TerminalExecResult {
    pub command_label: String,
    pub exit_code: i32,
    pub success: bool,
    pub stdout: String,
    pub stderr: String,
    pub duration_ms: u128,
}

#[tauri::command]
pub async fn install_cli_tool(tool: String) -> Result<TerminalExecResult, String> {
    tokio::task::spawn_blocking(move || {
        let winget_flags = [
            "-e",
            "--silent",
            "--disable-interactivity",
            "--accept-package-agreements",
            "--accept-source-agreements",
        ];
        let (bin, args): (&str, Vec<&str>) = match tool.as_str() {
            "gcloud" => ("winget", [vec!["install", "--id", "Google.CloudSDK"], winget_flags.to_vec()].concat()),
            "oci" => ("winget", [vec!["install", "--id", "Oracle.OCI-CLI"], winget_flags.to_vec()].concat()),
            "aws" => ("winget", [vec!["install", "--id", "Amazon.AWSCLI"], winget_flags.to_vec()].concat()),
            "vercel" => ("npm", vec!["install", "-g", "vercel"]),
            "netlify" => ("npm", vec!["install", "-g", "netlify-cli"]),
            "newman" => ("npm", vec!["install", "-g", "newman"]),
            "terraform" => ("winget", [vec!["install", "--id", "Hashicorp.Terraform"], winget_flags.to_vec()].concat()),
            "kubectl" => ("winget", [vec!["install", "--id", "Kubernetes.kubectl"], winget_flags.to_vec()].concat()),
            "docker" => ("winget", [vec!["install", "--id", "Docker.DockerDesktop"], winget_flags.to_vec()].concat()),
            "gh" => ("winget", [vec!["install", "--id", "GitHub.cli"], winget_flags.to_vec()].concat()),
            "flutter" => ("winget", [vec!["install", "--id", "Google.Flutter"], winget_flags.to_vec()].concat()),
            "adb" => ("winget", [vec!["install", "--id", "Google.PlatformTools"], winget_flags.to_vec()].concat()),
            "huggingface" => ("python", vec!["-m", "pip", "install", "-U", "huggingface_hub"]),
            _ => return Err(format!("Unsupported CLI tool '{tool}'")),
        };

        let label = format!("{bin} {}", args.join(" "));
        let started = std::time::Instant::now();

        #[cfg(target_os = "windows")]
        let out = {
            let fresh_path = resolve_fresh_windows_path();
            let mut c = crate::commands::hide_console(std::process::Command::new("cmd"));
            c.arg("/C").arg(bin).args(&args);
            if !fresh_path.is_empty() {
                c.env("PATH", fresh_path);
            }
            c.output()
        };
        #[cfg(not(target_os = "windows"))]
        let out = std::process::Command::new(bin).args(&args).output();

        let output = out.map_err(|e| format!("Failed to run installer '{bin}': {e}"))?;
        Ok(TerminalExecResult {
            command_label: label,
            exit_code: output.status.code().unwrap_or(-1),
            success: output.status.success(),
            stdout: String::from_utf8_lossy(&output.stdout).to_string(),
            stderr: String::from_utf8_lossy(&output.stderr).to_string(),
            duration_ms: started.elapsed().as_millis(),
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(target_os = "windows")]
pub(crate) fn resolve_fresh_windows_path() -> String {
    let ps = crate::commands::hide_console(std::process::Command::new("powershell"))
        .args([
            "-NoProfile",
            "-Command",
            "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')",
        ])
        .output();
    if let Ok(out) = ps {
        if out.status.success() {
            let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if !s.is_empty() {
                return s;
            }
        }
    }
    std::env::var("PATH").unwrap_or_default()
}

fn resolve_git_bash_path() -> String {
    let candidates = [
        r"C:\Program Files\Git\bin\bash.exe",
        r"C:\Program Files (x86)\Git\bin\bash.exe",
    ];
    for c in candidates {
        if std::path::Path::new(c).exists() {
            return c.to_string();
        }
    }
    "bash".to_string()
}

#[tauri::command]
pub async fn run_user_terminal_command(
    shell: String,
    cwd: String,
    command: String,
) -> Result<TerminalExecResult, String> {
    tokio::task::spawn_blocking(move || {
        if command.trim().is_empty() {
            return Err("Command cannot be empty".to_string());
        }
        let work_dir = if cwd.trim().is_empty() {
            std::env::current_dir().map_err(|e| e.to_string())?
        } else {
            let p = std::path::PathBuf::from(cwd.trim());
            if !p.exists() || !p.is_dir() {
                return Err(format!("Working directory '{}' does not exist", p.display()));
            }
            p
        };

        let started = std::time::Instant::now();
        let mut extra_bins: Vec<std::path::PathBuf> = Vec::new();
        let mut virtual_env_dir: Option<std::path::PathBuf> = None;

        for venv_name in [".venv", "venv"] {
            let venv_root = work_dir.join(venv_name);
            #[cfg(target_os = "windows")]
            let bin_dir = venv_root.join("Scripts");
            #[cfg(not(target_os = "windows"))]
            let bin_dir = venv_root.join("bin");
            if bin_dir.exists() && bin_dir.is_dir() {
                extra_bins.push(bin_dir);
                virtual_env_dir = Some(venv_root);
                break;
            }
        }
        let node_bin = work_dir.join("node_modules").join(".bin");
        if node_bin.exists() && node_bin.is_dir() {
            extra_bins.push(node_bin);
        }

        #[cfg(target_os = "windows")]
        let base_path = {
            let p = resolve_fresh_windows_path();
            if p.is_empty() {
                std::env::var("PATH").unwrap_or_default()
            } else {
                p
            }
        };
        #[cfg(not(target_os = "windows"))]
        let base_path = std::env::var("PATH").unwrap_or_default();

        let sep = if cfg!(target_os = "windows") { ";" } else { ":" };
        let combined_path = if extra_bins.is_empty() {
            base_path
        } else {
            let prefix = extra_bins
                .iter()
                .map(|p| p.to_string_lossy().to_string())
                .collect::<Vec<_>>()
                .join(sep);
            format!("{prefix}{sep}{base_path}")
        };

        let mut proc_cmd = match shell.as_str() {
            "powershell" => {
                let ps_bin = if cfg!(target_os = "windows") { "powershell" } else { "pwsh" };
                let mut c = crate::commands::hide_console(std::process::Command::new(ps_bin));
                c.args(["-NoProfile", "-Command", &command]);
                c
            }
            "cmd" => {
                let mut c = crate::commands::hide_console(std::process::Command::new("cmd"));
                c.args(["/C", &command]);
                c
            }
            "gitbash" | "bash" => {
                #[cfg(target_os = "windows")]
                let bash_bin = resolve_git_bash_path();
                #[cfg(not(target_os = "windows"))]
                let bash_bin = "/bin/bash".to_string();
                let mut c = crate::commands::hide_console(std::process::Command::new(bash_bin));
                c.args(["-lc", &command]);
                c
            }
            "zsh" => {
                let mut c = crate::commands::hide_console(std::process::Command::new("/bin/zsh"));
                c.args(["-lc", &command]);
                c
            }
            _ => return Err(format!("Unsupported shell '{shell}'")),
        };
        proc_cmd.current_dir(&work_dir).env("PATH", &combined_path);
        if let Some(venv) = virtual_env_dir {
            proc_cmd.env("VIRTUAL_ENV", venv);
        }
        let out = proc_cmd
            .output()
            .map_err(|e| format!("Failed to execute {shell}: {e}"))?;

        Ok(TerminalExecResult {
            command_label: command,
            exit_code: out.status.code().unwrap_or(-1),
            success: out.status.success(),
            stdout: String::from_utf8_lossy(&out.stdout).to_string(),
            stderr: String::from_utf8_lossy(&out.stderr).to_string(),
            duration_ms: started.elapsed().as_millis(),
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn launch_external_terminal(shell: String, cwd: String) -> Result<(), String> {
    let work_dir = if cwd.trim().is_empty() {
        std::env::current_dir().map_err(|e| e.to_string())?
    } else {
        let p = std::path::PathBuf::from(cwd.trim());
        if !p.exists() || !p.is_dir() {
            return Err("Directory does not exist".to_string());
        }
        p
    };

    #[cfg(target_os = "windows")]
    {
        match shell.as_str() {
            "powershell" => {
                std::process::Command::new("cmd")
                    .args(["/C", "start", "powershell", "-NoExit"])
                    .current_dir(&work_dir)
                    .spawn()
                    .map_err(|e| format!("Failed to open PowerShell: {e}"))?;
            }
            "cmd" => {
                std::process::Command::new("cmd")
                    .args(["/C", "start", "cmd", "/K"])
                    .current_dir(&work_dir)
                    .spawn()
                    .map_err(|e| format!("Failed to open CMD: {e}"))?;
            }
            "gitbash" => {
                let bash = resolve_git_bash_path();
                std::process::Command::new("cmd")
                    .args(["/C", "start", "", &bash, "--login", "-i"])
                    .current_dir(&work_dir)
                    .spawn()
                    .map_err(|e| format!("Failed to open Git Bash: {e}"))?;
            }
            _ => return Err(format!("Unsupported shell '{shell}'")),
        }
        Ok(())
    }

    #[cfg(target_os = "macos")]
    {
        let _ = shell;
        std::process::Command::new("open")
            .arg("-a")
            .arg("Terminal")
            .arg(&work_dir)
            .spawn()
            .map_err(|e| format!("Failed to open macOS Terminal: {e}"))?;
        Ok(())
    }

    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    {
        let _ = (shell, work_dir);
        Err("External terminal launcher is currently configured for Windows and macOS".to_string())
    }
}

#[derive(Debug, Serialize)]
pub struct CliToolStatus {
    pub installed: bool,
    pub version: String,
}

#[tauri::command]
pub async fn check_cloud_cli_status() -> std::collections::HashMap<String, CliToolStatus> {
    tokio::task::spawn_blocking(|| {
        let tools = [
            ("gcloud", "--version"),
            ("oci", "--version"),
            ("aws", "--version"),
            ("git", "--version"),
            ("docker", "--version"),
            ("kubectl", "version --client"),
            ("newman", "--version"),
            ("vercel", "--version"),
            ("netlify", "--version"),
            ("go", "version"),
            ("flutter", "--version"),
            ("adb", "version"),
            ("terraform", "version"),
            ("gh", "--version"),
            ("huggingface-cli", "--version"),
        ];

        #[cfg(target_os = "windows")]
        let fresh_path = resolve_fresh_windows_path();

        let results: Vec<(String, CliToolStatus)> = std::thread::scope(|s| {
            let handles: Vec<_> = tools
                .iter()
                .map(|&(bin, arg)| {
                    #[cfg(target_os = "windows")]
                    let path_ref = &fresh_path;
                    s.spawn(move || {
                        #[cfg(target_os = "windows")]
                        let output = {
                            let mut c = crate::commands::hide_console(std::process::Command::new("cmd"));
                            c.arg("/C").arg(bin).args(arg.split_whitespace());
                            if !path_ref.is_empty() {
                                c.env("PATH", path_ref);
                            }
                            c.output()
                        };
                        #[cfg(not(target_os = "windows"))]
                        let output = std::process::Command::new(bin)
                            .args(arg.split_whitespace())
                            .output();

                        let status = match output {
                            Ok(out) if out.status.success() => {
                                let first_line = String::from_utf8_lossy(&out.stdout)
                                    .lines()
                                    .next()
                                    .unwrap_or("Installed")
                                    .trim()
                                    .to_string();
                                CliToolStatus {
                                    installed: true,
                                    version: first_line,
                                }
                            }
                            _ => CliToolStatus {
                                installed: false,
                                version: "Not found on PATH".to_string(),
                            },
                        };
                        (bin.to_string(), status)
                    })
                })
                .collect();

            handles.into_iter().filter_map(|h| h.join().ok()).collect()
        });

        results.into_iter().collect()
    })
    .await
    .unwrap_or_default()
}
