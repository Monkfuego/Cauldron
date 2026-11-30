import React, { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  AlertTriangle,
  Box,
  Cloud,
  Container,
  Copy,
  FolderOpen,
  FolderPlus,
  HelpCircle,
  Layers,
  Play,
  RefreshCw,
  Search,
  Server,
} from "lucide-react";
import { api } from "@/services/api";
import {
  CLOUD_PROVIDER_COMPARISON,
  CLOUD_PROVIDER_SPECS,
} from "@/services/integrations/cloudProviders";
import {
  DEVOPS_HELPBOOK,
  DOCKER_GUIDED_STEPS,
  KUBERNETES_GUIDED_STEPS,
} from "@/services/infra/devopsHelpbookCatalog";
import {
  DOCKER_TEMPLATES,
  K8S_TEMPLATES,
  MESSAGE_QUEUES_CATALOG,
} from "@/services/infra/infraCatalog";
import { useAppStore } from "@/stores/useAppStore";
import type { Project } from "@/types";
import { Badge, Button, Card, Input, Select } from "@/components/ui/Primitives";
import { ServiceLogo } from "@/components/ui/ServiceLogos";

type InfraTab = "docker" | "kubernetes" | "queues" | "cloud_compare" | "helpbook";

export const InfraHubPage: React.FC = () => {
  const { addToast } = useAppStore();
  const [tab, setTab] = useState<InfraTab>("docker");
  const [projects, setProjects] = useState<Project[]>([]);
  const [targetProjectId, setTargetProjectId] = useState("");
  const [customFolder, setCustomFolder] = useState("");
  const [cliStatus, setCliStatus] = useState<Record<string, { installed: boolean; version: string }>>({});
  const [liveOutput, setLiveOutput] = useState<{ label: string; ok: boolean; text: string } | null>(null);
  const [helpSearch, setHelpSearch] = useState("");
  const [helpToolFilter, setHelpToolFilter] = useState<"all" | "docker" | "kubernetes">("all");

  const load = () => {
    api
      .listProjects()
      .then((list) => {
        setProjects(list);
        const withFolder = list.find((p) => p.folder_path);
        if (withFolder && !targetProjectId) setTargetProjectId(withFolder.id);
        else if (list.length > 0 && !targetProjectId) setTargetProjectId(list[0].id);
      })
      .catch(() => {});
    api.checkCloudCliStatus().then(setCliStatus).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const selectedProject = projects.find((p) => p.id === targetProjectId);
  const targetFolder = customFolder.trim() || selectedProject?.folder_path || "";

  const browseAnyFolder = async () => {
    try {
      const dir = await open({ directory: true, title: "Select Any Target Folder for Docker / K8s" });
      if (typeof dir === "string" && dir.trim()) {
        setCustomFolder(dir);
        addToast({ type: "success", title: "Target folder set", description: dir });
      }
    } catch (err) {
      addToast({ type: "error", title: "Folder picker failed", description: String(err) });
    }
  };

  const runInfraCmd = async (
    action: Parameters<typeof api.runInfraReadonlyCommand>[0],
    label: string
  ) => {
    try {
      const res = await api.runInfraReadonlyCommand(action, targetFolder);
      setLiveOutput({
        label: res.command_label,
        ok: res.success,
        text: (res.stdout || res.stderr || "(no output)").trim(),
      });
    } catch (err) {
      setLiveOutput({ label, ok: false, text: String(err) });
    }
  };

  const writeFiles = async (files: { relative_path: string; content: string }[]) => {
    if (!targetFolder) {
      addToast({
        type: "warning",
        title: "No target folder selected",
        description: "Pick a project with a folder or click 'Browse Any Folder...' first.",
      });
      return;
    }
    const res = await api.writeProjectFilesBatch(targetFolder, files, false);
    addToast({
      type: "success",
      title: `Wrote ${res.created_files.length} file(s)`,
      description:
        res.skipped_existing_files.length > 0
          ? `Skipped ${res.skipped_existing_files.length} existing`
          : targetFolder,
    });
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)] flex items-center gap-2">
            <Container className="w-4 h-4 text-[var(--primary)]" />
            Docker, Kubernetes & Message Queues
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Production containerfiles, Kubernetes manifests, and async queue/streaming setups ready to write into your project
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            className="w-56"
            value={targetProjectId}
            onChange={(e) => {
              setTargetProjectId(e.target.value);
              setCustomFolder("");
            }}
          >
            {projects.length === 0 && <option value="">No projects yet</option>}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} {p.folder_path ? "📁" : "(No disk folder)"}
              </option>
            ))}
          </Select>
          <Button size="sm" variant="secondary" onClick={browseAnyFolder}>
            <FolderOpen className="w-3.5 h-3.5" />
            Browse Any Folder...
          </Button>
          <Button size="sm" variant="outline" onClick={load}>
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {targetFolder && (
        <div className="px-3 py-1.5 rounded-[4px] bg-[var(--surface)] border border-[var(--border)] flex items-center justify-between text-[11px] font-mono text-[var(--text-muted)]">
          <span className="truncate">Active Target Folder: {targetFolder}</span>
          {customFolder && (
            <button
              type="button"
              onClick={() => setCustomFolder("")}
              className="text-[#A78BFA] hover:underline cursor-pointer shrink-0 ml-2"
            >
              Use Project Folder
            </button>
          )}
        </div>
      )}

      {/* CLI Status Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { label: "Docker CLI", key: "docker" },
          { label: "Kubernetes (kubectl)", key: "kubectl" },
          { label: "AWS CLI", key: "aws" },
          { label: "GCP (gcloud)", key: "gcloud" },
          { label: "Oracle (oci)", key: "oci" },
        ].map((c) => {
          const st = cliStatus[c.key];
          return (
            <Card key={c.key} className="p-3 text-xs flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold flex items-center gap-1.5">
                  <ServiceLogo name={c.key} className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{c.label}</span>
                </div>
                <div className="text-[10px] text-[var(--text-muted)] truncate">{st?.version ?? "Checking..."}</div>
              </div>
              <Badge variant={st?.installed ? "success" : "muted"}>{st?.installed ? "Ready" : "Missing"}</Badge>
            </Card>
          );
        })}
      </div>

      {/* Live Docker & K8s Inspection */}
      <Card className="p-3 space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold">Live Docker &amp; Kubernetes Runner</span>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "docker_ps", label: "docker ps" },
                { id: "docker_images", label: "docker images" },
                { id: "docker_compose_ps", label: "compose ps" },
                { id: "docker_compose_up", label: "compose up -d" },
                { id: "docker_compose_down", label: "compose down" },
                { id: "kubectl_context", label: "k8s context" },
                { id: "kubectl_nodes", label: "k8s nodes" },
                { id: "kubectl_pods", label: "k8s pods -A" },
                { id: "kubectl_svc", label: "k8s svc -A" },
                { id: "kubectl_events", label: "k8s events" },
              ] as const
            ).map((cmd) => (
              <Button
                key={cmd.id}
                size="sm"
                variant="outline"
                onClick={() => runInfraCmd(cmd.id, cmd.label)}
              >
                {cmd.label}
              </Button>
            ))}
          </div>
        </div>
        {liveOutput && (
          <pre
            className={`p-2.5 rounded border font-mono text-[10px] max-h-44 overflow-auto ${
              liveOutput.ok ? "bg-[var(--bg)] border-[var(--border)]" : "bg-red-950/20 border-red-500/40 text-red-300"
            }`}
          >
            $ {liveOutput.label}
            {"\n"}
            {liveOutput.text}
          </pre>
        )}
      </Card>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-[var(--border)] pb-1">
        {[
          { id: "docker", label: "1. Docker & Step-by-Step", icon: <Box className="w-3.5 h-3.5" /> },
          { id: "kubernetes", label: "2. Kubernetes & Step-by-Step", icon: <Server className="w-3.5 h-3.5" /> },
          { id: "helpbook", label: "3. What To Do When... (Helpbook)", icon: <HelpCircle className="w-3.5 h-3.5" /> },
          { id: "queues", label: "4. Message Queues & Streaming", icon: <Layers className="w-3.5 h-3.5" /> },
          { id: "cloud_compare", label: "5. AWS vs GCP vs Oracle OCI", icon: <Cloud className="w-3.5 h-3.5" /> },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as InfraTab)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] text-xs font-medium cursor-pointer ${
              tab === t.id
                ? "bg-[var(--accent)] text-[var(--primary)]"
                : "text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* DOCKER TAB */}
      {tab === "docker" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
            {DOCKER_GUIDED_STEPS.map((st) => (
              <Card key={st.step} className="p-3 text-xs flex flex-col justify-between gap-2">
                <div className="space-y-1">
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[#8B5CF6]/15 text-[#C4B5FD]">
                    STEP {st.step}
                  </span>
                  <div className="font-semibold text-[var(--text)]">{st.title}</div>
                  <p className="text-[11px] text-[var(--text-muted)] leading-snug">{st.whatItDoes}</p>
                </div>
                <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-[var(--border)]">
                  <code className="font-mono text-[10px] text-[#2DD4BF] truncate">{st.command}</code>
                  {st.actionId && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        runInfraCmd(
                          st.actionId as Parameters<typeof api.runInfraReadonlyCommand>[0],
                          st.command
                        )
                      }
                    >
                      <Play className="w-3 h-3" />
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {DOCKER_TEMPLATES.map((tpl) => (
              <Card key={tpl.id} className="p-4 space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold flex items-center gap-1.5">
                      <ServiceLogo name="docker" className="w-4 h-4" />
                      {tpl.name}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{tpl.useCase}</div>
                  </div>
                  <Button size="sm" onClick={() => writeFiles(tpl.files)} disabled={!targetFolder}>
                  <FolderPlus className="w-3.5 h-3.5" />
                  Write to Project
                </Button>
              </div>
              {tpl.files.map((f) => (
                <div key={f.relative_path} className="space-y-1">
                  <div className="flex items-center justify-between font-mono text-[11px] text-[var(--primary)]">
                    <span>{f.relative_path}</span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(f.content);
                        addToast({ type: "success", title: `Copied ${f.relative_path}` });
                      }}
                      className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                  <pre className="p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] font-mono text-[10px] max-h-48 overflow-auto">
                    {f.content}
                  </pre>
                </div>
              ))}
            </Card>
          ))}
          </div>
        </div>
      )}

      {/* KUBERNETES TAB */}
      {tab === "kubernetes" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
            {KUBERNETES_GUIDED_STEPS.map((st) => (
              <Card key={st.step} className="p-3 text-xs flex flex-col justify-between gap-2">
                <div className="space-y-1">
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[#8B5CF6]/15 text-[#C4B5FD]">
                    STEP {st.step}
                  </span>
                  <div className="font-semibold text-[var(--text)]">{st.title}</div>
                  <p className="text-[11px] text-[var(--text-muted)] leading-snug">{st.whatItDoes}</p>
                </div>
                <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-[var(--border)]">
                  <code className="font-mono text-[10px] text-[#2DD4BF] truncate">{st.command}</code>
                  {st.actionId && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        runInfraCmd(
                          st.actionId as Parameters<typeof api.runInfraReadonlyCommand>[0],
                          st.command
                        )
                      }
                    >
                      <Play className="w-3 h-3" />
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
          <Card className="p-3.5 text-xs grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => setTab("docker")}
              className="p-3 rounded-[4px] bg-[var(--bg)] border border-[var(--border)] hover:border-[var(--primary)] text-left cursor-pointer transition-colors"
            >
              <div className="font-semibold flex items-center gap-1.5">
                <ServiceLogo name="docker" className="w-3.5 h-3.5" />
                Docker Compose
              </div>
              <div className="text-[var(--text-muted)] mt-1">Best for local dev &amp; single-VPS deployments (&lt;5 services).</div>
            </button>
            <button
              type="button"
              onClick={() => setTab("cloud_compare")}
              className="p-3 rounded-[4px] bg-[var(--bg)] border border-[var(--border)] hover:border-[var(--primary)] text-left cursor-pointer transition-colors"
            >
              <div className="font-semibold flex items-center gap-1.5">
                <ServiceLogo name="gcp" className="w-3.5 h-3.5" />
                Cloud Run / Serverless
              </div>
              <div className="text-[var(--text-muted)] mt-1">Best for stateless APIs with zero cluster ops and scale-to-zero.</div>
            </button>
            <div className="p-3 rounded-[4px] bg-[var(--bg)] border border-[var(--primary)]/50">
              <div className="font-semibold text-[#A78BFA] flex items-center gap-1.5">
                <ServiceLogo name="kubernetes" className="w-3.5 h-3.5" />
                Kubernetes (GKE / EKS / OKE)
              </div>
              <div className="text-[var(--text-muted)] mt-1">Best for multi-service workloads needing custom HPA, sidecars &amp; GPU scheduling.</div>
            </div>
          </Card>

          {K8S_TEMPLATES.map((tpl) => (
            <Card key={tpl.id} className="p-4 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold">{tpl.name}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{tpl.description}</div>
                </div>
                <Button size="sm" onClick={() => writeFiles(tpl.files)} disabled={!targetFolder}>
                  <FolderPlus className="w-3.5 h-3.5" />
                  Write k8s/ Manifests
                </Button>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {tpl.files.map((f) => (
                  <div key={f.relative_path} className="space-y-1">
                    <div className="font-mono text-[11px] text-[var(--primary)]">{f.relative_path}</div>
                    <pre className="p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] font-mono text-[10px] max-h-64 overflow-auto">
                      {f.content}
                    </pre>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* MESSAGE QUEUES TAB */}
      {tab === "queues" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {MESSAGE_QUEUES_CATALOG.map((mq) => (
            <Card key={mq.id} className="p-4 space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold">{mq.name}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {mq.protocol} · {mq.throughputTier}
                  </div>
                </div>
                <Button
                  size="sm"
                  disabled={!targetFolder}
                  onClick={() =>
                    writeFiles([
                      { relative_path: mq.starterCodePath, content: mq.starterCode },
                      { relative_path: `04_Development/Queues/${mq.id}_compose.yml`, content: mq.dockerService },
                    ])
                  }
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  Write to Project
                </Button>
              </div>
              <Badge variant="info">{mq.deliveryGuarantee}</Badge>
              <div><strong>Best for:</strong> {mq.bestFor}</div>
              <div className="text-[11px] text-amber-500"><strong>Trade-off:</strong> {mq.tradeOffs}</div>
              <pre className="p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] font-mono text-[10px] max-h-40 overflow-auto">
                {mq.starterCode}
              </pre>
            </Card>
          ))}
        </div>
      )}

      {/* CLOUD COMPARISON TAB */}
      {tab === "cloud_compare" && (
        <div className="space-y-4">
          <Card className="p-4 overflow-x-auto">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-3">
              AWS vs. Google Cloud (GCP) vs. Oracle Cloud (OCI) — Comparison Matrix
            </h2>
            <table className="w-full text-xs text-left">
              <thead className="border-b border-[var(--border)] text-[11px] text-[var(--text-muted)]">
                <tr>
                  <th className="py-2 pr-3">Capability</th>
                  <th className="py-2 pr-3">AWS</th>
                  <th className="py-2 pr-3">Google Cloud (GCP)</th>
                  <th className="py-2 pr-3">Oracle Cloud (OCI)</th>
                  <th className="py-2 pr-3">When to Pick</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {CLOUD_PROVIDER_COMPARISON.map((row) => (
                  <tr key={row.capability}>
                    <td className="py-2.5 pr-3 font-semibold">{row.capability}</td>
                    <td className="py-2.5 pr-3">{row.aws}</td>
                    <td className="py-2.5 pr-3">{row.gcp}</td>
                    <td className="py-2.5 pr-3">{row.oracle}</td>
                    <td className="py-2.5 pr-3 text-[var(--primary)]">{row.recommendation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {CLOUD_PROVIDER_SPECS.filter((s) => s.id !== "git").map((spec) => (
              <Card key={spec.id} className="p-4 space-y-2 text-xs">
                <div className="font-semibold text-sm">{spec.name}</div>
                <div className="font-mono text-[10px] p-1.5 rounded bg-[var(--bg)] border border-[var(--border)]">
                  {spec.authCommand}
                </div>
                <div className="space-y-1.5 pt-1">
                  {spec.services.map((srv) => (
                    <div key={srv.name} className="text-[11px]">
                      <div className="font-semibold">{srv.name}</div>
                      <div className="text-[var(--text-muted)]">{srv.useCase}</div>
                      <div className="text-[10px] text-emerald-500">{srv.freeTierOrNotes}</div>
                    </div>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* HELPBOOK TAB */}
      {tab === "helpbook" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                className="pl-8"
                value={helpSearch}
                onChange={(e) => setHelpSearch(e.target.value)}
                placeholder="Search problem (e.g. CrashLoopBackOff, port, cache, logs, rollback)..."
              />
            </div>
            {(["all", "docker", "kubernetes"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setHelpToolFilter(f)}
                className={`px-2.5 py-1 rounded-[4px] text-xs font-medium border cursor-pointer capitalize ${
                  helpToolFilter === f
                    ? "bg-[#8B5CF6]/15 text-[#C4B5FD] border-[#8B5CF6]/40"
                    : "bg-[var(--surface)] text-[var(--text-muted)] border-[var(--border)]"
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {DEVOPS_HELPBOOK.filter(
              (h) =>
                (h.tool === "docker" || h.tool === "kubernetes") &&
                (helpToolFilter === "all" || h.tool === helpToolFilter) &&
                (!helpSearch.trim() ||
                  `${h.problem} ${h.symptom} ${h.why} ${h.fixCommand}`.toLowerCase().includes(helpSearch.toLowerCase()))
            ).map((entry) => (
              <Card key={entry.id} className="p-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-sm text-[var(--text)] flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    {entry.problem}
                  </div>
                  <Badge variant="info" className="gap-1">
                    <ServiceLogo name={entry.tool} className="w-3 h-3" />
                    {entry.tool}
                  </Badge>
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  <span className="font-semibold text-[var(--text)]">Symptom:</span> {entry.symptom}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  <span className="font-semibold text-[var(--text)]">Why:</span> {entry.why}
                </div>
                <ol className="list-decimal list-inside space-y-1 text-[11px] text-[var(--text-muted)]">
                  {entry.steps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
                <div className="p-2 rounded-[4px] bg-[var(--bg)] border border-[var(--border)] font-mono text-[10px] flex items-center justify-between gap-2">
                  <span className="truncate text-[#2DD4BF]">{entry.fixCommand}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(entry.fixCommand);
                      addToast({ type: "success", title: "Copied fix command" });
                    }}
                    className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer shrink-0"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
