import { dbExecute, dbQuery } from "@/services/tauriBridge";
import { logActivity } from "@/services/repos/settingsRepo";
import type {
  ActivityLog,
  DocumentRecord,
  Milestone,
  Priority,
  Project,
  ProjectDeliverable,
  ProjectRequirement,
  ProjectStatus,
  TaskItem,
  TaskStatus,
} from "@/types";
import { newId } from "@/utils/format";

function mapProject(r: Record<string, unknown>, categoryIds: string[]): Project {
  const total = Number(r.total_tasks ?? 0);
  const done = Number(r.completed_tasks ?? 0);
  return {
    id: String(r.id),
    client_id: r.client_id ? String(r.client_id) : null,
    client_name: r.client_name ? String(r.client_name) : null,
    name: String(r.name),
    description: String(r.description ?? ""),
    raw_request: String(r.raw_request ?? ""),
    status: r.status as ProjectStatus,
    priority: r.priority as Priority,
    start_date: r.start_date ? String(r.start_date) : null,
    deadline: r.deadline ? String(r.deadline) : null,
    estimated_budget: Number(r.estimated_budget ?? 0),
    agreed_value: Number(r.agreed_value ?? 0),
    currency: String(r.currency ?? "INR"),
    folder_path: String(r.folder_path ?? ""),
    notes: String(r.notes ?? ""),
    blueprint_json: String(r.blueprint_json ?? "{}"),
    category_ids: categoryIds,
    total_tasks: total,
    completed_tasks: done,
    progress_percent: total > 0 ? Math.round((done / total) * 100) : 0,
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  };
}

export async function listProjects(): Promise<Project[]> {
  const rows = await dbQuery<Record<string, unknown>>(
    `SELECT p.*, c.name as client_name,
      (SELECT COUNT(1) FROM tasks t WHERE t.project_id = p.id) as total_tasks,
      (SELECT COUNT(1) FROM tasks t WHERE t.project_id = p.id AND t.status = 'Done') as completed_tasks
     FROM projects p
     LEFT JOIN clients c ON c.id = p.client_id
     ORDER BY p.updated_at DESC`
  );
  const links = await dbQuery<{ project_id: string; category_id: string }>(
    "SELECT project_id, category_id FROM project_categories"
  );
  const catMap = new Map<string, string[]>();
  for (const l of links) {
    const arr = catMap.get(l.project_id) ?? [];
    arr.push(l.category_id);
    catMap.set(l.project_id, arr);
  }
  return rows.map((r) => mapProject(r, catMap.get(String(r.id)) ?? []));
}

export async function getProject(projectId: string): Promise<Project | null> {
  const rows = await dbQuery<Record<string, unknown>>(
    `SELECT p.*, c.name as client_name,
      (SELECT COUNT(1) FROM tasks t WHERE t.project_id = p.id) as total_tasks,
      (SELECT COUNT(1) FROM tasks t WHERE t.project_id = p.id AND t.status = 'Done') as completed_tasks
     FROM projects p
     LEFT JOIN clients c ON c.id = p.client_id
     WHERE p.id = ?`,
    [projectId]
  );
  if (rows.length === 0) return null;
  const links = await dbQuery<{ category_id: string }>(
    "SELECT category_id FROM project_categories WHERE project_id = ?",
    [projectId]
  );
  return mapProject(
    rows[0],
    links.map((l) => l.category_id)
  );
}

export interface CreateProjectPayload {
  client_id?: string | null;
  name: string;
  description: string;
  raw_request?: string;
  status?: ProjectStatus;
  priority?: Priority;
  start_date?: string | null;
  deadline?: string | null;
  estimated_budget?: number;
  agreed_value?: number;
  currency?: string;
  folder_path?: string;
  notes?: string;
  blueprint_json?: string;
  category_ids: string[];
}

export async function createProject(input: CreateProjectPayload): Promise<Project> {
  const id = newId("proj");
  await dbExecute(
    `INSERT INTO projects (
      id, client_id, name, description, raw_request, status, priority,
      start_date, deadline, estimated_budget, agreed_value, currency,
      folder_path, notes, blueprint_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.client_id ?? null,
      input.name,
      input.description,
      input.raw_request ?? "",
      input.status ?? "Discovery",
      input.priority ?? "Medium",
      input.start_date ?? null,
      input.deadline ?? null,
      input.estimated_budget ?? 0,
      input.agreed_value ?? 0,
      input.currency ?? "INR",
      input.folder_path ?? "",
      input.notes ?? "",
      input.blueprint_json ?? "{}",
    ]
  );

  for (const catId of input.category_ids) {
    await dbExecute(
      "INSERT OR IGNORE INTO project_categories (project_id, category_id) VALUES (?, ?)",
      [id, catId]
    );
  }

  await logActivity({
    projectId: id,
    clientId: input.client_id ?? null,
    entityType: "project",
    entityId: id,
    action: "created",
    summary: `Created project '${input.name}'`,
  });

  const created = await getProject(id);
  if (!created) throw new Error("Failed to load created project");
  return created;
}

export async function updateProject(
  projectId: string,
  patch: Partial<CreateProjectPayload>
): Promise<Project> {
  const existing = await getProject(projectId);
  if (!existing) throw new Error("Project not found");

  await dbExecute(
    `UPDATE projects SET
      client_id = ?, name = ?, description = ?, status = ?, priority = ?,
      start_date = ?, deadline = ?, estimated_budget = ?, agreed_value = ?,
      currency = ?, folder_path = ?, notes = ?, updated_at = datetime('now')
     WHERE id = ?`,
    [
      patch.client_id !== undefined ? patch.client_id : existing.client_id,
      patch.name ?? existing.name,
      patch.description ?? existing.description,
      patch.status ?? existing.status,
      patch.priority ?? existing.priority,
      patch.start_date !== undefined ? patch.start_date : existing.start_date,
      patch.deadline !== undefined ? patch.deadline : existing.deadline,
      patch.estimated_budget ?? existing.estimated_budget,
      patch.agreed_value ?? existing.agreed_value,
      patch.currency ?? existing.currency,
      patch.folder_path ?? existing.folder_path,
      patch.notes ?? existing.notes,
      projectId,
    ]
  );

  if (patch.category_ids) {
    await dbExecute("DELETE FROM project_categories WHERE project_id = ?", [projectId]);
    for (const catId of patch.category_ids) {
      await dbExecute(
        "INSERT OR IGNORE INTO project_categories (project_id, category_id) VALUES (?, ?)",
        [projectId, catId]
      );
    }
  }

  await logActivity({
    projectId,
    entityType: "project",
    entityId: projectId,
    action: "updated",
    summary: `Updated project '${patch.name ?? existing.name}' (${patch.status ?? existing.status})`,
  });

  const updated = await getProject(projectId);
  if (!updated) throw new Error("Failed to load updated project");
  return updated;
}

export async function deleteProject(projectId: string): Promise<void> {
  await dbExecute("DELETE FROM projects WHERE id = ?", [projectId]);
}

export async function listTasks(projectId?: string): Promise<TaskItem[]> {
  const sql = projectId
    ? `SELECT t.*, p.name as project_name FROM tasks t LEFT JOIN projects p ON p.id = t.project_id
       WHERE t.project_id = ? ORDER BY t.sort_order ASC, t.created_at ASC`
    : `SELECT t.*, p.name as project_name FROM tasks t LEFT JOIN projects p ON p.id = t.project_id
       ORDER BY CASE WHEN t.status = 'Done' THEN 1 ELSE 0 END, t.due_date ASC, t.created_at DESC`;
  return dbQuery<TaskItem>(sql, projectId ? [projectId] : []);
}

export async function createTask(input: {
  project_id: string;
  milestone_id?: string | null;
  phase_name?: string;
  title: string;
  description?: string;
  status?: TaskStatus;
  priority?: Priority;
  due_date?: string | null;
  depends_on_task_id?: string | null;
  estimated_hours?: number;
}): Promise<string> {
  const id = newId("task");
  const status = input.status ?? "Todo";
  await dbExecute(
    `INSERT INTO tasks (
      id, project_id, milestone_id, phase_name, title, description,
      status, priority, due_date, depends_on_task_id, estimated_hours, completed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.project_id,
      input.milestone_id ?? null,
      input.phase_name ?? "General",
      input.title,
      input.description ?? "",
      status,
      input.priority ?? "Medium",
      input.due_date ?? null,
      input.depends_on_task_id ?? null,
      input.estimated_hours ?? 0,
      status === "Done" ? new Date().toISOString() : null,
    ]
  );
  await logActivity({
    projectId: input.project_id,
    entityType: "task",
    entityId: id,
    action: "created",
    summary: `Added task '${input.title}'`,
  });
  return id;
}

export async function updateTaskStatus(taskId: string, status: TaskStatus): Promise<void> {
  await dbExecute(
    "UPDATE tasks SET status = ?, completed_at = ?, updated_at = datetime('now') WHERE id = ?",
    [status, status === "Done" ? new Date().toISOString() : null, taskId]
  );
  const rows = await dbQuery<{ project_id: string; title: string }>(
    "SELECT project_id, title FROM tasks WHERE id = ?",
    [taskId]
  );
  if (rows[0]) {
    await logActivity({
      projectId: rows[0].project_id,
      entityType: "task",
      entityId: taskId,
      action: "status_changed",
      summary: `Task '${rows[0].title}' → ${status}`,
    });
  }
}

export async function deleteTask(taskId: string): Promise<void> {
  await dbExecute("DELETE FROM tasks WHERE id = ?", [taskId]);
}

export async function listMilestones(projectId: string): Promise<Milestone[]> {
  return dbQuery<Milestone>(
    "SELECT * FROM milestones WHERE project_id = ? ORDER BY sort_order ASC, created_at ASC",
    [projectId]
  );
}

export async function createMilestone(input: {
  project_id: string;
  title: string;
  description?: string;
  due_date?: string | null;
}): Promise<string> {
  const id = newId("ms");
  await dbExecute(
    "INSERT INTO milestones (id, project_id, title, description, due_date, status) VALUES (?, ?, ?, ?, ?, 'Pending')",
    [id, input.project_id, input.title, input.description ?? "", input.due_date ?? null]
  );
  return id;
}

export async function updateMilestoneStatus(
  milestoneId: string,
  status: Milestone["status"]
): Promise<void> {
  await dbExecute("UPDATE milestones SET status = ? WHERE id = ?", [status, milestoneId]);
}

export async function listRequirements(projectId: string): Promise<ProjectRequirement[]> {
  const rows = await dbQuery<Record<string, unknown>>(
    "SELECT * FROM project_requirements WHERE project_id = ? ORDER BY created_at ASC",
    [projectId]
  );
  return rows.map((r) => ({
    id: String(r.id),
    project_id: String(r.project_id),
    title: String(r.title),
    description: String(r.description ?? ""),
    category: String(r.category ?? "Functional"),
    priority: String(r.priority ?? "Must Have"),
    is_confirmed: Number(r.is_confirmed) === 1,
    source: String(r.source ?? "Manual"),
    created_at: String(r.created_at),
  }));
}

export async function createRequirement(input: {
  project_id: string;
  title: string;
  description?: string;
  category?: string;
  priority?: string;
  is_confirmed?: boolean;
  source?: string;
}): Promise<string> {
  const id = newId("req");
  await dbExecute(
    "INSERT INTO project_requirements (id, project_id, title, description, category, priority, is_confirmed, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [
      id,
      input.project_id,
      input.title,
      input.description ?? "",
      input.category ?? "Functional",
      input.priority ?? "Must Have",
      input.is_confirmed ? 1 : 0,
      input.source ?? "Manual",
    ]
  );
  return id;
}

export async function toggleRequirementConfirmed(
  requirementId: string,
  confirmed: boolean
): Promise<void> {
  await dbExecute("UPDATE project_requirements SET is_confirmed = ? WHERE id = ?", [
    confirmed ? 1 : 0,
    requirementId,
  ]);
}

export async function listDeliverables(projectId: string): Promise<ProjectDeliverable[]> {
  const rows = await dbQuery<Record<string, unknown>>(
    "SELECT * FROM project_deliverables WHERE project_id = ? ORDER BY created_at ASC",
    [projectId]
  );
  return rows.map((r) => ({
    id: String(r.id),
    project_id: String(r.project_id),
    title: String(r.title),
    description: String(r.description ?? ""),
    acceptance_criteria: String(r.acceptance_criteria ?? ""),
    is_completed: Number(r.is_completed) === 1,
    due_date: r.due_date ? String(r.due_date) : null,
    created_at: String(r.created_at),
  }));
}

export async function createDeliverable(input: {
  project_id: string;
  title: string;
  description?: string;
  acceptance_criteria?: string;
}): Promise<string> {
  const id = newId("del");
  await dbExecute(
    "INSERT INTO project_deliverables (id, project_id, title, description, acceptance_criteria) VALUES (?, ?, ?, ?, ?)",
    [id, input.project_id, input.title, input.description ?? "", input.acceptance_criteria ?? ""]
  );
  return id;
}

export async function toggleDeliverableCompleted(
  deliverableId: string,
  completed: boolean
): Promise<void> {
  await dbExecute("UPDATE project_deliverables SET is_completed = ? WHERE id = ?", [
    completed ? 1 : 0,
    deliverableId,
  ]);
}

export async function listDocuments(projectId: string): Promise<DocumentRecord[]> {
  const rows = await dbQuery<Record<string, unknown>>(
    "SELECT * FROM documents WHERE project_id = ? ORDER BY updated_at DESC",
    [projectId]
  );
  return rows.map((r) => ({
    id: String(r.id),
    project_id: String(r.project_id),
    title: String(r.title),
    doc_type: String(r.doc_type ?? "Brief"),
    content: String(r.content ?? ""),
    file_path: String(r.file_path ?? ""),
    is_approved: Number(r.is_approved) === 1,
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  }));
}

export async function saveDocument(input: {
  id?: string;
  project_id: string;
  title: string;
  doc_type: string;
  content: string;
  file_path?: string;
  is_approved?: boolean;
}): Promise<string> {
  const id = input.id ?? newId("doc");
  await dbExecute(
    `INSERT INTO documents (id, project_id, title, doc_type, content, file_path, is_approved)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       title = excluded.title, doc_type = excluded.doc_type,
       content = excluded.content, file_path = excluded.file_path,
       is_approved = excluded.is_approved, updated_at = datetime('now')`,
    [
      id,
      input.project_id,
      input.title,
      input.doc_type,
      input.content,
      input.file_path ?? "",
      input.is_approved ? 1 : 0,
    ]
  );
  return id;
}

export async function listProjectActivity(projectId: string): Promise<ActivityLog[]> {
  return dbQuery<ActivityLog>(
    "SELECT * FROM activity_logs WHERE project_id = ? ORDER BY created_at DESC LIMIT 100",
    [projectId]
  );
}
