use crate::database::log_activity;
use crate::database::models::{FormRecord, FormSubmission, QaChecklist, QaItem};
use crate::database::DbState;
use rusqlite::params;
use serde::Deserialize;
use tauri::State;

#[tauri::command]
pub fn list_forms(
    state: State<'_, DbState>,
    project_id: Option<String>,
) -> Result<Vec<FormRecord>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let sql = if project_id.is_some() {
        "SELECT f.id, f.project_id, f.title, f.description, f.status, f.schema_json,
                (SELECT COUNT(1) FROM form_submissions s WHERE s.form_id = f.id) as sub_count,
                f.created_at, f.updated_at
         FROM forms f WHERE f.project_id = ?1 ORDER BY f.updated_at DESC"
    } else {
        "SELECT f.id, f.project_id, f.title, f.description, f.status, f.schema_json,
                (SELECT COUNT(1) FROM form_submissions s WHERE s.form_id = f.id) as sub_count,
                f.created_at, f.updated_at
         FROM forms f ORDER BY f.updated_at DESC"
    };

    let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
    let map_row = |r: &rusqlite::Row| {
        Ok(FormRecord {
            id: r.get(0)?,
            project_id: r.get(1)?,
            title: r.get(2)?,
            description: r.get(3)?,
            status: r.get(4)?,
            schema_json: r.get(5)?,
            submission_count: r.get(6)?,
            created_at: r.get(7)?,
            updated_at: r.get(8)?,
        })
    };

    let items = if let Some(pid) = project_id {
        stmt.query_map([pid], map_row)
            .map_err(|e| e.to_string())?
            .filter_map(|r| r.ok())
            .collect()
    } else {
        stmt.query_map([], map_row)
            .map_err(|e| e.to_string())?
            .filter_map(|r| r.ok())
            .collect()
    };
    Ok(items)
}

#[tauri::command]
pub fn save_form(
    state: State<'_, DbState>,
    id: Option<String>,
    project_id: Option<String>,
    title: String,
    description: String,
    status: String,
    schema_json: String,
) -> Result<FormRecord, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let form_id = id.unwrap_or_else(|| uuid::Uuid::new_v4().to_string());

    conn.execute(
        "INSERT INTO forms (id, project_id, title, description, status, schema_json)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT(id) DO UPDATE SET
            project_id=excluded.project_id, title=excluded.title, description=excluded.description,
            status=excluded.status, schema_json=excluded.schema_json, updated_at=datetime('now')",
        params![form_id, project_id, title, description, status, schema_json],
    )
    .map_err(|e| format!("Failed to save form: {e}"))?;

    if let Some(pid) = &project_id {
        let _ = log_activity(
            &conn,
            Some(pid),
            None,
            "form",
            &form_id,
            "saved",
            &format!("Saved intake form '{}'", title),
        );
    }

    Ok(FormRecord {
        id: form_id,
        project_id,
        title,
        description,
        status,
        schema_json,
        submission_count: 0,
        created_at: chrono::Utc::now().to_rfc3339(),
        updated_at: chrono::Utc::now().to_rfc3339(),
    })
}

#[tauri::command]
pub fn duplicate_form(state: State<'_, DbState>, form_id: String) -> Result<FormRecord, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let (project_id, title, description, schema_json): (Option<String>, String, String, String) = conn
        .query_row(
            "SELECT project_id, title, description, schema_json FROM forms WHERE id = ?1",
            [&form_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .map_err(|e| format!("Form not found: {e}"))?;

    drop(conn);
    save_form(
        state,
        None,
        project_id,
        format!("{title} (Copy)"),
        description,
        "Draft".to_string(),
        schema_json,
    )
}

#[tauri::command]
pub fn submit_form_response(
    state: State<'_, DbState>,
    form_id: String,
    project_id: Option<String>,
    submitted_by: String,
    responses_json: String,
    unanswered_keys_json: String,
) -> Result<FormSubmission, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let id = uuid::Uuid::new_v4().to_string();

    conn.execute(
        "INSERT INTO form_submissions (id, form_id, project_id, submitted_by, responses_json, unanswered_keys_json)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![id, form_id, project_id, submitted_by, responses_json, unanswered_keys_json],
    )
    .map_err(|e| format!("Failed to save form submission: {e}"))?;

    let _ = conn.execute("UPDATE forms SET status = 'Completed', updated_at = datetime('now') WHERE id = ?1", [&form_id]);

    if let Some(pid) = &project_id {
        let _ = log_activity(
            &conn,
            Some(pid),
            None,
            "form_submission",
            &id,
            "submitted",
            &format!("Recorded client form submission from {}", submitted_by),
        );
    }

    Ok(FormSubmission {
        id,
        form_id,
        project_id,
        submitted_by,
        responses_json,
        unanswered_keys_json,
        submitted_at: chrono::Utc::now().to_rfc3339(),
    })
}

#[tauri::command]
pub fn list_form_submissions(
    state: State<'_, DbState>,
    form_id: String,
) -> Result<Vec<FormSubmission>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, form_id, project_id, submitted_by, responses_json, unanswered_keys_json, submitted_at FROM form_submissions WHERE form_id = ?1 ORDER BY submitted_at DESC")
        .map_err(|e| e.to_string())?;
    let items = stmt
        .query_map([form_id], |r| {
            Ok(FormSubmission {
                id: r.get(0)?,
                form_id: r.get(1)?,
                project_id: r.get(2)?,
                submitted_by: r.get(3)?,
                responses_json: r.get(4)?,
                unanswered_keys_json: r.get(5)?,
                submitted_at: r.get(6)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    Ok(items)
}

#[tauri::command]
pub fn list_qa_checklists(
    state: State<'_, DbState>,
    project_id: String,
) -> Result<Vec<QaChecklist>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, project_id, title, checklist_type, created_at FROM qa_checklists WHERE project_id = ?1 ORDER BY created_at ASC")
        .map_err(|e| e.to_string())?;

    let mut lists: Vec<QaChecklist> = stmt
        .query_map([project_id], |r| {
            Ok(QaChecklist {
                id: r.get(0)?,
                project_id: r.get(1)?,
                title: r.get(2)?,
                checklist_type: r.get(3)?,
                items: Vec::new(),
                created_at: r.get(4)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    for cl in &mut lists {
        let mut item_stmt = conn
            .prepare("SELECT id, checklist_id, title, description, expected_result, actual_result, status, sort_order FROM qa_items WHERE checklist_id = ?1 ORDER BY sort_order ASC")
            .map_err(|e| e.to_string())?;
        cl.items = item_stmt
            .query_map([&cl.id], |r| {
                Ok(QaItem {
                    id: r.get(0)?,
                    checklist_id: r.get(1)?,
                    title: r.get(2)?,
                    description: r.get(3)?,
                    expected_result: r.get(4)?,
                    actual_result: r.get(5)?,
                    status: r.get(6)?,
                    sort_order: r.get(7)?,
                })
            })
            .map_err(|e| e.to_string())?
            .filter_map(|r| r.ok())
            .collect();
    }

    Ok(lists)
}

#[derive(Debug, Deserialize)]
pub struct QaItemInput {
    pub title: String,
    pub description: String,
    pub expected_result: String,
}

#[tauri::command]
pub fn create_qa_checklist(
    state: State<'_, DbState>,
    project_id: String,
    title: String,
    checklist_type: String,
    items: Vec<QaItemInput>,
) -> Result<QaChecklist, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let cl_id = uuid::Uuid::new_v4().to_string();

    conn.execute(
        "INSERT INTO qa_checklists (id, project_id, title, checklist_type) VALUES (?1, ?2, ?3, ?4)",
        params![cl_id, project_id, title, checklist_type],
    )
    .map_err(|e| e.to_string())?;

    let mut created_items = Vec::new();
    for (idx, item) in items.into_iter().enumerate() {
        let item_id = uuid::Uuid::new_v4().to_string();
        conn.execute(
            "INSERT INTO qa_items (id, checklist_id, title, description, expected_result, actual_result, status, sort_order)
             VALUES (?1, ?2, ?3, ?4, ?5, '', 'Pending', ?6)",
            params![item_id, cl_id, item.title, item.description, item.expected_result, idx as i64],
        )
        .map_err(|e| e.to_string())?;
        created_items.push(QaItem {
            id: item_id,
            checklist_id: cl_id.clone(),
            title: item.title,
            description: item.description,
            expected_result: item.expected_result,
            actual_result: String::new(),
            status: "Pending".to_string(),
            sort_order: idx as i64,
        });
    }

    let _ = log_activity(
        &conn,
        Some(&project_id),
        None,
        "qa_checklist",
        &cl_id,
        "created",
        &format!("Created {} checklist '{}'", checklist_type, title),
    );

    Ok(QaChecklist {
        id: cl_id,
        project_id,
        title,
        checklist_type,
        items: created_items,
        created_at: chrono::Utc::now().to_rfc3339(),
    })
}

#[tauri::command]
pub fn update_qa_item(
    state: State<'_, DbState>,
    item_id: String,
    status: String,
    actual_result: String,
) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE qa_items SET status = ?2, actual_result = ?3 WHERE id = ?1",
        params![item_id, status, actual_result],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}
