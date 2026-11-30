-- Upgrade payment_links CHECK constraint to include 'cashfree'
PRAGMA foreign_keys = OFF;

CREATE TABLE IF NOT EXISTS payment_links_new (
    id TEXT PRIMARY KEY,
    project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
    client_id TEXT REFERENCES clients(id) ON DELETE SET NULL,
    provider TEXT NOT NULL CHECK (provider IN ('cashfree', 'razorpay', 'stripe')),
    external_id TEXT NOT NULL,
    short_url TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'INR',
    description TEXT NOT NULL DEFAULT '',
    customer_name TEXT NOT NULL DEFAULT '',
    customer_email TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'created',
    recorded_payment_id TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO payment_links_new
SELECT id, project_id, client_id, provider, external_id, short_url, amount, currency,
       description, customer_name, customer_email, status, recorded_payment_id, created_at, updated_at
FROM payment_links;

DROP TABLE IF EXISTS payment_links;
ALTER TABLE payment_links_new RENAME TO payment_links;

CREATE INDEX IF NOT EXISTS idx_payment_links_project ON payment_links(project_id);
CREATE INDEX IF NOT EXISTS idx_payment_links_status ON payment_links(status);

PRAGMA foreign_keys = ON;
