use crate::database::models::{ActivityLog, DashboardStats, Project, StatusCount};
use crate::database::DbState;
use rusqlite::params;
use std::collections::HashMap;
use tauri::State;

#[tauri::command]
pub fn get_dashboard_stats(state: State<'_, DbState>) -> Result<DashboardStats, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;

    let active_projects: i64 = conn
        .query_row(
            "SELECT COUNT(1) FROM projects WHERE status IN ('Discovery','Proposal','Approved','In Progress','Review')",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let total_projects: i64 = conn
        .query_row("SELECT COUNT(1) FROM projects", [], |r| r.get(0))
        .unwrap_or(0);

    let tasks_due_today: i64 = conn
        .query_row(
            "SELECT COUNT(1) FROM tasks WHERE status != 'Done' AND date(due_date) = date('now','localtime')",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let overdue_tasks: i64 = conn
        .query_row(
            "SELECT COUNT(1) FROM tasks WHERE status != 'Done' AND due_date IS NOT NULL AND due_date != '' AND date(due_date) < date('now','localtime')",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let awaiting_client_projects: i64 = conn
        .query_row(
            "SELECT COUNT(1) FROM projects WHERE status IN ('Proposal','Review','On Hold')",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let contracted_total: f64 = conn
        .query_row(
            "SELECT COALESCE(SUM(agreed_value), 0) FROM projects WHERE status NOT IN ('Cancelled','Lead')",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0.0);

    let collected_total: f64 = conn
        .query_row(
            "SELECT COALESCE(SUM(CASE WHEN payment_type = 'Refund' THEN -amount ELSE amount END), 0) FROM payments",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0.0);

    let pending_payments_total = (contracted_total - collected_total).max(0.0);

    let monthly_collected_revenue: f64 = conn
        .query_row(
            "SELECT COALESCE(SUM(CASE WHEN payment_type = 'Refund' THEN -amount ELSE amount END), 0)
             FROM payments WHERE strftime('%Y-%m', paid_at) = strftime('%Y-%m', 'now', 'localtime')",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0.0);

    let monthly_expenses: f64 = conn
        .query_row(
            "SELECT COALESCE(SUM(amount), 0)
             FROM expenses WHERE strftime('%Y-%m', incurred_at) = strftime('%Y-%m', 'now', 'localtime')",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0.0);

    let default_currency: String = conn
        .query_row(
            "SELECT value FROM app_settings WHERE key = 'default_currency'",
            [],
            |r| r.get(0),
        )
        .unwrap_or_else(|_| "INR".to_string());

    let mut stmt = conn
        .prepare("SELECT status, COUNT(1) FROM projects GROUP BY status")
        .map_err(|e| e.to_string())?;
    let status_breakdown = stmt
        .query_map([], |row| {
            Ok(StatusCount {
                status: row.get(0)?,
                count: row.get(1)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    let upcoming_deadlines = crate::commands::projects_commands::query_projects_internal(
        &conn,
        Some("WHERE p.deadline IS NOT NULL AND p.deadline != '' AND p.status NOT IN ('Completed','Cancelled','Delivered') ORDER BY date(p.deadline) ASC LIMIT 6"),
    )?;

    let mut act_stmt = conn
        .prepare(
            "SELECT id, project_id, client_id, entity_type, entity_id, action, summary, created_at
             FROM activity_logs ORDER BY created_at DESC LIMIT 12",
        )
        .map_err(|e| e.to_string())?;
    let recent_activity = act_stmt
        .query_map([], |row| {
            Ok(ActivityLog {
                id: row.get(0)?,
                project_id: row.get(1)?,
                client_id: row.get(2)?,
                entity_type: row.get(3)?,
                entity_id: row.get(4)?,
                action: row.get(5)?,
                summary: row.get(6)?,
                created_at: row.get(7)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    Ok(DashboardStats {
        active_projects,
        total_projects,
        tasks_due_today,
        overdue_tasks,
        awaiting_client_projects,
        pending_payments_total,
        monthly_collected_revenue,
        monthly_expenses,
        default_currency,
        status_breakdown,
        upcoming_deadlines,
        recent_activity,
    })
}

#[tauri::command]
pub fn get_app_settings(state: State<'_, DbState>) -> Result<HashMap<String, String>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT key, value FROM app_settings")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
        .map_err(|e| e.to_string())?;
    let mut map = HashMap::new();
    for r in rows.flatten() {
        map.insert(r.0, r.1);
    }
    Ok(map)
}

#[tauri::command]
pub fn update_app_settings(
    state: State<'_, DbState>,
    settings: HashMap<String, String>,
) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    for (k, v) in settings {
        conn.execute(
            "INSERT INTO app_settings (key, value, updated_at) VALUES (?1, ?2, datetime('now'))
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')",
            params![k, v],
        )
        .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn backup_database(state: State<'_, DbState>, destination_path: String) -> Result<String, String> {
    let _conn = state.conn.lock().map_err(|e| e.to_string())?;
    std::fs::copy(&state.db_path, &destination_path)
        .map_err(|e| format!("Failed to copy database backup: {e}"))?;
    Ok(destination_path)
}

#[tauri::command]
pub fn export_all_data(state: State<'_, DbState>) -> Result<String, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let projects = crate::commands::projects_commands::query_projects_internal(&conn, None)?;
    let clients = crate::commands::clients_finance_commands::list_clients_internal(&conn)?;
    let playbooks = crate::commands::playbooks_commands::list_playbooks_internal(&conn)?;

    let export = serde_json::json!({
        "exported_at": chrono::Utc::now().to_rfc3339(),
        "app": "Rexx OS",
        "version": "0.1.0",
        "clients": clients,
        "projects": projects,
        "playbooks": playbooks,
    });
    serde_json::to_string_pretty(&export).map_err(|e| e.to_string())
}
