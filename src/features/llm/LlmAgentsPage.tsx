import React, { useEffect, useState } from "react";
import { Bot, Copy, Cpu, FolderPlus, Sparkles } from "lucide-react";
import { api } from "@/services/api";
import {
  AGENT_MODELS_MATRIX,
  HUGGINGFACE_MODEL_PRESETS,
  LLM_AGENTS_CATALOG,
  generateHuggingFaceSnippet,
  type HuggingFaceModelPreset,
} from "@/services/llm/llmAgentsCatalog";
import { useAppStore } from "@/stores/useAppStore";
import type { Project } from "@/types";
import { Badge, Button, Card, Select } from "@/components/ui/Primitives";
import { ServiceLogo } from "@/components/ui/ServiceLogos";

export const LlmAgentsPage: React.FC = () => {
  const { addToast } = useAppStore();
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [hfStatus, setHfStatus] = useState<{ installed: boolean; version: string } | null>(null);
  const [selectedHf, setSelectedHf] = useState<HuggingFaceModelPreset>(HUGGINGFACE_MODEL_PRESETS[0]);
  const [hfMode, setHfMode] = useState<"inference_api" | "transformers_local">("inference_api");
  const [categoryFilter, setCategoryFilter] = useState<"all" | "langchain" | "langgraph" | "huggingface" | "mcp_evals">("all");

  useEffect(() => {
    api
      .listProjects()
      .then((list) => {
        setProjects(list);
        const withFolder = list.find((p) => p.folder_path);
        if (withFolder) setSelectedProjectId(withFolder.id);
        else if (list.length > 0) setSelectedProjectId(list[0].id);
      })
      .catch(() => {});
    api
      .checkCloudCliStatus()
      .then((res) => setHfStatus(res["huggingface-cli"] ?? { installed: false, version: "Not found on PATH" }))
      .catch(() => {});
  }, []);

  const selectedProject = projects.find((p) => p.id === selectedProjectId);
  const hfSnippet = generateHuggingFaceSnippet(selectedHf, hfMode);
  const filteredTemplates = LLM_AGENTS_CATALOG.filter(
    (t) => categoryFilter === "all" || t.category === categoryFilter
  );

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

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)] flex items-center gap-2">
            <Bot className="w-4 h-4 text-[var(--primary)]" />
            LLM, LangGraph, Agentic Systems & Hugging Face
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Latest LangChain v0.3+ LCEL, LangGraph v0.2+ stateful graphs, model routing matrix, Hugging Face QLoRA/Inference, and FastMCP
          </p>
        </div>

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

      {/* Agentic Model Selection Matrix */}
      <Card className="p-4 space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <div className="font-semibold text-sm flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[var(--primary)]" />
            Agentic Systems Model Selection Matrix
          </div>
          <Badge variant="info">2025/2026 Routing Guide</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border)] text-[var(--text-muted)] text-[11px]">
                <th className="py-2 pr-3">Provider / Model</th>
                <th className="py-2 pr-3">Context</th>
                <th className="py-2 pr-3">Tool Calling</th>
                <th className="py-2 pr-3">Cost</th>
                <th className="py-2 pr-3">Best For</th>
              </tr>
            </thead>
            <tbody>
              {AGENT_MODELS_MATRIX.map((m) => (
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
            </tbody>
          </table>
        </div>
      </Card>

      {/* Hugging Face Model Workbench */}
      <Card className="p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="font-semibold text-sm flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--primary)]" />
            Hugging Face Hub & Local Transformers Workbench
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
          <div className="lg:col-span-5 space-y-2">
            {HUGGINGFACE_MODEL_PRESETS.map((preset) => (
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

      {/* LangChain, LangGraph, QLoRA, MCP/Evals Templates */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(
            [
              { id: "all", label: "All Patterns" },
              { id: "langchain", label: "LangChain v0.3+" },
              { id: "langgraph", label: "LangGraph v0.2+" },
              { id: "huggingface", label: "HF QLoRA Fine-Tuning" },
              { id: "mcp_evals", label: "FastMCP & Evals" },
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
