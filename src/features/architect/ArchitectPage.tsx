import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FolderTree,
  Loader2,
  Play,
  Settings,
  Sparkles,
} from "lucide-react";
import { api } from "@/services/api";
import {
  runFullArchitectPipeline,
  type ArchitectPipelineResult,
} from "@/services/ai/architectPipeline";
import { useAppStore } from "@/stores/useAppStore";
import type { Playbook, ServiceCategory } from "@/types";
import {
  Badge,
  Button,
  Card,
  Input,
  Textarea,
} from "@/components/ui/Primitives";
import { convertCurrency, slugify } from "@/utils/format";

const EXAMPLE_REQUEST =
  "A client (MedSupply India) wants an e-commerce website for surgical supplies. They have 200 products, need product filtering, an admin panel, quotation requests for some products, online payments for others, SEO, and deployment.";

export const ArchitectPage: React.FC = () => {
  const { settings, navigate, addToast, triggerRefresh, openConfirm } = useAppStore();
  const [rawRequest, setRawRequest] = useState("");
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [playbooks, setPlaybooks] = useState<Playbook[]>([]);
  const [hasKey, setHasKey] = useState<boolean>(false);

  const [running, setRunning] = useState(false);
  const [stageText, setStageText] = useState("");
  const [plan, setPlan] = useState<ArchitectPipelineResult | null>(null);

  // Editable review state
  const [projectName, setProjectName] = useState("");
  const [clientName, setClientName] = useState("");
  const [clientCompany, setClientCompany] = useState("");
  const [agreedValue, setAgreedValue] = useState("0");
  const [selectedCats, setSelectedCats] = useState<string[]>([]);
  const [clarificationAnswers, setClarificationAnswers] = useState<Record<string, string>>({});
  const [createFoldersOnApprove, setCreateFoldersOnApprove] = useState(true);
  const [approving, setApproving] = useState(false);

  useEffect(() => {
    Promise.all([
      api.listServiceCategories(),
      api.listPlaybooks(),
      api.checkAiApiKey(settings.ai_provider),
    ])
      .then(([cats, pbs, keyOk]) => {
        setCategories(cats);
        setPlaybooks(pbs);
        setHasKey(keyOk);
      })
      .catch(() => {});
  }, [settings.ai_provider]);

  const executePipeline = async () => {
    setRunning(true);
    setPlan(null);
    try {
      const result = await runFullArchitectPipeline(
        settings,
        rawRequest.trim(),
        categories,
        playbooks,
        (stage) => setStageText(stage)
      );
      setPlan(result);
      setProjectName(result.parsed.project_name);
      setClientName(result.parsed.client_name || "");
      setClientCompany(result.parsed.client_company || "");
      const targetCur = settings.default_currency || "INR";
      setAgreedValue(String(convertCurrency(result.parsed.estimated_budget_inr ?? 0, "INR", targetCur)));
      setSelectedCats(result.classification.category_ids);
      setClarificationAnswers({});
      addToast({
        type: "success",
        title: "Blueprint generated",
        description: `Used ${result.totalTokensUsed} tokens. Review and edit before approving.`,
      });
    } catch (err) {
      addToast({
        type: "error",
        title: "AI Architect failed",
        description: String(err),
      });
    } finally {
      setRunning(false);
      setStageText("");
    }
  };

  const handleAnalyze = () => {
    if (!rawRequest.trim()) return;
    if (!hasKey) {
      addToast({
        type: "warning",
        title: "AI API key not configured",
        description: `Configure your ${settings.ai_provider} API key in Settings first.`,
      });
      return;
    }
    if (settings.confirm_before_external_ai) {
      openConfirm({
        title: "Send Request to External AI Provider?",
        description: `Rexx OS will send your client request to ${settings.ai_provider} (${settings.ai_model}) to extract requirements, classify categories, and generate the project blueprint.`,
        confirmLabel: "Run AI Architect",
        onConfirm: executePipeline,
      });
    } else {
      void executePipeline();
    }
  };

  const handleApproveAndCreate = async () => {
    if (!plan || !projectName.trim()) return;
    setApproving(true);
    try {
      // 1. Create client if provided
      let clientId: string | null = null;
      if (clientName.trim()) {
        const client = await api.saveClient({
          name: clientName.trim(),
          company: clientCompany.trim(),
          email: "",
          phone: "",
          website: "",
          notes: `Initiated via AI Architect`,
          status: "Active",
          lead_source: "AI Architect",
        });
        clientId = client.id;
      }

      // 2. Create project
      const project = await api.createProject({
        client_id: clientId,
        name: projectName.trim(),
        description: plan.parsed.summary,
        raw_request: rawRequest.trim(),
        status: "Approved",
        priority: "High",
        estimated_budget: Number(agreedValue) || 0,
        agreed_value: Number(agreedValue) || 0,
        currency: settings.default_currency || "INR",
        blueprint_json: JSON.stringify(plan.blueprint),
        category_ids: selectedCats,
      });

      // 3. Save requirements & deliverables
      for (const req of plan.requirements.requirements) {
        await api.createRequirement(
          project.id,
          req.title,
          req.description,
          req.category,
          req.priority,
          req.is_confirmed,
          "AI Architect"
        );
      }
      for (const del of plan.requirements.deliverables) {
        await api.createDeliverable(
          project.id,
          del.title,
          del.description,
          del.acceptance_criteria
        );
      }

      // 4. Milestones & Tasks
      for (const ms of plan.blueprint.milestones) {
        await api.createMilestone(project.id, ms.title, ms.description, null);
      }
      for (const t of plan.tasks.tasks) {
        await api.createTask({
          project_id: project.id,
          phase_name: t.phase_name,
          title: t.title,
          description: t.description,
          priority: t.priority,
          estimated_hours: t.estimated_hours,
        });
      }

      // 5. Dynamic Intake Form
      await api.saveForm({
        projectId: project.id,
        title: plan.intakeForm.title,
        description: plan.intakeForm.description,
        status: "Draft",
        schemaJson: JSON.stringify(plan.intakeForm),
      });

      // 6. QA Checklist
      await api.createQaChecklist(
        project.id,
        plan.qaPlan.checklist_title,
        plan.qaPlan.checklist_type,
        plan.qaPlan.items
      );

      // 7. Documents (including clarification answers if filled)
      const qaAppendix =
        Object.keys(clarificationAnswers).length > 0
          ? `\n\n## Clarification Answers\n${plan.clarifications.questions
              .map((q) => `- **${q.question}**\n  ${clarificationAnswers[q.id] || "_Pending client response_"}`)
              .join("\n")}`
          : "";

      const starterFiles = plan.documents.documents.map((doc, idx) => ({
        relative_path: `01_Client_Requirements/${doc.filename || `doc_${idx + 1}.md`}`,
        content: idx === 0 ? `${doc.content}${qaAppendix}` : doc.content,
      }));

      for (const doc of plan.documents.documents) {
        await api.saveDocument({
          projectId: project.id,
          title: doc.title,
          docType: doc.doc_type,
          content: doc.content,
          isApproved: false,
        });
      }

      // 8. Optional Filesystem Workspace Creation
      if (createFoldersOnApprove && settings.workspace_root.trim()) {
        const folderName = slugify(projectName).replace(/-/g, "_");
        await api.createProjectWorkspace(
          project.id,
          settings.workspace_root,
          folderName,
          plan.blueprint.folder_structure,
          starterFiles,
          false
        );
      }

      addToast({
        type: "success",
        title: "Project created & workspace initialized",
        description: project.name,
      });
      triggerRefresh();
      navigate("project_detail", { projectId: project.id });
    } catch (err) {
      addToast({
        type: "error",
        title: "Failed to create project",
        description: String(err),
      });
    } finally {
      setApproving(false);
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--primary)]" />
            AI Project Architect
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Convert any natural-language client request into a structured, reviewable project blueprint
          </p>
        </div>
        {!hasKey && (
          <Button variant="secondary" size="sm" onClick={() => navigate("settings")}>
            <Settings className="w-3.5 h-3.5" />
            Configure AI Key ({settings.ai_provider})
          </Button>
        )}
      </div>

      {!hasKey && (
        <Card className="p-4 border-amber-500/40 bg-amber-500/5 flex items-start justify-between gap-4">
          <div className="flex items-start gap-2.5 text-xs">
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <div className="font-medium text-[var(--text)]">
                AI Provider Key Required ({settings.ai_provider})
              </div>
              <p className="text-[var(--text-muted)] mt-0.5">
                Rexx OS never fakes AI responses. Add your API key in Settings (stored securely in Windows Credential Manager) or create a manual project from Playbooks.
              </p>
            </div>
          </div>
          <Button size="sm" onClick={() => navigate("settings")}>
            Open Settings
          </Button>
        </Card>
      )}

      {/* Input Card */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-[var(--text)]">
            Client Request (Natural Language)
          </label>
          <button
            type="button"
            onClick={() => setRawRequest(EXAMPLE_REQUEST)}
            className="text-[11px] text-[var(--primary)] hover:underline cursor-pointer"
          >
            Load Surgical Supplies E-Commerce Example
          </button>
        </div>
        <Textarea
          rows={5}
          value={rawRequest}
          onChange={(e) => setRawRequest(e.target.value)}
          placeholder="Describe what the client asked for: services needed, product count, features, constraints, timeline, or goals..."
        />
        <div className="flex items-center justify-between pt-1">
          <span className="text-[11px] text-[var(--text-muted)]">
            Provider: {settings.ai_provider} · Model: {settings.ai_model}
          </span>
          <Button onClick={handleAnalyze} disabled={running || !rawRequest.trim()}>
            {running ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {stageText || "Analyzing..."}
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                Analyze & Generate Blueprint
              </>
            )}
          </Button>
        </div>
      </Card>

      {/* Review & Approval Screen */}
      {plan && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[var(--surface)] border border-[var(--border)] rounded-lg p-4">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                Review & Edit Generated Plan
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Nothing is saved or written to disk until you approve below.
              </p>
            </div>
            <Button onClick={handleApproveAndCreate} disabled={approving}>
              {approving ? "Creating Workspace..." : "Approve & Create Project"}
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Core Metadata */}
            <Card className="p-4 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Project & Client Details
              </h3>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Project Name</label>
                <Input value={projectName} onChange={(e) => setProjectName(e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-[var(--text-muted)] mb-1">Client Name</label>
                  <Input value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="Optional" />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--text-muted)] mb-1">Company</label>
                  <Input value={clientCompany} onChange={(e) => setClientCompany(e.target.value)} placeholder="Optional" />
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                  Estimated Value ({settings.default_currency})
                </label>
                <Input type="number" value={agreedValue} onChange={(e) => setAgreedValue(e.target.value)} />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1.5">
                  Classified Categories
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
                        className={`px-2 py-1 rounded text-[11px] border cursor-pointer ${
                          active
                            ? "bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)] font-medium"
                            : "border-[var(--border)] text-[var(--text-muted)]"
                        }`}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </Card>

            {/* Clarification Questions */}
            <Card className="p-4 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Clarification Questions ({plan.clarifications.questions.length})
              </h3>
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {plan.clarifications.questions.map((q) => (
                  <div key={q.id} className="space-y-1">
                    <label className="block text-xs font-medium text-[var(--text)]">
                      {q.question}
                    </label>
                    <Input
                      value={clarificationAnswers[q.id] ?? ""}
                      onChange={(e) =>
                        setClarificationAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      placeholder="Optional answer now (or send intake form to client)"
                    />
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Requirements */}
            <Card className="p-4 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Requirements ({plan.requirements.requirements.length})
              </h3>
              <div className="space-y-1.5 max-h-64 overflow-y-auto">
                {plan.requirements.requirements.map((r, i) => (
                  <div key={i} className="p-2 rounded bg-[var(--bg)] border border-[var(--border)] text-xs">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-medium text-[var(--text)]">{r.title}</span>
                      <Badge>{r.priority}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Generated Tasks */}
            <Card className="p-4 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Generated Tasks ({plan.tasks.tasks.length})
              </h3>
              <div className="space-y-1.5 max-h-64 overflow-y-auto">
                {plan.tasks.tasks.map((t, i) => (
                  <div key={i} className="p-2 rounded bg-[var(--bg)] border border-[var(--border)] text-xs">
                    <div className="font-medium text-[var(--text)]">{t.title}</div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      {t.phase_name} · {t.priority} · {t.estimated_hours}h
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Folder & Intake Preview */}
            <Card className="p-4 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                <FolderTree className="w-3.5 h-3.5" />
                Workspace & Intake Form
              </h3>
              <div className="p-2 rounded bg-[var(--bg)] border border-[var(--border)] font-mono text-[11px] max-h-36 overflow-y-auto space-y-0.5">
                {plan.blueprint.folder_structure.map((f) => (
                  <div key={f} className="text-[var(--text-muted)]">📁 {f}/</div>
                ))}
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                Intake Form: <strong className="text-[var(--text)]">{plan.intakeForm.title}</strong> ({plan.intakeForm.fields.length} fields)
              </div>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={createFoldersOnApprove}
                  onChange={(e) => setCreateFoldersOnApprove(e.target.checked)}
                />
                <span>
                  Create folders on disk {settings.workspace_root ? `in ${settings.workspace_root}` : "(set workspace root in Settings)"}
                </span>
              </label>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
};
