use crate::database::log_activity;
use crate::database::DbState;
use rusqlite::params;
use serde::{Deserialize, Serialize};
use tauri::State;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct TaskTimeLog {
    pub id: String,
    pub task_id: String,
    pub project_id: String,
    pub duration_minutes: f64,
    pub notes: String,
    pub logged_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProjectAiUsage {
    pub total_tokens: i64,
    pub message_count: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct GitCommitItem {
    pub hash: String,
    pub author: String,
    pub date: String,
    pub message: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProjectGitStatus {
    pub is_repo: bool,
    pub branch: String,
    pub dirty_files: Vec<String>,
    pub recent_commits: Vec<GitCommitItem>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProjectCloudConfig {
    pub project_id: String,
    pub provider: String,
    pub account_or_profile: String,
    pub project_or_compartment_id: String,
    pub region: String,
    pub notes: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize)]
pub struct CloudActionOutput {
    pub command_label: String,
    pub success: bool,
    pub stdout: String,
    pub stderr: String,
}

#[derive(Debug, Serialize)]
pub struct SqlQueryResult {
    pub columns: Vec<String>,
    pub rows: Vec<Vec<String>>,
}

#[tauri::command]
pub fn list_task_time_logs(
    state: State<'_, DbState>,
    project_id: String,
) -> Result<Vec<TaskTimeLog>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, task_id, project_id, duration_minutes, notes, logged_at FROM task_time_logs WHERE project_id = ?1 ORDER BY logged_at DESC")
        .map_err(|e| e.to_string())?;
    let items = stmt
        .query_map([project_id], |r| {
            Ok(TaskTimeLog {
                id: r.get(0)?,
                task_id: r.get(1)?,
                project_id: r.get(2)?,
                duration_minutes: r.get(3)?,
                notes: r.get(4)?,
                logged_at: r.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    Ok(items)
}

#[tauri::command]
pub fn log_task_time(
    state: State<'_, DbState>,
    task_id: String,
    project_id: String,
    duration_minutes: f64,
    notes: String,
) -> Result<TaskTimeLog, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let id = uuid::Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO task_time_logs (id, task_id, project_id, duration_minutes, notes) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![id, task_id, project_id, duration_minutes, notes],
    )
    .map_err(|e| format!("Failed to log time: {e}"))?;

    let _ = log_activity(
        &conn,
        Some(&project_id),
        None,
        "time_log",
        &id,
        "logged",
        &format!("Logged {:.1} min on task", duration_minutes),
    );

    Ok(TaskTimeLog {
        id,
        task_id,
        project_id,
        duration_minutes,
        notes,
        logged_at: chrono::Utc::now().to_rfc3339(),
    })
}

#[tauri::command]
pub fn get_project_ai_usage(
    state: State<'_, DbState>,
    project_id: String,
) -> Result<ProjectAiUsage, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let (total_tokens, message_count): (i64, i64) = conn
        .query_row(
            "SELECT COALESCE(SUM(m.tokens_used), 0), COUNT(m.id)
             FROM ai_messages m
             JOIN ai_conversations c ON c.id = m.conversation_id
             WHERE c.project_id = ?1",
            [project_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .unwrap_or((0, 0));
    Ok(ProjectAiUsage {
        total_tokens,
        message_count,
    })
}

#[tauri::command]
pub fn get_project_git_status(folder_path: String) -> Result<ProjectGitStatus, String> {
    let dir = std::path::Path::new(&folder_path);
    if !dir.exists() || !dir.is_dir() {
        return Err("Project folder does not exist on disk".to_string());
    }

    let status_out = crate::commands::hide_console(std::process::Command::new("git"))
        .args(["status", "--short", "--branch"])
        .current_dir(dir)
        .output();

    let Ok(out) = status_out else {
        return Ok(ProjectGitStatus {
            is_repo: false,
            branch: String::new(),
            dirty_files: Vec::new(),
            recent_commits: Vec::new(),
        });
    };

    if !out.status.success() {
        return Ok(ProjectGitStatus {
            is_repo: false,
            branch: String::new(),
            dirty_files: Vec::new(),
            recent_commits: Vec::new(),
        });
    }

    let raw = String::from_utf8_lossy(&out.stdout);
    let mut lines = raw.lines();
    let branch_line = lines.next().unwrap_or("").trim_start_matches("## ").to_string();
    let dirty_files: Vec<String> = lines.map(|l| l.to_string()).collect();

    let log_out = crate::commands::hide_console(std::process::Command::new("git"))
        .args(["log", "-n", "10", "--pretty=format:%h|%an|%ad|%s", "--date=short"])
        .current_dir(dir)
        .output();

    let recent_commits = match log_out {
        Ok(lo) if lo.status.success() => String::from_utf8_lossy(&lo.stdout)
            .lines()
            .filter_map(|line| {
                let parts: Vec<&str> = line.splitn(4, '|').collect();
                if parts.len() == 4 {
                    Some(GitCommitItem {
                        hash: parts[0].to_string(),
                        author: parts[1].to_string(),
                        date: parts[2].to_string(),
                        message: parts[3].to_string(),
                    })
                } else {
                    None
                }
            })
            .collect(),
        _ => Vec::new(),
    };

    Ok(ProjectGitStatus {
        is_repo: true,
        branch: branch_line,
        dirty_files,
        recent_commits,
    })
}

#[derive(Debug, Serialize)]
pub struct GitGraphOverview {
    pub is_repo: bool,
    pub graph_lines: Vec<String>,
    pub branches: Vec<String>,
    pub remotes: Vec<String>,
    pub stashes: Vec<String>,
    pub pull_requests: Vec<serde_json::Value>,
}

#[tauri::command]
pub async fn get_project_git_graph(folder_path: String) -> GitGraphOverview {
    tokio::task::spawn_blocking(move || {
        let dir = std::path::Path::new(&folder_path);
        if folder_path.trim().is_empty() || !dir.exists() || !dir.is_dir() {
            return GitGraphOverview {
                is_repo: false,
                graph_lines: Vec::new(),
                branches: Vec::new(),
                remotes: Vec::new(),
                stashes: Vec::new(),
                pull_requests: Vec::new(),
            };
        }

        let run_git = |args: &[&str]| -> Vec<String> {
            match crate::commands::hide_console(std::process::Command::new("git")).args(args).current_dir(dir).output() {
                Ok(out) if out.status.success() => String::from_utf8_lossy(&out.stdout)
                    .lines()
                    .map(|l| l.to_string())
                    .collect(),
                _ => Vec::new(),
            }
        };

        let check = crate::commands::hide_console(std::process::Command::new("git"))
            .args(["rev-parse", "--is-inside-work-tree"])
            .current_dir(dir)
            .output();
        if !matches!(check, Ok(o) if o.status.success()) {
            return GitGraphOverview {
                is_repo: false,
                graph_lines: Vec::new(),
                branches: Vec::new(),
                remotes: Vec::new(),
                stashes: Vec::new(),
                pull_requests: Vec::new(),
            };
        }

        let graph_lines = run_git(&["log", "--all", "--graph", "--decorate", "--oneline", "-n", "40"]);
        let branches = run_git(&["branch", "-a"]);
        let remotes = run_git(&["remote", "-v"]);
        let stashes = run_git(&["stash", "list"]);

        let pull_requests = match crate::commands::hide_console(std::process::Command::new("gh"))
            .args(["pr", "list", "--limit", "10", "--json", "number,title,state,url,headRefName"])
            .current_dir(dir)
            .output()
        {
            Ok(out) if out.status.success() => {
                serde_json::from_slice::<Vec<serde_json::Value>>(&out.stdout).unwrap_or_default()
            }
            _ => Vec::new(),
        };

        GitGraphOverview {
            is_repo: true,
            graph_lines,
            branches,
            remotes,
            stashes,
            pull_requests,
        }
    })
    .await
    .unwrap_or(GitGraphOverview {
        is_repo: false,
        graph_lines: Vec::new(),
        branches: Vec::new(),
        remotes: Vec::new(),
        stashes: Vec::new(),
        pull_requests: Vec::new(),
    })
}

#[tauri::command]
pub async fn run_git_action(
    folder_path: String,
    action: String,
    arg: Option<String>,
) -> Result<CloudActionOutput, String> {
    tokio::task::spawn_blocking(move || {
        let dir = std::path::Path::new(&folder_path);
        if folder_path.trim().is_empty() || !dir.exists() || !dir.is_dir() {
            return Err("Project folder does not exist on disk".to_string());
        }
        let val = arg.unwrap_or_default().trim().to_string();
        let (bin, args): (&str, Vec<String>) = match action.as_str() {
            "init" => ("git", vec!["init".into()]),
            "stage_all" => ("git", vec!["add".into(), "-A".into()]),
            "commit" => {
                if val.is_empty() {
                    return Err("Commit message is required".to_string());
                }
                ("git", vec!["commit".into(), "-m".into(), val])
            }
            "pull" => ("git", vec!["pull".into()]),
            "push" => ("git", vec!["push".into()]),
            "create_branch" => {
                if val.is_empty() {
                    return Err("Branch name is required".to_string());
                }
                ("git", vec!["checkout".into(), "-b".into(), val])
            }
            "checkout" => {
                if val.is_empty() {
                    return Err("Branch name is required".to_string());
                }
                ("git", vec!["checkout".into(), val])
            }
            "stash" => ("git", vec!["stash".into()]),
            "stash_pop" => ("git", vec!["stash".into(), "pop".into()]),
            "gh_pr_create" => ("gh", vec!["pr".into(), "create".into(), "--fill".into()]),
            "gh_repo_view" => ("gh", vec!["repo".into(), "view".into(), "--web".into()]),
            _ => return Err(format!("Unsupported git action '{action}'")),
        };

        let label = format!("{bin} {}", args.join(" "));
        let out = crate::commands::hide_console(std::process::Command::new(bin))
            .args(&args)
            .current_dir(dir)
            .output()
            .map_err(|e| format!("Failed to run '{label}': {e}"))?;

        Ok(CloudActionOutput {
            command_label: label,
            success: out.status.success(),
            stdout: String::from_utf8_lossy(&out.stdout).to_string(),
            stderr: String::from_utf8_lossy(&out.stderr).to_string(),
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn get_project_cloud_config(
    state: State<'_, DbState>,
    project_id: String,
) -> Result<ProjectCloudConfig, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let res = conn.query_row(
        "SELECT project_id, provider, account_or_profile, project_or_compartment_id, region, notes, updated_at
         FROM project_cloud_configs WHERE project_id = ?1",
        [&project_id],
        |r| {
            Ok(ProjectCloudConfig {
                project_id: r.get(0)?,
                provider: r.get(1)?,
                account_or_profile: r.get(2)?,
                project_or_compartment_id: r.get(3)?,
                region: r.get(4)?,
                notes: r.get(5)?,
                updated_at: r.get(6)?,
            })
        },
    );
    match res {
        Ok(cfg) => Ok(cfg),
        Err(_) => Ok(ProjectCloudConfig {
            project_id,
            provider: "none".to_string(),
            account_or_profile: String::new(),
            project_or_compartment_id: String::new(),
            region: String::new(),
            notes: String::new(),
            updated_at: String::new(),
        }),
    }
}

#[tauri::command]
pub fn save_project_cloud_config(
    state: State<'_, DbState>,
    project_id: String,
    provider: String,
    account_or_profile: String,
    project_or_compartment_id: String,
    region: String,
    notes: String,
) -> Result<ProjectCloudConfig, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO project_cloud_configs (project_id, provider, account_or_profile, project_or_compartment_id, region, notes, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, datetime('now'))
         ON CONFLICT(project_id) DO UPDATE SET
            provider=excluded.provider, account_or_profile=excluded.account_or_profile,
            project_or_compartment_id=excluded.project_or_compartment_id,
            region=excluded.region, notes=excluded.notes, updated_at=datetime('now')",
        params![project_id, provider, account_or_profile, project_or_compartment_id, region, notes],
    )
    .map_err(|e| format!("Failed to save cloud config: {e}"))?;

    Ok(ProjectCloudConfig {
        project_id,
        provider,
        account_or_profile,
        project_or_compartment_id,
        region,
        notes,
        updated_at: chrono::Utc::now().to_rfc3339(),
    })
}

#[tauri::command]
pub fn run_cloud_readonly_command(
    provider: String,
    action: String,
    target_id: String,
    region: String,
) -> Result<CloudActionOutput, String> {
    // Strictly allowlisted read-only GCP & OCI commands — never arbitrary shell
    let (bin, args): (&str, Vec<String>) = match (provider.as_str(), action.as_str()) {
        ("gcp", "list_projects") => ("gcloud", vec!["projects".into(), "list".into(), "--format=table(projectId,name)".into()]),
        ("gcp", "list_cloud_run") => {
            let mut a = vec!["run".into(), "services".into(), "list".into()];
            if !target_id.trim().is_empty() {
                a.push(format!("--project={}", target_id.trim()));
            }
            if !region.trim().is_empty() {
                a.push(format!("--region={}", region.trim()));
            }
            ("gcloud", a)
        }
        ("gcp", "list_buckets") => {
            let mut a = vec!["storage".into(), "buckets".into(), "list".into(), "--format=table(name,location)".into()];
            if !target_id.trim().is_empty() {
                a.push(format!("--project={}", target_id.trim()));
            }
            ("gcloud", a)
        }
        ("oci", "list_compartments") => ("oci", vec!["iam".into(), "compartment".into(), "list".into(), "--output".into(), "table".into()]),
        ("oci", "list_buckets") => {
            let mut a = vec!["os".into(), "bucket".into(), "list".into(), "--output".into(), "table".into()];
            if !target_id.trim().is_empty() {
                a.push("--compartment-id".into());
                a.push(target_id.trim().to_string());
            }
            ("oci", a)
        }
        ("oci", "list_autonomous_db") => {
            let mut a = vec!["db".into(), "autonomous-database".into(), "list".into(), "--output".into(), "table".into()];
            if !target_id.trim().is_empty() {
                a.push("--compartment-id".into());
                a.push(target_id.trim().to_string());
            }
            ("oci", a)
        }
        ("aws", "whoami") => ("aws", vec!["sts".into(), "get-caller-identity".into(), "--output".into(), "table".into()]),
        ("aws", "list_s3") => ("aws", vec!["s3".into(), "ls".into()]),
        ("aws", "list_lambda") => {
            let mut a = vec!["lambda".into(), "list-functions".into(), "--output".into(), "table".into()];
            if !region.trim().is_empty() {
                a.push("--region".into());
                a.push(region.trim().to_string());
            }
            ("aws", a)
        }
        ("aws", "list_ec2") => {
            let mut a = vec![
                "ec2".into(),
                "describe-instances".into(),
                "--query".into(),
                "Reservations[].Instances[].{ID:InstanceId,Type:InstanceType,State:State.Name}".into(),
                "--output".into(),
                "table".into(),
            ];
            if !region.trim().is_empty() {
                a.push("--region".into());
                a.push(region.trim().to_string());
            }
            ("aws", a)
        }
        _ => return Err(format!("Unsupported read-only cloud action: {provider}/{action}")),
    };

    let label = format!("{bin} {}", args.join(" "));
    #[cfg(target_os = "windows")]
    let out = crate::commands::hide_console(std::process::Command::new("cmd"))
        .arg("/C")
        .arg(bin)
        .args(&args)
        .output();
    #[cfg(not(target_os = "windows"))]
    let out = std::process::Command::new(bin).args(&args).output();

    let output = out.map_err(|e| format!("Failed to execute '{bin}': {e}"))?;
    Ok(CloudActionOutput {
        command_label: label,
        success: output.status.success(),
        stdout: String::from_utf8_lossy(&output.stdout).to_string(),
        stderr: String::from_utf8_lossy(&output.stderr).to_string(),
    })
}

#[tauri::command]
pub fn run_readonly_sqlite_query(
    state: State<'_, DbState>,
    sql: String,
) -> Result<SqlQueryResult, String> {
    let trimmed = sql.trim();
    let upper = trimmed.to_uppercase();
    if trimmed.contains(';') {
        return Err("Multiple SQL statements (';') are not permitted in read-only query mode.".to_string());
    }
    if !(upper.starts_with("SELECT") || upper.starts_with("PRAGMA") || upper.starts_with("WITH")) {
        return Err("Only read-only SELECT, WITH, or PRAGMA queries are allowed.".to_string());
    }
    for forbidden in ["INSERT", "UPDATE", "DELETE", "DROP", "ALTER", "ATTACH", "DETACH", "REPLACE", "CREATE", "VACUUM", "REINDEX"] {
        if upper.split(|c: char| !c.is_ascii_alphanumeric() && c != '_').any(|tok| tok == forbidden) {
            return Err(format!("Forbidden SQL keyword detected: {forbidden}"));
        }
    }

    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let _ = conn.execute_batch("PRAGMA query_only = ON;");
    let exec_res = (|| -> Result<SqlQueryResult, String> {
        let mut stmt = conn.prepare(trimmed).map_err(|e| format!("SQL error: {e}"))?;
        let col_count = stmt.column_count();
        let columns: Vec<String> = (0..col_count)
            .map(|i| stmt.column_name(i).unwrap_or("col").to_string())
            .collect();

        let rows = stmt
            .query_map([], |row| {
                let mut vals = Vec::with_capacity(col_count);
                for i in 0..col_count {
                    let v = row.get_ref(i)?;
                    let s = match v {
                        rusqlite::types::ValueRef::Null => "NULL".to_string(),
                        rusqlite::types::ValueRef::Integer(n) => n.to_string(),
                        rusqlite::types::ValueRef::Real(f) => f.to_string(),
                        rusqlite::types::ValueRef::Text(t) => String::from_utf8_lossy(t).to_string(),
                        rusqlite::types::ValueRef::Blob(b) => format!("<{} bytes>", b.len()),
                    };
                    vals.push(s);
                }
                Ok(vals)
            })
            .map_err(|e| format!("Query execution failed: {e}"))?
            .filter_map(|r| r.ok())
            .take(250)
            .collect();

        Ok(SqlQueryResult { columns, rows })
    })();
    let _ = conn.execute_batch("PRAGMA query_only = OFF;");
    exec_res
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PortfolioItem {
    pub id: String,
    pub project_id: Option<String>,
    pub title: String,
    pub slug: String,
    pub category: String,
    pub summary: String,
    pub tech_stack: Vec<String>,
    pub live_url: String,
    pub repo_url: String,
    pub metrics_highlight: String,
    pub featured: bool,
    pub published: bool,
    pub sort_order: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[tauri::command]
pub fn list_portfolio_items(state: State<'_, DbState>) -> Result<Vec<PortfolioItem>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT id, project_id, title, slug, category, summary, tech_stack_json,
                    live_url, repo_url, metrics_highlight, featured, published, sort_order, created_at, updated_at
             FROM portfolio_items ORDER BY featured DESC, sort_order ASC, updated_at DESC",
        )
        .map_err(|e| e.to_string())?;
    let items = stmt
        .query_map([], |r| {
            let stack_str: String = r.get(6)?;
            Ok(PortfolioItem {
                id: r.get(0)?,
                project_id: r.get(1)?,
                title: r.get(2)?,
                slug: r.get(3)?,
                category: r.get(4)?,
                summary: r.get(5)?,
                tech_stack: serde_json::from_str(&stack_str).unwrap_or_default(),
                live_url: r.get(7)?,
                repo_url: r.get(8)?,
                metrics_highlight: r.get(9)?,
                featured: r.get::<_, i64>(10)? != 0,
                published: r.get::<_, i64>(11)? != 0,
                sort_order: r.get(12)?,
                created_at: r.get(13)?,
                updated_at: r.get(14)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    Ok(items)
}

#[derive(Debug, Deserialize)]
pub struct SavePortfolioItemInput {
    pub id: Option<String>,
    pub project_id: Option<String>,
    pub title: String,
    pub slug: String,
    pub category: String,
    pub summary: String,
    pub tech_stack: Vec<String>,
    pub live_url: String,
    pub repo_url: String,
    pub metrics_highlight: String,
    pub featured: bool,
    pub published: bool,
}

#[tauri::command]
pub fn save_portfolio_item(
    state: State<'_, DbState>,
    input: SavePortfolioItemInput,
) -> Result<PortfolioItem, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let id = input.id.unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
    let stack_json = serde_json::to_string(&input.tech_stack).unwrap_or_else(|_| "[]".to_string());

    conn.execute(
        "INSERT INTO portfolio_items (
            id, project_id, title, slug, category, summary, tech_stack_json,
            live_url, repo_url, metrics_highlight, featured, published
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
         ON CONFLICT(id) DO UPDATE SET
            project_id=excluded.project_id, title=excluded.title, slug=excluded.slug,
            category=excluded.category, summary=excluded.summary, tech_stack_json=excluded.tech_stack_json,
            live_url=excluded.live_url, repo_url=excluded.repo_url,
            metrics_highlight=excluded.metrics_highlight, featured=excluded.featured,
            published=excluded.published, updated_at=datetime('now')",
        params![
            id,
            input.project_id,
            input.title,
            input.slug,
            input.category,
            input.summary,
            stack_json,
            input.live_url,
            input.repo_url,
            input.metrics_highlight,
            if input.featured { 1 } else { 0 },
            if input.published { 1 } else { 0 },
        ],
    )
    .map_err(|e| format!("Failed to save portfolio item: {e}"))?;

    drop(conn);
    let list = list_portfolio_items(state)?;
    list.into_iter()
        .find(|i| i.id == id)
        .ok_or_else(|| "Portfolio item not found".to_string())
}

#[tauri::command]
pub fn delete_portfolio_item(state: State<'_, DbState>, id: String) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM portfolio_items WHERE id = ?1", [&id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn run_hosting_command(
    folder_path: String,
    provider: String,
    action: String,
) -> Result<CloudActionOutput, String> {
    let (bin, args): (&str, Vec<&str>) = match (provider.as_str(), action.as_str()) {
        ("aws", "whoami") => ("aws", vec!["sts", "get-caller-identity", "--output", "json"]),
        ("aws", "s3_ls") => ("aws", vec!["s3", "ls"]),
        ("aws", "ecs_ls") => ("aws", vec!["ecs", "list-clusters", "--output", "json"]),
        ("aws", "sam_deploy") => ("sam", vec!["deploy", "--no-confirm-changeset"]),
        ("vercel", "whoami") => ("vercel", vec!["whoami"]),
        ("vercel", "ls") => ("vercel", vec!["ls"]),
        ("vercel", "env_ls") => ("vercel", vec!["env", "ls"]),
        ("vercel", "deploy_preview") => ("vercel", vec!["--yes"]),
        ("vercel", "deploy_prod") => ("vercel", vec!["--prod", "--yes"]),
        ("netlify", "status") => ("netlify", vec!["status"]),
        _ => return Err(format!("Unsupported hosting action: {provider}/{action}")),
    };

    let dir = std::path::Path::new(&folder_path);
    if !folder_path.trim().is_empty() && (!dir.exists() || !dir.is_dir()) {
        return Err("Project folder does not exist on disk".to_string());
    }

    let label = format!("{bin} {}", args.join(" "));
    #[cfg(target_os = "windows")]
    let mut cmd = {
        let fresh_path = crate::commands::ai_fs_commands::resolve_fresh_windows_path();
        let mut c = crate::commands::hide_console(std::process::Command::new("cmd"));
        c.arg("/C").arg(bin).args(&args);
        if !fresh_path.is_empty() {
            c.env("PATH", fresh_path);
        }
        c
    };
    #[cfg(not(target_os = "windows"))]
    let mut cmd = {
        let mut c = std::process::Command::new(bin);
        c.args(&args);
        c
    };

    if !folder_path.trim().is_empty() {
        cmd.current_dir(dir);
    }

    let out = cmd.output().map_err(|e| format!("Failed to run '{bin}': {e}"))?;
    Ok(CloudActionOutput {
        command_label: label,
        success: out.status.success(),
        stdout: String::from_utf8_lossy(&out.stdout).to_string(),
        stderr: String::from_utf8_lossy(&out.stderr).to_string(),
    })
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct WorkflowBoardRecord {
    pub id: String,
    pub project_id: Option<String>,
    pub name: String,
    pub description: String,
    pub nodes_json: String,
    pub edges_json: String,
    pub last_analysis_json: String,
    pub created_at: String,
    pub updated_at: String,
}

#[tauri::command]
pub fn list_workflow_boards(state: State<'_, DbState>) -> Result<Vec<WorkflowBoardRecord>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT id, project_id, name, description, nodes_json, edges_json, last_analysis_json, created_at, updated_at
             FROM workflow_boards ORDER BY updated_at DESC",
        )
        .map_err(|e| e.to_string())?;
    let items = stmt
        .query_map([], |r| {
            Ok(WorkflowBoardRecord {
                id: r.get(0)?,
                project_id: r.get(1)?,
                name: r.get(2)?,
                description: r.get(3)?,
                nodes_json: r.get(4)?,
                edges_json: r.get(5)?,
                last_analysis_json: r.get(6)?,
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
pub fn save_workflow_board(
    state: State<'_, DbState>,
    id: Option<String>,
    project_id: Option<String>,
    name: String,
    description: String,
    nodes_json: String,
    edges_json: String,
    last_analysis_json: String,
) -> Result<WorkflowBoardRecord, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let board_id = id.unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
    conn.execute(
        "INSERT INTO workflow_boards (id, project_id, name, description, nodes_json, edges_json, last_analysis_json)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
         ON CONFLICT(id) DO UPDATE SET
            project_id=excluded.project_id, name=excluded.name, description=excluded.description,
            nodes_json=excluded.nodes_json, edges_json=excluded.edges_json,
            last_analysis_json=excluded.last_analysis_json, updated_at=datetime('now')",
        params![board_id, project_id, name, description, nodes_json, edges_json, last_analysis_json],
    )
    .map_err(|e| format!("Failed to save workflow board: {e}"))?;

    drop(conn);
    let list = list_workflow_boards(state)?;
    list.into_iter()
        .find(|b| b.id == board_id)
        .ok_or_else(|| "Board not found".to_string())
}

#[tauri::command]
pub fn delete_workflow_board(state: State<'_, DbState>, id: String) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM workflow_boards WHERE id = ?1", [&id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProjectEnvVar {
    pub id: String,
    pub project_id: String,
    pub environment: String,
    pub var_key: String,
    pub var_value: String,
    pub is_secret: bool,
    pub updated_at: String,
}

const ENV_KEYRING_SERVICE: &str = "com.rexxos.desktop";
const KEYRING_SENTINEL: &str = "__KEYRING__";

fn set_env_keyring_secret(id: &str, value: &str) -> Result<(), String> {
    let entry = keyring::Entry::new(ENV_KEYRING_SERVICE, &format!("env_vault_{id}"))
        .map_err(|e| format!("Keyring init failed: {e}"))?;
    entry
        .set_password(value)
        .map_err(|e| format!("Failed to store secret in OS credential store: {e}"))
}

fn get_env_keyring_secret(id: &str) -> Option<String> {
    let entry = keyring::Entry::new(ENV_KEYRING_SERVICE, &format!("env_vault_{id}")).ok()?;
    entry.get_password().ok()
}

fn delete_env_keyring_secret(id: &str) {
    if let Ok(entry) = keyring::Entry::new(ENV_KEYRING_SERVICE, &format!("env_vault_{id}")) {
        let _ = entry.delete_credential();
    }
}

#[tauri::command]
pub fn list_project_env_vars(
    state: State<'_, DbState>,
    project_id: String,
) -> Result<Vec<ProjectEnvVar>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT id, project_id, environment, var_key, var_value, is_secret, updated_at
             FROM project_env_vars WHERE project_id = ?1 ORDER BY environment ASC, var_key ASC",
        )
        .map_err(|e| e.to_string())?;
    let items = stmt
        .query_map([project_id], |r| {
            let id: String = r.get(0)?;
            let raw_val: String = r.get(4)?;
            let is_secret = r.get::<_, i64>(5)? != 0;
            let resolved_val = if raw_val == KEYRING_SENTINEL {
                get_env_keyring_secret(&id).unwrap_or_default()
            } else {
                raw_val
            };
            Ok(ProjectEnvVar {
                id,
                project_id: r.get(1)?,
                environment: r.get(2)?,
                var_key: r.get(3)?,
                var_value: resolved_val,
                is_secret,
                updated_at: r.get(6)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();
    Ok(items)
}

#[tauri::command]
pub fn save_project_env_var(
    state: State<'_, DbState>,
    project_id: String,
    environment: String,
    var_key: String,
    var_value: String,
    is_secret: bool,
) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    let existing_id: Option<String> = conn
        .query_row(
            "SELECT id FROM project_env_vars WHERE project_id = ?1 AND environment = ?2 AND var_key = ?3",
            params![&project_id, &environment, var_key.trim()],
            |r| r.get(0),
        )
        .ok();
    let id = existing_id.unwrap_or_else(|| uuid::Uuid::new_v4().to_string());

    let stored_val = if is_secret {
        set_env_keyring_secret(&id, &var_value)?;
        KEYRING_SENTINEL.to_string()
    } else {
        delete_env_keyring_secret(&id);
        var_value
    };

    conn.execute(
        "INSERT INTO project_env_vars (id, project_id, environment, var_key, var_value, is_secret)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT(project_id, environment, var_key) DO UPDATE SET
            var_value=excluded.var_value, is_secret=excluded.is_secret, updated_at=datetime('now')",
        params![id, project_id, environment, var_key.trim(), stored_val, if is_secret { 1 } else { 0 }],
    )
    .map_err(|e| format!("Failed to save env var: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn delete_project_env_var(state: State<'_, DbState>, id: String) -> Result<(), String> {
    delete_env_keyring_secret(&id);
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM project_env_vars WHERE id = ?1", [&id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[derive(Debug, Deserialize)]
pub struct MockEndpointDef {
    pub method: String,
    pub path: String,
    pub status: u16,
    pub body: String,
}

static MOCK_SERVER_STATE: std::sync::OnceLock<
    std::sync::Mutex<Option<(String, tokio::sync::oneshot::Sender<()>)>>,
> = std::sync::OnceLock::new();

pub fn http_reason_phrase(status: u16) -> &'static str {
    match status {
        200 => "OK",
        201 => "Created",
        204 => "No Content",
        400 => "Bad Request",
        401 => "Unauthorized",
        403 => "Forbidden",
        404 => "Not Found",
        409 => "Conflict",
        422 => "Unprocessable Entity",
        429 => "Too Many Requests",
        500 => "Internal Server Error",
        502 => "Bad Gateway",
        503 => "Service Unavailable",
        _ => "OK",
    }
}

pub fn mock_route_matches(pattern: &str, request_path: &str) -> bool {
    if pattern == request_path {
        return true;
    }
    let pat_segs: Vec<&str> = pattern.trim_matches('/').split('/').collect();
    let req_segs: Vec<&str> = request_path.trim_matches('/').split('/').collect();
    if pat_segs.len() != req_segs.len() {
        return false;
    }
    pat_segs
        .iter()
        .zip(req_segs.iter())
        .all(|(p, r)| p.starts_with(':') || (p.starts_with('{') && p.ends_with('}')) || p == r)
}

#[tauri::command]
pub async fn start_mock_server(
    port: u16,
    endpoints: Vec<MockEndpointDef>,
) -> Result<String, String> {
    let lock = MOCK_SERVER_STATE.get_or_init(|| std::sync::Mutex::new(None));
    if let Ok(mut guard) = lock.lock() {
        if let Some((_, tx)) = guard.take() {
            let _ = tx.send(());
        }
    }

    let addr = format!("127.0.0.1:{port}");
    let url = format!("http://{addr}");
    let listener = tokio::net::TcpListener::bind(&addr)
        .await
        .map_err(|e| format!("Failed to bind mock server on {addr}: {e}"))?;

    let (tx, mut rx) = tokio::sync::oneshot::channel::<()>();
    if let Ok(mut guard) = lock.lock() {
        *guard = Some((url.clone(), tx));
    }

    let routes = std::sync::Arc::new(endpoints);
    tokio::spawn(async move {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        loop {
            tokio::select! {
                _ = &mut rx => break,
                accepted = listener.accept() => {
                    let Ok((mut socket, _)) = accepted else { continue };
                    let routes = routes.clone();
                    tokio::spawn(async move {
                        let mut buf = [0u8; 4096];
                        let n = socket.read(&mut buf).await.unwrap_or(0);
                        let req_str = String::from_utf8_lossy(&buf[..n]);
                        let first_line = req_str.lines().next().unwrap_or("");
                        let mut parts = first_line.split_whitespace();
                        let method = parts.next().unwrap_or("GET").to_uppercase();
                        let raw_path = parts.next().unwrap_or("/");
                        let path = raw_path.split('?').next().unwrap_or("/");

                        if method == "OPTIONS" {
                            let preflight = "HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS\r\nAccess-Control-Allow-Headers: *\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
                            let _ = socket.write_all(preflight.as_bytes()).await;
                            return;
                        }

                        let matched = routes.iter().find(|r| {
                            r.method.eq_ignore_ascii_case(&method) && mock_route_matches(&r.path, path)
                        });

                        let (status, body) = match matched {
                            Some(ep) => (ep.status, ep.body.clone()),
                            None => (
                                404,
                                serde_json::json!({ "error": "Mock route not found", "method": method, "path": path }).to_string(),
                            ),
                        };

                        let reason = http_reason_phrase(status);
                        let resp = format!(
                            "HTTP/1.1 {status} {reason}\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                            body.len(),
                            body
                        );
                        let _ = socket.write_all(resp.as_bytes()).await;
                    });
                }
            }
        }
    });

    Ok(url)
}

#[tauri::command]
pub fn stop_mock_server() -> Result<(), String> {
    let lock = MOCK_SERVER_STATE.get_or_init(|| std::sync::Mutex::new(None));
    if let Ok(mut guard) = lock.lock() {
        if let Some((_, tx)) = guard.take() {
            let _ = tx.send(());
        }
    }
    Ok(())
}

#[tauri::command]
pub fn get_mock_server_status() -> Option<String> {
    let lock = MOCK_SERVER_STATE.get_or_init(|| std::sync::Mutex::new(None));
    lock.lock().ok().and_then(|g| g.as_ref().map(|(u, _)| u.clone()))
}

#[tauri::command]
pub fn run_infra_readonly_command(action: String, folder_path: String) -> Result<CloudActionOutput, String> {
    let (bin, args): (&str, Vec<&str>) = match action.as_str() {
        "docker_ps" => ("docker", vec!["ps", "--format", "table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}"]),
        "docker_images" => ("docker", vec!["images", "--format", "table {{.Repository}}\t{{.Tag}}\t{{.Size}}"]),
        "docker_compose_ps" => ("docker", vec!["compose", "ps"]),
        "docker_compose_up" => ("docker", vec!["compose", "up", "-d"]),
        "docker_compose_down" => ("docker", vec!["compose", "down"]),
        "kubectl_context" => ("kubectl", vec!["config", "current-context"]),
        "kubectl_nodes" => ("kubectl", vec!["get", "nodes"]),
        "kubectl_pods" => ("kubectl", vec!["get", "pods", "-A"]),
        "kubectl_svc" => ("kubectl", vec!["get", "svc", "-A"]),
        "kubectl_events" => ("kubectl", vec!["get", "events", "-A", "--sort-by=.lastTimestamp"]),
        _ => return Err(format!("Unsupported infra action '{action}'")),
    };

    let label = format!("{bin} {}", args.join(" "));
    #[cfg(target_os = "windows")]
    let mut cmd = {
        let fresh_path = crate::commands::ai_fs_commands::resolve_fresh_windows_path();
        let mut c = crate::commands::hide_console(std::process::Command::new("cmd"));
        c.arg("/C").arg(bin).args(&args);
        if !fresh_path.is_empty() {
            c.env("PATH", fresh_path);
        }
        c
    };
    #[cfg(not(target_os = "windows"))]
    let mut cmd = {
        let mut c = std::process::Command::new(bin);
        c.args(&args);
        c
    };

    if !folder_path.trim().is_empty() {
        let p = std::path::Path::new(folder_path.trim());
        if p.exists() && p.is_dir() {
            cmd.current_dir(p);
        }
    }

    let out = cmd.output().map_err(|e| format!("Failed to execute '{label}': {e}"))?;
    Ok(CloudActionOutput {
        command_label: label,
        success: out.status.success(),
        stdout: String::from_utf8_lossy(&out.stdout).to_string(),
        stderr: String::from_utf8_lossy(&out.stderr).to_string(),
    })
}

#[tauri::command]
pub async fn run_terraform_command(action: String, folder_path: String) -> Result<CloudActionOutput, String> {
    let args: Vec<&'static str> = match action.as_str() {
        "version" => vec!["version"],
        "init" => vec!["init", "-no-color"],
        "fmt" => vec!["fmt", "-recursive"],
        "validate" => vec!["validate", "-no-color"],
        "plan" => vec!["plan", "-no-color"],
        "apply" => vec!["apply", "-auto-approve", "-no-color"],
        "destroy" => vec!["destroy", "-auto-approve", "-no-color"],
        "output" => vec!["output", "-no-color"],
        "state_list" => vec!["state", "list"],
        _ => return Err(format!("Unsupported Terraform action '{action}'")),
    };

    if action != "version" {
        let p = std::path::Path::new(folder_path.trim());
        if folder_path.trim().is_empty() || !p.exists() || !p.is_dir() {
            return Err("Select a valid target folder on disk before running Terraform.".to_string());
        }
    }

    let label = format!("terraform {}", args.join(" "));
    tokio::task::spawn_blocking(move || {
        #[cfg(target_os = "windows")]
        let mut cmd = {
            let fresh_path = crate::commands::ai_fs_commands::resolve_fresh_windows_path();
            let mut c = crate::commands::hide_console(std::process::Command::new("cmd"));
            c.arg("/C").arg("terraform").args(&args);
            if !fresh_path.is_empty() {
                c.env("PATH", fresh_path);
            }
            c
        };
        #[cfg(not(target_os = "windows"))]
        let mut cmd = {
            let mut c = std::process::Command::new("terraform");
            c.args(&args);
            c
        };

        if !folder_path.trim().is_empty() {
            let p = std::path::Path::new(folder_path.trim());
            if p.exists() && p.is_dir() {
                cmd.current_dir(p);
            }
        }

        let out = cmd
            .output()
            .map_err(|e| format!("Failed to execute '{label}': {e}"))?;
        Ok(CloudActionOutput {
            command_label: label,
            success: out.status.success(),
            stdout: String::from_utf8_lossy(&out.stdout).to_string(),
            stderr: String::from_utf8_lossy(&out.stderr).to_string(),
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn set_discord_presence(
    client_id: String,
    details: String,
    state: String,
    large_image: Option<String>,
) -> Result<bool, String> {
    tokio::task::spawn_blocking(move || {
        crate::services::discord_rpc::update_presence(
            &client_id,
            &details,
            &state,
            large_image.as_deref().unwrap_or("cauldron"),
        )
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn clear_discord_presence() -> Result<(), String> {
    crate::services::discord_rpc::clear_presence()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_mock_route_matching_and_reason_phrases() {
        assert!(mock_route_matches("/api/health", "/api/health"));
        assert!(mock_route_matches("/api/users/:id", "/api/users/42"));
        assert!(mock_route_matches("/api/orders/{orderId}/items", "/api/orders/abc/items"));
        assert!(!mock_route_matches("/api/users/:id", "/api/users/42/extra"));
        assert_eq!(http_reason_phrase(201), "Created");
        assert_eq!(http_reason_phrase(404), "Not Found");
        assert_eq!(http_reason_phrase(500), "Internal Server Error");
    }
}
