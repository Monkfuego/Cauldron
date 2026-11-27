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
use tauri::State;

#[tauri::command]
pub fn set_ai_api_key(provider: String, api_key: String) -> Result<(), String> {
    store_api_key(&provider, &api_key)
}

#[tauri::command]
pub fn check_ai_api_key(provider: String) -> bool {
    has_api_key(&provider)
}

#[tauri::command]
pub async fn run_ai_completion(req: AiCompletionRequest) -> Result<AiCompletionResponse, String> {
    execute_completion(req).await
}

#[tauri::command]
pub async fn test_ai_connection(
    provider: String,
    model: String,
    base_url: String,
) -> Result<String, String> {
    let res = execute_completion(AiCompletionRequest {
        provider,
        model,
        base_url,
        system_prompt: "You are a connectivity test. Reply with 'OK'.".to_string(),
        user_prompt: "Respond with OK".to_string(),
        temperature: Some(0.0),
        json_mode: false,
    })
    .await?;
    Ok(format!("Connected ({} tokens used): {}", res.tokens_used, res.content))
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
pub fn create_project_workspace_cmd(
    state: State<'_, DbState>,
    project_id: String,
    workspace_root: String,
    project_folder_name: String,
    folders: Vec<String>,
    files: Vec<StarterFileInput>,
    overwrite_existing: bool,
) -> Result<WorkspaceCreationResult, String> {
    let result = create_project_workspace(
        &workspace_root,
        &project_folder_name,
        &folders,
        &files,
        overwrite_existing,
    )?;

    let conn = state.conn.lock().map_err(|e| e.to_string())?;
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
pub fn open_project_folder(app: tauri::AppHandle, folder_path: String) -> Result<(), String> {
    if !std::path::Path::new(&folder_path).exists() {
        return Err("Folder does not exist on disk".to_string());
    }
    tauri_plugin_opener::OpenerExt::opener(&app)
        .open_path(&folder_path, None::<&str>)
        .map_err(|e| format!("Failed to open folder: {e}"))
}

#[derive(Debug, Serialize)]
pub struct CliToolStatus {
    pub installed: bool,
    pub version: String,
}

#[tauri::command]
pub fn check_cloud_cli_status() -> std::collections::HashMap<String, CliToolStatus> {
    let tools = [
        ("gcloud", "--version"),
        ("oci", "--version"),
        ("git", "--version"),
        ("docker", "--version"),
    ];
    let mut map = std::collections::HashMap::new();
    for (bin, arg) in tools {
        let status = match std::process::Command::new(bin).arg(arg).output() {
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
        map.insert(bin.to_string(), status);
    }
    map
}
