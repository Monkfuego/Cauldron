use crate::database::DbState;
use crate::filesystem::{
    create_project_workspace, ensure_within_workspace, list_project_directory, preview_workspace,
    validate_relative_path, FileTreeNode, StarterFileInput, WorkspaceCreationResult,
};
use crate::services::ai_service::{
    execute_completion, has_api_key, store_api_key, AiCompletionRequest, AiCompletionResponse,
};
use rusqlite::types::Value as SqlValue;
use serde_json::{Map, Value as JsonValue};
use std::path::Path;
use tauri::State;

fn json_to_sql(v: JsonValue) -> SqlValue {
    match v {
        JsonValue::Null => SqlValue::Null,
        JsonValue::Bool(b) => SqlValue::Integer(if b { 1 } else { 0 }),
        JsonValue::Number(n) => {
            if let Some(i) = n.as_i64() {
                SqlValue::Integer(i)
            } else if let Some(f) = n.as_f64() {
                SqlValue::Real(f)
            } else {
                SqlValue::Null
            }
        }
        JsonValue::String(s) => SqlValue::Text(s),
        other => SqlValue::Text(other.to_string()),
    }
}

fn sql_ref_to_json(val: rusqlite::types::ValueRef<'_>) -> JsonValue {
    match val {
        rusqlite::types::ValueRef::Null => JsonValue::Null,
        rusqlite::types::ValueRef::Integer(i) => JsonValue::Number(i.into()),
        rusqlite::types::ValueRef::Real(f) => serde_json::Number::from_f64(f)
            .map(JsonValue::Number)
            .unwrap_or(JsonValue::Null),
        rusqlite::types::ValueRef::Text(bytes) => {
            JsonValue::String(String::from_utf8_lossy(bytes).to_string())
        }
        rusqlite::types::ValueRef::Blob(bytes) => {
            JsonValue::String(format!("<blob {} bytes>", bytes.len()))
        }
    }
}

#[tauri::command]
pub fn db_query(
    state: State<'_, DbState>,
    sql: String,
    params: Vec<JsonValue>,
) -> Result<Vec<JsonValue>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare(&sql).map_err(|e| format!("SQL prepare error: {e}"))?;
    let col_names: Vec<String> = stmt.column_names().iter().map(|s| s.to_string()).collect();
    let sql_params: Vec<SqlValue> = params.into_iter().map(json_to_sql).collect();
    let param_refs: Vec<&dyn rusqlite::ToSql> =
        sql_params.iter().map(|v| v as &dyn rusqlite::ToSql).collect();

    let rows = stmt
        .query_map(param_refs.as_slice(), |row| {
            let mut obj = Map::new();
            for (idx, col) in col_names.iter().enumerate() {
                let val = row.get_ref(idx)?;
                obj.insert(col.clone(), sql_ref_to_json(val));
            }
            Ok(JsonValue::Object(obj))
        })
        .map_err(|e| format!("SQL query error: {e}"))?;

    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

#[tauri::command]
pub fn db_execute(
    state: State<'_, DbState>,
    sql: String,
    params: Vec<JsonValue>,
) -> Result<usize, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let sql_params: Vec<SqlValue> = params.into_iter().map(json_to_sql).collect();
    let param_refs: Vec<&dyn rusqlite::ToSql> =
        sql_params.iter().map(|v| v as &dyn rusqlite::ToSql).collect();
    conn.execute(&sql, param_refs.as_slice())
        .map_err(|e| format!("SQL execute error: {e}"))
}

#[tauri::command]
pub fn db_backup(state: State<'_, DbState>, target_path: String) -> Result<String, String> {
    let _conn = state.conn.lock().map_err(|e| e.to_string())?;
    std::fs::copy(&state.db_path, &target_path)
        .map_err(|e| format!("Failed to copy database backup: {e}"))?;
    Ok(target_path)
}

#[tauri::command]
pub fn db_get_info(state: State<'_, DbState>) -> Result<String, String> {
    Ok(state.db_path.to_string_lossy().to_string())
}

#[tauri::command]
pub fn fs_preview_workspace(
    workspace_root: String,
    project_folder_name: String,
    folders: Vec<String>,
    files: Vec<StarterFileInput>,
) -> Result<(String, Vec<FileTreeNode>), String> {
    preview_workspace(&workspace_root, &project_folder_name, &folders, &files)
}

#[tauri::command]
pub fn fs_create_workspace(
    workspace_root: String,
    project_folder_name: String,
    folders: Vec<String>,
    files: Vec<StarterFileInput>,
    overwrite_existing: bool,
) -> Result<WorkspaceCreationResult, String> {
    create_project_workspace(
        &workspace_root,
        &project_folder_name,
        &folders,
        &files,
        overwrite_existing,
    )
}

#[tauri::command]
pub fn fs_list_directory(project_folder: String) -> Result<Vec<FileTreeNode>, String> {
    list_project_directory(&project_folder)
}

#[tauri::command]
pub fn fs_write_project_file(
    workspace_root: String,
    project_folder: String,
    relative_path: String,
    content: String,
    overwrite: bool,
) -> Result<String, String> {
    let root = Path::new(&workspace_root);
    let proj = ensure_within_workspace(root, Path::new(&project_folder))?;
    let rel = validate_relative_path(&relative_path)?;
    let target = ensure_within_workspace(&proj, &proj.join(&rel))?;
    if target.exists() && !overwrite {
        return Err(format!(
            "File '{}' already exists and overwrite is disabled",
            rel.display()
        ));
    }
    if let Some(parent) = target.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    std::fs::write(&target, content).map_err(|e| e.to_string())?;
    Ok(target.to_string_lossy().to_string())
}

#[tauri::command]
pub fn ai_set_api_key(provider: String, api_key: String) -> Result<(), String> {
    store_api_key(&provider, &api_key)
}

#[tauri::command]
pub fn ai_has_api_key(provider: String) -> bool {
    has_api_key(&provider)
}

#[tauri::command]
pub async fn ai_complete(req: AiCompletionRequest) -> Result<AiCompletionResponse, String> {
    execute_completion(req).await
}
