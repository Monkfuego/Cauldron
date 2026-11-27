import React, { useEffect, useState } from "react";
import { BookOpen, Copy, Download, Edit3, Plus, Trash2, Upload } from "lucide-react";
import { api } from "@/services/api";
import { useAppStore } from "@/stores/useAppStore";
import type { Playbook, ServiceCategory } from "@/types";
import {
  Badge,
  Button,
  Card,
  Input,
  Modal,
  Select,
  Textarea,
} from "@/components/ui/Primitives";
import { downloadJson } from "@/utils/format";

export const PlaybooksPage: React.FC = () => {
  const { addToast, openConfirm, refreshCounter, triggerRefresh } = useAppStore();
  const [playbooks, setPlaybooks] = useState<Playbook[]>([]);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [selected, setSelected] = useState<Playbook | null>(null);
  const [editing, setEditing] = useState(false);

  // Edit form state
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [description, setDescription] = useState("");
  const [foldersText, setFoldersText] = useState("");
  const [deliverablesText, setDeliverablesText] = useState("");
  const [standardsText, setStandardsText] = useState("");
  const [tasksText, setTasksText] = useState("");

  const load = async () => {
    try {
      const [pbs, cats] = await Promise.all([api.listPlaybooks(), api.listServiceCategories()]);
      setPlaybooks(pbs);
      setCategories(cats);
      if (!selected && pbs.length > 0) setSelected(pbs[0]);
      else if (selected) {
        const updated = pbs.find((p) => p.id === selected.id);
        if (updated) setSelected(updated);
      }
    } catch (err) {
      addToast({ type: "error", title: "Failed to load playbooks", description: String(err) });
    }
  };

  useEffect(() => {
    load();
  }, [refreshCounter]);

  const openEditor = (pb?: Playbook) => {
    if (pb) {
      setEditId(pb.id);
      setName(pb.name);
      setCategoryId(pb.category_id ?? "");
      setDescription(pb.description);
      setFoldersText(pb.folder_template.join("\n"));
      setDeliverablesText(pb.deliverables.join("\n"));
      setStandardsText(pb.quality_standards.join("\n"));
      const phaseById = Object.fromEntries(pb.phases.map((ph) => [ph.id, ph.name]));
      setTasksText(
        pb.tasks
          .map(
            (t) =>
              `${t.phase_id ? phaseById[t.phase_id] ?? "General" : "General"} | ${t.title} | ${t.priority} | ${t.estimated_hours}`
          )
          .join("\n")
      );
    } else {
      setEditId(null);
      setName("");
      setCategoryId(categories[0]?.id ?? "");
      setDescription("");
      setFoldersText("01_Requirements\n02_Execution\n03_Testing\n04_Delivery");
      setDeliverablesText("Primary Deliverable\nHandover Documentation");
      setStandardsText("All requirements verified\nZero critical defects");
      setTasksText("Discovery | Confirm requirements | High | 2\nExecution | Build core deliverable | High | 8\nDelivery | Final QA & handover | Medium | 2");
    }
    setEditing(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const lines = tasksText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

    const phaseNames = Array.from(
      new Set(lines.map((l) => l.split("|")[0]?.trim() || "General"))
    );

    const phases = phaseNames.map((pName, i) => ({
      name: pName,
      description: "",
      sort_order: i + 1,
    }));

    const tasks = lines.map((l, i) => {
      const [phase_name, title, priority, hours] = l.split("|").map((s) => s.trim());
      return {
        phase_name: phase_name || "General",
        title: title || `Task ${i + 1}`,
        description: "",
        priority: priority || "Medium",
        estimated_hours: Number(hours) || 2,
        sort_order: i + 1,
      };
    });

    try {
      const saved = await api.savePlaybook({
        id: editId,
        category_id: categoryId || null,
        name: name.trim(),
        description: description.trim(),
        folder_template: foldersText.split("\n").map((s) => s.trim()).filter(Boolean),
        required_client_info: selected?.required_client_info ?? [],
        required_documents: selected?.required_documents ?? [],
        quality_standards: standardsText.split("\n").map((s) => s.trim()).filter(Boolean),
        deliverables: deliverablesText.split("\n").map((s) => s.trim()).filter(Boolean),
        completion_criteria: selected?.completion_criteria ?? [],
        phases,
        tasks,
      });
      setSelected(saved);
      setEditing(false);
      addToast({ type: "success", title: "Playbook saved", description: saved.name });
      triggerRefresh();
    } catch (err) {
      addToast({ type: "error", title: "Save failed", description: String(err) });
    }
  };

  const handleDuplicate = async (pb: Playbook) => {
    try {
      const copy = await api.duplicatePlaybook(pb.id);
      setSelected(copy);
      addToast({ type: "success", title: "Playbook duplicated", description: copy.name });
      triggerRefresh();
    } catch (err) {
      addToast({ type: "error", title: "Duplicate failed", description: String(err) });
    }
  };

  const handleDelete = (pb: Playbook) => {
    openConfirm({
      title: "Delete Playbook",
      description: `Delete playbook "${pb.name}"? Existing projects that already applied it will keep their generated tasks.`,
      confirmLabel: "Delete",
      variant: "danger",
      onConfirm: async () => {
        await api.deletePlaybook(pb.id);
        setSelected(null);
        addToast({ type: "info", title: "Playbook deleted" });
        triggerRefresh();
      },
    });
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = JSON.parse(await file.text());
      const saved = await api.savePlaybook({
        id: null,
        category_id: raw.category_id ?? null,
        name: raw.name || "Imported Playbook",
        description: raw.description || "",
        folder_template: raw.folder_template || [],
        required_client_info: raw.required_client_info || [],
        required_documents: raw.required_documents || [],
        quality_standards: raw.quality_standards || [],
        deliverables: raw.deliverables || [],
        completion_criteria: raw.completion_criteria || [],
        phases: (raw.phases || []).map((ph: { name: string; description?: string }, i: number) => ({
          name: ph.name,
          description: ph.description || "",
          sort_order: i + 1,
        })),
        tasks: (raw.tasks || []).map((t: { phase_name?: string; title: string; priority?: string; estimated_hours?: number }, i: number) => ({
          phase_name: t.phase_name || "General",
          title: t.title,
          description: "",
          priority: t.priority || "Medium",
          estimated_hours: t.estimated_hours || 2,
          sort_order: i + 1,
        })),
      });
      setSelected(saved);
      addToast({ type: "success", title: "Playbook imported", description: saved.name });
      triggerRefresh();
    } catch (err) {
      addToast({ type: "error", title: "Import failed", description: String(err) });
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)]">Playbook Library</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Reusable service workflows, folder templates, quality standards, and starter tasks across all 8 categories
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 h-8.5 px-3 text-xs font-medium rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text)] hover:bg-[var(--border)] cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Import JSON
            <input type="file" accept=".json" className="hidden" onChange={handleImportJson} />
          </label>
          <Button onClick={() => openEditor()}>
            <Plus className="w-3.5 h-3.5" />
            New Playbook
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left List */}
        <div className="space-y-2">
          {playbooks.map((pb) => {
            const active = selected?.id === pb.id;
            return (
              <button
                key={pb.id}
                onClick={() => setSelected(pb)}
                className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? "bg-[var(--accent)] border-[var(--primary)]/50"
                    : "bg-[var(--surface)] border-[var(--border)] hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text)] truncate">
                    {pb.name}
                  </span>
                  {pb.is_system && <Badge variant="muted">Starter</Badge>}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] mt-1">
                  {pb.category_name ?? "General"} · {pb.folder_template.length} folders ·{" "}
                  {pb.tasks.length} tasks
                </div>
              </button>
            );
          })}
        </div>

        {/* Right Detail */}
        <div className="lg:col-span-2">
          {selected ? (
            <Card className="p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--border)]">
                <div>
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[var(--primary)]" />
                    <h2 className="text-base font-semibold text-[var(--text)]">{selected.name}</h2>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-1">{selected.description}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" variant="secondary" onClick={() => openEditor(selected)}>
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => handleDuplicate(selected)}>
                    <Copy className="w-3.5 h-3.5" />
                    Duplicate
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => downloadJson(`${selected.name.replace(/\s+/g, "_")}.json`, selected)}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => handleDelete(selected)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <h3 className="font-semibold text-[var(--text)] mb-1.5">Folder Template</h3>
                  <div className="p-2.5 rounded-md bg-[var(--bg)] border border-[var(--border)] font-mono text-[11px] space-y-1">
                    {selected.folder_template.map((f) => (
                      <div key={f} className="text-[var(--text-muted)]">
                        📁 {f}/
                      </div>
                    ))}
                  </div>
                </div>
                <div className="space-y-3">
                  <div>
                    <h3 className="font-semibold text-[var(--text)] mb-1">Deliverables</h3>
                    <ul className="list-disc list-inside text-[var(--text-muted)] space-y-0.5">
                      {selected.deliverables.map((d) => (
                        <li key={d}>{d}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="font-semibold text-[var(--text)] mb-1">Quality Standards</h3>
                    <ul className="list-disc list-inside text-[var(--text-muted)] space-y-0.5">
                      {selected.quality_standards.map((q) => (
                        <li key={q}>{q}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-[var(--text)] mb-2">
                  Default Phases & Tasks ({selected.tasks.length})
                </h3>
                {selected.tasks.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    No default tasks defined yet. Click Edit to add phases and tasks.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-md">
                    {selected.tasks.map((t) => (
                      <div key={t.id} className="px-3 py-2 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-medium text-[var(--text)]">{t.title}</div>
                          {t.description && (
                            <div className="text-[11px] text-[var(--text-muted)]">{t.description}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Badge>{t.priority}</Badge>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {t.estimated_hours}h
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          ) : (
            <Card className="p-8 text-center text-xs text-[var(--text-muted)]">
              Select a playbook to inspect or edit it.
            </Card>
          )}
        </div>
      </div>

      <Modal
        open={editing}
        onClose={() => setEditing(false)}
        title={editId ? "Edit Playbook" : "Create Playbook"}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                Playbook Name *
              </label>
              <Input required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                Category
              </label>
              <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">General</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              Description
            </label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                Folder Template (one per line)
              </label>
              <Textarea rows={4} value={foldersText} onChange={(e) => setFoldersText(e.target.value)} />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                Deliverables (one per line)
              </label>
              <Textarea rows={4} value={deliverablesText} onChange={(e) => setDeliverablesText(e.target.value)} />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              Quality Standards (one per line)
            </label>
            <Textarea rows={3} value={standardsText} onChange={(e) => setStandardsText(e.target.value)} />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              Tasks (format: Phase | Title | Priority | Hours)
            </label>
            <Textarea rows={5} value={tasksText} onChange={(e) => setTasksText(e.target.value)} className="font-mono" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Playbook</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
