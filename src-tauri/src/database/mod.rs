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
    (3, "003_time_and_cloud", include_str!("../../migrations/003_time_and_cloud.sql")),
    (4, "004_portfolio_items", include_str!("../../migrations/004_portfolio_items.sql")),
    (5, "005_workflow_boards", include_str!("../../migrations/005_workflow_boards.sql")),
    (6, "006_aws_cloud_support", include_str!("../../migrations/006_aws_cloud_support.sql")),
    (7, "007_env_vault", include_str!("../../migrations/007_env_vault.sql")),
    (8, "008_payment_links", include_str!("../../migrations/008_payment_links.sql")),
    (9, "009_cashfree_billing", include_str!("../../migrations/009_cashfree_billing.sql")),
];

pub fn count_user_records(db_path: &std::path::Path) -> i64 {
    let Ok(conn) = Connection::open_with_flags(
        db_path,
        rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
    ) else {
        return 0;
    };
    let p: i64 = conn.query_row("SELECT COUNT(1) FROM projects", [], |r| r.get(0)).unwrap_or(0);
    let c: i64 = conn.query_row("SELECT COUNT(1) FROM clients", [], |r| r.get(0)).unwrap_or(0);
    let w: i64 = conn.query_row("SELECT COUNT(1) FROM workflow_boards", [], |r| r.get(0)).unwrap_or(0);
    p + c + w
}

pub fn migrate_legacy_db_if_needed(target_db: &std::path::Path, legacy_db: &std::path::Path) -> Result<bool, String> {
    if !legacy_db.exists() || legacy_db == target_db {
        return Ok(false);
    }
    let legacy_count = count_user_records(legacy_db);
    if legacy_count == 0 && target_db.exists() {
        return Ok(false);
    }
    let should_migrate = if !target_db.exists() {
        true
    } else {
        count_user_records(target_db) == 0 && legacy_count > 0
    };
    if !should_migrate {
        return Ok(false);
    }

    if let Some(parent) = target_db.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("Failed to create target db dir: {e}"))?;
    }
    let src_conn = Connection::open(legacy_db).map_err(|e| format!("Failed to open legacy db: {e}"))?;
    let mut dst_conn = Connection::open(target_db).map_err(|e| format!("Failed to open target db: {e}"))?;
    let backup = rusqlite::backup::Backup::new(&src_conn, &mut dst_conn)
        .map_err(|e| format!("Failed to init db migration: {e}"))?;
    backup
        .run_to_completion(100, std::time::Duration::from_millis(10), None)
        .map_err(|e| format!("Failed to migrate legacy db: {e}"))?;
    Ok(true)
}

pub fn init_database(db_path: PathBuf) -> Result<DbState, String> {
    if let Some(parent) = db_path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("Failed to create db directory: {e}"))?;
    }

    // Create an automatic rolling safety backup before opening/migrating an existing database
    if db_path.exists() {
        if let Some(parent) = db_path.parent() {
            let autobackup = parent.join("rexx_os.autobackup.db");
            let _ = std::fs::copy(&db_path, autobackup);
        }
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_all_migrations_apply_cleanly_on_in_memory_sqlite() {
        let conn = Connection::open_in_memory().expect("open in-memory sqlite");
        conn.execute_batch("PRAGMA foreign_keys = ON;").unwrap();
        run_migrations(&conn).expect("migrations 001-007 should succeed");

        let count: i64 = conn
            .query_row("SELECT COUNT(1) FROM service_categories", [], |r| r.get(0))
            .unwrap();
        assert_eq!(count, 8);

        conn.execute(
            "INSERT INTO projects (id, name) VALUES ('p1', 'Test Project')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO project_cloud_configs (project_id, provider, region) VALUES ('p1', 'aws', 'ap-south-1')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO project_env_vars (id, project_id, environment, var_key, var_value, is_secret)
             VALUES ('e1', 'p1', 'dev', 'API_KEY', '__KEYRING__', 1)",
            [],
        )
        .unwrap();
    }

    #[test]
    fn test_legacy_db_migration_preserves_projects_into_empty_target() {
        let dir = std::env::temp_dir().join(format!("cauldron_mig_test_{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let legacy_path = dir.join("legacy.db");
        let target_path = dir.join("target.db");

        {
            let legacy = init_database(legacy_path.clone()).unwrap();
            let conn = legacy.conn.lock().unwrap();
            conn.execute("INSERT INTO projects (id, name) VALUES ('proj_1', 'Saved Client App')", [])
                .unwrap();
        }
        {
            let _empty_target = init_database(target_path.clone()).unwrap();
        }

        let migrated = migrate_legacy_db_if_needed(&target_path, &legacy_path).unwrap();
        assert!(migrated);
        let restored = init_database(target_path.clone()).unwrap();
        let conn = restored.conn.lock().unwrap();
        let name: String = conn
            .query_row("SELECT name FROM projects WHERE id = 'proj_1'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(name, "Saved Client App");

        let _ = std::fs::remove_dir_all(&dir);
    }
}
