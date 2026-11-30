import React, { useEffect, useState } from "react";
import { Copy, FolderPlus } from "lucide-react";
import { api } from "@/services/api";
import { APP_STACKS_CATALOG } from "@/services/stacks/appStacksCatalog";
import { useAppStore } from "@/stores/useAppStore";
import type { Project } from "@/types";
import { Badge, Button, Card, Select } from "@/components/ui/Primitives";
import { ServiceLogo } from "@/components/ui/ServiceLogos";

function getStackLogoKey(name: string, tags: string[]): string | null {
  const hay = `${name} ${tags.join(" ")}`.toLowerCase();
  if (hay.includes("flutter")) return "flutter";
  if (hay.includes("tauri")) return "tauri";
  if (hay.includes("next")) return "nextjs";
  if (hay.includes("react")) return "react";
  if (hay.includes("auth0")) return "auth0";
  if (hay.includes("clerk")) return "clerk";
  if (hay.includes("cashfree")) return "cashfree";
  if (hay.includes("razorpay")) return "razorpay";
  if (hay.includes("stripe")) return "stripe";
  if (hay.includes("resend")) return "resend";
  if (hay.includes("github")) return "github";
  if (hay.includes("terraform")) return "terraform";
  if (hay.includes("docker")) return "docker";
  if (hay.includes("kubernetes") || hay.includes("k8s")) return "kubernetes";
  if (hay.includes("vercel")) return "vercel";
  if (hay.includes("aws")) return "aws";
  if (hay.includes("gcp")) return "gcp";
  if (hay.includes("supabase")) return "supabase";
  if (hay.includes("firebase")) return "firebase";
  return null;
}

interface StackTemplateGridProps {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  group: "mobile_desktop" | "auth_billing" | "cicd_iac";
  cliChecks?: { label: string; key: string }[];
}

export const StackTemplateGrid: React.FC<StackTemplateGridProps> = ({
  title,
  subtitle,
  icon,
  group,
  cliChecks = [],
}) => {
  const { addToast } = useAppStore();
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [cliStatus, setCliStatus] = useState<Record<string, { installed: boolean; version: string }>>({});

  useEffect(() => {
    api
      .listProjects()
      .then((list) => {
        setProjects(list);
        const withFolder = list.find((p) => p.folder_path);
        if (withFolder) setSelectedProjectId(withFolder.id);
        else if (list.length > 0) setSelectedProjectId(list[0].id);
      })
      .catch(() => { });

    if (cliChecks.length > 0) {
      api.checkCloudCliStatus().then(setCliStatus).catch(() => { });
    }
  }, [cliChecks.length]);

  const selectedProject = projects.find((p) => p.id === selectedProjectId);
  const items = APP_STACKS_CATALOG.filter((s) => s.group === group);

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
            {icon}
            {title}
          </h1>
          <p className="text-xs text-[var(--text-muted)]">{subtitle}</p>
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

      {cliChecks.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {cliChecks.map((c) => {
            const st = cliStatus[c.key];
            return (
              <Card key={c.key} className="p-3 text-xs flex items-center justify-between">
                <div>
                  <div className="font-semibold">{c.label}</div>
                  <div className="text-[10px] text-[var(--text-muted)] truncate">
                    {st?.version ?? "Checking..."}
                  </div>
                </div>
                <Badge variant={st?.installed ? "success" : "muted"}>
                  {st?.installed ? "Ready" : "Missing"}
                </Badge>
              </Card>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {items.map((item) => {
          const logoKey = getStackLogoKey(item.name, item.tags);
          return (
          <Card key={item.id} className="p-4 space-y-3 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-sm font-semibold flex items-center gap-2">
                  {logoKey && <ServiceLogo name={logoKey} className="w-4 h-4" />}
                  <span>{item.name}</span>
                </div>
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
              <span className="truncate">{item.setupCommand}</span>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(item.setupCommand);
                  addToast({ type: "success", title: "Copied setup command" });
                }}
                className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer shrink-0"
              >
                <Copy className="w-3 h-3" />
              </button>
            </div>
            {item.files.map((f) => (
              <div key={f.relative_path} className="space-y-1">
                <div className="font-mono text-[11px] text-[var(--primary)]">{f.relative_path}</div>
                <pre className="p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] font-mono text-[10px] max-h-40 overflow-auto">
                  {f.content}
                </pre>
              </div>
            ))}
          </Card>
          );
        })}
      </div>
    </div>
  );
};
