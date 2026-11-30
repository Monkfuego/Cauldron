import { dbExecute, dbQuery } from "@/services/tauriBridge";
import type { ActivityLog, AppSettings, DashboardStats, Project, ServiceCategory } from "@/types";
import { convertCurrency, newId } from "@/utils/format";

export async function logActivity(params: {
  projectId?: string | null;
  clientId?: string | null;
  entityType: string;
  entityId: string;
  action: string;
  summary: string;
}): Promise<void> {
  await dbExecute(
    `INSERT INTO activity_logs (id, project_id, client_id, entity_type, entity_id, action, summary)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      newId("act"),
      params.projectId ?? null,
      params.clientId ?? null,
      params.entityType,
      params.entityId,
      params.action,
      params.summary,
    ]
  );
}

export async function getAppSettings(): Promise<AppSettings> {
  const rows = await dbQuery<{ key: string; value: string }>(
    "SELECT key, value FROM app_settings"
  );
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    theme: map.theme === "light" ? "light" : "dark",
    default_currency: map.default_currency || "INR",
    workspace_root: map.workspace_root || "",
    ai_provider: (map.ai_provider as AppSettings["ai_provider"]) || "openai",
    ai_model: map.ai_model || "gpt-4o-mini",
    ai_base_url: map.ai_base_url || "https://api.openai.com/v1",
    confirm_before_external_ai: map.confirm_before_external_ai !== "false",
    sidebar_collapsed: map.sidebar_collapsed === "true",
  };
}

export async function updateAppSettings(partial: Partial<AppSettings>): Promise<void> {
  for (const [k, v] of Object.entries(partial)) {
    if (v === undefined) continue;
    await dbExecute(
      `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
      [k, String(v)]
    );
  }
}

export async function listServiceCategories(): Promise<ServiceCategory[]> {
  const rows = await dbQuery<Record<string, unknown>>(
    "SELECT id, slug, name, description, icon, color, is_system, created_at FROM service_categories ORDER BY is_system DESC, name ASC"
  );
  return rows.map((r) => ({
    id: String(r.id),
    slug: String(r.slug),
    name: String(r.name),
    description: String(r.description ?? ""),
    icon: String(r.icon ?? "folder"),
    color: String(r.color ?? "#3b82f6"),
    is_system: Number(r.is_system) === 1,
    created_at: String(r.created_at),
  }));
}

export async function createServiceCategory(
  name: string,
  description: string,
  color: string
): Promise<ServiceCategory> {
  const id = newId("cat");
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  await dbExecute(
    "INSERT INTO service_categories (id, slug, name, description, icon, color, is_system) VALUES (?, ?, ?, ?, 'tag', ?, 0)",
    [id, slug, name, description, color]
  );
  return {
    id,
    slug,
    name,
    description,
    icon: "tag",
    color,
    is_system: false,
    created_at: new Date().toISOString(),
  };
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const [activeRow] = await dbQuery<{ cnt: number }>(
    "SELECT COUNT(1) as cnt FROM projects WHERE status IN ('Discovery','Proposal','Approved','In Progress','Review')"
  );
  const [totalRow] = await dbQuery<{ cnt: number }>(
    "SELECT COUNT(1) as cnt FROM projects"
  );
  const [dueTodayRow] = await dbQuery<{ cnt: number }>(
    "SELECT COUNT(1) as cnt FROM tasks WHERE status != 'Done' AND date(due_date) = date('now','localtime')"
  );
  const [overdueRow] = await dbQuery<{ cnt: number }>(
    "SELECT COUNT(1) as cnt FROM tasks WHERE status != 'Done' AND due_date IS NOT NULL AND due_date != '' AND date(due_date) < date('now','localtime')"
  );
  const [awaitingRow] = await dbQuery<{ cnt: number }>(
    "SELECT COUNT(1) as cnt FROM projects WHERE status IN ('Proposal','Review','On Hold')"
  );
  const [currRow] = await dbQuery<{ value: string }>(
    "SELECT value FROM app_settings WHERE key = 'default_currency'"
  );
  const targetCurrency = currRow?.value || "INR";

  const contractedRows = await dbQuery<{ currency: string; total: number }>(
    "SELECT COALESCE(currency, 'INR') as currency, COALESCE(SUM(agreed_value), 0) as total FROM projects WHERE status NOT IN ('Cancelled','Lead') GROUP BY currency"
  );
  const collectedRows = await dbQuery<{ currency: string; total: number }>(
    "SELECT COALESCE(currency, 'INR') as currency, COALESCE(SUM(CASE WHEN payment_type = 'Refund' THEN -amount ELSE amount END), 0) as total FROM payments GROUP BY currency"
  );
  const monthRevRows = await dbQuery<{ currency: string; total: number }>(
    "SELECT COALESCE(currency, 'INR') as currency, COALESCE(SUM(CASE WHEN payment_type = 'Refund' THEN -amount ELSE amount END), 0) as total FROM payments WHERE strftime('%Y-%m', paid_at) = strftime('%Y-%m', 'now', 'localtime') GROUP BY currency"
  );
  const monthExpRows = await dbQuery<{ currency: string; total: number }>(
    "SELECT COALESCE(currency, 'INR') as currency, COALESCE(SUM(amount), 0) as total FROM expenses WHERE strftime('%Y-%m', incurred_at) = strftime('%Y-%m', 'now', 'localtime') GROUP BY currency"
  );

  const sumInTarget = (rows: { currency: string; total: number }[]) =>
    rows.reduce((acc, r) => acc + convertCurrency(Number(r.total ?? 0), r.currency, targetCurrency), 0);

  const contractedTotal = sumInTarget(contractedRows);
  const collectedTotal = sumInTarget(collectedRows);
  const monthlyRevTotal = sumInTarget(monthRevRows);
  const monthlyExpTotal = sumInTarget(monthExpRows);

  const status_breakdown = await dbQuery<{ status: string; count: number }>(
    "SELECT status, COUNT(1) as count FROM projects GROUP BY status"
  );

  const upcomingRows = await dbQuery<Record<string, unknown>>(
    `SELECT p.*, c.name as client_name,
      (SELECT COUNT(1) FROM tasks t WHERE t.project_id = p.id) as total_tasks,
      (SELECT COUNT(1) FROM tasks t WHERE t.project_id = p.id AND t.status = 'Done') as completed_tasks
     FROM projects p
     LEFT JOIN clients c ON c.id = p.client_id
     WHERE p.deadline IS NOT NULL AND p.deadline != '' AND p.status NOT IN ('Completed','Cancelled','Delivered')
     ORDER BY date(p.deadline) ASC LIMIT 6`
  );

  const upcoming_deadlines: Project[] = upcomingRows.map((r) => {
    const total = Number(r.total_tasks ?? 0);
    const done = Number(r.completed_tasks ?? 0);
    return {
      id: String(r.id),
      client_id: r.client_id ? String(r.client_id) : null,
      client_name: r.client_name ? String(r.client_name) : null,
      name: String(r.name),
      description: String(r.description ?? ""),
      raw_request: String(r.raw_request ?? ""),
      status: r.status as Project["status"],
      priority: r.priority as Project["priority"],
      start_date: r.start_date ? String(r.start_date) : null,
      deadline: r.deadline ? String(r.deadline) : null,
      estimated_budget: Number(r.estimated_budget ?? 0),
      agreed_value: Number(r.agreed_value ?? 0),
      currency: String(r.currency ?? "INR"),
      folder_path: String(r.folder_path ?? ""),
      notes: String(r.notes ?? ""),
      blueprint_json: String(r.blueprint_json ?? "{}"),
      category_ids: [],
      total_tasks: total,
      completed_tasks: done,
      progress_percent: total > 0 ? Math.round((done / total) * 100) : 0,
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    };
  });

  const recent_activity = await dbQuery<ActivityLog>(
    "SELECT id, project_id, client_id, entity_type, entity_id, action, summary, created_at FROM activity_logs ORDER BY created_at DESC LIMIT 12"
  );

  const pending_payments_total = Math.max(0, contractedTotal - collectedTotal);

  return {
    active_projects: Number(activeRow?.cnt ?? 0),
    total_projects: Number(totalRow?.cnt ?? 0),
    tasks_due_today: Number(dueTodayRow?.cnt ?? 0),
    overdue_tasks: Number(overdueRow?.cnt ?? 0),
    awaiting_client_projects: Number(awaitingRow?.cnt ?? 0),
    pending_payments_total,
    monthly_collected_revenue: monthlyRevTotal,
    monthly_expenses: monthlyExpTotal,
    default_currency: targetCurrency,
    status_breakdown,
    upcoming_deadlines,
    recent_activity,
  };
}
