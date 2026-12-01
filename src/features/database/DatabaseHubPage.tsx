import React, { useEffect, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Database,
  FolderPlus,
  Loader2,
  Sparkles,
} from "lucide-react";
import { api } from "@/services/api";
import { callAiRaw } from "@/services/ai/provider";
import {
  DB_PROVIDERS_CATALOG,
  type DbCategory,
  type DbProviderSpec,
} from "@/services/database/dbProvidersCatalog";
import { useAppStore } from "@/stores/useAppStore";
import type { Project } from "@/types";
import { Badge, Button, Card, Select, Textarea } from "@/components/ui/Primitives";
import { ServiceLogo } from "@/components/ui/ServiceLogos";

function getDbLogoKey(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("supabase")) return "supabase";
  if (n.includes("neon")) return "neon";
  if (n.includes("turso") || n.includes("sqlite")) return "turso";
  if (n.includes("planetscale")) return "planetscale";
  if (n.includes("mysql")) return "mysql";
  if (n.includes("oracle")) return "oci";
  if (n.includes("aws") || n.includes("dynamodb") || n.includes("aurora")) return "aws";
  if (n.includes("firebase") || n.includes("firestore")) return "firebase";
  if (n.includes("mongo")) return "mongodb";
  if (n.includes("redis") || n.includes("upstash")) return "redis";
  if (n.includes("duckdb")) return "duckdb";
  if (n.includes("bigquery")) return "bigquery";
  if (n.includes("qdrant") || n.includes("pinecone")) return "qdrant";
  if (n.includes("postgres")) return "postgres";
  return name.split(/[\s/(]+/)[0] || "db";
}

const CATEGORIES: ("All" | DbCategory)[] = [
  "All",
  "Relational SQL",
  "NoSQL / Document",
  "In-Memory / Cache",
  "Analytical / OLAP",
  "Vector / AI",
];

export const DatabaseHubPage: React.FC = () => {
  const { settings, addToast, openConfirm, navigate } = useAppStore();
  const [catFilter, setCatFilter] = useState<"All" | DbCategory>("All");
  const [selected, setSelected] = useState<DbProviderSpec>(DB_PROVIDERS_CATALOG[0]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [targetProjectId, setTargetProjectId] = useState("");
  const [activeFileIdx, setActiveFileIdx] = useState(0);

  // AI Custom Schema Generator state
  const [aiPromptExtra, setAiPromptExtra] = useState("");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiGeneratedContent, setAiGeneratedContent] = useState("");
  const [aiGeneratedPath, setAiGeneratedPath] = useState("04_Development/Database/ai_schema.sql");

  useEffect(() => {
    api
      .listProjects()
      .then((list) => {
        setProjects(list);
        const withFolder = list.find((p) => p.folder_path);
        if (withFolder) setTargetProjectId(withFolder.id);
        else if (list.length > 0) setTargetProjectId(list[0].id);
      })
      .catch(() => {});
  }, []);

  const filtered = DB_PROVIDERS_CATALOG.filter(
    (p) => catFilter === "All" || p.category === catFilter
  );

  const selectedProject = projects.find((p) => p.id === targetProjectId);
  const currentFile = selected.templateFiles[activeFileIdx] ?? selected.templateFiles[0];

  const handleWriteTemplatesToProject = async () => {
    if (!selectedProject?.folder_path) {
      addToast({
        type: "warning",
        title: "Project has no folder on disk",
        description: "Open the project's Files tab to initialize its local folder first.",
      });
      return;
    }
    try {
      const res = await api.writeProjectFilesBatch(
        selectedProject.folder_path,
        selected.templateFiles,
        false
      );
      addToast({
        type: "success",
        title: `Wrote ${res.created_files.length} database template file(s)`,
        description:
          res.skipped_existing_files.length > 0
            ? `Skipped ${res.skipped_existing_files.length} existing file(s) safely`
            : selectedProject.folder_path,
      });
    } catch (err) {
      addToast({ type: "error", title: "Failed to write templates", description: String(err) });
    }
  };

  const runAiSchemaGen = async () => {
    if (!selectedProject) return;
    setAiGenerating(true);
    try {
      const res = await callAiRaw({
        settings,
        systemPrompt: `You are a senior database architect. Generate a clean, production-ready schema + setup code for ${selected.name} (${selected.engines.join(", ")}). Output ONLY clean code/SQL without markdown fences if writing SQL, or clear commented code.`,
        userPrompt: `Project: ${selectedProject.name}\nDescription: ${selectedProject.description}\nExtra requirements: ${aiPromptExtra || "Standard starter entities, indexes, and connection setup."}`,
        temperature: 0.2,
      });
      setAiGeneratedContent(res.content);
      setAiGeneratedPath(
        selected.category === "Relational SQL"
          ? "04_Development/Database/custom_schema.sql"
          : "04_Development/Database/custom_db_setup.ts"
      );
      addToast({ type: "success", title: "AI generated custom database implementation" });
    } catch (err) {
      addToast({ type: "error", title: "AI generation failed", description: String(err) });
    } finally {
      setAiGenerating(false);
    }
  };

  const handleAiImplement = () => {
    if (!selectedProject) {
      addToast({ type: "warning", title: "Select a project first" });
      return;
    }
    if (settings.confirm_before_external_ai) {
      openConfirm({
        title: `Generate ${selected.name} implementation with AI?`,
        description: `Cauldron will send "${selectedProject.name}" summary to ${settings.ai_provider} (${settings.ai_model}) to generate a custom database schema.`,
        confirmLabel: "Generate with AI",
        onConfirm: runAiSchemaGen,
      });
    } else {
      runAiSchemaGen();
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)] flex items-center gap-2">
            <Database className="w-4 h-4 text-[var(--primary)]" />
            Database Studio & Market Providers
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            All major SQL, NoSQL, Cache, OLAP, and Vector databases with setup guides, starter templates, and AI implementation in your project folder
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Select
            className="w-56"
            value={targetProjectId}
            onChange={(e) => setTargetProjectId(e.target.value)}
          >
            {projects.length === 0 && <option value="">No projects yet</option>}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} {p.folder_path ? "📁" : "(No disk folder)"}
              </option>
            ))}
          </Select>
          {selectedProject && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate("project_detail", { projectId: selectedProject.id })}
            >
              Open Project
            </Button>
          )}
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-1.5">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setCatFilter(cat)}
            className={`px-3 py-1 rounded-md text-xs font-medium border cursor-pointer ${
              catFilter === cat
                ? "bg-[var(--primary)] text-white border-transparent"
                : "bg-[var(--surface)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text)]"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Providers List */}
        <div className="lg:col-span-4 space-y-2 max-h-[75vh] overflow-y-auto pr-1">
          {filtered.map((db) => (
            <Card
              key={db.id}
              onClick={() => {
                setSelected(db);
                setActiveFileIdx(0);
              }}
              className={`p-3.5 cursor-pointer transition-colors ${
                selected.id === db.id ? "border-[var(--primary)] bg-[var(--accent)]/40" : ""
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs font-semibold text-[var(--text)] flex items-center gap-2">
                  <ServiceLogo name={getDbLogoKey(db.name)} className="w-4 h-4" />
                  <span>{db.name}</span>
                </div>
                <Badge variant="info">{db.category}</Badge>
              </div>
              <div className="text-[11px] text-[var(--text-muted)] mt-1 line-clamp-2">{db.bestFor}</div>
            </Card>
          ))}
        </div>

        {/* Right: Provider Details + Templates + AI Implementation */}
        <div className="lg:col-span-8 space-y-4">
          <Card className="p-5 space-y-4 text-xs">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--border)]">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
                  <ServiceLogo name={getDbLogoKey(selected.name)} className="w-4 h-4" />
                  <span>{selected.name}</span>
                </h2>
                <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Engines: {selected.engines.join(", ")} · Free Tier: {selected.freeTier}
                </div>
              </div>
              <Button size="sm" onClick={handleWriteTemplatesToProject} disabled={!selectedProject?.folder_path}>
                <FolderPlus className="w-3.5 h-3.5" />
                Write Templates to Project Folder
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3 rounded bg-[var(--bg)] border border-[var(--border)] space-y-1">
                <div className="font-semibold">ORMs & Drivers</div>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {selected.ormsAndDrivers.map((o) => (
                    <Badge key={o} variant="muted">{o}</Badge>
                  ))}
                </div>
              </div>
              <div className="p-3 rounded bg-[var(--bg)] border border-[var(--border)] space-y-1">
                <div className="font-semibold">Connection Format</div>
                <div className="font-mono text-[10px] break-all text-[var(--text-muted)]">
                  {selected.connectionFormat}
                </div>
              </div>
            </div>

            <div>
              <div className="font-semibold mb-1">Setup Steps</div>
              <ol className="list-decimal list-inside space-y-1 text-[var(--text-muted)]">
                {selected.setupSteps.map((st, i) => (
                  <li key={i}>{st}</li>
                ))}
              </ol>
            </div>

            {/* Template Code Viewer */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex flex-wrap gap-1">
                  {selected.templateFiles.map((tf, idx) => (
                    <button
                      key={tf.relative_path}
                      onClick={() => setActiveFileIdx(idx)}
                      className={`px-2.5 py-1 rounded text-[11px] font-mono cursor-pointer ${
                        activeFileIdx === idx
                          ? "bg-[var(--accent)] text-[var(--primary)] font-semibold"
                          : "bg-[var(--bg)] text-[var(--text-muted)]"
                      }`}
                    >
                      {tf.relative_path.split("/").pop()}
                    </button>
                  ))}
                </div>
                {currentFile && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      navigator.clipboard.writeText(currentFile.content);
                      addToast({ type: "success", title: "Copied template code" });
                    }}
                  >
                    <Copy className="w-3 h-3" />
                    Copy
                  </Button>
                )}
              </div>
              {currentFile && (
                <pre className="p-3 rounded bg-[var(--bg)] border border-[var(--border)] font-mono text-[11px] max-h-56 overflow-auto whitespace-pre-wrap">
                  {currentFile.content}
                </pre>
              )}
            </div>
          </Card>

          {/* AI Custom Schema & Implementation */}
          <Card className="p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold">
                <Sparkles className="w-4 h-4 text-[var(--primary)]" />
                AI Database Schema & Implementation Generator
              </div>
              <Button size="sm" onClick={handleAiImplement} disabled={aiGenerating || !selectedProject}>
                {aiGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Code2 className="w-3.5 h-3.5" />}
                {aiGenerating ? "Generating..." : "Generate Custom Schema with AI"}
              </Button>
            </div>

            <Textarea
              rows={2}
              value={aiPromptExtra}
              onChange={(e) => setAiPromptExtra(e.target.value)}
              placeholder="Optional: specify tables/collections, auth rules, or indexing needs (e.g. products, B2B quote requests, orders)..."
            />

            {aiGeneratedContent && (
              <div className="space-y-2 pt-1">
                <Textarea
                  rows={10}
                  className="font-mono text-[11px]"
                  value={aiGeneratedContent}
                  onChange={(e) => setAiGeneratedContent(e.target.value)}
                />
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    disabled={!selectedProject?.folder_path}
                    onClick={async () => {
                      if (!selectedProject?.folder_path) return;
                      await api.writeProjectFilesBatch(
                        selectedProject.folder_path,
                        [{ relative_path: aiGeneratedPath, content: aiGeneratedContent }],
                        true
                      );
                      addToast({
                        type: "success",
                        title: "AI database file written to project folder",
                        description: aiGeneratedPath,
                      });
                    }}
                  >
                    <Check className="w-3.5 h-3.5" />
                    Approve & Write to {aiGeneratedPath}
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};
