-- Migration 006: Allow 'aws' in project_cloud_configs.provider
CREATE TABLE IF NOT EXISTS project_cloud_configs_new (
    project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
    provider TEXT NOT NULL DEFAULT 'none' CHECK (provider IN ('none','gcp','oci','aws')),
    account_or_profile TEXT NOT NULL DEFAULT '',
    project_or_compartment_id TEXT NOT NULL DEFAULT '',
    region TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO project_cloud_configs_new
SELECT project_id, provider, account_or_profile, project_or_compartment_id, region, notes, updated_at
FROM project_cloud_configs;

DROP TABLE IF EXISTS project_cloud_configs;
ALTER TABLE project_cloud_configs_new RENAME TO project_cloud_configs;
