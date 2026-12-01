import React, { useEffect, useMemo, useState } from "react";
import {
  Bot,
  Compass,
  Copy,
  Cpu,
  FolderPlus,
  Layers,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { api } from "@/services/api";
import {
  getCachedCatalogSnapshot,
  refreshLiveCatalogs,
  subscribeCatalogSnapshot,
  type LiveCatalogSnapshot,
} from "@/services/ai/catalogRefreshService";
import {
  AGENT_MODELS_MATRIX,
  ECOSYSTEM_DIRECTORY,
  HUGGINGFACE_MODEL_PRESETS,
  LLM_AGENTS_CATALOG,
  generateHuggingFaceSnippet,
  recommendLlmStack,
  type AgentModelSpec,
  type HuggingFaceModelPreset,
  type LlmBudgetMode,
  type LlmUseCaseId,
} from "@/services/llm/llmAgentsCatalog";
import { useAppStore } from "@/stores/useAppStore";
import type { Project } from "@/types";
import { Badge, Button, Card, Input, Select } from "@/components/ui/Primitives";
import { ServiceLogo } from "@/components/ui/ServiceLogos";

const USE_CASE_OPTIONS: { id: LlmUseCaseId; label: string }[] = [
  { id: "coding_agents", label: "Coding & Repo Agents" },
  { id: "multi_agent", label: "Multi-Agent Workflows" },
  { id: "high_volume_routing", label: "High-Volume Routing & Triage" },
  { id: "long_context_rag", label: "Long-Context RAG & Docs" },
  { id: "private_local", label: "Private / On-Prem / Offline" },
  { id: "voice_multimodal", label: "Voice & Multimodal UI" },
  { id: "fine_tuning", label: "QLoRA Fine-Tuning" },
];

const BUDGET_OPTIONS: { id: LlmBudgetMode; label: string }[] = [
  { id: "quality", label: "Best Quality" },
  { id: "balanced", label: "Balanced Cost / Speed" },
  { id: "low_cost", label: "Lowest API Cost" },
  { id: "free_local", label: "100% Free / Local" },
];

export const LlmAgentsPage: React.FC = () => {
  const { addToast, selectedProjectId: storeProjectId, setSelectedProjectId: setStoreProjectId } = useAppStore();
  const [projects, setProjects] = useState<Project[]>([]);
  const selectedProjectId = storeProjectId ?? "";
  const setSelectedProjectId = (id: string) => setStoreProjectId(id || null);
  const [hfStatus, setHfStatus] = useState<{ installed: boolean; version: string } | null>(null);
  const [selectedHf, setSelectedHf] = useState<HuggingFaceModelPreset>(HUGGINGFACE_MODEL_PRESETS[0]);
  const [hfMode, setHfMode] = useState<"inference_api" | "transformers_local">("inference_api");
  const [categoryFilter, setCategoryFilter] = useState<
    "all" | "langchain" | "langgraph" | "serving_routing" | "huggingface" | "mcp_evals"
  >("all");
  const [catalogSnapshot, setCatalogSnapshot] = useState<LiveCatalogSnapshot>(() =>
    getCachedCatalogSnapshot()
  );
  const [refreshingCatalog, setRefreshingCatalog] = useState(false);

  // Recommender ("Suggestions") state
  const [useCase, setUseCase] = useState<LlmUseCaseId>("coding_agents");
  const [budgetMode, setBudgetMode] = useState<LlmBudgetMode>("balanced");

  // Model catalog search & filters
  const [modelQuery, setModelQuery] = useState("");
  const [providerFilter, setProviderFilter] = useState<string>("all");
  const [capabilityFilter, setCapabilityFilter] = useState<
    "all" | "coding" | "reasoning" | "fast" | "long_context" | "local"
  >("all");

  // Ecosystem directory filter
  const [ecoFilter, setEcoFilter] = useState<"all" | "framework" | "inference" | "eval_guardrails">("all");

  useEffect(() => {
    return subscribeCatalogSnapshot(setCatalogSnapshot);
  }, []);

  useEffect(() => {
    api
      .listProjects()
      .then((list) => {
        setProjects(list);
        if (!useAppStore.getState().selectedProjectId) {
          const withFolder = list.find((p) => p.folder_path);
          if (withFolder) setSelectedProjectId(withFolder.id);
          else if (list.length > 0) setSelectedProjectId(list[0].id);
        }
      })
      .catch(() => {});
    api
      .checkCloudCliStatus()
      .then((res) => setHfStatus(res["huggingface-cli"] ?? { installed: false, version: "Not found on PATH" }))
      .catch(() => {});
  }, []);

  const selectedProject = projects.find((p) => p.id === selectedProjectId);
  const hfSnippet = generateHuggingFaceSnippet(selectedHf, hfMode);
  const recommendation = useMemo(() => recommendLlmStack(useCase, budgetMode), [useCase, budgetMode]);

  const allModels: AgentModelSpec[] = useMemo(() => {
    const merged: AgentModelSpec[] = [...AGENT_MODELS_MATRIX];
    const seen = new Set(merged.map((m) => m.modelId.toLowerCase()));

    for (const lm of catalogSnapshot.llmModels ?? []) {
      if (seen.has(lm.modelId.toLowerCase())) continue;
      seen.add(lm.modelId.toLowerCase());
      merged.unshift({
        id: `live_${lm.id}`,
        provider: lm.provider as AgentModelSpec["provider"],
        modelId: lm.modelId,
        contextWindow: lm.contextWindow,
        toolCalling: "Excellent",
        reasoning: "High",
        costTier: lm.costTier as AgentModelSpec["costTier"],
        capabilities: lm.contextWindow.includes("M") ? ["long_context", "reasoning"] : ["coding", "reasoning"],
        bestFor: lm.name,
        notes: lm.notes,
      });
    }

    for (const ollamaModel of catalogSnapshot.localOllamaModels ?? []) {
      if (seen.has(ollamaModel.toLowerCase())) continue;
      seen.add(ollamaModel.toLowerCase());
      merged.push({
        id: `ollama_${ollamaModel}`,
        provider: "Hugging Face / Local",
        modelId: ollamaModel,
        contextWindow: "32k-128k",
        toolCalling: "Very Good",
        reasoning: "Medium",
        costTier: "Free (Self-Hosted)",
        capabilities: ["local", "coding"],
        bestFor: "Locally installed Ollama runtime model (zero API cost)",
        notes: "Detected on http://localhost:11434",
      });
    }

    return merged;
  }, [catalogSnapshot.llmModels, catalogSnapshot.localOllamaModels]);

  const providerOptions = useMemo(() => {
    const set = new Set<string>();
    for (const m of allModels) set.add(m.provider);
    return ["all", ...Array.from(set)];
  }, [allModels]);

  const filteredModels = useMemo(() => {
    const q = modelQuery.trim().toLowerCase();
    return allModels.filter((m) => {
      if (providerFilter !== "all" && m.provider !== providerFilter) return false;
      if (capabilityFilter !== "all" && !m.capabilities.includes(capabilityFilter)) return false;
      if (q) {
        const hay = `${m.provider} ${m.modelId} ${m.bestFor} ${m.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allModels, modelQuery, providerFilter, capabilityFilter]);

  const displayedHfPresets: HuggingFaceModelPreset[] =
    (catalogSnapshot.hfModels ?? []).length > 0
      ? [
          ...(catalogSnapshot.hfModels ?? []).slice(0, 5).map((h) => ({
            id: h.id,
            repoId: h.repoId,
            task: ([
              "text-generation",
              "feature-extraction",
              "automatic-speech-recognition",
              "text-classification",
            ].includes(h.task)
              ? h.task
              : "text-generation") as HuggingFaceModelPreset["task"],
            vramHint: "Live Hub",
            license: "Open / Check Card",
            summary: h.summary,
          })),
          ...HUGGINGFACE_MODEL_PRESETS,
        ]
      : HUGGINGFACE_MODEL_PRESETS;

  const filteredTemplates = LLM_AGENTS_CATALOG.filter(
    (t) => categoryFilter === "all" || t.category === categoryFilter
  );

  const filteredEcosystem = ECOSYSTEM_DIRECTORY.filter(
    (e) => ecoFilter === "all" || e.category === ecoFilter
  );

  const langchainVer = catalogSnapshot.packageVersions.find((p) => p.name === "langchain")?.version;
  const langgraphVer = catalogSnapshot.packageVersions.find((p) => p.name === "langgraph")?.version;

  const handleManualCatalogRefresh = async () => {
    setRefreshingCatalog(true);
    try {
      const next = await refreshLiveCatalogs(true);
      addToast({
        type: "success",
        title: "Catalogs refreshed",
        description: `Synced ${next.llmModels.length} LLM models, ${next.hfModels.length} HF models, ${next.packageVersions.length} packages`,
      });
    } catch (err) {
      addToast({ type: "error", title: "Catalog refresh failed", description: String(err) });
    } finally {
      setRefreshingCatalog(false);
    }
  };

  const writeFiles = async (files: { relative_path: string; content: string }[]) => {
    if (!selectedProject?.folder_path) {
      addToast({
        type: "warning",
        title: "No local folder for selected project",
        description: "Initialize a folder in Projects -> Files tab first.",
      });
      return;
    }
    const res = await api.writeProjectFilesBatch(selectedProject.folder_path, files, false);
    addToast({
      type: "success",
      title: `Wrote ${res.created_files.length} file(s)`,
      description:
        res.skipped_existing_files.length > 0
          ? `Skipped ${res.skipped_existing_files.length} existing`
          : selectedProject.folder_path,
    });
  };

  const jumpToTemplate = (templateId: string) => {
    const found = LLM_AGENTS_CATALOG.find((t) => t.id === templateId);
    if (found) {
      setCategoryFilter(found.category);
      document.getElementById("llm-templates-section")?.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)] flex items-center gap-2">
            <Bot className="w-4 h-4 text-[var(--primary)]" />
            LLM, Agents, Inference &amp; Hugging Face Hub
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Global model directory, stack suggestions, LangChain {langchainVer ? `v${langchainVer}` : "latest"}, LangGraph{" "}
            {langgraphVer ? `v${langgraphVer}` : "latest"}, serving engines, and evals · Auto-syncs every 3 days
            {catalogSnapshot.lastRefreshedAt
              ? ` (last synced ${new Date(catalogSnapshot.lastRefreshedAt).toLocaleDateString()})`
              : ""}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" disabled={refreshingCatalog} onClick={handleManualCatalogRefresh}>
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingCatalog ? "animate-spin" : ""}`} />
            {refreshingCatalog ? "Syncing..." : "Refresh Now"}
          </Button>
          <Select
            className="w-60"
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
          >
            {projects.length === 0 && <option value="">No projects yet</option>}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} {p.folder_path ? "📁" : "(No disk folder)"}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {/* Smart Stack Suggestions Workbench */}
      <Card className="p-4 space-y-3 text-xs border-[var(--primary)]/30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-semibold text-sm flex items-center gap-2">
            <Compass className="w-4 h-4 text-[var(--primary)]" />
            Smart LLM Stack &amp; Model Suggestions
          </div>
          <Badge variant="success">Recommended Architecture</Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <div className="text-[11px] text-[var(--text-muted)] mb-1">Target Use Case</div>
            <Select value={useCase} onChange={(e) => setUseCase(e.target.value as LlmUseCaseId)}>
              {USE_CASE_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <div className="text-[11px] text-[var(--text-muted)] mb-1">Priority / Budget</div>
            <Select value={budgetMode} onChange={(e) => setBudgetMode(e.target.value as LlmBudgetMode)}>
              {BUDGET_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-2.5 pt-1">
          <div className="p-2.5 rounded bg-[var(--bg)] border border-[var(--border)]">
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Primary Model</div>
            <div className="font-mono font-semibold text-[11px] text-[var(--primary)] mt-0.5">
              {recommendation.primaryModel}
            </div>
          </div>
          <div className="p-2.5 rounded bg-[var(--bg)] border border-[var(--border)]">
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Fallback / Router</div>
            <div className="font-mono font-semibold text-[11px] mt-0.5">{recommendation.fallbackModel}</div>
          </div>
          <div className="p-2.5 rounded bg-[var(--bg)] border border-[var(--border)]">
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Framework</div>
            <div className="font-semibold text-[11px] mt-0.5">{recommendation.framework}</div>
          </div>
          <div className="p-2.5 rounded bg-[var(--bg)] border border-[var(--border)]">
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Serving / Gateway</div>
            <div className="font-semibold text-[11px] mt-0.5">{recommendation.servingGateway}</div>
          </div>
          <div className="p-2.5 rounded bg-[var(--bg)] border border-[var(--border)]">
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Evals &amp; Guardrails</div>
            <div className="font-semibold text-[11px] mt-0.5">{recommendation.evalGuardrails}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-[11px] text-[var(--text-muted)]">{recommendation.rationale}</p>
          <Button size="sm" variant="secondary" onClick={() => jumpToTemplate(recommendation.suggestedTemplateId)}>
            View Matching Starter Template
          </Button>
        </div>
      </Card>

      {/* Global Searchable LLM Catalog */}
      <Card className="p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-semibold text-sm flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[var(--primary)]" />
            Global LLM &amp; Foundation Model Catalog ({filteredModels.length} shown)
          </div>
          <Badge variant={catalogSnapshot.llmModels.length > 0 ? "success" : "info"}>
            {catalogSnapshot.llmModels.length > 0 ? "Live Registry Sync (3d)" : "2026 Frontier Catalog"}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-2.5" />
            <Input
              value={modelQuery}
              onChange={(e) => setModelQuery(e.target.value)}
              placeholder="Search model ID, provider, capability (e.g. gpt-6, claude, gemini, grok, deepseek, qwen)..."
              className="pl-8"
            />
          </div>
          <Select
            className="w-44"
            value={providerFilter}
            onChange={(e) => setProviderFilter(e.target.value)}
          >
            {providerOptions.map((p) => (
              <option key={p} value={p}>
                {p === "all" ? "All Providers" : p}
              </option>
            ))}
          </Select>
          <Select
            className="w-44"
            value={capabilityFilter}
            onChange={(e) => setCapabilityFilter(e.target.value as typeof capabilityFilter)}
          >
            <option value="all">All Capabilities</option>
            <option value="coding">Coding</option>
            <option value="reasoning">Deep Reasoning</option>
            <option value="fast">Fast / Low Cost</option>
            <option value="long_context">1M+ Context</option>
            <option value="local">Local / Open-Weight</option>
          </Select>
        </div>

        <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-[var(--surface)] z-10">
              <tr className="border-b border-[var(--border)] text-[var(--text-muted)] text-[11px]">
                <th className="py-2 pr-3">Provider / Model ID</th>
                <th className="py-2 pr-3">Context</th>
                <th className="py-2 pr-3">Tool Calling</th>
                <th className="py-2 pr-3">Cost</th>
                <th className="py-2 pr-3">Best For &amp; Notes</th>
              </tr>
            </thead>
            <tbody>
              {filteredModels.map((m) => (
                <tr
                  key={m.id}
                  onClick={() => {
                    navigator.clipboard.writeText(m.modelId);
                    addToast({ type: "success", title: `Copied ${m.modelId}` });
                  }}
                  title="Click to copy model ID"
                  className="border-b border-[var(--border)]/50 hover:bg-[var(--surface-elevated)]/40 cursor-pointer transition-colors"
                >
                  <td className="py-2 pr-3">
                    <div className="font-semibold flex items-center gap-1.5">
                      <ServiceLogo name={m.provider} className="w-3.5 h-3.5 shrink-0" />
                      {m.provider}
                    </div>
                    <div className="font-mono text-[10px] text-[var(--primary)]">{m.modelId}</div>
                  </td>
                  <td className="py-2 pr-3 font-mono">{m.contextWindow}</td>
                  <td className="py-2 pr-3">
                    <Badge variant={m.toolCalling === "Excellent" ? "success" : "info"}>
                      {m.toolCalling}
                    </Badge>
                  </td>
                  <td className="py-2 pr-3">{m.costTier}</td>
                  <td className="py-2 pr-3 text-[var(--text-muted)]">
                    <div>{m.bestFor}</div>
                    <div className="text-[10px] opacity-80">{m.notes}</div>
                  </td>
                </tr>
              ))}
              {filteredModels.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[var(--text-muted)]">
                    No models matched your filter. Try clearing the search query.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Complete AI Ecosystem Directory */}
      <Card className="p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-semibold text-sm flex items-center gap-2">
            <Layers className="w-4 h-4 text-[var(--primary)]" />
            AI Agent Frameworks, Inference Engines, Evals &amp; Guardrails
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: "All Tools" },
                { id: "framework", label: "Frameworks & MCP" },
                { id: "inference", label: "Inference & Gateways" },
                { id: "eval_guardrails", label: "Evals & Guardrails" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setEcoFilter(tab.id)}
                className={`px-2.5 py-1 rounded border cursor-pointer text-[11px] ${
                  ecoFilter === tab.id
                    ? "bg-[var(--primary)] text-white border-transparent"
                    : "bg-[var(--bg)] border-[var(--border)] text-[var(--text-muted)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredEcosystem.map((tool) => {
            const livePkg = tool.packageName
              ? catalogSnapshot.packageVersions.find((p) => p.name === tool.packageName)
              : undefined;
            return (
              <div
                key={tool.id}
                className="p-3 rounded bg-[var(--bg)] border border-[var(--border)] space-y-2 flex flex-col justify-between"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[12px] text-[var(--text)]">{tool.name}</span>
                    <div className="flex items-center gap-1">
                      {livePkg && <Badge variant="success">v{livePkg.version}</Badge>}
                      <Badge variant="info">{tool.language}</Badge>
                    </div>
                  </div>
                  <div className="text-[11px] text-[var(--text)]">{tool.bestFor}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">{tool.notes}</div>
                </div>
                <div className="p-1.5 rounded bg-[var(--surface)] border border-[var(--border)] font-mono text-[10px] flex items-center justify-between gap-2">
                  <span className="truncate">{tool.installCommand}</span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(tool.installCommand);
                      addToast({ type: "success", title: `Copied ${tool.name} install command` });
                    }}
                    className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer shrink-0"
                    title="Copy command"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Hugging Face Model Workbench */}
      <Card className="p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-semibold text-sm flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--primary)]" />
            Hugging Face Hub &amp; Local Transformers Workbench
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={hfStatus?.installed ? "success" : "muted"}>
              huggingface-cli: {hfStatus?.installed ? "Ready" : "Missing"}
            </Badge>
            <Button
              size="sm"
              disabled={!selectedProject?.folder_path}
              onClick={() => writeFiles([{ relative_path: "06_AI_Agents/hf_runner.py", content: hfSnippet }])}
            >
              <FolderPlus className="w-3.5 h-3.5" />
              Write hf_runner.py
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 space-y-2 max-h-80 overflow-y-auto pr-1">
            {displayedHfPresets.map((preset) => (
              <button
                key={preset.id}
                onClick={() => setSelectedHf(preset)}
                className={`w-full text-left p-2.5 rounded border cursor-pointer ${
                  selectedHf.id === preset.id
                    ? "bg-[var(--accent)] border-[var(--primary)]"
                    : "bg-[var(--bg)] border-[var(--border)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-[11px]">{preset.repoId}</span>
                  <Badge variant="info">{preset.task}</Badge>
                </div>
                <div className="text-[10px] text-[var(--text-muted)] mt-1">{preset.summary}</div>
                <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                  VRAM: {preset.vramHint} · License: {preset.license}
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-7 space-y-2">
            <div className="flex items-center gap-2">
              {(["inference_api", "transformers_local"] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setHfMode(mode)}
                  className={`px-3 py-1 rounded text-xs font-medium cursor-pointer border ${
                    hfMode === mode
                      ? "bg-[var(--primary)] text-white border-transparent"
                      : "bg-[var(--bg)] border-[var(--border)] text-[var(--text-muted)]"
                  }`}
                >
                  {mode === "inference_api" ? "HF InferenceClient (Cloud API)" : "Transformers Pipeline (Local GPU)"}
                </button>
              ))}
            </div>
            <pre className="p-3 rounded bg-[var(--bg)] border border-[var(--border)] font-mono text-[11px] max-h-72 overflow-auto">
              {hfSnippet}
            </pre>
          </div>
        </div>
      </Card>

      {/* Starter Templates */}
      <div id="llm-templates-section" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(
            [
              { id: "all", label: "All Patterns" },
              { id: "langchain", label: "LangChain & PydanticAI" },
              { id: "langgraph", label: "LangGraph" },
              { id: "serving_routing", label: "LiteLLM & Routing" },
              { id: "huggingface", label: "HF QLoRA Fine-Tuning" },
              { id: "mcp_evals", label: "FastMCP, Ragas & Evals" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              onClick={() => setCategoryFilter(f.id)}
              className={`px-3 py-1 rounded border cursor-pointer ${
                categoryFilter === f.id
                  ? "bg-[var(--primary)] text-white border-transparent"
                  : "bg-[var(--bg)] border-[var(--border)] text-[var(--text-muted)]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredTemplates.map((item) => (
            <Card key={item.id} className="p-4 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold">{item.name}</div>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {item.tags.map((t) => (
                      <Badge key={t} variant="info">
                        {t}
                      </Badge>
                    ))}
                  </div>
                </div>
                <Button
                  size="sm"
                  onClick={() => writeFiles(item.files)}
                  disabled={!selectedProject?.folder_path}
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  Write to Project
                </Button>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">{item.description}</p>
              <div className="p-2 rounded bg-[var(--bg)] border border-[var(--border)] font-mono text-[10px] flex items-center justify-between gap-2">
                <span className="truncate">{item.installCommand}</span>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(item.installCommand);
                    addToast({ type: "success", title: "Copied pip/npm install command" });
                  }}
                  className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer shrink-0"
                >
                  <Copy className="w-3 h-3" />
                </button>
              </div>
              {item.files.map((f) => (
                <div key={f.relative_path} className="space-y-1">
                  <div className="font-mono text-[11px] text-[var(--primary)]">{f.relative_path}</div>
                  <pre className="p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] font-mono text-[10px] max-h-48 overflow-auto">
                    {f.content}
                  </pre>
                </div>
              ))}
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
};
