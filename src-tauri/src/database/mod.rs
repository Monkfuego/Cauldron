pub mod models;

use rusqlite::{Connection, Result as SqlResult};
use std::path::PathBuf;
use std::sync::Mutex;

pub struct DbState {
    pub conn: Mutex<Connection>,
    pub db_path: PathBuf,
}

const MIGRATIONS: &[(i64, &str, &str)] = &[
    (1, "001_initial_schema", include_str!("../../migrations/001_initial_schema.sql")),
    (2, "002_seed_data", include_str!("../../migrations/002_seed_data.sql")),
];

pub fn init_database(db_path: PathBuf) -> Result<DbState, String> {
    if let Some(parent) = db_path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("Failed to create db directory: {e}"))?;
    }

    let conn = Connection::open(&db_path).map_err(|e| format!("Failed to open SQLite db: {e}"))?;
    conn.execute_batch("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;")
        .map_err(|e| format!("Failed to configure SQLite pragmas: {e}"))?;

    run_migrations(&conn).map_err(|e| format!("Migration failed: {e}"))?;

    Ok(DbState {
        conn: Mutex::new(conn),
        db_path,
    })
}

fn run_migrations(conn: &Connection) -> SqlResult<()> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS schema_migrations (
            version INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            applied_at TEXT NOT NULL DEFAULT (datetime('now'))
        );",
    )?;

    for (version, name, sql) in MIGRATIONS {
        let already_applied: i64 = conn.query_row(
            "SELECT COUNT(1) FROM schema_migrations WHERE version = ?1",
            [version],
            |row| row.get(0),
        )?;

        if already_applied == 0 {
            conn.execute_batch(sql)?;
            conn.execute(
                "INSERT INTO schema_migrations (version, name) VALUES (?1, ?2)",
                rusqlite::params![version, name],
            )?;
        }
    }

    Ok(())
}

pub fn log_activity(
    conn: &Connection,
    project_id: Option<&str>,
    client_id: Option<&str>,
    entity_type: &str,
    entity_id: &str,
    action: &str,
    summary: &str,
) -> SqlResult<()> {
    let id = uuid::Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO activity_logs (id, project_id, client_id, entity_type, entity_id, action, summary)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        rusqlite::params![id, project_id, client_id, entity_type, entity_id, action, summary],
    )?;
    Ok(())
}
