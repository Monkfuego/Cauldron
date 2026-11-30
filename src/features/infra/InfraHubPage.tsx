import React, { useEffect, useState } from "react";
import {
  Box,
  Cloud,
  Container,
  Copy,
  FolderPlus,
  Layers,
  RefreshCw,
  Server,
} from "lucide-react";
import { api } from "@/services/api";
import {
  CLOUD_PROVIDER_COMPARISON,
  CLOUD_PROVIDER_SPECS,
} from "@/services/integrations/cloudProviders";
import {
  DOCKER_TEMPLATES,
  K8S_TEMPLATES,
  MESSAGE_QUEUES_CATALOG,
} from "@/services/infra/infraCatalog";
import { useAppStore } from "@/stores/useAppStore";
import type { Project } from "@/types";
import { Badge, Button, Card, Select } from "@/components/ui/Primitives";
import { ServiceLogo } from "@/components/ui/ServiceLogos";

type InfraTab = "docker" | "kubernetes" | "queues" | "cloud_compare";

export const InfraHubPage: React.FC = () => {
  const { addToast } = useAppStore();
  const [tab, setTab] = useState<InfraTab>("docker");
  const [projects, setProjects] = useState<Project[]>([]);
  const [targetProjectId, setTargetProjectId] = useState("");
  const [cliStatus, setCliStatus] = useState<Record<string, { installed: boolean; version: string }>>({});
  const [liveOutput, setLiveOutput] = useState<{ label: string; ok: boolean; text: string } | null>(null);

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

        <div className="flex items-center gap-2">
          <Select className="w-56" value={targetProjectId} onChange={(e) => setTargetProjectId(e.target.value)}>
            {projects.length === 0 && <option value="">No projects yet</option>}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} {p.folder_path ? "📁" : "(No disk folder)"}
              </option>
            ))}
          </Select>
          <Button size="sm" variant="outline" onClick={load}>
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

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
          <span className="font-semibold">Live Runtime Inspector (Read-Only)</span>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "docker_ps", label: "docker ps" },
                { id: "docker_compose_ps", label: "docker compose ps" },
                { id: "kubectl_pods", label: "kubectl get pods -A" },
                { id: "kubectl_svc", label: "kubectl get svc -A" },
              ] as const
            ).map((cmd) => (
              <Button
                key={cmd.id}
                size="sm"
                variant="outline"
                onClick={async () => {
                  try {
                    const res = await api.runInfraReadonlyCommand(cmd.id, selectedProject?.folder_path ?? "");
                    setLiveOutput({
                      label: res.command_label,
                      ok: res.success,
                      text: (res.stdout || res.stderr || "(no output)").trim(),
                    });
                  } catch (err) {
                    setLiveOutput({ label: cmd.label, ok: false, text: String(err) });
                  }
                }}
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
      <div className="flex items-center gap-1 border-b border-[var(--border)] pb-1">
        {[
          { id: "docker", label: "1. Docker & Compose", icon: <Box className="w-3.5 h-3.5" /> },
          { id: "kubernetes", label: "2. Kubernetes (K8s)", icon: <Server className="w-3.5 h-3.5" /> },
          { id: "queues", label: "3. Message Queues & Streaming", icon: <Layers className="w-3.5 h-3.5" /> },
          { id: "cloud_compare", label: "4. AWS vs GCP vs Oracle OCI", icon: <Cloud className="w-3.5 h-3.5" /> },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as InfraTab)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {DOCKER_TEMPLATES.map((tpl) => (
            <Card key={tpl.id} className="p-4 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold">{tpl.name}</div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{tpl.useCase}</div>
                </div>
                <Button size="sm" onClick={() => writeFiles(tpl.files)} disabled={!selectedProject?.folder_path}>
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
      )}

      {/* KUBERNETES TAB */}
      {tab === "kubernetes" && (
        <div className="space-y-4">
          <Card className="p-4 text-xs grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="p-3 rounded bg-[var(--bg)] border border-[var(--border)]">
              <div className="font-semibold">Docker Compose</div>
              <div className="text-[var(--text-muted)] mt-1">Best for local dev & single-VPS deployments (&lt;5 services).</div>
            </div>
            <div className="p-3 rounded bg-[var(--bg)] border border-[var(--border)]">
              <div className="font-semibold">Cloud Run / Serverless</div>
              <div className="text-[var(--text-muted)] mt-1">Best for stateless APIs with zero cluster ops and scale-to-zero.</div>
            </div>
            <div className="p-3 rounded bg-[var(--bg)] border border-[var(--border)]">
              <div className="font-semibold text-[var(--primary)]">Kubernetes (GKE / EKS / OKE)</div>
              <div className="text-[var(--text-muted)] mt-1">Best for multi-service workloads needing custom HPA, sidecars, GPU scheduling, and multi-cloud portability.</div>
            </div>
          </Card>

          {K8S_TEMPLATES.map((tpl) => (
            <Card key={tpl.id} className="p-4 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold">{tpl.name}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{tpl.description}</div>
                </div>
                <Button size="sm" onClick={() => writeFiles(tpl.files)} disabled={!selectedProject?.folder_path}>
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
                  disabled={!selectedProject?.folder_path}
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
    </div>
  );
};
