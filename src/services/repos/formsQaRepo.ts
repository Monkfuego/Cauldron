import { dbExecute, dbQuery } from "@/services/tauriBridge";
import { logActivity } from "@/services/repos/settingsRepo";
import type {
  DynamicFormSchema,
  FormRecord,
  FormSubmission,
  QaChecklist,
  QaItem,
} from "@/types";
import { newId } from "@/utils/format";

export async function listForms(projectId?: string): Promise<FormRecord[]> {
  const sql = projectId
    ? `SELECT f.*, (SELECT COUNT(1) FROM form_submissions s WHERE s.form_id = f.id) as submission_count
       FROM forms f WHERE f.project_id = ? ORDER BY f.updated_at DESC`
    : `SELECT f.*, (SELECT COUNT(1) FROM form_submissions s WHERE s.form_id = f.id) as submission_count
       FROM forms f ORDER BY f.updated_at DESC`;
  return dbQuery<FormRecord>(sql, projectId ? [projectId] : []);
}

export async function createForm(input: {
  project_id: string | null;
  schema: DynamicFormSchema;
}): Promise<string> {
  const id = newId("form");
  await dbExecute(
    `INSERT INTO forms (id, project_id, title, description, status, schema_json)
     VALUES (?, ?, ?, ?, 'Draft', ?)`,
    [
      id,
      input.project_id,
      input.schema.title,
      input.schema.description,
      JSON.stringify(input.schema),
    ]
  );

  for (let i = 0; i < input.schema.fields.length; i++) {
    const f = input.schema.fields[i];
    await dbExecute(
      `INSERT INTO form_fields (id, form_id, field_key, label, field_type, placeholder, help_text, is_required, options_json, conditional_json, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newId("ff"),
        id,
        f.key,
        f.label,
        f.type,
        f.placeholder ?? "",
        f.help_text ?? "",
        f.required ? 1 : 0,
        JSON.stringify(f.options ?? []),
        JSON.stringify(f.condition ?? {}),
        i,
      ]
    );
  }

  if (input.project_id) {
    await logActivity({
      projectId: input.project_id,
      entityType: "form",
      entityId: id,
      action: "created",
      summary: `Created client intake form '${input.schema.title}'`,
    });
  }

  return id;
}

export async function updateFormSchema(
  formId: string,
  schema: DynamicFormSchema,
  status?: FormRecord["status"]
): Promise<void> {
  await dbExecute(
    `UPDATE forms SET title = ?, description = ?, schema_json = ?, status = COALESCE(?, status), updated_at = datetime('now')
     WHERE id = ?`,
    [schema.title, schema.description, JSON.stringify(schema), status ?? null, formId]
  );
}

export async function deleteForm(formId: string): Promise<void> {
  await dbExecute("DELETE FROM forms WHERE id = ?", [formId]);
}

export async function listFormSubmissions(formId: string): Promise<FormSubmission[]> {
  return dbQuery<FormSubmission>(
    "SELECT * FROM form_submissions WHERE form_id = ? ORDER BY submitted_at DESC",
    [formId]
  );
}

export async function submitFormResponse(input: {
  form_id: string;
  project_id: string | null;
  submitted_by: string;
  responses: Record<string, unknown>;
  unanswered_keys: string[];
}): Promise<string> {
  const id = newId("sub");
  await dbExecute(
    `INSERT INTO form_submissions (id, form_id, project_id, submitted_by, responses_json, unanswered_keys_json)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.form_id,
      input.project_id,
      input.submitted_by || "Client",
      JSON.stringify(input.responses),
      JSON.stringify(input.unanswered_keys),
    ]
  );
  await dbExecute("UPDATE forms SET status = 'Completed', updated_at = datetime('now') WHERE id = ?", [
    input.form_id,
  ]);
  if (input.project_id) {
    await logActivity({
      projectId: input.project_id,
      entityType: "form",
      entityId: input.form_id,
      action: "submitted",
      summary: `Recorded form submission (${input.unanswered_keys.length} unanswered)`,
    });
  }
  return id;
}

// QA & Delivery Checklists
export async function listQaChecklists(projectId: string): Promise<QaChecklist[]> {
  const lists = await dbQuery<Record<string, unknown>>(
    "SELECT * FROM qa_checklists WHERE project_id = ? ORDER BY created_at ASC",
    [projectId]
  );
  const items = await dbQuery<QaItem>(
    `SELECT qi.* FROM qa_items qi
     JOIN qa_checklists qc ON qc.id = qi.checklist_id
     WHERE qc.project_id = ?
     ORDER BY qi.sort_order ASC`,
    [projectId]
  );
  return lists.map((l) => ({
    id: String(l.id),
    project_id: String(l.project_id),
    title: String(l.title),
    checklist_type: String(l.checklist_type),
    items: items.filter((it) => it.checklist_id === String(l.id)),
    created_at: String(l.created_at),
  }));
}

export async function createQaChecklist(input: {
  project_id: string;
  title: string;
  checklist_type: string;
  items: { title: string; description?: string; expected_result?: string }[];
}): Promise<string> {
  const id = newId("qa");
  await dbExecute(
    "INSERT INTO qa_checklists (id, project_id, title, checklist_type) VALUES (?, ?, ?, ?)",
    [id, input.project_id, input.title, input.checklist_type]
  );
  for (let i = 0; i < input.items.length; i++) {
    const item = input.items[i];
    await dbExecute(
      `INSERT INTO qa_items (id, checklist_id, title, description, expected_result, status, sort_order)
       VALUES (?, ?, ?, ?, ?, 'Pending', ?)`,
      [newId("qai"), id, item.title, item.description ?? "", item.expected_result ?? "", i]
    );
  }
  await logActivity({
    projectId: input.project_id,
    entityType: "qa_checklist",
    entityId: id,
    action: "created",
    summary: `Created ${input.checklist_type} checklist '${input.title}' (${input.items.length} items)`,
  });
  return id;
}

export async function updateQaItemStatus(
  itemId: string,
  status: QaItem["status"],
  actualResult?: string
): Promise<void> {
  await dbExecute(
    "UPDATE qa_items SET status = ?, actual_result = COALESCE(?, actual_result) WHERE id = ?",
    [status, actualResult ?? null, itemId]
  );
}

export async function addQaItem(
  checklistId: string,
  title: string,
  expectedResult: string
): Promise<void> {
  await dbExecute(
    "INSERT INTO qa_items (id, checklist_id, title, expected_result, status, sort_order) VALUES (?, ?, ?, ?, 'Pending', 999)",
    [newId("qai"), checklistId, title, expectedResult]
  );
}
