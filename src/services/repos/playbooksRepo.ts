import { dbExecute, dbQuery } from "@/services/tauriBridge";
import { logActivity } from "@/services/repos/settingsRepo";
import type { Playbook, PlaybookPhase, PlaybookTask, Priority } from "@/types";
import { newId } from "@/utils/format";

function safeParseArray(jsonStr: unknown): string[] {
  if (typeof jsonStr !== "string") return [];
  try {
    const parsed = JSON.parse(jsonStr);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export async function listPlaybooks(): Promise<Playbook[]> {
  const rows = await dbQuery<Record<string, unknown>>(
    `SELECT p.*, sc.name as category_name
     FROM playbooks p
     LEFT JOIN service_categories sc ON sc.id = p.category_id
     ORDER BY p.is_system DESC, p.name ASC`
  );
  const phases = await dbQuery<PlaybookPhase>(
    "SELECT * FROM playbook_phases ORDER BY sort_order ASC"
  );
  const tasks = await dbQuery<PlaybookTask>(
    "SELECT * FROM playbook_tasks ORDER BY sort_order ASC"
  );

  return rows.map((r) => {
    const id = String(r.id);
    return {
      id,
      category_id: r.category_id ? String(r.category_id) : null,
      category_name: r.category_name ? String(r.category_name) : null,
      name: String(r.name),
      description: String(r.description ?? ""),
      folder_template: safeParseArray(r.folder_template_json),
      required_client_info: safeParseArray(r.required_client_info_json),
      required_documents: safeParseArray(r.required_documents_json),
      quality_standards: safeParseArray(r.quality_standards_json),
      deliverables: safeParseArray(r.deliverables_json),
      completion_criteria: safeParseArray(r.completion_criteria_json),
      phases: phases.filter((ph) => ph.playbook_id === id),
      tasks: tasks.filter((t) => t.playbook_id === id),
      is_system: Number(r.is_system) === 1,
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
    };
  });
}

export interface SavePlaybookPayload {
  id?: string;
  category_id: string | null;
  name: string;
  description: string;
  folder_template: string[];
  required_client_info: string[];
  required_documents: string[];
  quality_standards: string[];
  deliverables: string[];
  completion_criteria: string[];
  phases: { name: string; description: string; sort_order: number }[];
  tasks: {
    phase_name: string;
    title: string;
    description: string;
    priority: Priority;
    estimated_hours: number;
    sort_order: number;
  }[];
}

export async function savePlaybook(input: SavePlaybookPayload): Promise<string> {
  const id = input.id ?? newId("pb");
  await dbExecute(
    `INSERT INTO playbooks (
      id, category_id, name, description,
      folder_template_json, required_client_info_json, required_documents_json,
      quality_standards_json, deliverables_json, completion_criteria_json, is_system
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    ON CONFLICT(id) DO UPDATE SET
      category_id = excluded.category_id, name = excluded.name, description = excluded.description,
      folder_template_json = excluded.folder_template_json,
      required_client_info_json = excluded.required_client_info_json,
      required_documents_json = excluded.required_documents_json,
      quality_standards_json = excluded.quality_standards_json,
      deliverables_json = excluded.deliverables_json,
      completion_criteria_json = excluded.completion_criteria_json,
      updated_at = datetime('now')`,
    [
      id,
      input.category_id,
      input.name,
      input.description,
      JSON.stringify(input.folder_template),
      JSON.stringify(input.required_client_info),
      JSON.stringify(input.required_documents),
      JSON.stringify(input.quality_standards),
      JSON.stringify(input.deliverables),
      JSON.stringify(input.completion_criteria),
    ]
  );

  await dbExecute("DELETE FROM playbook_phases WHERE playbook_id = ?", [id]);
  await dbExecute("DELETE FROM playbook_tasks WHERE playbook_id = ?", [id]);

  const phaseIds = new Map<string, string>();
  for (const ph of input.phases) {
    const phId = newId("ph");
    await dbExecute(
      "INSERT INTO playbook_phases (id, playbook_id, name, description, sort_order) VALUES (?, ?, ?, ?, ?)",
      [phId, id, ph.name, ph.description, ph.sort_order]
    );
    phaseIds.set(ph.name, phId);
  }

  for (const t of input.tasks) {
    const tid = newId("pt");
    await dbExecute(
      `INSERT INTO playbook_tasks (id, playbook_id, phase_id, title, description, priority, estimated_hours, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        tid,
        id,
        phaseIds.get(t.phase_name) ?? null,
        t.title,
        t.description,
        t.priority,
        t.estimated_hours,
        t.sort_order,
      ]
    );
  }

  return id;
}

export async function duplicatePlaybook(playbook: Playbook): Promise<string> {
  const phaseById = new Map(playbook.phases.map((p) => [p.id, p.name]));
  return savePlaybook({
    category_id: playbook.category_id,
    name: `${playbook.name} (Copy)`,
    description: playbook.description,
    folder_template: playbook.folder_template,
    required_client_info: playbook.required_client_info,
    required_documents: playbook.required_documents,
    quality_standards: playbook.quality_standards,
    deliverables: playbook.deliverables,
    completion_criteria: playbook.completion_criteria,
    phases: playbook.phases.map((p) => ({
      name: p.name,
      description: p.description,
      sort_order: p.sort_order,
    })),
    tasks: playbook.tasks.map((t) => ({
      phase_name: (t.phase_id && phaseById.get(t.phase_id)) || "General",
      title: t.title,
      description: t.description,
      priority: t.priority,
      estimated_hours: t.estimated_hours,
      sort_order: t.sort_order,
    })),
  });
}

export async function deletePlaybook(playbookId: string): Promise<void> {
  await dbExecute("DELETE FROM playbooks WHERE id = ?", [playbookId]);
}

export async function applyPlaybooksToProject(
  projectId: string,
  playbookIds: string[]
): Promise<number> {
  let count = 0;
  for (const pbId of playbookIds) {
    await dbExecute(
      "INSERT OR IGNORE INTO project_playbooks (project_id, playbook_id) VALUES (?, ?)",
      [projectId, pbId]
    );
    const tasks = await dbQuery<{
      phase_name: string;
      title: string;
      description: string;
      priority: string;
      estimated_hours: number;
      sort_order: number;
    }>(
      `SELECT COALESCE(ph.name, 'General') as phase_name, pt.title, pt.description, pt.priority, pt.estimated_hours, pt.sort_order
       FROM playbook_tasks pt
       LEFT JOIN playbook_phases ph ON ph.id = pt.phase_id
       WHERE pt.playbook_id = ? ORDER BY pt.sort_order ASC`,
      [pbId]
    );

    for (const t of tasks) {
      await dbExecute(
        `INSERT INTO tasks (id, project_id, phase_name, title, description, status, priority, estimated_hours, sort_order)
         VALUES (?, ?, ?, ?, ?, 'Todo', ?, ?, ?)`,
        [
          newId("task"),
          projectId,
          t.phase_name,
          t.title,
          t.description,
          t.priority,
          t.estimated_hours,
          t.sort_order,
        ]
      );
      count += 1;
    }
  }

  await logActivity({
    projectId,
    entityType: "playbook",
    entityId: projectId,
    action: "applied",
    summary: `Applied playbook(s) and generated ${count} tasks`,
  });

  return count;
}
