use crate::database::log_activity;
use crate::database::models::{
    ActivityLog, DocumentRecord, Milestone, Project, ProjectDeliverable, ProjectRequirement,
    ServiceCategory, TaskItem,
};
use crate::database::DbState;
use rusqlite::{params, Connection};
use serde::Deserialize;
use tauri::State;

pub fn query_projects_internal(
    conn: &Connection,
    extra_clause: Option<&str>,
) -> Result<Vec<Project>, String> {
    let sql = format!(
        "SELECT p.id, p.client_id, c.name, p.name, p.description, p.raw_request, p.status,
                p.priority, p.start_date, p.deadline, p.estimated_budget, p.agreed_value,
                p.currency, p.folder_path, p.notes, p.blueprint_json, p.created_at, p.updated_at,
                (SELECT COUNT(1) FROM tasks t WHERE t.project_id = p.id) as total_tasks,
                (SELECT COUNT(1) FROM tasks t WHERE t.project_id = p.id AND t.status = 'Done') as completed_tasks
         FROM projects p
         LEFT JOIN clients c ON c.id = p.client_id
         {}",
        extra_clause.unwrap_or("ORDER BY p.updated_at DESC")
    );

    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            let total_tasks: i64 = row.get(18)?;
            let completed_tasks: i64 = row.get(19)?;
            let progress_percent = if total_tasks > 0 {
                ((completed_tasks as f64 / total_tasks as f64) * 100.0).round()
            } else {
                0.0
            };
            Ok(Project {
                id: row.get(0)?,
                client_id: row.get(1)?,
                client_name: row.get(2)?,
                name: row.get(3)?,
                description: row.get(4)?,
                raw_request: row.get(5)?,
                status: row.get(6)?,
                priority: row.get(7)?,
                start_date: row.get(8)?,
                deadline: row.get(9)?,
                estimated_budget: row.get(10)?,
                agreed_value: row.get(11)?,
                currency: row.get(12)?,
                folder_path: row.get(13)?,
                notes: row.get(14)?,
                blueprint_json: row.get(15)?,
                category_ids: Vec::new(),
                progress_percent,
                total_tasks,
                completed_tasks,
                created_at: row.get(16)?,
                updated_at: row.get(17)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut projects: Vec<Project> = rows.filter_map(|r| r.ok()).collect();

    for proj in &mut projects {
        let mut cat_stmt = conn
            .prepare("SELECT category_id FROM project_categories WHERE project_id = ?1")
            .map_err(|e| e.to_string())?;
        proj.category_ids = cat_stmt
            .query_map([&proj.id], |r| r.get(0))
            .map_err(|e| e.to_string())?
            .filter_map(|r| r.ok())
            .collect();
    }

    Ok(projects)
}

#[tauri::command]
pub fn list_service_categories(state: State<'_, DbState>) -> Result<Vec<ServiceCategory>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, slug, name, description, icon, color, is_system, created_at FROM service_categories ORDER BY is_system DESC, name ASC")
        .map_err(|e| e.to_string())?;
    let items = stmt
        .query_map([], |r| {
            Ok(ServiceCategory {
                id: r.get(0)?,
                slug: r.get(1)?,
                name: r.get(2)?,
                description: r.get(3)?,
                icon: r.get(4)?,
                color: r.get(5)?,
                is_system: r.get::<_, i64>(6)? != 0,
                created_at: r.get(7)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    Ok(items)
}

#[tauri::command]
pub fn create_service_category(
    state: State<'_, DbState>,
    name: String,
    description: String,
    color: String,
) -> Result<ServiceCategory, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let id = format!("cat-{}", uuid::Uuid::new_v4());
    let slug = name
        .to_lowercase()
        .replace(|c: char| !c.is_alphanumeric(), "-")
        .trim_matches('-')
        .to_string();
    conn.execute(
        "INSERT INTO service_categories (id, slug, name, description, icon, color, is_system) VALUES (?1, ?2, ?3, ?4, 'tag', ?5, 0)",
        params![id, slug, name, description, color],
    )
    .map_err(|e| format!("Failed to create category: {e}"))?;

    Ok(ServiceCategory {
        id,
        slug,
        name,
        description,
        icon: "tag".to_string(),
        color,
        is_system: false,
        created_at: chrono::Utc::now().to_rfc3339(),
    })
}

#[derive(Debug, Deserialize)]
pub struct CreateProjectInput {
    pub client_id: Option<String>,
    pub name: String,
    pub description: String,
    pub raw_request: Option<String>,
    pub status: Option<String>,
    pub priority: Option<String>,
    pub start_date: Option<String>,
    pub deadline: Option<String>,
    pub estimated_budget: Option<f64>,
    pub agreed_value: Option<f64>,
    pub currency: Option<String>,
    pub folder_path: Option<String>,
    pub notes: Option<String>,
    pub blueprint_json: Option<String>,
    pub category_ids: Vec<String>,
}

#[tauri::command]
pub fn list_projects(state: State<'_, DbState>) -> Result<Vec<Project>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    query_projects_internal(&conn, None)
}

#[tauri::command]
pub fn get_project(state: State<'_, DbState>, project_id: String) -> Result<Project, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut list = query_projects_internal(&conn, Some(&format!("WHERE p.id = '{}'", project_id.replace('\'', "''"))))?;
    list.pop().ok_or_else(|| "Project not found".to_string())
}

#[tauri::command]
pub fn create_project(
    state: State<'_, DbState>,
    input: CreateProjectInput,
) -> Result<Project, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let trimmed_name = input.name.trim();
    if let Ok(existing_id) = conn.query_row(
        "SELECT id FROM projects WHERE LOWER(TRIM(name)) = LOWER(TRIM(?1))
         ORDER BY CASE WHEN TRIM(COALESCE(folder_path, '')) != '' THEN 0 ELSE 1 END, updated_at DESC
         LIMIT 1",
        params![trimmed_name],
        |row| row.get::<_, String>(0),
    ) {
        if !input.description.trim().is_empty() {
            let _ = conn.execute(
                "UPDATE projects SET description = ?1, updated_at = datetime('now') WHERE id = ?2 AND TRIM(COALESCE(description, '')) = ''",
                params![input.description, existing_id],
            );
        }
        drop(conn);
        return get_project(state, existing_id);
    }

    let id = uuid::Uuid::new_v4().to_string();
    let status = input.status.unwrap_or_else(|| "Discovery".to_string());
    let priority = input.priority.unwrap_or_else(|| "Medium".to_string());
    let currency = input.currency.unwrap_or_else(|| "INR".to_string());

    conn.execute(
        "INSERT INTO projects (id, client_id, name, description, raw_request, status, priority, start_date, deadline, estimated_budget, agreed_value, currency, folder_path, notes, blueprint_json)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)",
        params![
            id,
            input.client_id,
            input.name,
            input.description,
            input.raw_request.unwrap_or_default(),
            status,
            priority,
            input.start_date,
            input.deadline,
            input.estimated_budget.unwrap_or(0.0),
            input.agreed_value.unwrap_or(0.0),
            currency,
            input.folder_path.unwrap_or_default(),
            input.notes.unwrap_or_default(),
            input.blueprint_json.unwrap_or_else(|| "{}".to_string()),
        ],
    )
    .map_err(|e| format!("Failed to create project: {e}"))?;

    for cat_id in input.category_ids {
        let _ = conn.execute(
            "INSERT OR IGNORE INTO project_categories (project_id, category_id) VALUES (?1, ?2)",
            params![id, cat_id],
        );
    }

    let _ = log_activity(
        &conn,
        Some(&id),
        input.client_id.as_deref(),
        "project",
        &id,
        "created",
        &format!("Created project '{}'", input.name),
    );

    drop(conn);
    get_project(state, id)
}

#[derive(Debug, Deserialize)]
pub struct UpdateProjectInput {
    pub id: String,
    pub client_id: Option<String>,
    pub name: String,
    pub description: String,
    pub status: String,
    pub priority: String,
    pub start_date: Option<String>,
    pub deadline: Option<String>,
    pub estimated_budget: f64,
    pub agreed_value: f64,
    pub currency: String,
    pub folder_path: String,
    pub notes: String,
    pub category_ids: Vec<String>,
}

#[tauri::command]
pub fn update_project(
    state: State<'_, DbState>,
    input: UpdateProjectInput,
) -> Result<Project, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE projects SET client_id=?2, name=?3, description=?4, status=?5, priority=?6,
         start_date=?7, deadline=?8, estimated_budget=?9, agreed_value=?10, currency=?11,
         folder_path=?12, notes=?13, updated_at=datetime('now') WHERE id=?1",
        params![
            input.id,
            input.client_id,
            input.name,
            input.description,
            input.status,
            input.priority,
            input.start_date,
            input.deadline,
            input.estimated_budget,
            input.agreed_value,
            input.currency,
            input.folder_path,
            input.notes,
        ],
    )
    .map_err(|e| format!("Failed to update project: {e}"))?;

    conn.execute("DELETE FROM project_categories WHERE project_id = ?1", [&input.id])
        .map_err(|e| e.to_string())?;
    for cat_id in input.category_ids {
        let _ = conn.execute(
            "INSERT OR IGNORE INTO project_categories (project_id, category_id) VALUES (?1, ?2)",
            params![input.id, cat_id],
        );
    }

    let _ = log_activity(
        &conn,
        Some(&input.id),
        input.client_id.as_deref(),
        "project",
        &input.id,
        "updated",
        &format!("Updated project '{}' (Status: {})", input.name, input.status),
    );

    drop(conn);
    get_project(state, input.id)
}

#[tauri::command]
pub fn delete_project(state: State<'_, DbState>, project_id: String) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM projects WHERE id = ?1", [&project_id])
        .map_err(|e| format!("Failed to delete project: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn list_tasks(
    state: State<'_, DbState>,
    project_id: Option<String>,
) -> Result<Vec<TaskItem>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let (sql, param_val): (String, Option<String>) = if let Some(pid) = project_id {
        (
            "SELECT t.id, t.project_id, p.name, t.milestone_id, t.phase_name, t.title, t.description,
                    t.status, t.priority, t.due_date, t.depends_on_task_id, t.estimated_hours,
                    t.sort_order, t.completed_at, t.created_at, t.updated_at
             FROM tasks t LEFT JOIN projects p ON p.id = t.project_id
             WHERE t.project_id = ?1 ORDER BY t.sort_order ASC, t.created_at ASC"
                .to_string(),
            Some(pid),
        )
    } else {
        (
            "SELECT t.id, t.project_id, p.name, t.milestone_id, t.phase_name, t.title, t.description,
                    t.status, t.priority, t.due_date, t.depends_on_task_id, t.estimated_hours,
                    t.sort_order, t.completed_at, t.created_at, t.updated_at
             FROM tasks t LEFT JOIN projects p ON p.id = t.project_id
             ORDER BY CASE WHEN t.status = 'Done' THEN 1 ELSE 0 END, t.due_date ASC, t.created_at DESC"
                .to_string(),
            None,
        )
    };

    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let map_row = |r: &rusqlite::Row| {
        Ok(TaskItem {
            id: r.get(0)?,
            project_id: r.get(1)?,
            project_name: r.get(2)?,
            milestone_id: r.get(3)?,
            phase_name: r.get(4)?,
            title: r.get(5)?,
            description: r.get(6)?,
            status: r.get(7)?,
            priority: r.get(8)?,
            due_date: r.get(9)?,
            depends_on_task_id: r.get(10)?,
            estimated_hours: r.get(11)?,
            sort_order: r.get(12)?,
            completed_at: r.get(13)?,
            created_at: r.get(14)?,
            updated_at: r.get(15)?,
        })
    };

    let items: Vec<TaskItem> = if let Some(pid) = param_val {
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

#[derive(Debug, Deserialize)]
pub struct CreateTaskInput {
    pub project_id: String,
    pub milestone_id: Option<String>,
    pub phase_name: Option<String>,
    pub title: String,
    pub description: Option<String>,
    pub status: Option<String>,
    pub priority: Option<String>,
    pub due_date: Option<String>,
    pub depends_on_task_id: Option<String>,
    pub estimated_hours: Option<f64>,
}

#[tauri::command]
pub fn create_task(state: State<'_, DbState>, input: CreateTaskInput) -> Result<TaskItem, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let id = uuid::Uuid::new_v4().to_string();
    let status = input.status.unwrap_or_else(|| "Todo".to_string());
    let priority = input.priority.unwrap_or_else(|| "Medium".to_string());
    let phase = input.phase_name.unwrap_or_else(|| "General".to_string());
    let completed_at = if status == "Done" {
        Some(chrono::Utc::now().to_rfc3339())
    } else {
        None
    };

    conn.execute(
        "INSERT INTO tasks (id, project_id, milestone_id, phase_name, title, description, status, priority, due_date, depends_on_task_id, estimated_hours, completed_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
        params![
            id,
            input.project_id,
            input.milestone_id,
            phase,
            input.title,
            input.description.unwrap_or_default(),
            status,
            priority,
            input.due_date,
            input.depends_on_task_id,
            input.estimated_hours.unwrap_or(0.0),
            completed_at,
        ],
    )
    .map_err(|e| format!("Failed to create task: {e}"))?;

    let _ = log_activity(
        &conn,
        Some(&input.project_id),
        None,
        "task",
        &id,
        "created",
        &format!("Added task '{}'", input.title),
    );

    Ok(TaskItem {
        id,
        project_id: input.project_id,
        project_name: None,
        milestone_id: input.milestone_id,
        phase_name: phase,
        title: input.title,
        description: String::new(),
        status,
        priority,
        due_date: input.due_date,
        depends_on_task_id: input.depends_on_task_id,
        estimated_hours: input.estimated_hours.unwrap_or(0.0),
        sort_order: 0,
        completed_at,
        created_at: chrono::Utc::now().to_rfc3339(),
        updated_at: chrono::Utc::now().to_rfc3339(),
    })
}

#[tauri::command]
pub fn update_task_status(
    state: State<'_, DbState>,
    task_id: String,
    status: String,
) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let completed_at = if status == "Done" {
        Some(chrono::Utc::now().to_rfc3339())
    } else {
        None
    };

    conn.execute(
        "UPDATE tasks SET status = ?2, completed_at = ?3, updated_at = datetime('now') WHERE id = ?1",
        params![task_id, status, completed_at],
    )
    .map_err(|e| format!("Failed to update task status: {e}"))?;

    if let Ok((pid, title)) = conn.query_row(
        "SELECT project_id, title FROM tasks WHERE id = ?1",
        [&task_id],
        |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
    ) {
        let _ = log_activity(
            &conn,
            Some(&pid),
            None,
            "task",
            &task_id,
            "status_changed",
            &format!("Task '{}' moved to {}", title, status),
        );
    }

    Ok(())
}

#[tauri::command]
pub fn delete_task(state: State<'_, DbState>, task_id: String) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM tasks WHERE id = ?1", [&task_id])
        .map_err(|e| format!("Failed to delete task: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn list_milestones(
    state: State<'_, DbState>,
    project_id: String,
) -> Result<Vec<Milestone>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, project_id, title, description, due_date, status, sort_order, created_at FROM milestones WHERE project_id = ?1 ORDER BY sort_order ASC")
        .map_err(|e| e.to_string())?;
    let items = stmt
        .query_map([project_id], |r| {
            Ok(Milestone {
                id: r.get(0)?,
                project_id: r.get(1)?,
                title: r.get(2)?,
                description: r.get(3)?,
                due_date: r.get(4)?,
                status: r.get(5)?,
                sort_order: r.get(6)?,
                created_at: r.get(7)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    Ok(items)
}

#[tauri::command]
pub fn create_milestone(
    state: State<'_, DbState>,
    project_id: String,
    title: String,
    description: String,
    due_date: Option<String>,
) -> Result<Milestone, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let id = uuid::Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO milestones (id, project_id, title, description, due_date, status) VALUES (?1, ?2, ?3, ?4, ?5, 'Pending')",
        params![id, project_id, title, description, due_date],
    )
    .map_err(|e| e.to_string())?;
    Ok(Milestone {
        id,
        project_id,
        title,
        description,
        due_date,
        status: "Pending".to_string(),
        sort_order: 0,
        created_at: chrono::Utc::now().to_rfc3339(),
    })
}

#[tauri::command]
pub fn update_milestone_status(
    state: State<'_, DbState>,
    milestone_id: String,
    status: String,
) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE milestones SET status = ?2 WHERE id = ?1",
        params![milestone_id, status],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn list_requirements(
    state: State<'_, DbState>,
    project_id: String,
) -> Result<Vec<ProjectRequirement>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, project_id, title, description, category, priority, is_confirmed, source, created_at FROM project_requirements WHERE project_id = ?1 ORDER BY created_at ASC")
        .map_err(|e| e.to_string())?;
    let items = stmt
        .query_map([project_id], |r| {
            Ok(ProjectRequirement {
                id: r.get(0)?,
                project_id: r.get(1)?,
                title: r.get(2)?,
                description: r.get(3)?,
                category: r.get(4)?,
                priority: r.get(5)?,
                is_confirmed: r.get::<_, i64>(6)? != 0,
                source: r.get(7)?,
                created_at: r.get(8)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    Ok(items)
}

#[tauri::command]
pub fn create_requirement(
    state: State<'_, DbState>,
    project_id: String,
    title: String,
    description: String,
    category: String,
    priority: String,
    is_confirmed: bool,
    source: String,
) -> Result<ProjectRequirement, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let id = uuid::Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO project_requirements (id, project_id, title, description, category, priority, is_confirmed, source) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![id, project_id, title, description, category, priority, if is_confirmed { 1 } else { 0 }, source],
    )
    .map_err(|e| e.to_string())?;
    Ok(ProjectRequirement {
        id,
        project_id,
        title,
        description,
        category,
        priority,
        is_confirmed,
        source,
        created_at: chrono::Utc::now().to_rfc3339(),
    })
}

#[tauri::command]
pub fn toggle_requirement_confirmed(
    state: State<'_, DbState>,
    requirement_id: String,
    is_confirmed: bool,
) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE project_requirements SET is_confirmed = ?2 WHERE id = ?1",
        params![requirement_id, if is_confirmed { 1 } else { 0 }],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn list_deliverables(
    state: State<'_, DbState>,
    project_id: String,
) -> Result<Vec<ProjectDeliverable>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, project_id, title, description, acceptance_criteria, is_completed, due_date, created_at FROM project_deliverables WHERE project_id = ?1 ORDER BY created_at ASC")
        .map_err(|e| e.to_string())?;
    let items = stmt
        .query_map([project_id], |r| {
            Ok(ProjectDeliverable {
                id: r.get(0)?,
                project_id: r.get(1)?,
                title: r.get(2)?,
                description: r.get(3)?,
                acceptance_criteria: r.get(4)?,
                is_completed: r.get::<_, i64>(5)? != 0,
                due_date: r.get(6)?,
                created_at: r.get(7)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    Ok(items)
}

#[tauri::command]
pub fn create_deliverable(
    state: State<'_, DbState>,
    project_id: String,
    title: String,
    description: String,
    acceptance_criteria: String,
) -> Result<ProjectDeliverable, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let id = uuid::Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO project_deliverables (id, project_id, title, description, acceptance_criteria) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![id, project_id, title, description, acceptance_criteria],
    )
    .map_err(|e| e.to_string())?;
    Ok(ProjectDeliverable {
        id,
        project_id,
        title,
        description,
        acceptance_criteria,
        is_completed: false,
        due_date: None,
        created_at: chrono::Utc::now().to_rfc3339(),
    })
}

#[tauri::command]
pub fn toggle_deliverable_completed(
    state: State<'_, DbState>,
    deliverable_id: String,
    is_completed: bool,
) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE project_deliverables SET is_completed = ?2 WHERE id = ?1",
        params![deliverable_id, if is_completed { 1 } else { 0 }],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn list_documents(
    state: State<'_, DbState>,
    project_id: String,
) -> Result<Vec<DocumentRecord>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, project_id, title, doc_type, content, file_path, is_approved, created_at, updated_at FROM documents WHERE project_id = ?1 ORDER BY updated_at DESC")
        .map_err(|e| e.to_string())?;
    let items = stmt
        .query_map([project_id], |r| {
            Ok(DocumentRecord {
                id: r.get(0)?,
                project_id: r.get(1)?,
                title: r.get(2)?,
                doc_type: r.get(3)?,
                content: r.get(4)?,
                file_path: r.get(5)?,
                is_approved: r.get::<_, i64>(6)? != 0,
                created_at: r.get(7)?,
                updated_at: r.get(8)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    Ok(items)
}

#[tauri::command]
pub fn save_document(
    state: State<'_, DbState>,
    id: Option<String>,
    project_id: String,
    title: String,
    doc_type: String,
    content: String,
    file_path: Option<String>,
    is_approved: bool,
) -> Result<DocumentRecord, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let doc_id = id.unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
    let fp = file_path.unwrap_or_default();
    conn.execute(
        "INSERT INTO documents (id, project_id, title, doc_type, content, file_path, is_approved)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
         ON CONFLICT(id) DO UPDATE SET title=excluded.title, doc_type=excluded.doc_type,
         content=excluded.content, file_path=excluded.file_path, is_approved=excluded.is_approved,
         updated_at=datetime('now')",
        params![doc_id, project_id, title, doc_type, content, fp, if is_approved { 1 } else { 0 }],
    )
    .map_err(|e| e.to_string())?;

    let _ = log_activity(
        &conn,
        Some(&project_id),
        None,
        "document",
        &doc_id,
        "saved",
        &format!("Saved document '{}'", title),
    );

    Ok(DocumentRecord {
        id: doc_id,
        project_id,
        title,
        doc_type,
        content,
        file_path: fp,
        is_approved,
        created_at: chrono::Utc::now().to_rfc3339(),
        updated_at: chrono::Utc::now().to_rfc3339(),
    })
}

#[tauri::command]
pub fn list_project_activity(
    state: State<'_, DbState>,
    project_id: String,
) -> Result<Vec<ActivityLog>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, project_id, client_id, entity_type, entity_id, action, summary, created_at FROM activity_logs WHERE project_id = ?1 ORDER BY created_at DESC LIMIT 100")
        .map_err(|e| e.to_string())?;
    let items = stmt
        .query_map([project_id], |r| {
            Ok(ActivityLog {
                id: r.get(0)?,
                project_id: r.get(1)?,
                client_id: r.get(2)?,
                entity_type: r.get(3)?,
                entity_id: r.get(4)?,
                action: r.get(5)?,
                summary: r.get(6)?,
                created_at: r.get(7)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    Ok(items)
}

#[tauri::command]
pub fn apply_playbooks_to_project(
    state: State<'_, DbState>,
    project_id: String,
    playbook_ids: Vec<String>,
) -> Result<i64, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut added_tasks = 0i64;

    for pb_id in playbook_ids {
        let _ = conn.execute(
            "INSERT OR IGNORE INTO project_playbooks (project_id, playbook_id) VALUES (?1, ?2)",
            params![project_id, pb_id],
        );

        let mut stmt = conn
            .prepare(
                "SELECT COALESCE(ph.name, 'General'), pt.title, pt.description, pt.priority, pt.estimated_hours, pt.sort_order
                 FROM playbook_tasks pt
                 LEFT JOIN playbook_phases ph ON ph.id = pt.phase_id
                 WHERE pt.playbook_id = ?1
                 ORDER BY pt.sort_order ASC",
            )
            .map_err(|e| e.to_string())?;

        let rows: Vec<(String, String, String, String, f64, i64)> = stmt
            .query_map([&pb_id], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?))
            })
            .map_err(|e| e.to_string())?
            .filter_map(|r| r.ok())
            .collect();

        for (phase_name, title, desc, priority, hours, sort_order) in rows {
            let tid = uuid::Uuid::new_v4().to_string();
            conn.execute(
                "INSERT INTO tasks (id, project_id, phase_name, title, description, status, priority, estimated_hours, sort_order)
                 VALUES (?1, ?2, ?3, ?4, ?5, 'Todo', ?6, ?7, ?8)",
                params![tid, project_id, phase_name, title, desc, priority, hours, sort_order],
            )
            .map_err(|e| e.to_string())?;
            added_tasks += 1;
        }
    }

    let _ = log_activity(
        &conn,
        Some(&project_id),
        None,
        "playbook",
        &project_id,
        "applied",
        &format!("Applied playbook(s) and generated {added_tasks} tasks"),
    );

    Ok(added_tasks)
}
