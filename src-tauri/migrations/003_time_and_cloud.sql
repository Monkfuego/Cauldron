-- Migration 003: Task Time Tracking & Project Cloud Configs (GCP / Oracle OCI)
CREATE TABLE IF NOT EXISTS task_time_logs (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    duration_minutes REAL NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    logged_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_time_logs_project ON task_time_logs(project_id);
CREATE INDEX IF NOT EXISTS idx_time_logs_task ON task_time_logs(task_id);

CREATE TABLE IF NOT EXISTS project_cloud_configs (
    project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
    provider TEXT NOT NULL DEFAULT 'none' CHECK (provider IN ('none','gcp','oci')),
    account_or_profile TEXT NOT NULL DEFAULT '',
    project_or_compartment_id TEXT NOT NULL DEFAULT '',
    region TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
