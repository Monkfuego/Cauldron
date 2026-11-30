use crate::database::{log_activity, DbState};
use rusqlite::params;
use serde::{Deserialize, Serialize};
use tauri::State;

const BILLING_KEYRING_SERVICE: &str = "com.rexxos.desktop";

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PaymentLinkRecord {
    pub id: String,
    pub project_id: Option<String>,
    pub project_name: Option<String>,
    pub client_id: Option<String>,
    pub provider: String,
    pub external_id: String,
    pub short_url: String,
    pub amount: f64,
    pub currency: String,
    pub description: String,
    pub customer_name: String,
    pub customer_email: String,
    pub status: String,
    pub recorded_payment_id: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize)]
pub struct CreatePaymentLinkInput {
    pub project_id: Option<String>,
    pub client_id: Option<String>,
    pub provider: String,
    pub amount: f64,
    pub currency: String,
    pub description: String,
    pub customer_name: String,
    pub customer_email: String,
}

pub fn to_minor_units(amount: f64) -> i64 {
    (amount * 100.0).round() as i64
}

pub fn parse_cashfree_creds(raw: &str) -> Result<(&'static str, String, String), String> {
    let trimmed = raw.trim();
    let (base, rest) = if let Some(after) = trimmed.strip_prefix("sandbox:") {
        ("https://sandbox.cashfree.com/pg", after)
    } else {
        ("https://api.cashfree.com/pg", trimmed)
    };
    let (app_id, secret) = rest
        .split_once(':')
        .ok_or_else(|| "Cashfree key must be formatted as APP_ID:SECRET_KEY (or sandbox:APP_ID:SECRET_KEY)".to_string())?;
    Ok((base, app_id.trim().to_string(), secret.trim().to_string()))
}

fn get_billing_secret(provider: &str) -> Result<String, String> {
    let entry = keyring::Entry::new(BILLING_KEYRING_SERVICE, &format!("billing_key_{provider}"))
        .map_err(|e| format!("Keyring init failed: {e}"))?;
    entry
        .get_password()
        .map_err(|_| format!("No {provider} API credentials saved. Configure them in Finance -> Payment Links."))
}

#[tauri::command]
pub fn set_billing_credentials(provider: String, secret_value: String) -> Result<(), String> {
    let entry = keyring::Entry::new(BILLING_KEYRING_SERVICE, &format!("billing_key_{provider}"))
        .map_err(|e| format!("Keyring init failed: {e}"))?;
    if secret_value.trim().is_empty() {
        let _ = entry.delete_credential();
        return Ok(());
    }
    entry
        .set_password(secret_value.trim())
        .map_err(|e| format!("Failed to save billing key in OS credential store: {e}"))
}

#[tauri::command]
pub fn check_billing_credentials(provider: String) -> bool {
    get_billing_secret(&provider).map(|s| !s.trim().is_empty()).unwrap_or(false)
}

#[tauri::command]
pub fn list_payment_links(
    state: State<'_, DbState>,
    project_id: Option<String>,
) -> Result<Vec<PaymentLinkRecord>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let sql = if project_id.is_some() {
        "SELECT pl.id, pl.project_id, p.name, pl.client_id, pl.provider, pl.external_id, pl.short_url,
                pl.amount, pl.currency, pl.description, pl.customer_name, pl.customer_email,
                pl.status, pl.recorded_payment_id, pl.created_at, pl.updated_at
         FROM payment_links pl
         LEFT JOIN projects p ON p.id = pl.project_id
         WHERE pl.project_id = ?1
         ORDER BY pl.created_at DESC"
    } else {
        "SELECT pl.id, pl.project_id, p.name, pl.client_id, pl.provider, pl.external_id, pl.short_url,
                pl.amount, pl.currency, pl.description, pl.customer_name, pl.customer_email,
                pl.status, pl.recorded_payment_id, pl.created_at, pl.updated_at
         FROM payment_links pl
         LEFT JOIN projects p ON p.id = pl.project_id
         ORDER BY pl.created_at DESC"
    };
    let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
    let mapper = |r: &rusqlite::Row<'_>| {
        Ok(PaymentLinkRecord {
            id: r.get(0)?,
            project_id: r.get(1)?,
            project_name: r.get(2)?,
            client_id: r.get(3)?,
            provider: r.get(4)?,
            external_id: r.get(5)?,
            short_url: r.get(6)?,
            amount: r.get(7)?,
            currency: r.get(8)?,
            description: r.get(9)?,
            customer_name: r.get(10)?,
            customer_email: r.get(11)?,
            status: r.get(12)?,
            recorded_payment_id: r.get(13)?,
            created_at: r.get(14)?,
            updated_at: r.get(15)?,
        })
    };
    let items: Vec<PaymentLinkRecord> = match project_id {
        Some(pid) => stmt.query_map([pid], mapper).map_err(|e| e.to_string())?.filter_map(|r| r.ok()).collect(),
        None => stmt.query_map([], mapper).map_err(|e| e.to_string())?.filter_map(|r| r.ok()).collect(),
    };
    Ok(items)
}

#[tauri::command]
pub async fn create_payment_link(
    state: State<'_, DbState>,
    input: CreatePaymentLinkInput,
) -> Result<PaymentLinkRecord, String> {
    if input.amount <= 0.0 {
        return Err("Amount must be greater than zero".to_string());
    }
    let minor = to_minor_units(input.amount);
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?;

    let (external_id, short_url, status): (String, String, String) = match input.provider.as_str() {
        "cashfree" => {
            let creds = get_billing_secret("cashfree")?;
            let (base_url, app_id, secret_key) = parse_cashfree_creds(&creds)?;
            let link_id = format!("cauldron_{}", uuid::Uuid::new_v4().simple());
            let body = serde_json::json!({
                "link_id": link_id,
                "link_amount": input.amount,
                "link_currency": input.currency.to_uppercase(),
                "link_purpose": input.description,
                "customer_details": {
                    "customer_name": if input.customer_name.trim().is_empty() { "Client" } else { input.customer_name.trim() },
                    "customer_email": if input.customer_email.trim().is_empty() { "client@example.com" } else { input.customer_email.trim() },
                    "customer_phone": "9999999999"
                },
                "link_notify": {
                    "send_sms": false,
                    "send_email": !input.customer_email.trim().is_empty()
                }
            });
            let resp = client
                .post(format!("{base_url}/links"))
                .header("x-client-id", app_id)
                .header("x-client-secret", secret_key)
                .header("x-api-version", "2023-08-01")
                .json(&body)
                .send()
                .await
                .map_err(|e| format!("Cashfree request failed: {e}"))?;
            let text = resp.text().await.map_err(|e| e.to_string())?;
            let v: serde_json::Value = serde_json::from_str(&text)
                .map_err(|_| format!("Invalid Cashfree response: {text}"))?;
            if let Some(msg) = v.get("message").and_then(|m| m.as_str()) {
                if v.get("link_url").is_none() {
                    return Err(format!("Cashfree API error: {msg}"));
                }
            }
            let ext_id = v["link_id"].as_str().ok_or("Missing Cashfree link_id")?.to_string();
            let url = v["link_url"].as_str().ok_or("Missing Cashfree link_url")?.to_string();
            let st = v["link_status"].as_str().unwrap_or("ACTIVE").to_lowercase();
            (ext_id, url, st)
        }
        "razorpay" => {
            let creds = get_billing_secret("razorpay")?;
            let (key_id, key_secret) = creds
                .split_once(':')
                .ok_or_else(|| "Razorpay key must be formatted as KEY_ID:KEY_SECRET".to_string())?;
            let body = serde_json::json!({
                "amount": minor,
                "currency": input.currency.to_uppercase(),
                "description": input.description,
                "customer": {
                    "name": input.customer_name,
                    "email": input.customer_email,
                },
                "notify": { "email": !input.customer_email.trim().is_empty() },
                "reminder_enable": true
            });
            let resp = client
                .post("https://api.razorpay.com/v1/payment_links")
                .basic_auth(key_id.trim(), Some(key_secret.trim()))
                .json(&body)
                .send()
                .await
                .map_err(|e| format!("Razorpay request failed: {e}"))?;
            let text = resp.text().await.map_err(|e| e.to_string())?;
            let v: serde_json::Value = serde_json::from_str(&text)
                .map_err(|_| format!("Invalid Razorpay response: {text}"))?;
            if let Some(err) = v.get("error").and_then(|e| e.get("description")).and_then(|d| d.as_str()) {
                return Err(format!("Razorpay API error: {err}"));
            }
            let ext_id = v["id"].as_str().ok_or("Missing Razorpay link id")?.to_string();
            let url = v["short_url"].as_str().ok_or("Missing Razorpay short_url")?.to_string();
            let st = v["status"].as_str().unwrap_or("created").to_string();
            (ext_id, url, st)
        }
        "stripe" => {
            let secret = get_billing_secret("stripe")?;
            let form = [
                ("mode", "payment".to_string()),
                ("line_items[0][price_data][currency]", input.currency.to_lowercase()),
                ("line_items[0][price_data][unit_amount]", minor.to_string()),
                ("line_items[0][price_data][product_data][name]", input.description.clone()),
                ("line_items[0][quantity]", "1".to_string()),
                ("success_url", "https://example.com/payment-success".to_string()),
                ("cancel_url", "https://example.com/payment-cancelled".to_string()),
            ];
            let resp = client
                .post("https://api.stripe.com/v1/checkout/sessions")
                .bearer_auth(secret.trim())
                .form(&form)
                .send()
                .await
                .map_err(|e| format!("Stripe request failed: {e}"))?;
            let text = resp.text().await.map_err(|e| e.to_string())?;
            let v: serde_json::Value = serde_json::from_str(&text)
                .map_err(|_| format!("Invalid Stripe response: {text}"))?;
            if let Some(err) = v.get("error").and_then(|e| e.get("message")).and_then(|m| m.as_str()) {
                return Err(format!("Stripe API error: {err}"));
            }
            let ext_id = v["id"].as_str().ok_or("Missing Stripe session id")?.to_string();
            let url = v["url"].as_str().ok_or("Missing Stripe checkout url")?.to_string();
            let st = v["payment_status"].as_str().unwrap_or("unpaid").to_string();
            (ext_id, url, st)
        }
        _ => return Err(format!("Unsupported billing provider '{}'", input.provider)),
    };

    let id = uuid::Uuid::new_v4().to_string();
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO payment_links (
            id, project_id, client_id, provider, external_id, short_url, amount, currency,
            description, customer_name, customer_email, status
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
        params![
            id,
            input.project_id,
            input.client_id,
            input.provider,
            external_id,
            short_url,
            input.amount,
            input.currency.to_uppercase(),
            input.description,
            input.customer_name,
            input.customer_email,
            status
        ],
    )
    .map_err(|e| format!("Failed to store payment link: {e}"))?;

    drop(conn);
    list_payment_links(state, None)?
        .into_iter()
        .find(|l| l.id == id)
        .ok_or_else(|| "Created payment link not found".to_string())
}

#[tauri::command]
pub async fn check_payment_link_status(
    state: State<'_, DbState>,
    link_id: String,
) -> Result<PaymentLinkRecord, String> {
    let (provider, external_id, project_id, client_id, amount, currency, description, recorded_id) = {
        let conn = state.conn.lock().map_err(|e| e.to_string())?;
        conn.query_row(
            "SELECT provider, external_id, project_id, client_id, amount, currency, description, recorded_payment_id
             FROM payment_links WHERE id = ?1",
            [&link_id],
            |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, Option<String>>(2)?,
                    r.get::<_, Option<String>>(3)?,
                    r.get::<_, f64>(4)?,
                    r.get::<_, String>(5)?,
                    r.get::<_, String>(6)?,
                    r.get::<_, Option<String>>(7)?,
                ))
            },
        )
        .map_err(|_| "Payment link not found".to_string())?
    };

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?;

    let new_status: String = match provider.as_str() {
        "cashfree" => {
            let creds = get_billing_secret("cashfree")?;
            let (base_url, app_id, secret_key) = parse_cashfree_creds(&creds)?;
            let resp = client
                .get(format!("{base_url}/links/{external_id}"))
                .header("x-client-id", app_id)
                .header("x-client-secret", secret_key)
                .header("x-api-version", "2023-08-01")
                .send()
                .await
                .map_err(|e| format!("Cashfree status check failed: {e}"))?;
            let v: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
            v["link_status"].as_str().unwrap_or("ACTIVE").to_lowercase()
        }
        "razorpay" => {
            let creds = get_billing_secret("razorpay")?;
            let (key_id, key_secret) = creds
                .split_once(':')
                .ok_or_else(|| "Invalid Razorpay credentials format".to_string())?;
            let resp = client
                .get(format!("https://api.razorpay.com/v1/payment_links/{external_id}"))
                .basic_auth(key_id.trim(), Some(key_secret.trim()))
                .send()
                .await
                .map_err(|e| format!("Razorpay status check failed: {e}"))?;
            let v: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
            v["status"].as_str().unwrap_or("created").to_string()
        }
        "stripe" => {
            let secret = get_billing_secret("stripe")?;
            let resp = client
                .get(format!("https://api.stripe.com/v1/checkout/sessions/{external_id}"))
                .bearer_auth(secret.trim())
                .send()
                .await
                .map_err(|e| format!("Stripe status check failed: {e}"))?;
            let v: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
            v["payment_status"].as_str().unwrap_or("unpaid").to_string()
        }
        _ => return Err("Unsupported provider".to_string()),
    };

    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut final_recorded_id = recorded_id;
    if new_status.eq_ignore_ascii_case("paid") && final_recorded_id.is_none() {
        if let Some(ref pid) = project_id {
            let pay_id = uuid::Uuid::new_v4().to_string();
            let method = if provider == "razorpay" { "Razorpay Link" } else { "Stripe Checkout" };
            let _ = conn.execute(
                "INSERT INTO payments (id, project_id, client_id, amount, currency, payment_type, payment_method, reference_number, paid_at, notes)
                 VALUES (?1, ?2, ?3, ?4, ?5, 'Milestone', ?6, ?7, date('now'), ?8)",
                params![pay_id, pid, client_id, amount, currency, method, external_id, description],
            );
            let _ = log_activity(
                &conn,
                Some(pid),
                client_id.as_deref(),
                "payment",
                &pay_id,
                "paid",
                &format!("Auto-recorded {currency} {amount:.2} from {provider} link"),
            );
            final_recorded_id = Some(pay_id);
        }
    }

    conn.execute(
        "UPDATE payment_links SET status = ?2, recorded_payment_id = ?3, updated_at = datetime('now') WHERE id = ?1",
        params![link_id, new_status, final_recorded_id],
    )
    .map_err(|e| e.to_string())?;

    drop(conn);
    list_payment_links(state, None)?
        .into_iter()
        .find(|l| l.id == link_id)
        .ok_or_else(|| "Updated link not found".to_string())
}

pub fn parse_resend_creds(raw: &str) -> (String, String) {
    let trimmed = raw.trim();
    if let Some((from_email, api_key)) = trimmed.split_once('|') {
        if !from_email.trim().is_empty() && !api_key.trim().is_empty() {
            return (from_email.trim().to_string(), api_key.trim().to_string());
        }
    }
    ("Fernace Lab <onboarding@resend.dev>".to_string(), trimmed.to_string())
}

#[tauri::command]
pub async fn send_resend_email(
    to_email: String,
    subject: String,
    html_body: String,
) -> Result<String, String> {
    if to_email.trim().is_empty() {
        return Err("Recipient email address is required".to_string());
    }
    let raw = get_billing_secret("resend")?;
    let (from_addr, api_key) = parse_resend_creds(&raw);

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?;

    let payload = serde_json::json!({
        "from": from_addr,
        "to": [to_email.trim()],
        "subject": subject.trim(),
        "html": html_body,
    });

    let resp = client
        .post("https://api.resend.com/emails")
        .bearer_auth(api_key)
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("Resend request failed: {e}"))?;

    let text = resp.text().await.map_err(|e| e.to_string())?;
    let v: serde_json::Value =
        serde_json::from_str(&text).map_err(|_| format!("Invalid Resend response: {text}"))?;
    if let Some(id) = v.get("id").and_then(|i| i.as_str()) {
        return Ok(id.to_string());
    }
    let msg = v
        .get("message")
        .and_then(|m| m.as_str())
        .unwrap_or(&text);
    Err(format!("Resend API error: {msg}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_minor_units_and_cashfree_creds_parsing() {
        assert_eq!(to_minor_units(499.0), 49900);
        assert_eq!(to_minor_units(1299.99), 129999);
        let (prod_url, pid, psec) = parse_cashfree_creds("CF123:SEC456").unwrap();
        assert_eq!(prod_url, "https://api.cashfree.com/pg");
        assert_eq!(pid, "CF123");
        assert_eq!(psec, "SEC456");
        let (sbx_url, sid, ssec) = parse_cashfree_creds("sandbox:TEST123:SEC789").unwrap();
        assert_eq!(sbx_url, "https://sandbox.cashfree.com/pg");
        assert_eq!(sid, "TEST123");
        assert_eq!(ssec, "SEC789");

        let (from_def, k1) = parse_resend_creds("re_test_123");
        assert!(from_def.contains("onboarding@resend.dev"));
        assert_eq!(k1, "re_test_123");
        let (from_custom, k2) = parse_resend_creds("billing@fernacelab.com|re_live_456");
        assert_eq!(from_custom, "billing@fernacelab.com");
        assert_eq!(k2, "re_live_456");
    }
}
