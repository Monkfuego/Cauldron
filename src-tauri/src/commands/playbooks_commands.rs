use crate::database::models::{Playbook, PlaybookPhase, PlaybookTask};
use crate::database::DbState;
use rusqlite::{params, Connection};
use serde::Deserialize;
use tauri::State;

pub fn list_playbooks_internal(conn: &Connection) -> Result<Vec<Playbook>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT p.id, p.category_id, sc.name, p.name, p.description,
                    p.folder_template_json, p.required_client_info_json, p.required_documents_json,
                    p.quality_standards_json, p.deliverables_json, p.completion_criteria_json,
                    p.is_system, p.created_at, p.updated_at
             FROM playbooks p
             LEFT JOIN service_categories sc ON sc.id = p.category_id
             ORDER BY p.is_system DESC, p.name ASC",
        )
        .map_err(|e| e.to_string())?;

    let mut playbooks: Vec<Playbook> = stmt
        .query_map([], |r| {
            let parse_vec = |s: String| -> Vec<String> {
                serde_json::from_str(&s).unwrap_or_default()
            };
            Ok(Playbook {
                id: r.get(0)?,
                category_id: r.get(1)?,
                category_name: r.get(2)?,
                name: r.get(3)?,
                description: r.get(4)?,
                folder_template: parse_vec(r.get::<_, String>(5)?),
                required_client_info: parse_vec(r.get::<_, String>(6)?),
                required_documents: parse_vec(r.get::<_, String>(7)?),
                quality_standards: parse_vec(r.get::<_, String>(8)?),
                deliverables: parse_vec(r.get::<_, String>(9)?),
                completion_criteria: parse_vec(r.get::<_, String>(10)?),
                phases: Vec::new(),
                tasks: Vec::new(),
                is_system: r.get::<_, i64>(11)? != 0,
                created_at: r.get(12)?,
                updated_at: r.get(13)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    for pb in &mut playbooks {
        let mut ph_stmt = conn
            .prepare("SELECT id, playbook_id, name, description, sort_order FROM playbook_phases WHERE playbook_id = ?1 ORDER BY sort_order ASC")
            .map_err(|e| e.to_string())?;
        pb.phases = ph_stmt
            .query_map([&pb.id], |r| {
                Ok(PlaybookPhase {
                    id: r.get(0)?,
                    playbook_id: r.get(1)?,
                    name: r.get(2)?,
                    description: r.get(3)?,
                    sort_order: r.get(4)?,
                })
            })
            .map_err(|e| e.to_string())?
            .filter_map(|r| r.ok())
            .collect();

        let mut t_stmt = conn
            .prepare("SELECT id, playbook_id, phase_id, title, description, priority, estimated_hours, depends_on_title, sort_order FROM playbook_tasks WHERE playbook_id = ?1 ORDER BY sort_order ASC")
            .map_err(|e| e.to_string())?;
        pb.tasks = t_stmt
            .query_map([&pb.id], |r| {
                Ok(PlaybookTask {
                    id: r.get(0)?,
                    playbook_id: r.get(1)?,
                    phase_id: r.get(2)?,
                    title: r.get(3)?,
                    description: r.get(4)?,
                    priority: r.get(5)?,
                    estimated_hours: r.get(6)?,
                    depends_on_title: r.get(7)?,
                    sort_order: r.get(8)?,
                })
            })
            .map_err(|e| e.to_string())?
            .filter_map(|r| r.ok())
            .collect();
    }

    Ok(playbooks)
}

#[tauri::command]
pub fn list_playbooks(state: State<'_, DbState>) -> Result<Vec<Playbook>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    list_playbooks_internal(&conn)
}

#[derive(Debug, Deserialize)]
pub struct PlaybookPhaseInput {
    pub name: String,
    pub description: String,
    pub sort_order: i64,
}

#[derive(Debug, Deserialize)]
pub struct PlaybookTaskInput {
    pub phase_name: String,
    pub title: String,
    pub description: String,
    pub priority: String,
    pub estimated_hours: f64,
    pub sort_order: i64,
}

#[derive(Debug, Deserialize)]
pub struct SavePlaybookInput {
    pub id: Option<String>,
    pub category_id: Option<String>,
    pub name: String,
    pub description: String,
    pub folder_template: Vec<String>,
    pub required_client_info: Vec<String>,
    pub required_documents: Vec<String>,
    pub quality_standards: Vec<String>,
    pub deliverables: Vec<String>,
    pub completion_criteria: Vec<String>,
    pub phases: Vec<PlaybookPhaseInput>,
    pub tasks: Vec<PlaybookTaskInput>,
}

#[tauri::command]
pub fn save_playbook(
    state: State<'_, DbState>,
    input: SavePlaybookInput,
) -> Result<Playbook, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let pb_id = input
        .id
        .unwrap_or_else(|| format!("pb-{}", uuid::Uuid::new_v4()));

    conn.execute(
        "INSERT INTO playbooks (
            id, category_id, name, description,
            folder_template_json, required_client_info_json, required_documents_json,
            quality_standards_json, deliverables_json, completion_criteria_json, is_system
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 0)
        ON CONFLICT(id) DO UPDATE SET
            category_id=excluded.category_id, name=excluded.name, description=excluded.description,
            folder_template_json=excluded.folder_template_json,
            required_client_info_json=excluded.required_client_info_json,
            required_documents_json=excluded.required_documents_json,
            quality_standards_json=excluded.quality_standards_json,
            deliverables_json=excluded.deliverables_json,
            completion_criteria_json=excluded.completion_criteria_json,
            updated_at=datetime('now')",
        params![
            pb_id,
            input.category_id,
            input.name,
            input.description,
            serde_json::to_string(&input.folder_template).unwrap_or_else(|_| "[]".into()),
            serde_json::to_string(&input.required_client_info).unwrap_or_else(|_| "[]".into()),
            serde_json::to_string(&input.required_documents).unwrap_or_else(|_| "[]".into()),
            serde_json::to_string(&input.quality_standards).unwrap_or_else(|_| "[]".into()),
            serde_json::to_string(&input.deliverables).unwrap_or_else(|_| "[]".into()),
            serde_json::to_string(&input.completion_criteria).unwrap_or_else(|_| "[]".into()),
        ],
    )
    .map_err(|e| format!("Failed to save playbook: {e}"))?;

    conn.execute("DELETE FROM playbook_phases WHERE playbook_id = ?1", [&pb_id])
        .map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM playbook_tasks WHERE playbook_id = ?1", [&pb_id])
        .map_err(|e| e.to_string())?;

    let mut phase_map = std::collections::HashMap::new();
    for ph in input.phases {
        let ph_id = format!("ph-{}", uuid::Uuid::new_v4());
        conn.execute(
            "INSERT INTO playbook_phases (id, playbook_id, name, description, sort_order) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![ph_id, pb_id, ph.name, ph.description, ph.sort_order],
        )
        .map_err(|e| e.to_string())?;
        phase_map.insert(ph.name, ph_id);
    }

    for t in input.tasks {
        let tid = format!("pt-{}", uuid::Uuid::new_v4());
        let ph_id = phase_map.get(&t.phase_name).cloned();
        conn.execute(
            "INSERT INTO playbook_tasks (id, playbook_id, phase_id, title, description, priority, estimated_hours, sort_order)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![tid, pb_id, ph_id, t.title, t.description, t.priority, t.estimated_hours, t.sort_order],
        )
        .map_err(|e| e.to_string())?;
    }

    let list = list_playbooks_internal(&conn)?;
    list.into_iter()
        .find(|p| p.id == pb_id)
        .ok_or_else(|| "Saved playbook not found".to_string())
}

#[tauri::command]
pub fn duplicate_playbook(state: State<'_, DbState>, playbook_id: String) -> Result<Playbook, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let list = list_playbooks_internal(&conn)?;
    let orig = list
        .into_iter()
        .find(|p| p.id == playbook_id)
        .ok_or_else(|| "Playbook not found".to_string())?;

    let phases = orig
        .phases
        .iter()
        .map(|ph| PlaybookPhaseInput {
            name: ph.name.clone(),
            description: ph.description.clone(),
            sort_order: ph.sort_order,
        })
        .collect();

    let tasks = orig
        .tasks
        .iter()
        .map(|t| {
            let phase_name = orig
                .phases
                .iter()
                .find(|ph| Some(&ph.id) == t.phase_id.as_ref())
                .map(|ph| ph.name.clone())
                .unwrap_or_else(|| "General".to_string());
            PlaybookTaskInput {
                phase_name,
                title: t.title.clone(),
                description: t.description.clone(),
                priority: t.priority.clone(),
                estimated_hours: t.estimated_hours,
                sort_order: t.sort_order,
            }
        })
        .collect();

    drop(conn);
    save_playbook(
        state,
        SavePlaybookInput {
            id: None,
            category_id: orig.category_id,
            name: format!("{} (Copy)", orig.name),
            description: orig.description,
            folder_template: orig.folder_template,
            required_client_info: orig.required_client_info,
            required_documents: orig.required_documents,
            quality_standards: orig.quality_standards,
            deliverables: orig.deliverables,
            completion_criteria: orig.completion_criteria,
            phases,
            tasks,
        },
    )
}

#[tauri::command]
pub fn delete_playbook(state: State<'_, DbState>, playbook_id: String) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM playbooks WHERE id = ?1", [&playbook_id])
        .map_err(|e| format!("Failed to delete playbook: {e}"))?;
    Ok(())
}
