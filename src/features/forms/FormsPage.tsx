import React, { useEffect, useState } from "react";
import { ClipboardList, Copy, Download, Edit3, Plus } from "lucide-react";
import { api } from "@/services/api";
import { useAppStore } from "@/stores/useAppStore";
import type { DynamicFormSchema, FormRecord, FormSubmission, Project } from "@/types";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  Textarea,
} from "@/components/ui/Primitives";
import { DynamicFormRenderer } from "@/features/forms/DynamicFormRenderer";
import { downloadJson, formatDate } from "@/utils/format";
import { exportShareableIntakeHtml, parseClientIntakeResponseJson } from "@/utils/pdfAndPortalExport";

const DEFAULT_FORM_SCHEMA: DynamicFormSchema = {
  title: "Client Discovery Intake",
  description: "Collect key business and technical requirements from the client.",
  fields: [
    { key: "business_name", label: "Business Name", type: "text", required: true, placeholder: "e.g. Acme Surgical" },
    { key: "website_url", label: "Existing Website URL", type: "url", required: false, placeholder: "https://..." },
    { key: "has_domain", label: "Do you already own a domain?", type: "select", required: true, options: ["Yes", "No"] },
    {
      key: "domain_registrar",
      label: "Domain Registrar",
      type: "text",
      required: false,
      placeholder: "e.g. GoDaddy, Cloudflare",
      condition: { field_key: "has_domain", operator: "equals", value: "Yes" },
    },
    { key: "goals", label: "Primary Project Goals", type: "textarea", required: true },
  ],
};

export const FormsPage: React.FC = () => {
  const { addToast, refreshCounter, triggerRefresh } = useAppStore();
  const [forms, setForms] = useState<FormRecord[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [selected, setSelected] = useState<FormRecord | null>(null);
  const [submissions, setSubmissions] = useState<FormSubmission[]>([]);
  const [editorOpen, setEditorOpen] = useState(false);

  const [editId, setEditId] = useState<string | null>(null);
  const [editProjectId, setEditProjectId] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editSchemaJson, setEditSchemaJson] = useState("");

  const load = async () => {
    try {
      const [f, p] = await Promise.all([api.listForms(), api.listProjects()]);
      setForms(f);
      setProjects(p);
      if (!selected && f.length > 0) setSelected(f[0]);
    } catch (err) {
      addToast({ type: "error", title: "Failed to load forms", description: String(err) });
    }
  };

  useEffect(() => {
    load();
  }, [refreshCounter]);

  useEffect(() => {
    if (!selected) {
      setSubmissions([]);
      return;
    }
    api.listFormSubmissions(selected.id).then(setSubmissions).catch(() => {});
  }, [selected, refreshCounter]);

  const openEditor = (form?: FormRecord) => {
    if (form) {
      setEditId(form.id);
      setEditProjectId(form.project_id ?? "");
      setEditTitle(form.title);
      setEditDesc(form.description);
      setEditSchemaJson(form.schema_json);
    } else {
      setEditId(null);
      setEditProjectId(projects[0]?.id ?? "");
      setEditTitle(DEFAULT_FORM_SCHEMA.title);
      setEditDesc(DEFAULT_FORM_SCHEMA.description);
      setEditSchemaJson(JSON.stringify(DEFAULT_FORM_SCHEMA, null, 2));
    }
    setEditorOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      JSON.parse(editSchemaJson);
      const saved = await api.saveForm({
        id: editId,
        projectId: editProjectId || null,
        title: editTitle.trim(),
        description: editDesc.trim(),
        status: "Draft",
        schemaJson: editSchemaJson,
      });
      setSelected(saved);
      setEditorOpen(false);
      addToast({ type: "success", title: "Form saved" });
      triggerRefresh();
    } catch (err) {
      addToast({ type: "error", title: "Invalid JSON schema or save failed", description: String(err) });
    }
  };

  const parsedSchema: DynamicFormSchema | null = selected
    ? (() => {
        try {
          return JSON.parse(selected.schema_json) as DynamicFormSchema;
        } catch {
          return null;
        }
      })()
    : null;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)]">Dynamic Intake Forms</h1>
          <p className="text-xs text-[var(--text-muted)]">
            JSON-schema-driven client intake forms with conditional logic, validation, and unanswered question tracking
          </p>
        </div>
        <Button onClick={() => openEditor()}>
          <Plus className="w-3.5 h-3.5" />
          New Form
        </Button>
      </div>

      {forms.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="w-5 h-5" />}
          title="No intake forms yet"
          description="Forms are automatically generated by the AI Project Architect or can be created manually."
          action={<Button onClick={() => openEditor()}>Create Starter Form</Button>}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="space-y-2">
            {forms.map((f) => (
              <button
                key={f.id}
                onClick={() => setSelected(f)}
                className={`w-full text-left p-3 rounded-lg border cursor-pointer ${
                  selected?.id === f.id
                    ? "bg-[var(--accent)] border-[var(--primary)]/50"
                    : "bg-[var(--surface)] border-[var(--border)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text)] truncate">{f.title}</span>
                  <Badge>{f.status}</Badge>
                </div>
                <div className="text-[11px] text-[var(--text-muted)] mt-1">
                  {f.submission_count} submission{f.submission_count === 1 ? "" : "s"} · {formatDate(f.updated_at)}
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-2 space-y-4">
            {selected && parsedSchema && (
              <>
                <Card className="p-5 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Live Form Renderer
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button size="sm" variant="secondary" onClick={() => openEditor(selected)}>
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit Schema
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={async () => {
                          const copy = await api.duplicateForm(selected.id);
                          setSelected(copy);
                          triggerRefresh();
                        }}
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Duplicate
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          downloadJson(`${selected.title.replace(/\s+/g, "_")}.json`, {
                            form: parsedSchema,
                            submissions,
                          })
                        }
                      >
                        <Download className="w-3.5 h-3.5" />
                        Export JSON
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const html = exportShareableIntakeHtml(selected.id, parsedSchema);
                          const blob = new Blob([html], { type: "text/html" });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement("a");
                          a.href = url;
                          a.download = `${selected.title.replace(/\s+/g, "_")}_Client_Form.html`;
                          a.click();
                          URL.revokeObjectURL(url);
                          addToast({ type: "success", title: "Exported standalone HTML client form" });
                        }}
                      >
                        Share HTML
                      </Button>
                      <label className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-xs border border-[var(--border)] bg-[var(--bg)] hover:bg-[var(--surface-elevated)] cursor-pointer">
                        Import Response
                        <input
                          type="file"
                          accept=".json"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            try {
                              const parsed = parseClientIntakeResponseJson(await f.text());
                              await api.submitFormResponse({
                                formId: selected.id,
                                projectId: selected.project_id,
                                submittedBy: parsed.submittedBy,
                                responsesJson: JSON.stringify(parsed.responses),
                                unansweredKeysJson: "[]",
                              });
                              const subs = await api.listFormSubmissions(selected.id);
                              setSubmissions(subs);
                              triggerRefresh();
                              addToast({ type: "success", title: `Imported response from ${parsed.submittedBy}` });
                            } catch (err) {
                              addToast({ type: "error", title: "Import failed", description: String(err) });
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <DynamicFormRenderer
                    schema={parsedSchema}
                    onSubmit={async ({ submittedBy, responses, unansweredKeys }) => {
                      await api.submitFormResponse({
                        formId: selected.id,
                        projectId: selected.project_id,
                        submittedBy,
                        responsesJson: JSON.stringify(responses),
                        unansweredKeysJson: JSON.stringify(unansweredKeys),
                      });
                      addToast({ type: "success", title: "Form submission recorded" });
                      triggerRefresh();
                    }}
                  />
                </Card>

                <Card className="p-4 space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Recorded Submissions ({submissions.length})
                  </h3>
                  {submissions.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">No submissions yet.</p>
                  ) : (
                    submissions.map((sub) => {
                      const unanswered: string[] = JSON.parse(sub.unanswered_keys_json || "[]");
                      return (
                        <div key={sub.id} className="p-3 rounded bg-[var(--bg)] border border-[var(--border)] text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <strong>{sub.submitted_by}</strong>
                            <span className="text-[11px] text-[var(--text-muted)]">
                              {formatDate(sub.submitted_at)} · {unanswered.length} unanswered
                            </span>
                          </div>
                          <pre className="text-[11px] text-[var(--text-muted)] overflow-x-auto">
                            {JSON.stringify(JSON.parse(sub.responses_json || "{}"), null, 2)}
                          </pre>
                        </div>
                      );
                    })
                  )}
                </Card>
              </>
            )}
          </div>
        </div>
      )}

      <Modal open={editorOpen} onClose={() => setEditorOpen(false)} title="Edit Form Schema" maxWidth="max-w-2xl">
        <form onSubmit={handleSaveForm} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">Title</label>
              <Input required value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">Linked Project</label>
              <Select value={editProjectId} onChange={(e) => setEditProjectId(e.target.value)}>
                <option value="">— Standalone —</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">Description</label>
            <Input value={editDesc} onChange={(e) => setEditDesc(e.target.value)} />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">Form JSON Schema</label>
            <Textarea
              rows={12}
              className="font-mono"
              value={editSchemaJson}
              onChange={(e) => setEditSchemaJson(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setEditorOpen(false)}>Cancel</Button>
            <Button type="submit">Save Form</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
