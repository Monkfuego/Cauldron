use crate::database::log_activity;
use crate::database::models::{
    CategoryRevenue, Client, ClientRevenue, Expense, FinanceSummary, Invoice, MonthlyMetric,
    Payment, Quotation,
};
use crate::database::DbState;
use rusqlite::{params, Connection};
use serde::Deserialize;
use tauri::State;

pub fn list_clients_internal(conn: &Connection) -> Result<Vec<Client>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, name, company, email, phone, website, notes, status, lead_source, created_at, updated_at
             FROM clients ORDER BY updated_at DESC",
        )
        .map_err(|e| e.to_string())?;
    let items = stmt
        .query_map([], |r| {
            Ok(Client {
                id: r.get(0)?,
                name: r.get(1)?,
                company: r.get(2)?,
                email: r.get(3)?,
                phone: r.get(4)?,
                website: r.get(5)?,
                notes: r.get(6)?,
                status: r.get(7)?,
                lead_source: r.get(8)?,
                created_at: r.get(9)?,
                updated_at: r.get(10)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    Ok(items)
}

#[tauri::command]
pub fn list_clients(state: State<'_, DbState>) -> Result<Vec<Client>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    list_clients_internal(&conn)
}

#[derive(Debug, Deserialize)]
pub struct SaveClientInput {
    pub id: Option<String>,
    pub name: String,
    pub company: String,
    pub email: String,
    pub phone: String,
    pub website: String,
    pub notes: String,
    pub status: String,
    pub lead_source: String,
}

#[tauri::command]
pub fn save_client(state: State<'_, DbState>, input: SaveClientInput) -> Result<Client, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let is_new = input.id.is_none();
    let id = input.id.unwrap_or_else(|| uuid::Uuid::new_v4().to_string());

    conn.execute(
        "INSERT INTO clients (id, name, company, email, phone, website, notes, status, lead_source)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
         ON CONFLICT(id) DO UPDATE SET
            name=excluded.name, company=excluded.company, email=excluded.email,
            phone=excluded.phone, website=excluded.website, notes=excluded.notes,
            status=excluded.status, lead_source=excluded.lead_source, updated_at=datetime('now')",
        params![
            id,
            input.name,
            input.company,
            input.email,
            input.phone,
            input.website,
            input.notes,
            input.status,
            input.lead_source,
        ],
    )
    .map_err(|e| format!("Failed to save client: {e}"))?;

    let _ = log_activity(
        &conn,
        None,
        Some(&id),
        "client",
        &id,
        if is_new { "created" } else { "updated" },
        &format!("{} client '{}'", if is_new { "Added" } else { "Updated" }, input.name),
    );

    let list = list_clients_internal(&conn)?;
    list.into_iter()
        .find(|c| c.id == id)
        .ok_or_else(|| "Client not found after save".to_string())
}

#[tauri::command]
pub fn delete_client(state: State<'_, DbState>, client_id: String) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM clients WHERE id = ?1", [&client_id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn list_quotations(
    state: State<'_, DbState>,
    project_id: Option<String>,
) -> Result<Vec<Quotation>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let sql = if project_id.is_some() {
        "SELECT id, project_id, client_id, quote_number, title, amount, currency, status, valid_until, line_items_json, notes, created_at FROM quotations WHERE project_id = ?1 ORDER BY created_at DESC"
    } else {
        "SELECT id, project_id, client_id, quote_number, title, amount, currency, status, valid_until, line_items_json, notes, created_at FROM quotations ORDER BY created_at DESC"
    };
    let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
    let map_row = |r: &rusqlite::Row| {
        Ok(Quotation {
            id: r.get(0)?,
            project_id: r.get(1)?,
            client_id: r.get(2)?,
            quote_number: r.get(3)?,
            title: r.get(4)?,
            amount: r.get(5)?,
            currency: r.get(6)?,
            status: r.get(7)?,
            valid_until: r.get(8)?,
            line_items_json: r.get(9)?,
            notes: r.get(10)?,
            created_at: r.get(11)?,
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
pub fn create_quotation(
    state: State<'_, DbState>,
    project_id: String,
    client_id: Option<String>,
    title: String,
    amount: f64,
    currency: String,
    status: String,
    valid_until: Option<String>,
    notes: String,
) -> Result<Quotation, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let id = uuid::Uuid::new_v4().to_string();
    let count: i64 = conn
        .query_row("SELECT COUNT(1) FROM quotations", [], |r| r.get(0))
        .unwrap_or(0);
    let quote_number = format!("QT-{:04}", count + 1);

    conn.execute(
        "INSERT INTO quotations (id, project_id, client_id, quote_number, title, amount, currency, status, valid_until, notes)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        params![id, project_id, client_id, quote_number, title, amount, currency, status, valid_until, notes],
    )
    .map_err(|e| e.to_string())?;

    let _ = log_activity(
        &conn,
        Some(&project_id),
        client_id.as_deref(),
        "quotation",
        &id,
        "created",
        &format!("Created quotation {} ({} {:.0})", quote_number, currency, amount),
    );

    Ok(Quotation {
        id,
        project_id,
        client_id,
        quote_number,
        title,
        amount,
        currency,
        status,
        valid_until,
        line_items_json: "[]".to_string(),
        notes,
        created_at: chrono::Utc::now().to_rfc3339(),
    })
}

#[tauri::command]
pub fn list_invoices(
    state: State<'_, DbState>,
    project_id: Option<String>,
) -> Result<Vec<Invoice>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let sql = if project_id.is_some() {
        "SELECT id, project_id, client_id, invoice_number, title, amount, currency, status, issue_date, due_date, line_items_json, notes, created_at FROM invoices WHERE project_id = ?1 ORDER BY created_at DESC"
    } else {
        "SELECT id, project_id, client_id, invoice_number, title, amount, currency, status, issue_date, due_date, line_items_json, notes, created_at FROM invoices ORDER BY created_at DESC"
    };
    let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
    let map_row = |r: &rusqlite::Row| {
        Ok(Invoice {
            id: r.get(0)?,
            project_id: r.get(1)?,
            client_id: r.get(2)?,
            invoice_number: r.get(3)?,
            title: r.get(4)?,
            amount: r.get(5)?,
            currency: r.get(6)?,
            status: r.get(7)?,
            issue_date: r.get(8)?,
            due_date: r.get(9)?,
            line_items_json: r.get(10)?,
            notes: r.get(11)?,
            created_at: r.get(12)?,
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
pub fn create_invoice(
    state: State<'_, DbState>,
    project_id: String,
    client_id: Option<String>,
    title: String,
    amount: f64,
    currency: String,
    status: String,
    issue_date: String,
    due_date: Option<String>,
    notes: String,
) -> Result<Invoice, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let id = uuid::Uuid::new_v4().to_string();
    let count: i64 = conn
        .query_row("SELECT COUNT(1) FROM invoices", [], |r| r.get(0))
        .unwrap_or(0);
    let invoice_number = format!("INV-{:04}", count + 1);

    conn.execute(
        "INSERT INTO invoices (id, project_id, client_id, invoice_number, title, amount, currency, status, issue_date, due_date, notes)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
        params![id, project_id, client_id, invoice_number, title, amount, currency, status, issue_date, due_date, notes],
    )
    .map_err(|e| e.to_string())?;

    let _ = log_activity(
        &conn,
        Some(&project_id),
        client_id.as_deref(),
        "invoice",
        &id,
        "created",
        &format!("Created invoice {} ({} {:.0})", invoice_number, currency, amount),
    );

    Ok(Invoice {
        id,
        project_id,
        client_id,
        invoice_number,
        title,
        amount,
        currency,
        status,
        issue_date,
        due_date,
        line_items_json: "[]".to_string(),
        notes,
        created_at: chrono::Utc::now().to_rfc3339(),
    })
}

#[tauri::command]
pub fn list_payments(
    state: State<'_, DbState>,
    project_id: Option<String>,
) -> Result<Vec<Payment>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let sql = if project_id.is_some() {
        "SELECT pay.id, pay.project_id, pr.name, pay.invoice_id, pay.client_id, pay.amount, pay.currency, pay.payment_type, pay.payment_method, pay.reference_number, pay.paid_at, pay.notes, pay.created_at
         FROM payments pay LEFT JOIN projects pr ON pr.id = pay.project_id
         WHERE pay.project_id = ?1 ORDER BY pay.paid_at DESC"
    } else {
        "SELECT pay.id, pay.project_id, pr.name, pay.invoice_id, pay.client_id, pay.amount, pay.currency, pay.payment_type, pay.payment_method, pay.reference_number, pay.paid_at, pay.notes, pay.created_at
         FROM payments pay LEFT JOIN projects pr ON pr.id = pay.project_id
         ORDER BY pay.paid_at DESC"
    };
    let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
    let map_row = |r: &rusqlite::Row| {
        Ok(Payment {
            id: r.get(0)?,
            project_id: r.get(1)?,
            project_name: r.get(2)?,
            invoice_id: r.get(3)?,
            client_id: r.get(4)?,
            amount: r.get(5)?,
            currency: r.get(6)?,
            payment_type: r.get(7)?,
            payment_method: r.get(8)?,
            reference_number: r.get(9)?,
            paid_at: r.get(10)?,
            notes: r.get(11)?,
            created_at: r.get(12)?,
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
pub fn record_payment(
    state: State<'_, DbState>,
    project_id: String,
    invoice_id: Option<String>,
    client_id: Option<String>,
    amount: f64,
    currency: String,
    payment_type: String,
    payment_method: String,
    reference_number: String,
    paid_at: String,
    notes: String,
) -> Result<Payment, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let id = uuid::Uuid::new_v4().to_string();

    conn.execute(
        "INSERT INTO payments (id, project_id, invoice_id, client_id, amount, currency, payment_type, payment_method, reference_number, paid_at, notes)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
        params![id, project_id, invoice_id, client_id, amount, currency, payment_type, payment_method, reference_number, paid_at, notes],
    )
    .map_err(|e| e.to_string())?;

    let _ = log_activity(
        &conn,
        Some(&project_id),
        client_id.as_deref(),
        "payment",
        &id,
        "recorded",
        &format!("Recorded {} payment of {} {:.0}", payment_type, currency, amount),
    );

    Ok(Payment {
        id,
        project_id,
        project_name: None,
        invoice_id,
        client_id,
        amount,
        currency,
        payment_type,
        payment_method,
        reference_number,
        paid_at,
        notes,
        created_at: chrono::Utc::now().to_rfc3339(),
    })
}

#[tauri::command]
pub fn list_expenses(
    state: State<'_, DbState>,
    project_id: Option<String>,
) -> Result<Vec<Expense>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let sql = if project_id.is_some() {
        "SELECT id, project_id, title, category, amount, currency, incurred_at, notes, created_at FROM expenses WHERE project_id = ?1 ORDER BY incurred_at DESC"
    } else {
        "SELECT id, project_id, title, category, amount, currency, incurred_at, notes, created_at FROM expenses ORDER BY incurred_at DESC"
    };
    let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
    let map_row = |r: &rusqlite::Row| {
        Ok(Expense {
            id: r.get(0)?,
            project_id: r.get(1)?,
            title: r.get(2)?,
            category: r.get(3)?,
            amount: r.get(4)?,
            currency: r.get(5)?,
            incurred_at: r.get(6)?,
            notes: r.get(7)?,
            created_at: r.get(8)?,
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
pub fn record_expense(
    state: State<'_, DbState>,
    project_id: Option<String>,
    title: String,
    category: String,
    amount: f64,
    currency: String,
    incurred_at: String,
    notes: String,
) -> Result<Expense, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let id = uuid::Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO expenses (id, project_id, title, category, amount, currency, incurred_at, notes)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![id, project_id, title, category, amount, currency, incurred_at, notes],
    )
    .map_err(|e| e.to_string())?;

    let _ = log_activity(
        &conn,
        project_id.as_deref(),
        None,
        "expense",
        &id,
        "recorded",
        &format!("Recorded expense '{}' ({} {:.0})", title, currency, amount),
    );

    Ok(Expense {
        id,
        project_id,
        title,
        category,
        amount,
        currency,
        incurred_at,
        notes,
        created_at: chrono::Utc::now().to_rfc3339(),
    })
}

#[tauri::command]
pub fn get_finance_summary(state: State<'_, DbState>) -> Result<FinanceSummary, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let rates = crate::services::fx_rates::get_rates_map_sync();

    let currency: String = conn
        .query_row("SELECT value FROM app_settings WHERE key = 'default_currency'", [], |r| r.get(0))
        .unwrap_or_else(|_| "INR".to_string());

    let sum_sql = |sql: &str| -> f64 {
        let Ok(mut st) = conn.prepare(sql) else { return 0.0; };
        let Ok(rows) = st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, f64>(1)?))) else {
            return 0.0;
        };
        rows.filter_map(|r| r.ok())
            .map(|(cur, amt)| crate::services::fx_rates::convert_amount(amt, &cur, &currency, &rates))
            .sum()
    };

    let expected_revenue = sum_sql(
        "SELECT COALESCE(NULLIF(TRIM(currency), ''), 'INR'), COALESCE(SUM(estimated_budget), 0) FROM projects WHERE status NOT IN ('Cancelled') GROUP BY currency",
    );
    let contracted_revenue = sum_sql(
        "SELECT COALESCE(NULLIF(TRIM(currency), ''), 'INR'), COALESCE(SUM(agreed_value), 0) FROM projects WHERE status NOT IN ('Cancelled','Lead') GROUP BY currency",
    );
    let invoiced_revenue = sum_sql(
        "SELECT COALESCE(NULLIF(TRIM(currency), ''), 'INR'), COALESCE(SUM(amount), 0) FROM invoices WHERE status != 'Cancelled' GROUP BY currency",
    );
    let collected_revenue = sum_sql(
        "SELECT COALESCE(NULLIF(TRIM(currency), ''), 'INR'), COALESCE(SUM(CASE WHEN payment_type = 'Refund' THEN -amount ELSE amount END), 0) FROM payments GROUP BY currency",
    );
    let total_expenses = sum_sql(
        "SELECT COALESCE(NULLIF(TRIM(currency), ''), 'INR'), COALESCE(SUM(amount), 0) FROM expenses GROUP BY currency",
    );

    let net_profit = collected_revenue - total_expenses;
    let outstanding_payments = (contracted_revenue - collected_revenue).max(0.0);

    let mut rev_stmt = conn
        .prepare(
            "SELECT strftime('%Y-%m', paid_at) as m,
                    COALESCE(NULLIF(TRIM(currency), ''), 'INR'),
                    COALESCE(SUM(CASE WHEN payment_type = 'Refund' THEN -amount ELSE amount END), 0)
             FROM payments GROUP BY m, currency ORDER BY m ASC",
        )
        .map_err(|e| e.to_string())?;
    let mut rev_map: std::collections::BTreeMap<String, f64> = std::collections::BTreeMap::new();
    let rev_rows = rev_stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, f64>(2)?)))
        .map_err(|e| e.to_string())?;
    for row in rev_rows.filter_map(|r| r.ok()) {
        let val = crate::services::fx_rates::convert_amount(row.2, &row.1, &currency, &rates);
        *rev_map.entry(row.0).or_insert(0.0) += val;
    }
    let monthly_revenue: Vec<MonthlyMetric> = rev_map
        .into_iter()
        .rev()
        .take(12)
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
        .map(|(month, amount)| MonthlyMetric { month, amount })
        .collect();

    let mut exp_stmt = conn
        .prepare(
            "SELECT strftime('%Y-%m', incurred_at) as m,
                    COALESCE(NULLIF(TRIM(currency), ''), 'INR'),
                    COALESCE(SUM(amount), 0)
             FROM expenses GROUP BY m, currency ORDER BY m ASC",
        )
        .map_err(|e| e.to_string())?;
    let mut exp_map: std::collections::BTreeMap<String, f64> = std::collections::BTreeMap::new();
    let exp_rows = exp_stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, f64>(2)?)))
        .map_err(|e| e.to_string())?;
    for row in exp_rows.filter_map(|r| r.ok()) {
        let val = crate::services::fx_rates::convert_amount(row.2, &row.1, &currency, &rates);
        *exp_map.entry(row.0).or_insert(0.0) += val;
    }
    let monthly_expenses: Vec<MonthlyMetric> = exp_map
        .into_iter()
        .rev()
        .take(12)
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
        .map(|(month, amount)| MonthlyMetric { month, amount })
        .collect();

    let mut cat_stmt = conn
        .prepare(
            "SELECT sc.name, COALESCE(NULLIF(TRIM(p.currency), ''), 'INR'), COALESCE(SUM(p.agreed_value), 0)
             FROM service_categories sc
             JOIN project_categories pc ON pc.category_id = sc.id
             JOIN projects p ON p.id = pc.project_id
             WHERE p.status != 'Cancelled'
             GROUP BY sc.id, p.currency",
        )
        .map_err(|e| e.to_string())?;
    let mut cat_map: std::collections::HashMap<String, f64> = std::collections::HashMap::new();
    let cat_rows = cat_stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, f64>(2)?)))
        .map_err(|e| e.to_string())?;
    for row in cat_rows.filter_map(|r| r.ok()) {
        let val = crate::services::fx_rates::convert_amount(row.2, &row.1, &currency, &rates);
        *cat_map.entry(row.0).or_insert(0.0) += val;
    }
    let mut revenue_by_category: Vec<CategoryRevenue> = cat_map
        .into_iter()
        .map(|(category_name, amount)| CategoryRevenue { category_name, amount })
        .collect();
    revenue_by_category.sort_by(|a, b| b.amount.partial_cmp(&a.amount).unwrap_or(std::cmp::Ordering::Equal));

    let mut cli_proj_stmt = conn
        .prepare(
            "SELECT c.name, COALESCE(NULLIF(TRIM(p.currency), ''), 'INR'), COALESCE(SUM(p.agreed_value), 0)
             FROM clients c
             JOIN projects p ON p.client_id = c.id AND p.status != 'Cancelled'
             GROUP BY c.id, p.currency",
        )
        .map_err(|e| e.to_string())?;
    let mut cli_map: std::collections::HashMap<String, (f64, f64)> = std::collections::HashMap::new();
    let cli_proj_rows = cli_proj_stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, f64>(2)?)))
        .map_err(|e| e.to_string())?;
    for row in cli_proj_rows.filter_map(|r| r.ok()) {
        let val = crate::services::fx_rates::convert_amount(row.2, &row.1, &currency, &rates);
        cli_map.entry(row.0).or_insert((0.0, 0.0)).0 += val;
    }

    let mut cli_pay_stmt = conn
        .prepare(
            "SELECT c.name, COALESCE(NULLIF(TRIM(pay.currency), ''), 'INR'),
                    COALESCE(SUM(CASE WHEN pay.payment_type = 'Refund' THEN -pay.amount ELSE pay.amount END), 0)
             FROM clients c
             JOIN payments pay ON pay.client_id = c.id
             GROUP BY c.id, pay.currency",
        )
        .map_err(|e| e.to_string())?;
    let cli_pay_rows = cli_pay_stmt
        .query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, f64>(2)?)))
        .map_err(|e| e.to_string())?;
    for row in cli_pay_rows.filter_map(|r| r.ok()) {
        let val = crate::services::fx_rates::convert_amount(row.2, &row.1, &currency, &rates);
        cli_map.entry(row.0).or_insert((0.0, 0.0)).1 += val;
    }

    let mut revenue_by_client: Vec<ClientRevenue> = cli_map
        .into_iter()
        .filter(|(_, (agreed, collected))| *agreed > 0.0 || *collected > 0.0)
        .map(|(client_name, (agreed_value, collected_amount))| ClientRevenue {
            client_name,
            agreed_value,
            collected_amount,
        })
        .collect();
    revenue_by_client.sort_by(|a, b| b.collected_amount.partial_cmp(&a.collected_amount).unwrap_or(std::cmp::Ordering::Equal));

    Ok(FinanceSummary {
        expected_revenue,
        contracted_revenue,
        invoiced_revenue,
        collected_revenue,
        total_expenses,
        net_profit,
        outstanding_payments,
        currency,
        monthly_revenue,
        monthly_expenses,
        revenue_by_category,
        revenue_by_client,
    })
}
