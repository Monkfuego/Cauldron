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
        images: None,
    })
    .await?;
    record_ai_usage(&state, &provider, &res.model, res.tokens_used, "connection_test");
    Ok(format!("Connected ({} tokens used): {}", res.tokens_used, res.content))
}

#[tauri::command]
pub async fn list_provider_models(provider: String, base_url: String) -> Result<Vec<String>, String> {
    crate::services::ai_service::list_models_for_provider(&provider, &base_url).await
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct GeneratedImageResult {
    pub model_used: String,
    pub mime_type: String,
    pub saved_path: String,
    pub relative_path: String,
    pub data_url: String,
}

fn decode_base64_bytes(input: &str) -> Result<Vec<u8>, String> {
    let mut out = Vec::with_capacity(input.len() * 3 / 4);
    let mut buf: u32 = 0;
    let mut bits: u8 = 0;
    for b in input.bytes() {
        let val = match b {
            b'A'..=b'Z' => b - b'A',
            b'a'..=b'z' => b - b'a' + 26,
            b'0'..=b'9' => b - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            b'=' | b'\n' | b'\r' | b' ' => continue,
            _ => return Err("Invalid base64 character in image payload".to_string()),
        };
        buf = (buf << 6) | (val as u32);
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push(((buf >> bits) & 0xFF) as u8);
        }
    }
    Ok(out)
}

#[tauri::command]
pub async fn generate_image_to_workspace(
    prompt: String,
    workspace_folder: Option<String>,
    relative_path: Option<String>,
    preferred_provider: Option<String>,
) -> Result<GeneratedImageResult, String> {
    let (b64, mime_type, model_used) = crate::services::ai_service::generate_ai_image_base64(
        prompt.trim(),
        preferred_provider.as_deref(),
    )
    .await?;

    let rel = relative_path
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("public/assets/generated_image.png")
        .trim_start_matches('/')
        .replace('\\', "/");

    if rel.contains("..") {
        return Err("Path traversal is not allowed in relative_path".to_string());
    }

    let saved_path = if let Some(ws) = workspace_folder.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let bytes = decode_base64_bytes(&b64)?;
        let full = std::path::Path::new(ws).join(&rel);
        if let Some(parent) = full.parent() {
            std::fs::create_dir_all(parent).map_err(|e| format!("Failed creating asset folder: {e}"))?;
        }
        std::fs::write(&full, &bytes).map_err(|e| format!("Failed writing image file: {e}"))?;
        full.to_string_lossy().to_string()
    } else {
        let bytes = decode_base64_bytes(&b64)?;
        let chat_dir = std::env::temp_dir().join("cauldron_chat_images");
        std::fs::create_dir_all(&chat_dir).map_err(|e| format!("Failed creating chat image dir: {e}"))?;
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let fname = std::path::Path::new(&rel)
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("generated.png");
        let full = chat_dir.join(format!("{stamp}_{fname}"));
        std::fs::write(&full, &bytes).map_err(|e| format!("Failed writing chat image: {e}"))?;
        full.to_string_lossy().to_string()
    };

    let data_url = format!("data:{mime_type};base64,{b64}");

    Ok(GeneratedImageResult {
        model_used,
        mime_type,
        saved_path,
        relative_path: rel.to_string(),
        data_url,
    })
}

#[tauri::command]
pub fn save_base64_asset_to_workspace(
    workspace_folder: String,
    relative_path: String,
    base64_payload: String,
) -> Result<String, String> {
    let ws = workspace_folder.trim();
    if ws.is_empty() {
        return Err("workspace_folder is required".to_string());
    }
    let rel = relative_path
        .trim()
        .trim_start_matches('/')
        .replace('\\', "/");
    if rel.is_empty() || rel.contains("..") {
        return Err("Invalid relative_path".to_string());
    }
    let bytes = decode_base64_bytes(&base64_payload)?;
    let full = std::path::Path::new(ws).join(&rel);
    if let Some(parent) = full.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("Failed creating asset folder: {e}"))?;
    }
    std::fs::write(&full, &bytes).map_err(|e| format!("Failed writing asset file: {e}"))?;
    Ok(full.to_string_lossy().to_string())
}

#[tauri::command]
pub fn open_standalone_preview_window(
    app: tauri::AppHandle,
    title: String,
    target: String,
    is_url: bool,
    width: Option<f64>,
    height: Option<f64>,
) -> Result<(), String> {
    let parsed_url = if is_url {
        let trimmed = target.trim();
        let normalized = if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
            trimmed.to_string()
        } else {
            format!("http://{trimmed}")
        };
        tauri::Url::parse(&normalized).map_err(|e| format!("Invalid preview URL: {e}"))?
    } else {
        const B64: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        let bytes = target.as_bytes();
        let mut encoded = String::with_capacity(((bytes.len() + 2) / 3) * 4);
        for chunk in bytes.chunks(3) {
            let b0 = chunk[0] as usize;
            let b1 = if chunk.len() > 1 { chunk[1] as usize } else { 0 };
            let b2 = if chunk.len() > 2 { chunk[2] as usize } else { 0 };
            encoded.push(B64[b0 >> 2] as char);
            encoded.push(B64[((b0 & 0x03) << 4) | (b1 >> 4)] as char);
            encoded.push(if chunk.len() > 1 {
                B64[((b1 & 0x0f) << 2) | (b2 >> 6)] as char
            } else {
                '='
            });
            encoded.push(if chunk.len() > 2 { B64[b2 & 0x3f] as char } else { '=' });
        }
        let data_uri = format!("data:text/html;base64,{encoded}");
        tauri::Url::parse(&data_uri).map_err(|e| format!("Failed building preview URI: {e}"))?
    };

    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let label = format!("cauldron-preview-{stamp}");
    let clean_title = if title.trim().is_empty() {
        "Cauldron Standalone Preview".to_string()
    } else {
        title.trim().to_string()
    };
    let win_w = width.unwrap_or(1280.0).clamp(360.0, 1920.0);
    let win_h = height.unwrap_or(840.0).clamp(520.0, 1280.0);

    tauri::WebviewWindowBuilder::new(&app, label, tauri::WebviewUrl::External(parsed_url))
        .title(&clean_title)
        .inner_size(win_w, win_h)
        .resizable(true)
        .build()
        .map_err(|e| format!("Failed opening preview window: {e}"))?;

    Ok(())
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
    let root = base.join("Cauldron_Projects");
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
        proc_cmd
            .current_dir(&work_dir)
            .env("PATH", &combined_path)
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::piped());
        if let Some(venv) = virtual_env_dir {
            proc_cmd.env("VIRTUAL_ENV", venv);
        }
        let mut child = proc_cmd
            .spawn()
            .map_err(|e| format!("Failed to execute {shell}: {e}"))?;

        let stdout_pipe = child.stdout.take();
        let stderr_pipe = child.stderr.take();
        let stdout_handle = std::thread::spawn(move || {
            let mut buf = Vec::new();
            if let Some(mut s) = stdout_pipe {
                let _ = std::io::Read::read_to_end(&mut s, &mut buf);
            }
            buf
        });
        let stderr_handle = std::thread::spawn(move || {
            let mut buf = Vec::new();
            if let Some(mut s) = stderr_pipe {
                let _ = std::io::Read::read_to_end(&mut s, &mut buf);
            }
            buf
        });

        let timeout = std::time::Duration::from_secs(90);
        let mut timed_out = false;
        let status = loop {
            match child.try_wait() {
                Ok(Some(st)) => break Some(st),
                Ok(None) => {
                    if started.elapsed() >= timeout {
                        timed_out = true;
                        let _ = child.kill();
                        let _ = child.wait();
                        break None;
                    }
                    std::thread::sleep(std::time::Duration::from_millis(80));
                }
                Err(e) => return Err(format!("Failed while waiting for {shell}: {e}")),
            }
        };

        let stdout_bytes = stdout_handle.join().unwrap_or_default();
        let stderr_bytes = stderr_handle.join().unwrap_or_default();
        let mut stderr_str = String::from_utf8_lossy(&stderr_bytes).to_string();
        if timed_out {
            if !stderr_str.is_empty() && !stderr_str.ends_with('\n') {
                stderr_str.push('\n');
            }
            stderr_str.push_str("[Timed out after 90s: stopped process. Use a background server or Dev Server mode for long-running servers.]");
        }

        Ok(TerminalExecResult {
            command_label: command,
            exit_code: status.and_then(|s| s.code()).unwrap_or(-1),
            success: !timed_out && status.map(|s| s.success()).unwrap_or(false),
            stdout: String::from_utf8_lossy(&stdout_bytes).to_string(),
            stderr: stderr_str,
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


#[tauri::command]
pub async fn check_local_llama_status() -> crate::services::local_llm::LocalLlamaStatus {
    crate::services::local_llm::get_local_llama_status().await
}

#[tauri::command]
pub async fn install_local_llama_model(model_tag: String) -> Result<String, String> {
    crate::services::local_llm::install_and_pull_llama(&model_tag).await
}

#[tauri::command]
pub async fn run_local_llama_gate(
    model_tag: String,
    prompt: String,
    history_summary: String,
) -> Result<crate::services::local_llm::LocalLlamaGateResponse, String> {
    crate::services::local_llm::run_local_llama_intent_gate(&model_tag, &prompt, &history_summary).await
}


#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct WebSearchSnippet {
    pub title: String,
    pub url: String,
    pub snippet: String,
}

fn decode_percent_str(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let Ok(hex) = std::str::from_utf8(&bytes[i + 1..i + 3]) {
                if let Ok(val) = u8::from_str_radix(hex, 16) {
                    out.push(val);
                    i += 3;
                    continue;
                }
            }
        } else if bytes[i] == b'+' {
            out.push(b' ');
            i += 1;
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).to_string()
}

fn strip_tags_and_entities(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    let mut in_tag = false;
    for ch in raw.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }
    out.replace("&amp;", "&")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&apos;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&nbsp;", " ")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn extract_tag_between<'a>(haystack: &'a str, open: &str, close: &str) -> Option<&'a str> {
    let start = haystack.find(open)? + open.len();
    let rest = &haystack[start..];
    let end = rest.find(close)?;
    Some(&rest[..end])
}

fn parse_duckduckgo_html(html: &str) -> Vec<WebSearchSnippet> {
    let mut results = Vec::new();
    for chunk in html.split("class=\"result__a\"").skip(1) {
        let href_raw = extract_tag_between(chunk, "href=\"", "\"").unwrap_or("");
        let resolved_url = if let Some(idx) = href_raw.find("uddg=") {
            let after = &href_raw[idx + 5..];
            let end = after.find('&').unwrap_or(after.len());
            decode_percent_str(&after[..end])
        } else if href_raw.starts_with("//") {
            format!("https:{href_raw}")
        } else {
            href_raw.to_string()
        };

        let title_raw = extract_tag_between(chunk, ">", "</a>").unwrap_or("");
        let title = strip_tags_and_entities(title_raw);

        let snippet_raw = chunk
            .split("class=\"result__snippet\"")
            .nth(1)
            .and_then(|s| extract_tag_between(s, ">", "</"))
            .unwrap_or("");
        let snippet = strip_tags_and_entities(snippet_raw);

        if !title.is_empty() && (resolved_url.starts_with("http://") || resolved_url.starts_with("https://")) {
            results.push(WebSearchSnippet {
                title,
                url: resolved_url,
                snippet,
            });
        }
        if results.len() >= 8 {
            break;
        }
    }
    results
}

fn parse_bing_rss_xml(xml: &str) -> Vec<WebSearchSnippet> {
    let mut results = Vec::new();
    for item in xml.split("<item>").skip(1) {
        let title = strip_tags_and_entities(extract_tag_between(item, "<title>", "</title>").unwrap_or(""));
        let link = extract_tag_between(item, "<link>", "</link>").unwrap_or("").trim().to_string();
        let desc = strip_tags_and_entities(
            extract_tag_between(item, "<description>", "</description>").unwrap_or(""),
        );
        if !title.is_empty() && (link.starts_with("http://") || link.starts_with("https://")) {
            results.push(WebSearchSnippet {
                title,
                url: link,
                snippet: desc,
            });
        }
        if results.len() >= 8 {
            break;
        }
    }
    results
}

#[tauri::command]
pub async fn web_search_live(query: String) -> Result<Vec<WebSearchSnippet>, String> {
    let q = query.trim();
    if q.is_empty() {
        return Ok(Vec::new());
    }
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36")
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    let mut results: Vec<WebSearchSnippet> = Vec::new();

    // 1. Live Web Search via DuckDuckGo HTML (real-time web pages, scores, news, docs)
    if let Ok(resp) = client
        .get("https://html.duckduckgo.com/html/")
        .query(&[("q", q)])
        .header("Accept", "text/html,application/xhtml+xml")
        .send()
        .await
    {
        if resp.status().is_success() {
            if let Ok(html) = resp.text().await {
                for item in parse_duckduckgo_html(&html) {
                    if !results.iter().any(|r| r.url == item.url) {
                        results.push(item);
                    }
                }
            }
        }
    }

    // 2. Live Web/News Search via Bing RSS feed (free, no API key required)
    if results.len() < 4 {
        if let Ok(resp) = client
            .get("https://www.bing.com/search")
            .query(&[("q", q), ("format", "rss")])
            .header("Accept", "application/rss+xml, application/xml, text/xml")
            .send()
            .await
        {
            if resp.status().is_success() {
                if let Ok(xml) = resp.text().await {
                    for item in parse_bing_rss_xml(&xml) {
                        if !results.iter().any(|r| r.url == item.url) {
                            results.push(item);
                        }
                    }
                }
            }
        }
    }

    // 3. Open-Source SearXNG public JSON fallback
    if results.len() < 3 {
        for searx_url in ["https://searx.be/search", "https://search.inetol.net/search"] {
            if let Ok(resp) = client
                .get(searx_url)
                .query(&[("q", q), ("format", "json")])
                .header("Accept", "application/json")
                .send()
                .await
            {
                if resp.status().is_success() {
                    if let Ok(json) = resp.json::<serde_json::Value>().await {
                        if let Some(arr) = json["results"].as_array() {
                            for item in arr.iter().take(6) {
                                let title = item["title"].as_str().unwrap_or("").trim().to_string();
                                let url = item["url"].as_str().unwrap_or("").trim().to_string();
                                let snippet = item["content"].as_str().unwrap_or("").trim().to_string();
                                if !title.is_empty() && !url.is_empty() && !results.iter().any(|r| r.url == url) {
                                    results.push(WebSearchSnippet { title, url, snippet });
                                }
                            }
                            if !results.is_empty() {
                                break;
                            }
                        }
                    }
                }
            }
        }
    }

    // 4. DuckDuckGo Instant Answer + Wikipedia supplementary fallback
    if results.len() < 2 {
        if let Ok(resp) = client
            .get("https://api.duckduckgo.com/")
            .query(&[("q", q), ("format", "json"), ("no_html", "1"), ("skip_disambig", "1")])
            .send()
            .await
        {
            if let Ok(json) = resp.json::<serde_json::Value>().await {
                if let Some(abs) = json["AbstractText"].as_str().filter(|s| !s.is_empty()) {
                    results.push(WebSearchSnippet {
                        title: json["Heading"].as_str().unwrap_or(q).to_string(),
                        url: json["AbstractURL"].as_str().unwrap_or("").to_string(),
                        snippet: abs.to_string(),
                    });
                }
                if let Some(topics) = json["RelatedTopics"].as_array() {
                    for t in topics.iter().take(4) {
                        if let (Some(txt), Some(u)) = (t["Text"].as_str(), t["FirstURL"].as_str()) {
                            results.push(WebSearchSnippet {
                                title: txt.split(" - ").next().unwrap_or("Result").to_string(),
                                url: u.to_string(),
                                snippet: txt.to_string(),
                            });
                        }
                    }
                }
            }
        }
    }

    if results.len() < 2 {
        if let Ok(resp) = client
            .get("https://en.wikipedia.org/w/api.php")
            .query(&[
                ("action", "query"),
                ("list", "search"),
                ("srsearch", q),
                ("srlimit", "3"),
                ("format", "json"),
            ])
            .send()
            .await
        {
            if let Ok(json) = resp.json::<serde_json::Value>().await {
                if let Some(arr) = json["query"]["search"].as_array() {
                    for item in arr {
                        let title = item["title"].as_str().unwrap_or("").to_string();
                        let raw_snip = item["snippet"].as_str().unwrap_or("");
                        let clean_snip = strip_tags_and_entities(raw_snip);
                        if !title.is_empty() {
                            results.push(WebSearchSnippet {
                                title: title.clone(),
                                url: format!("https://en.wikipedia.org/wiki/{}", title.replace(' ', "_")),
                                snippet: clean_snip,
                            });
                        }
                    }
                }
            }
        }
    }

    Ok(results)
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct McpDiscoveredTool {
    pub name: String,
    pub description: String,
    pub input_schema: serde_json::Value,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct McpStdioProbeResult {
    pub ok: bool,
    pub server_name: String,
    pub server_version: String,
    pub tools: Vec<McpDiscoveredTool>,
    pub error: Option<String>,
}

fn resolve_mcp_binary(cmd: &str) -> String {
    let trimmed = cmd.trim();
    if cfg!(target_os = "windows") {
        let lower = trimmed.to_ascii_lowercase();
        if matches!(lower.as_str(), "npx" | "npm" | "pnpm" | "uvx" | "yarn") {
            return format!("{trimmed}.cmd");
        }
    }
    trimmed.to_string()
}

async fn run_mcp_stdio_rpc(
    command: String,
    args: Vec<String>,
    env: std::collections::HashMap<String, String>,
    requests: Vec<serde_json::Value>,
    target_id: i64,
    timeout_secs: u64,
) -> Result<(Option<serde_json::Value>, Option<serde_json::Value>), String> {
    use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
    use tokio::process::Command;

    let bin = resolve_mcp_binary(&command);
    if bin.is_empty() {
        return Err("MCP command cannot be empty".into());
    }

    let mut child_cmd = Command::new(&bin);
    child_cmd
        .args(&args)
        .envs(env)
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped());

    #[cfg(target_os = "windows")]
    child_cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW

    let mut child = child_cmd
        .spawn()
        .map_err(|e| format!("Failed to spawn MCP server `{bin}`: {e}"))?;

    let mut stdin = child
        .stdin
        .take()
        .ok_or_else(|| "Failed to open MCP stdin".to_string())?;
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "Failed to open MCP stdout".to_string())?;

    for req in requests {
        let line = format!("{}\n", req.to_string());
        stdin
            .write_all(line.as_bytes())
            .await
            .map_err(|e| format!("Failed writing to MCP stdin: {e}"))?;
    }
    let _ = stdin.flush().await;

    let mut reader = BufReader::new(stdout).lines();
    let mut init_resp: Option<serde_json::Value> = None;
    let mut target_resp: Option<serde_json::Value> = None;

    let read_res = tokio::time::timeout(std::time::Duration::from_secs(timeout_secs), async {
        while let Ok(Some(line)) = reader.next_line().await {
            let trimmed = line.trim();
            if !trimmed.starts_with('{') {
                continue;
            }
            if let Ok(json) = serde_json::from_str::<serde_json::Value>(trimmed) {
                if json.get("id").and_then(|v| v.as_i64()) == Some(1) {
                    init_resp = Some(json);
                } else if json.get("id").and_then(|v| v.as_i64()) == Some(target_id) {
                    target_resp = Some(json);
                    break;
                }
            }
        }
    })
    .await;

    let _ = child.kill().await;

    if read_res.is_err() && target_resp.is_none() {
        return Err(format!(
            "Timed out after {timeout_secs}s waiting for MCP JSON-RPC response from `{bin}`"
        ));
    }

    Ok((init_resp, target_resp))
}

#[tauri::command]
pub async fn probe_mcp_stdio(
    command: String,
    args: Vec<String>,
    env: std::collections::HashMap<String, String>,
) -> Result<McpStdioProbeResult, String> {
    let requests = vec![
        serde_json::json!({
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": {
                "protocolVersion": "2024-11-05",
                "capabilities": {},
                "clientInfo": { "name": "Cauldron", "version": "0.1.0" }
            }
        }),
        serde_json::json!({
            "jsonrpc": "2.0",
            "method": "notifications/initialized"
        }),
        serde_json::json!({
            "jsonrpc": "2.0",
            "id": 2,
            "method": "tools/list",
            "params": {}
        }),
    ];

    match run_mcp_stdio_rpc(command, args, env, requests, 2, 12).await {
        Ok((init_resp, tools_resp)) => {
            let server_name = init_resp
                .as_ref()
                .and_then(|r| r["result"]["serverInfo"]["name"].as_str())
                .unwrap_or("MCP Server")
                .to_string();
            let server_version = init_resp
                .as_ref()
                .and_then(|r| r["result"]["serverInfo"]["version"].as_str())
                .unwrap_or("1.0")
                .to_string();

            let mut tools = Vec::new();
            if let Some(arr) = tools_resp
                .as_ref()
                .and_then(|r| r["result"]["tools"].as_array())
            {
                for t in arr {
                    if let Some(name) = t["name"].as_str() {
                        tools.push(McpDiscoveredTool {
                            name: name.to_string(),
                            description: t["description"].as_str().unwrap_or("").to_string(),
                            input_schema: t["inputSchema"].clone(),
                        });
                    }
                }
            }

            let rpc_err = tools_resp
                .as_ref()
                .and_then(|r| r["error"]["message"].as_str())
                .map(|s| s.to_string());

            Ok(McpStdioProbeResult {
                ok: rpc_err.is_none() && (init_resp.is_some() || tools_resp.is_some()),
                server_name,
                server_version,
                tools,
                error: rpc_err,
            })
        }
        Err(err) => Ok(McpStdioProbeResult {
            ok: false,
            server_name: "Unknown".into(),
            server_version: "".into(),
            tools: Vec::new(),
            error: Some(err),
        }),
    }
}

#[tauri::command]
pub async fn call_mcp_stdio_tool(
    command: String,
    args: Vec<String>,
    env: std::collections::HashMap<String, String>,
    tool_name: String,
    arguments: serde_json::Value,
) -> Result<String, String> {
    let requests = vec![
        serde_json::json!({
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": {
                "protocolVersion": "2024-11-05",
                "capabilities": {},
                "clientInfo": { "name": "Cauldron", "version": "0.1.0" }
            }
        }),
        serde_json::json!({
            "jsonrpc": "2.0",
            "method": "notifications/initialized"
        }),
        serde_json::json!({
            "jsonrpc": "2.0",
            "id": 2,
            "method": "tools/call",
            "params": {
                "name": tool_name,
                "arguments": arguments
            }
        }),
    ];

    let (_, resp) = run_mcp_stdio_rpc(command, args, env, requests, 2, 18).await?;
    let Some(json) = resp else {
        return Err("MCP server closed without returning a tool result".into());
    };
    if let Some(err) = json.get("error") {
        return Err(format!("MCP tool error: {err}"));
    }
    Ok(serde_json::to_string_pretty(&json["result"]).unwrap_or_else(|_| json["result"].to_string()))
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct AgentSandboxResult {
    pub success: bool,
    pub exit_code: i32,
    pub stdout: String,
    pub stderr: String,
    pub sandbox_dir: String,
}

#[tauri::command]
pub async fn run_agent_sandbox(
    runtime: String,
    code: String,
    workspace_folder: Option<String>,
) -> Result<AgentSandboxResult, String> {
    use tokio::process::Command;

    let rt = runtime.trim().to_ascii_lowercase();
    let sandbox_dir = match workspace_folder.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(ws) => std::path::PathBuf::from(ws).join(".cauldron_sandbox"),
        None => std::env::temp_dir().join("cauldron_agent_sandbox"),
    };
    std::fs::create_dir_all(&sandbox_dir)
        .map_err(|e| format!("Failed to create sandbox dir: {e}"))?;

    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);

    let (bin, ext, extra_args): (&str, &str, Vec<&str>) = match rt.as_str() {
        "python" | "py" => ("python", "py", vec![]),
        "node" | "js" | "mjs" => ("node", "mjs", vec![]),
        "powershell" | "ps1" => ("powershell", "ps1", vec!["-NoProfile", "-ExecutionPolicy", "Bypass", "-File"]),
        _ => return Err(format!("Unsupported sandbox runtime '{runtime}'. Use python, node, or powershell.")),
    };

    let script_path = sandbox_dir.join(format!("agent_{stamp}.{ext}"));
    std::fs::write(&script_path, code.as_bytes())
        .map_err(|e| format!("Failed to write sandbox script: {e}"))?;

    let mut cmd = Command::new(bin);
    for a in extra_args {
        cmd.arg(a);
    }
    cmd.arg(&script_path).current_dir(&sandbox_dir);

    #[cfg(target_os = "windows")]
    cmd.creation_flags(0x08000000);

    let output = tokio::time::timeout(std::time::Duration::from_secs(25), cmd.output())
        .await
        .map_err(|_| "Sandbox execution timed out after 25s".to_string())?
        .map_err(|e| format!("Failed to execute sandbox runtime '{bin}': {e}"))?;

    let exit_code = output.status.code().unwrap_or(-1);
    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();

    Ok(AgentSandboxResult {
        success: output.status.success(),
        exit_code,
        stdout: stdout.chars().take(6000).collect(),
        stderr: stderr.chars().take(3000).collect(),
        sandbox_dir: sandbox_dir.to_string_lossy().to_string(),
    })
}

#[tauri::command]
pub async fn check_openclaw_status() -> crate::services::openclaw::OpenClawStatus {
    crate::services::openclaw::check_openclaw_status().await
}

#[tauri::command]
pub async fn install_openclaw_cli() -> Result<crate::services::openclaw::OpenClawCliResult, String> {
    crate::services::openclaw::install_openclaw_cli().await
}

#[tauri::command]
pub async fn onboard_openclaw_openrouter(
    api_key: Option<String>,
    model: Option<String>,
) -> Result<crate::services::openclaw::OpenClawCliResult, String> {
    crate::services::openclaw::onboard_openclaw_openrouter(api_key, model).await
}

#[tauri::command]
pub async fn control_openclaw_gateway(
    action: String,
) -> Result<crate::services::openclaw::OpenClawCliResult, String> {
    crate::services::openclaw::control_openclaw_gateway(&action).await
}

#[tauri::command]
pub async fn run_openclaw_cli(
    args: String,
    working_dir: Option<String>,
) -> Result<crate::services::openclaw::OpenClawCliResult, String> {
    crate::services::openclaw::run_openclaw_cli(&args, working_dir).await
}

#[tauri::command]
pub async fn run_openclaw_agent(
    message: String,
    profile: Option<String>,
    working_dir: Option<String>,
) -> Result<crate::services::openclaw::OpenClawCliResult, String> {
    crate::services::openclaw::run_openclaw_agent(&message, profile, working_dir).await
}
