-- Migration 007: Per-Project Environment & Secrets Vault
CREATE TABLE IF NOT EXISTS project_env_vars (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    environment TEXT NOT NULL DEFAULT 'dev' CHECK (environment IN ('dev','staging','prod')),
    var_key TEXT NOT NULL,
    var_value TEXT NOT NULL DEFAULT '',
    is_secret INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(project_id, environment, var_key)
);

CREATE INDEX IF NOT EXISTS idx_env_vars_project ON project_env_vars(project_id);
