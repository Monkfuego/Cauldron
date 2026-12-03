import React, { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  Briefcase,
  FolderOpen,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { buildProjectInitializations } from "@/utils/workspaceInit";
import { api } from "@/services/api";
import { useAppStore } from "@/stores/useAppStore";
import {
  CLIENT_STATUSES,
  PRIORITIES,
  PROJECT_STATUSES,
  type Client,
  type Playbook,
  type Project,
  type ServiceCategory,
} from "@/types";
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
import { formatCurrency, formatDate } from "@/utils/format";

export const ProjectsPage: React.FC = () => {
  const { navigate, globalSearch, refreshCounter, triggerRefresh, addToast, openConfirm, settings } =
    useAppStore();

  const [projects, setProjects] = useState<Project[]>([]);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [playbooks, setPlaybooks] = useState<Playbook[]>([]);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [localSearch, setLocalSearch] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [clientId, setClientId] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("Medium");
  const [deadline, setDeadline] = useState("");
  const [agreedValue, setAgreedValue] = useState("0");
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  const [selectedPlaybooks, setSelectedPlaybooks] = useState<string[]>([]);
  const [createFolderOnDisk, setCreateFolderOnDisk] = useState(true);
  const [launchEditor, setLaunchEditor] = useState<"none" | "antigravity" | "vscode">("antigravity");
  const [customRoot, setCustomRoot] = useState("");
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [p, c, cl, pb] = await Promise.all([
        api.listProjects(),
        api.listServiceCategories(),
        api.listClients(),
        api.listPlaybooks(),
      ]);
      setProjects(p);
      setCategories(c);
      setClients(cl);
      setPlaybooks(pb);
    } catch (err) {
      addToast({ type: "error", title: "Failed to load projects", description: String(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [refreshCounter]);

  const query = (localSearch || globalSearch).trim().toLowerCase();
  const filtered = projects.filter((p) => {
    if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
    if (categoryFilter !== "ALL" && !p.category_ids.includes(categoryFilter)) return false;
    if (
      query &&
      !p.name.toLowerCase().includes(query) &&
      !p.description.toLowerCase().includes(query) &&
      !(p.client_name ?? "").toLowerCase().includes(query)
    ) {
      return false;
    }
    return true;
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const created = await api.createProject({
        name: name.trim(),
        client_id: clientId || null,
        description: description.trim(),
        priority,
        status: "Discovery",
        deadline: deadline || null,
        agreed_value: Number(agreedValue) || 0,
        currency: settings.default_currency || "INR",
        category_ids: selectedCats,
      });
      if (selectedPlaybooks.length > 0) {
        await api.applyPlaybooksToProject(created.id, selectedPlaybooks);
      }
      if (createFolderOnDisk) {
        const root =
          customRoot.trim() ||
          useAppStore.getState().settings.workspace_root.trim() ||
          (await api.getDefaultWorkspaceRoot());
        const chosenPlaybooks = playbooks.filter((pb) => selectedPlaybooks.includes(pb.id));
        const { folderName, folders, files } = buildProjectInitializations({
          project: created,
          playbooks: chosenPlaybooks,
        });
        const ws = await api.createProjectWorkspace(created.id, root, folderName, folders, files, false);
        if (launchEditor !== "none") {
          await api.openInEditor(ws.project_folder_path, launchEditor).catch((err) => {
            addToast({ type: "warning", title: "Folder created, editor launch failed", description: String(err) });
          });
        }
      }
      addToast({ type: "success", title: "Project created", description: created.name });
      setCreateOpen(false);
      setName("");
      setDescription("");
      setSelectedCats([]);
      setSelectedPlaybooks([]);
      triggerRefresh();
      navigate("project_detail", { projectId: created.id });
    } catch (err) {
      addToast({ type: "error", title: "Failed to create project", description: String(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (p: Project) => {
    openConfirm({
      title: "Delete Project",
      description: `Are you sure you want to delete "${p.name}"? All tasks, milestones, requirements, forms, and finance records linked to this project in SQLite will be removed. Local files on disk will NOT be deleted.`,
      confirmLabel: "Delete Project",
      variant: "danger",
      onConfirm: async () => {
        await api.deleteProject(p.id);
        const st = useAppStore.getState();
        if (st.selectedProjectId === p.id) {
          st.setSelectedProjectId(null);
        }
        if (st.wizardSession.createdProjectId === p.id) {
          st.setWizardSession({
            createdProjectId: null,
            createdFolderPath: "",
            projectName: "",
          });
        }
        addToast({ type: "info", title: "Project deleted", description: p.name });
        triggerRefresh();
      },
    });
  };

  const catMap = Object.fromEntries(categories.map((c) => [c.id, c]));

  return (
    <div className="p-6 space-y-5 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)]">Projects</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Manage client workspaces, tasks, deliverables, and progress
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => setCreateOpen(true)}>
            <Plus className="w-3.5 h-3.5" />
            New Manual Project
          </Button>
          <Button onClick={() => navigate("architect")}>
            <Sparkles className="w-3.5 h-3.5" />
            AI Project Architect
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <Input
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Search projects or clients..."
            className="pl-8"
          />
        </div>
        <div className="w-44">
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">All Statuses</option>
            {PROJECT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-52">
          <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="ALL">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {loading ? (
        <div className="text-xs text-[var(--text-muted)] py-8">Loading projects...</div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="w-5 h-5" />}
          title={projects.length === 0 ? "No projects yet" : "No matching projects"}
          description={
            projects.length === 0
              ? "Start with the AI Project Architect to turn a client's natural-language request into a structured project, or create one manually."
              : "Try clearing your search or changing status/category filters."
          }
          action={
            <Button onClick={() => navigate("architect")}>
              <Sparkles className="w-3.5 h-3.5" />
              Initiate with AI
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((p) => (
            <Card
              key={p.id}
              className="p-4 flex flex-col justify-between hover:border-[var(--border-strong)] transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <button
                    onClick={() => navigate("project_detail", { projectId: p.id })}
                    className="text-sm font-semibold text-[var(--text)] hover:text-[var(--primary)] text-left cursor-pointer"
                  >
                    {p.name}
                  </button>
                  <Badge variant={p.status === "Completed" ? "success" : "info"}>
                    {p.status}
                  </Badge>
                </div>

                <div className="text-[11px] text-[var(--text-muted)] mt-1">
                  {p.client_name ? `Client: ${p.client_name}` : "No client assigned"} · Priority:{" "}
                  {p.priority}
                </div>

                {p.description && (
                  <p className="text-xs text-[var(--text-muted)] mt-2 line-clamp-2">
                    {p.description}
                  </p>
                )}

                <div className="flex flex-wrap gap-1 mt-3">
                  {p.category_ids.map((cid) => {
                    const cat = catMap[cid];
                    if (!cat) return null;
                    return (
                      <Badge key={cid} variant="muted">
                        {cat.name}
                      </Badge>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[var(--border)] space-y-2.5">
                <div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] mb-1">
                    <span>
                      Progress ({p.completed_tasks}/{p.total_tasks} tasks)
                    </span>
                    <span className="font-medium text-[var(--text)]">{p.progress_percent}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--primary)] transition-all"
                      style={{ width: `${p.progress_percent}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span>{formatCurrency(p.agreed_value, p.currency)}</span>
                  <span>Due: {formatDate(p.deadline)}</span>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => navigate("project_detail", { projectId: p.id })}
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    Open Workspace
                  </Button>
                  <button
                    onClick={() => handleDelete(p)}
                    title="Delete project"
                    className="p-1.5 rounded text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create Manual Project Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Manual Project"
        subtitle="Set up a project directly without AI initiation"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              Project Name *
            </label>
            <Input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Apex Surgical E-Commerce Portal"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                Client
              </label>
              <Select value={clientId} onChange={(e) => setClientId(e.target.value)}>
                <option value="">— Unassigned —</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.company ? `(${c.company})` : ""}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                Priority
              </label>
              <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
                {PRIORITIES.map((pr) => (
                  <option key={pr} value={pr}>
                    {pr}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                Agreed Value ({settings.default_currency || "INR"})
              </label>
              <Input
                type="number"
                value={agreedValue}
                onChange={(e) => setAgreedValue(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                Deadline
              </label>
              <Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
              Description
            </label>
            <Textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief project summary..."
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1.5">
              Service Categories
            </label>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((c) => {
                const active = selectedCats.includes(c.id);
                return (
                  <button
                    type="button"
                    key={c.id}
                    onClick={() =>
                      setSelectedCats((prev) =>
                        active ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                      )
                    }
                    className={`px-2.5 py-1 rounded-md text-xs border cursor-pointer transition-colors ${
                      active
                        ? "bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)] font-medium"
                        : "bg-[var(--bg)] border-[var(--border)] text-[var(--text-muted)]"
                    }`}
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1.5">
              Apply Playbooks (generates starter tasks)
            </label>
            <div className="max-h-32 overflow-y-auto space-y-1 border border-[var(--border)] rounded-md p-2 bg-[var(--bg)]">
              {playbooks.map((pb) => {
                const checked = selectedPlaybooks.includes(pb.id);
                return (
                  <label key={pb.id} className="flex items-center gap-2 text-xs cursor-pointer py-0.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedPlaybooks((prev) =>
                          checked ? prev.filter((id) => id !== pb.id) : [...prev, pb.id]
                        )
                      }
                    />
                    <span className="text-[var(--text)]">{pb.name}</span>
                    <span className="text-[10px] text-[var(--text-muted)]">
                      ({pb.tasks.length} tasks)
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="p-3 rounded-md border border-[var(--border)] bg-[var(--bg)] space-y-2.5">
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={createFolderOnDisk}
                onChange={(e) => setCreateFolderOnDisk(e.target.checked)}
              />
              Create & initialize project folder on disk (README, .gitignore, .vscode, starter docs)
            </label>
            {createFolderOnDisk && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                <div className="flex gap-1.5">
                  <Input
                    value={customRoot}
                    onChange={(e) => setCustomRoot(e.target.value)}
                    placeholder="Default: Documents/Cauldron_Projects"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      const sel = await open({ directory: true, multiple: false });
                      if (typeof sel === "string") setCustomRoot(sel);
                    }}
                  >
                    Browse
                  </Button>
                </div>
                <Select
                  value={launchEditor}
                  onChange={(e) => setLaunchEditor(e.target.value as "none" | "antigravity" | "vscode")}
                >
                  <option value="antigravity">Launch in Antigravity</option>
                  <option value="vscode">Launch in VS Code</option>
                  <option value="none">Do not launch editor</option>
                </Select>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Creating..." : "Create Project"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// Keep CLIENT_STATUSES imported cleanly if needed later
void CLIENT_STATUSES;
