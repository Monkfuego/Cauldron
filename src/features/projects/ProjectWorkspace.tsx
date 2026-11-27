import React, { useEffect, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Bot,
  CheckCircle2,
  ClipboardList,
  DollarSign,
  FileText,
  FolderOpen,
  Kanban,
  List,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { api } from "@/services/api";
import { askProjectAssistant } from "@/services/ai/projectAssistant";
import { useAppStore } from "@/stores/useAppStore";
import {
  PROJECT_STATUSES,
  TASK_STATUSES,
  type ActivityLog,
  type AiMessageRecord,
  type DocumentRecord,
  type DynamicFormSchema,
  type FileTreeNode,
  type FormRecord,
  type Milestone,
  type Payment,
  type Project,
  type ProjectDeliverable,
  type ProjectRequirement,
  type ProjectStatus,
  type QaChecklist,
  type Quotation,
  type ServiceCategory,
  type TaskItem,
  type TaskStatus,
} from "@/types";
import { Badge, Button, Card, Input, Select, Textarea } from "@/components/ui/Primitives";
import { DynamicFormRenderer } from "@/features/forms/DynamicFormRenderer";
import { formatCurrency, formatDate, slugify, todayIsoDate } from "@/utils/format";

type TabId =
  | "overview"
  | "tasks"
  | "timeline"
  | "requirements"
  | "forms"
  | "documents"
  | "files"
  | "finance"
  | "qa"
  | "activity"
  | "assistant";

const TABS: { id: TabId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "tasks", label: "Tasks" },
  { id: "timeline", label: "Timeline" },
  { id: "requirements", label: "Requirements" },
  { id: "forms", label: "Forms" },
  { id: "documents", label: "Documents" },
  { id: "files", label: "Files" },
  { id: "finance", label: "Finance" },
  { id: "qa", label: "QA & Delivery" },
  { id: "activity", label: "Activity" },
  { id: "assistant", label: "AI Assistant" },
];

export const ProjectWorkspace: React.FC<{ projectId: string }> = ({ projectId }) => {
  const { settings, navigate, addToast, refreshCounter, triggerRefresh } = useAppStore();
  const [tab, setTab] = useState<TabId>("overview");
  const [project, setProject] = useState<Project | null>(null);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>([]);
  const [requirements, setRequirements] = useState<ProjectRequirement[]>([]);
  const [deliverables, setDeliverables] = useState<ProjectDeliverable[]>([]);
  const [forms, setForms] = useState<FormRecord[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [qaLists, setQaLists] = useState<QaChecklist[]>([]);
  const [activity, setActivity] = useState<ActivityLog[]>([]);
  const [files, setFiles] = useState<FileTreeNode[]>([]);
  const [aiMessages, setAiMessages] = useState<AiMessageRecord[]>([]);

  // Quick input states
  const [taskView, setTaskView] = useState<"kanban" | "list">("kanban");
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskPhase, setNewTaskPhase] = useState("Core Development");
  const [newTaskPriority, setNewTaskPriority] = useState("Medium");

  const [newMsTitle, setNewMsTitle] = useState("");
  const [newMsDate, setNewMsDate] = useState("");

  const [newReqTitle, setNewReqTitle] = useState("");
  const [newDelTitle, setNewDelTitle] = useState("");

  const [newDocTitle, setNewDocTitle] = useState("");
  const [newDocContent, setNewDocContent] = useState("");

  const [quoteTitle, setQuoteTitle] = useState("");
  const [quoteAmount, setQuoteAmount] = useState("");
  const [payAmount, setPayAmount] = useState("");

  const [aiQuestion, setAiQuestion] = useState("");
  const [aiThinking, setAiThinking] = useState(false);

  const loadAll = async () => {
    try {
      const [p, cats, t, ms, reqs, dels, fms, docs, qts, pays, qa, act, msgs] = await Promise.all([
        api.getProject(projectId),
        api.listServiceCategories(),
        api.listTasks(projectId),
        api.listMilestones(projectId),
        api.listRequirements(projectId),
        api.listDeliverables(projectId),
        api.listForms(projectId),
        api.listDocuments(projectId),
        api.listQuotations(projectId),
        api.listPayments(projectId),
        api.listQaChecklists(projectId),
        api.listProjectActivity(projectId),
        api.listProjectAiMessages(projectId),
      ]);
      setProject(p);
      setCategories(cats);
      setTasks(t);
      setMilestones(ms);
      setRequirements(reqs);
      setDeliverables(dels);
      setForms(fms);
      setDocuments(docs);
      setQuotations(qts);
      setPayments(pays);
      setQaLists(qa);
      setActivity(act);
      setAiMessages(msgs);

      if (p.folder_path) {
        api.listProjectFiles(p.folder_path).then(setFiles).catch(() => setFiles([]));
      }
    } catch (err) {
      addToast({ type: "error", title: "Failed to load workspace", description: String(err) });
    }
  };

  useEffect(() => {
    loadAll();
  }, [projectId, refreshCounter]);

  if (!project) {
    return (
      <div className="p-6 text-xs text-[var(--text-muted)]">Loading project workspace...</div>
    );
  }

  const updateStatus = async (status: ProjectStatus) => {
    await api.updateProject({
      id: project.id,
      client_id: project.client_id,
      name: project.name,
      description: project.description,
      status,
      priority: project.priority,
      start_date: project.start_date,
      deadline: project.deadline,
      estimated_budget: project.estimated_budget,
      agreed_value: project.agreed_value,
      currency: project.currency,
      folder_path: project.folder_path,
      notes: project.notes,
      category_ids: project.category_ids,
    });
    addToast({ type: "success", title: `Project marked as ${status}` });
    triggerRefresh();
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    await api.createTask({
      project_id: project.id,
      title: newTaskTitle.trim(),
      phase_name: newTaskPhase,
      priority: newTaskPriority,
    });
    setNewTaskTitle("");
    triggerRefresh();
  };

  const handleCreateWorkspaceOnDisk = async () => {
    if (!settings.workspace_root.trim()) {
      addToast({
        type: "warning",
        title: "Workspace root not set",
        description: "Set your Workspace Root directory in Settings first.",
      });
      navigate("settings");
      return;
    }
    const folderName = slugify(project.name).replace(/-/g, "_");
    const defaultFolders = [
      "01_Client_Requirements",
      "02_Research",
      "03_Design",
      "04_Development",
      "05_Testing",
      "06_Delivery",
      "07_Documentation",
    ];
    const starterFiles = [
      {
        relative_path: "README.md",
        content: `# ${project.name}\n\nClient: ${project.client_name ?? "Unassigned"}\nStatus: ${project.status}\n\n## Description\n${project.description}\n`,
      },
      {
        relative_path: "01_Client_Requirements/requirements.md",
        content: `# Requirements\n\n${requirements.map((r) => `- [${r.is_confirmed ? "x" : " "}] **${r.title}** (${r.priority})`).join("\n")}\n`,
      },
      {
        relative_path: "06_Delivery/delivery_checklist.md",
        content: `# Delivery Checklist\n\n${deliverables.map((d) => `- [${d.is_completed ? "x" : " "}] ${d.title}`).join("\n")}\n`,
      },
    ];
    const res = await api.createProjectWorkspace(
      project.id,
      settings.workspace_root,
      folderName,
      defaultFolders,
      starterFiles,
      false
    );
    addToast({
      type: "success",
      title: "Project workspace created",
      description: res.project_folder_path,
    });
    triggerRefresh();
  };

  const handleAskAssistant = async (promptOverride?: string) => {
    const q = (promptOverride ?? aiQuestion).trim();
    if (!q) return;
    setAiThinking(true);
    setAiQuestion("");
    try {
      await api.saveProjectAiMessage(project.id, "user", q, 0, settings.ai_model);
      const res = await askProjectAssistant(settings, project, q);
      await api.saveProjectAiMessage(project.id, "assistant", res.content, res.tokensUsed, res.model);
      const msgs = await api.listProjectAiMessages(project.id);
      setAiMessages(msgs);
    } catch (err) {
      addToast({ type: "error", title: "AI Assistant error", description: String(err) });
    } finally {
      setAiThinking(false);
    }
  };

  const catNames = categories
    .filter((c) => project.category_ids.includes(c.id))
    .map((c) => c.name);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <button
            onClick={() => navigate("projects")}
            className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Projects
          </button>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-lg font-semibold text-[var(--text)]">{project.name}</h1>
            <Badge variant={project.status === "Completed" ? "success" : "info"}>{project.status}</Badge>
            <Badge>{project.priority}</Badge>
          </div>
          <div className="text-xs text-[var(--text-muted)] flex flex-wrap items-center gap-2">
            <span>Client: {project.client_name ?? "Unassigned"}</span>
            <span>·</span>
            <span>Progress: {project.progress_percent}% ({project.completed_tasks}/{project.total_tasks} tasks)</span>
            {catNames.length > 0 && (
              <>
                <span>·</span>
                <span>{catNames.join(", ")}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Select
            className="w-40"
            value={project.status}
            onChange={(e) => updateStatus(e.target.value as ProjectStatus)}
          >
            {PROJECT_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Select>
          {project.folder_path && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => api.openProjectFolder(project.folder_path)}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Open Folder
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[var(--border)] overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-2 text-xs font-medium border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
              tab === t.id
                ? "border-[var(--primary)] text-[var(--primary)]"
                : "border-transparent text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* OVERVIEW TAB */}
      {tab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="p-4 lg:col-span-2 space-y-4">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                Description
              </h3>
              <p className="text-xs text-[var(--text)] whitespace-pre-wrap">
                {project.description || "No description provided."}
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                Progress ({project.progress_percent}%)
              </h3>
              <div className="h-2 rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                <div className="h-full bg-[var(--primary)]" style={{ width: `${project.progress_percent}%` }} />
              </div>
            </div>
            {project.raw_request && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                  Original Client Request
                </h3>
                <p className="text-xs text-[var(--text-muted)] bg-[var(--bg)] p-3 rounded border border-[var(--border)]">
                  {project.raw_request}
                </p>
              </div>
            )}
          </Card>

          <Card className="p-4 space-y-3 text-xs">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Key Metrics
            </h3>
            <div className="flex justify-between py-1 border-b border-[var(--border)]">
              <span className="text-[var(--text-muted)]">Agreed Value</span>
              <span className="font-semibold">{formatCurrency(project.agreed_value, project.currency)}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border)]">
              <span className="text-[var(--text-muted)]">Collected</span>
              <span className="font-semibold text-emerald-500">
                {formatCurrency(
                  payments.reduce((acc, p) => acc + (p.payment_type === "Refund" ? -p.amount : p.amount), 0),
                  project.currency
                )}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-[var(--border)]">
              <span className="text-[var(--text-muted)]">Deadline</span>
              <span>{formatDate(project.deadline)}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-[var(--text-muted)]">Workspace Folder</span>
              <span className="truncate max-w-[160px]" title={project.folder_path}>
                {project.folder_path || "Not created"}
              </span>
            </div>
          </Card>
        </div>
      )}

      {/* TASKS TAB */}
      {tab === "tasks" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <form onSubmit={handleAddTask} className="flex flex-wrap items-center gap-2 flex-1">
              <Input
                className="max-w-xs"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="New task title..."
              />
              <Input
                className="w-40"
                value={newTaskPhase}
                onChange={(e) => setNewTaskPhase(e.target.value)}
                placeholder="Phase"
              />
              <Select
                className="w-28"
                value={newTaskPriority}
                onChange={(e) => setNewTaskPriority(e.target.value)}
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </Select>
              <Button type="submit" size="sm">
                <Plus className="w-3.5 h-3.5" />
                Add Task
              </Button>
            </form>

            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant={taskView === "kanban" ? "primary" : "secondary"}
                onClick={() => setTaskView("kanban")}
              >
                <Kanban className="w-3.5 h-3.5" />
                Board
              </Button>
              <Button
                size="sm"
                variant={taskView === "list" ? "primary" : "secondary"}
                onClick={() => setTaskView("list")}
              >
                <List className="w-3.5 h-3.5" />
                List
              </Button>
            </div>
          </div>

          {taskView === "kanban" ? (
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
              {TASK_STATUSES.map((col) => {
                const colTasks = tasks.filter((t) => t.status === col);
                return (
                  <Card key={col} className="p-3 space-y-2 bg-[var(--bg)]">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>{col}</span>
                      <Badge>{colTasks.length}</Badge>
                    </div>
                    <div className="space-y-2">
                      {colTasks.map((t) => (
                        <div key={t.id} className="p-2.5 rounded bg-[var(--surface)] border border-[var(--border)] space-y-1.5">
                          <div className="text-xs font-medium text-[var(--text)]">{t.title}</div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            {t.phase_name} · {t.priority}
                          </div>
                          <Select
                            className="h-7 text-[11px]"
                            value={t.status}
                            onChange={async (e) => {
                              await api.updateTaskStatus(t.id, e.target.value as TaskStatus);
                              triggerRefresh();
                            }}
                          >
                            {TASK_STATUSES.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </Select>
                        </div>
                      ))}
                    </div>
                  </Card>
                );
              })}
            </div>
          ) : (
            <Card className="divide-y divide-[var(--border)]">
              {tasks.map((t) => (
                <div key={t.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={t.status === "Done"}
                      onChange={async (e) => {
                        await api.updateTaskStatus(t.id, e.target.checked ? "Done" : "Todo");
                        triggerRefresh();
                      }}
                    />
                    <span className={t.status === "Done" ? "line-through text-[var(--text-muted)]" : "font-medium"}>
                      {t.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant="muted">{t.phase_name}</Badge>
                    <Badge>{t.priority}</Badge>
                    <Badge variant={t.status === "Done" ? "success" : "info"}>{t.status}</Badge>
                  </div>
                </div>
              ))}
            </Card>
          )}
        </div>
      )}

      {/* TIMELINE TAB */}
      {tab === "timeline" && (
        <Card className="p-4 space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newMsTitle.trim()) return;
              await api.createMilestone(project.id, newMsTitle.trim(), "", newMsDate || null);
              setNewMsTitle("");
              setNewMsDate("");
              triggerRefresh();
            }}
            className="flex flex-wrap gap-2"
          >
            <Input className="max-w-xs" value={newMsTitle} onChange={(e) => setNewMsTitle(e.target.value)} placeholder="New milestone..." />
            <Input className="w-40" type="date" value={newMsDate} onChange={(e) => setNewMsDate(e.target.value)} />
            <Button type="submit" size="sm">Add Milestone</Button>
          </form>
          <div className="space-y-2">
            {milestones.map((m) => (
              <div key={m.id} className="p-3 rounded bg-[var(--bg)] border border-[var(--border)] flex items-center justify-between text-xs">
                <div>
                  <div className="font-medium">{m.title}</div>
                  {m.due_date && <div className="text-[11px] text-[var(--text-muted)]">Due {formatDate(m.due_date)}</div>}
                </div>
                <Select
                  className="w-36"
                  value={m.status}
                  onChange={async (e) => {
                    await api.updateMilestoneStatus(m.id, e.target.value);
                    triggerRefresh();
                  }}
                >
                  <option value="Pending">Pending</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Completed">Completed</option>
                </Select>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* REQUIREMENTS & DELIVERABLES TAB */}
      {tab === "requirements" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Requirements ({requirements.length})
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newReqTitle.trim()) return;
                await api.createRequirement(project.id, newReqTitle.trim(), "", "Functional", "Must Have", true, "Manual");
                setNewReqTitle("");
                triggerRefresh();
              }}
              className="flex gap-2"
            >
              <Input value={newReqTitle} onChange={(e) => setNewReqTitle(e.target.value)} placeholder="Add requirement..." />
              <Button type="submit" size="sm">Add</Button>
            </form>
            <div className="space-y-1.5">
              {requirements.map((r) => (
                <label key={r.id} className="flex items-start gap-2 p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={r.is_confirmed}
                    onChange={async (e) => {
                      await api.toggleRequirementConfirmed(r.id, e.target.checked);
                      triggerRefresh();
                    }}
                  />
                  <div className="flex-1">
                    <div className="font-medium">{r.title}</div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {r.priority} · {r.is_confirmed ? "Confirmed" : "Unconfirmed Assumption"}
                    </div>
                  </div>
                </label>
              ))}
            </div>
          </Card>

          <Card className="p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Deliverables ({deliverables.length})
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newDelTitle.trim()) return;
                await api.createDeliverable(project.id, newDelTitle.trim(), "", "");
                setNewDelTitle("");
                triggerRefresh();
              }}
              className="flex gap-2"
            >
              <Input value={newDelTitle} onChange={(e) => setNewDelTitle(e.target.value)} placeholder="Add deliverable..." />
              <Button type="submit" size="sm">Add</Button>
            </form>
            <div className="space-y-1.5">
              {deliverables.map((d) => (
                <label key={d.id} className="flex items-start gap-2 p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={d.is_completed}
                    onChange={async (e) => {
                      await api.toggleDeliverableCompleted(d.id, e.target.checked);
                      triggerRefresh();
                    }}
                  />
                  <span className={d.is_completed ? "line-through text-[var(--text-muted)]" : "font-medium"}>
                    {d.title}
                  </span>
                </label>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* FORMS TAB */}
      {tab === "forms" && (
        <Card className="p-5 space-y-4">
          {forms.length === 0 ? (
            <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
              <span>No intake forms linked to this project yet.</span>
              <Button size="sm" variant="secondary" onClick={() => navigate("forms")}>
                <ClipboardList className="w-3.5 h-3.5" />
                Go to Forms
              </Button>
            </div>
          ) : (
            forms.map((f) => {
              const schema = JSON.parse(f.schema_json) as DynamicFormSchema;
              return (
                <DynamicFormRenderer
                  key={f.id}
                  schema={schema}
                  onSubmit={async ({ submittedBy, responses, unansweredKeys }) => {
                    await api.submitFormResponse({
                      formId: f.id,
                      projectId: project.id,
                      submittedBy,
                      responsesJson: JSON.stringify(responses),
                      unansweredKeysJson: JSON.stringify(unansweredKeys),
                    });
                    addToast({ type: "success", title: "Client intake response saved" });
                    triggerRefresh();
                  }}
                />
              );
            })
          )}
        </Card>
      )}

      {/* DOCUMENTS TAB */}
      {tab === "documents" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Create / Save Document
            </h3>
            <Input value={newDocTitle} onChange={(e) => setNewDocTitle(e.target.value)} placeholder="Document title..." />
            <Textarea rows={8} value={newDocContent} onChange={(e) => setNewDocContent(e.target.value)} placeholder="Markdown content..." />
            <Button
              size="sm"
              onClick={async () => {
                if (!newDocTitle.trim()) return;
                await api.saveDocument({
                  projectId: project.id,
                  title: newDocTitle.trim(),
                  docType: "Brief",
                  content: newDocContent,
                  isApproved: true,
                });
                setNewDocTitle("");
                setNewDocContent("");
                addToast({ type: "success", title: "Document saved" });
                triggerRefresh();
              }}
            >
              <FileText className="w-3.5 h-3.5" />
              Save Document
            </Button>
          </Card>

          <Card className="p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Project Documents ({documents.length})
            </h3>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {documents.map((d) => (
                <div key={d.id} className="p-3 rounded bg-[var(--bg)] border border-[var(--border)] text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{d.title}</span>
                    <Badge variant={d.is_approved ? "success" : "muted"}>
                      {d.is_approved ? "Approved" : "Draft"}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] line-clamp-3 whitespace-pre-wrap">
                    {d.content}
                  </p>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* FILES TAB */}
      {tab === "files" && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Local Project Workspace
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {project.folder_path || "No local folder created yet."}
              </p>
            </div>
            <div className="flex gap-2">
              {!project.folder_path ? (
                <Button size="sm" onClick={handleCreateWorkspaceOnDisk}>
                  <FolderOpen className="w-3.5 h-3.5" />
                  Create Workspace Folders & Starter Docs
                </Button>
              ) : (
                <Button size="sm" variant="secondary" onClick={() => api.openProjectFolder(project.folder_path)}>
                  <FolderOpen className="w-3.5 h-3.5" />
                  Open in Explorer
                </Button>
              )}
            </div>
          </div>

          {files.length > 0 && (
            <div className="p-3 rounded bg-[var(--bg)] border border-[var(--border)] font-mono text-[11px] space-y-1 max-h-80 overflow-y-auto">
              {files.map((node) => (
                <div key={node.relative_path} className="text-[var(--text)]">
                  {node.is_dir ? "📁" : "📄"} {node.relative_path}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* FINANCE TAB */}
      {tab === "finance" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card className="p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Quick Quotation & Payment
            </h3>
            <div className="flex gap-2">
              <Input value={quoteTitle} onChange={(e) => setQuoteTitle(e.target.value)} placeholder="Quotation title..." />
              <Input className="w-28" type="number" value={quoteAmount} onChange={(e) => setQuoteAmount(e.target.value)} placeholder="Amount" />
              <Button
                size="sm"
                onClick={async () => {
                  if (!quoteTitle.trim() || !quoteAmount) return;
                  await api.createQuotation({
                    projectId: project.id,
                    clientId: project.client_id,
                    title: quoteTitle.trim(),
                    amount: Number(quoteAmount),
                    currency: project.currency,
                    status: "Sent",
                    validUntil: null,
                    notes: "",
                  });
                  setQuoteTitle("");
                  setQuoteAmount("");
                  triggerRefresh();
                }}
              >
                Add Quote
              </Button>
            </div>
            <div className="flex gap-2">
              <Input type="number" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} placeholder={`Record payment (${project.currency})...`} />
              <Button
                size="sm"
                onClick={async () => {
                  if (!payAmount) return;
                  await api.recordPayment({
                    projectId: project.id,
                    invoiceId: null,
                    clientId: project.client_id,
                    amount: Number(payAmount),
                    currency: project.currency,
                    paymentType: "Installment",
                    paymentMethod: "Bank Transfer",
                    referenceNumber: "",
                    paidAt: todayIsoDate(),
                    notes: "",
                  });
                  setPayAmount("");
                  addToast({ type: "success", title: "Payment recorded" });
                  triggerRefresh();
                }}
              >
                <DollarSign className="w-3.5 h-3.5" />
                Record Payment
              </Button>
            </div>
          </Card>

          <Card className="p-4 space-y-2 text-xs">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Quotations ({quotations.length}) & Payments ({payments.length})
            </h3>
            {quotations.map((q) => (
              <div key={q.id} className="flex justify-between p-2 rounded bg-[var(--bg)] border border-[var(--border)]">
                <span>{q.quote_number} · {q.title}</span>
                <span className="font-semibold">{formatCurrency(q.amount, q.currency)}</span>
              </div>
            ))}
            {payments.map((p) => (
              <div key={p.id} className="flex justify-between p-2 rounded bg-[var(--bg)] border border-[var(--border)]">
                <span>{p.payment_type} ({formatDate(p.paid_at)})</span>
                <span className="font-semibold text-emerald-500">+{formatCurrency(p.amount, p.currency)}</span>
              </div>
            ))}
          </Card>
        </div>
      )}

      {/* QA & DELIVERY TAB */}
      {tab === "qa" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              QA & Delivery Checklists
            </h3>
            <div className="flex gap-2">
              {qaLists.length === 0 && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    await api.createQaChecklist(project.id, "Standard Delivery Checklist", "Delivery", [
                      { title: "Verify all core requirements", description: "Check against confirmed client scope", expected_result: "100% pass" },
                      { title: "Test responsive & edge cases", description: "Desktop, mobile, error states", expected_result: "Zero critical defects" },
                      { title: "Prepare client handover & docs", description: "README, credentials guide, walkthrough", expected_result: "Handover accepted" },
                    ]);
                    triggerRefresh();
                  }}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Generate Delivery Checklist
                </Button>
              )}
              {project.status !== "Completed" && (
                <Button size="sm" onClick={() => updateStatus("Completed")}>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Close & Complete Project
                </Button>
              )}
            </div>
          </div>

          {qaLists.map((cl) => (
            <Card key={cl.id} className="p-4 space-y-2">
              <div className="text-xs font-semibold text-[var(--text)]">{cl.title}</div>
              {cl.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] text-xs">
                  <div>
                    <div className="font-medium">{item.title}</div>
                    {item.expected_result && (
                      <div className="text-[11px] text-[var(--text-muted)]">Expected: {item.expected_result}</div>
                    )}
                  </div>
                  <Select
                    className="w-28"
                    value={item.status}
                    onChange={async (e) => {
                      await api.updateQaItem(item.id, e.target.value, item.actual_result);
                      triggerRefresh();
                    }}
                  >
                    <option value="Pending">Pending</option>
                    <option value="Passed">Passed</option>
                    <option value="Failed">Failed</option>
                    <option value="Skipped">Skipped</option>
                  </Select>
                </div>
              ))}
            </Card>
          ))}
        </div>
      )}

      {/* ACTIVITY TAB */}
      {tab === "activity" && (
        <Card className="p-4 space-y-2">
          {activity.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No activity logged yet.</p>
          ) : (
            activity.map((a) => (
              <div key={a.id} className="flex items-center gap-2 text-xs py-1.5 border-b border-[var(--border)] last:border-0">
                <Activity className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                <span className="flex-1">{a.summary}</span>
                <span className="text-[11px] text-[var(--text-muted)]">{formatDate(a.created_at)}</span>
              </div>
            ))
          )}
        </Card>
      )}

      {/* AI ASSISTANT TAB */}
      {tab === "assistant" && (
        <Card className="p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Bot className="w-4 h-4 text-[var(--primary)]" />
              Context-Aware Project Assistant
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                "What should I do next?",
                "Is this project ready for delivery?",
                "Generate a client update",
                "What information is missing?",
              ].map((q) => (
                <button
                  key={q}
                  onClick={() => handleAskAssistant(q)}
                  className="px-2 py-1 rounded bg-[var(--surface-elevated)] text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 max-h-96 overflow-y-auto">
            {aiMessages.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-8 text-center">
                Ask anything about this project. Answers are grounded in your tasks, requirements, forms, and QA status.
              </p>
            ) : (
              aiMessages.map((m) => (
                <div
                  key={m.id}
                  className={`p-3 rounded-lg text-xs whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-[var(--primary)]/10 border border-[var(--primary)]/20 ml-12"
                      : "bg-[var(--bg)] border border-[var(--border)] mr-12"
                  }`}
                >
                  <div className="text-[10px] font-semibold uppercase text-[var(--text-muted)] mb-1">
                    {m.role === "user" ? "You" : `Assistant (${m.model})`}
                  </div>
                  {m.content}
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAskAssistant();
            }}
            className="flex gap-2"
          >
            <Input
              value={aiQuestion}
              onChange={(e) => setAiQuestion(e.target.value)}
              placeholder="Ask about next steps, blockers, client updates, or handover..."
            />
            <Button type="submit" disabled={aiThinking || !aiQuestion.trim()}>
              {aiThinking ? <Sparkles className="w-3.5 h-3.5 animate-pulse" /> : <Send className="w-3.5 h-3.5" />}
              Send
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
};
