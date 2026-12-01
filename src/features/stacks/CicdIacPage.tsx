import React, { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  AlertTriangle,
  BookOpen,
  Copy,
  FolderOpen,
  FolderPlus,
  GitBranch,
  HelpCircle,
  Layers,
  Play,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { api } from "@/services/api";
import {
  DEVOPS_HELPBOOK,
  TERRAFORM_BLUEPRINTS,
  TERRAFORM_GUIDED_STEPS,
} from "@/services/infra/devopsHelpbookCatalog";
import { useAppStore } from "@/stores/useAppStore";
import type { Project } from "@/types";
import { Badge, Button, Card, Input, Select } from "@/components/ui/Primitives";
import { ServiceLogo } from "@/components/ui/ServiceLogos";
import { StackTemplateGrid } from "@/features/stacks/StackTemplateGrid";

type CicdTab = "terraform_runner" | "helpbook" | "blueprints" | "cicd";

export const CicdIacPage: React.FC = () => {
  const { addToast, openConfirm, selectedProjectId: storeProjectId, setSelectedProjectId: setStoreProjectId } = useAppStore();
  const [tab, setTab] = useState<CicdTab>("terraform_runner");

  const [projects, setProjects] = useState<Project[]>([]);
  const selectedProjectId = storeProjectId ?? "";
  const setSelectedProjectId = (id: string) => setStoreProjectId(id || null);
  const [customFolder, setCustomFolder] = useState("");
  const [cliStatus, setCliStatus] = useState<Record<string, { installed: boolean; version: string }>>({});

  const [runningAction, setRunningAction] = useState<string | null>(null);
  const [installingTf, setInstallingTf] = useState(false);
  const [tfOutput, setTfOutput] = useState<{ label: string; ok: boolean; text: string } | null>(null);

  const [helpSearch, setHelpSearch] = useState("");
  const [activeBlueprintFile, setActiveBlueprintFile] = useState<Record<string, number>>({});

  const loadMeta = async () => {
    try {
      const [projs, clis] = await Promise.all([api.listProjects(), api.checkCloudCliStatus()]);
      setProjects(projs);
      if (!selectedProjectId && projs.length > 0) {
        const withFolder = projs.find((p) => p.folder_path);
        setSelectedProjectId((withFolder ?? projs[0]).id);
      }
      setCliStatus(clis);
    } catch {
      // Ignore outside Tauri
    }
  };

  useEffect(() => {
    loadMeta();
  }, []);

  const selectedProject = projects.find((p) => p.id === selectedProjectId);
  const targetFolder = customFolder.trim() || selectedProject?.folder_path || "";

  const browseAnyFolder = async () => {
    try {
      const dir = await open({ directory: true, title: "Select Any Target Folder for Terraform / CI/CD" });
      if (typeof dir === "string" && dir.trim()) {
        setCustomFolder(dir);
        addToast({ type: "success", title: "Target folder set", description: dir });
      }
    } catch (err) {
      addToast({ type: "error", title: "Folder picker failed", description: String(err) });
    }
  };

  const runTf = async (
    action: Parameters<typeof api.runTerraformCommand>[0],
    confirmMsg?: { title: string; description: string; variant?: "danger" }
  ) => {
    const exec = async () => {
      setRunningAction(action);
      try {
        const res = await api.runTerraformCommand(action, targetFolder);
        setTfOutput({
          label: res.command_label,
          ok: res.success,
          text: (res.stdout || res.stderr || "(no output)").trim(),
        });
      } catch (err) {
        setTfOutput({ label: `terraform ${action}`, ok: false, text: String(err) });
      } finally {
        setRunningAction(null);
      }
    };

    if (confirmMsg) {
      openConfirm({
        title: confirmMsg.title,
        description: confirmMsg.description,
        confirmLabel: `Run terraform ${action}`,
        variant: confirmMsg.variant,
        onConfirm: exec,
      });
    } else {
      await exec();
    }
  };

  const writeBlueprint = async (files: { relative_path: string; content: string }[]) => {
    if (!targetFolder) {
      addToast({
        type: "warning",
        title: "No target folder selected",
        description: "Pick a project with a folder or click 'Browse Any Folder...' first.",
      });
      return;
    }
    try {
      const res = await api.writeProjectFilesBatch(targetFolder, files, false);
      addToast({
        type: "success",
        title: `Wrote ${res.created_files.length} Terraform file(s)`,
        description:
          res.skipped_existing_files.length > 0
            ? `Skipped ${res.skipped_existing_files.length} existing`
            : targetFolder,
      });
    } catch (err) {
      addToast({ type: "error", title: "Failed to write files", description: String(err) });
    }
  };

  const handleInstallTerraform = () => {
    openConfirm({
      title: "Install Terraform CLI (Hashicorp.Terraform)?",
      description: "Runs silent winget install in the background and refreshes PATH automatically.",
      confirmLabel: "Install Terraform",
      onConfirm: async () => {
        setInstallingTf(true);
        addToast({ type: "info", title: "Installing Terraform...", description: "Running winget in background." });
        try {
          const res = await api.installCliTool("terraform");
          setTfOutput({
            label: res.command_label,
            ok: res.success,
            text: (res.stdout || res.stderr || "(done)").trim(),
          });
          addToast({
            type: res.success ? "success" : "error",
            title: res.success ? "Terraform installed" : `Install exited ${res.exit_code}`,
          });
          await loadMeta();
        } catch (err) {
          addToast({ type: "error", title: "Terraform install failed", description: String(err) });
        } finally {
          setInstallingTf(false);
        }
      },
    });
  };

  const tfHelp = DEVOPS_HELPBOOK.filter(
    (h) =>
      h.tool === "terraform" &&
      (!helpSearch.trim() ||
        `${h.problem} ${h.symptom} ${h.why} ${h.fixCommand}`.toLowerCase().includes(helpSearch.toLowerCase()))
  );

  const tfCli = cliStatus["terraform"];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      {/* Header + Any-Folder Picker */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)] flex items-center gap-2">
            <ServiceLogo name="terraform" className="w-5 h-5" />
            Terraform IaC Workbench &amp; CI/CD
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Run Terraform step-by-step on any project or any folder on disk, with a beginner &quot;What To Do When&quot; Helpbook
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={tfCli?.installed ? "success" : "muted"}>
            terraform: {tfCli?.installed ? tfCli.version : "Missing"}
          </Badge>
          {!tfCli?.installed && (
            <Button size="sm" variant="primary" loading={installingTf} onClick={handleInstallTerraform}>
              {installingTf ? "Installing..." : "Install Terraform"}
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={loadMeta} title="Refresh CLI & project list">
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Universal Target Folder Bar (Works with ANY project or ANY folder) */}
      <Card className="p-3.5 text-xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
            Target Folder (Any Project or Custom Disk Folder)
          </span>
          {customFolder && (
            <button
              type="button"
              onClick={() => setCustomFolder("")}
              className="text-[11px] text-[#A78BFA] hover:underline cursor-pointer"
            >
              Clear custom folder (use selected project)
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            className="w-64"
            value={selectedProjectId}
            onChange={(e) => {
              setSelectedProjectId(e.target.value);
              setCustomFolder("");
            }}
          >
            {projects.length === 0 && <option value="">No Cauldron projects</option>}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} {p.folder_path ? "📁" : "(No folder)"}
              </option>
            ))}
          </Select>
          <Button size="sm" variant="secondary" onClick={browseAnyFolder}>
            <FolderOpen className="w-3.5 h-3.5" />
            Browse Any Folder...
          </Button>
          <div className="flex-1 min-w-48 px-2.5 h-8.5 rounded-[4px] bg-[var(--bg)] border border-[var(--border)] flex items-center font-mono text-[11px] text-[var(--text-muted)] truncate">
            {targetFolder || "No folder selected yet — choose a project or Browse Any Folder"}
          </div>
        </div>
      </Card>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-[var(--border)] pb-1">
        {[
          { id: "terraform_runner", label: "1. Step-by-Step Terraform Runner", icon: <Play className="w-3.5 h-3.5" /> },
          { id: "helpbook", label: "2. What To Do When... (Helpbook)", icon: <HelpCircle className="w-3.5 h-3.5" /> },
          { id: "blueprints", label: "3. Multi-Cloud Blueprints", icon: <Layers className="w-3.5 h-3.5" /> },
          { id: "cicd", label: "4. CI/CD Pipelines", icon: <GitBranch className="w-3.5 h-3.5" /> },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as CicdTab)}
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

      {/* TAB 1: STEP-BY-STEP TERRAFORM RUNNER */}
      {tab === "terraform_runner" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {TERRAFORM_GUIDED_STEPS.map((st) => (
              <Card key={st.step} className="p-3.5 text-xs flex flex-col justify-between gap-2.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-[4px] bg-[#8B5CF6]/15 text-[#C4B5FD] border border-[#8B5CF6]/30">
                      STEP {st.step}
                    </span>
                    {st.dangerous && <Badge variant="warning">Modifies Cloud</Badge>}
                  </div>
                  <div className="font-semibold text-sm text-[var(--text)]">{st.title}</div>
                  <p className="text-[11px] text-[var(--text-muted)] leading-snug">{st.whatItDoes}</p>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    <span className="font-semibold text-[var(--text)]">When:</span> {st.whenToRun}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
                  <code className="font-mono text-[10px] text-[#2DD4BF] truncate">{st.command}</code>
                  {st.actionId && (
                    <Button
                      size="sm"
                      variant={st.dangerous ? "primary" : "secondary"}
                      loading={runningAction === st.actionId}
                      disabled={!targetFolder || runningAction !== null}
                      onClick={() => {
                        const act = st.actionId as Parameters<typeof api.runTerraformCommand>[0];
                        if (act === "apply") {
                          runTf("apply", {
                            title: "Run terraform apply?",
                            description: `This will create or modify real cloud resources in ${targetFolder}. Make sure you ran terraform plan first.`,
                          });
                        } else {
                          runTf(act);
                        }
                      }}
                    >
                      <Play className="w-3 h-3" />
                      Run
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>

          {/* Extra Utility Actions */}
          <Card className="p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-[var(--text-muted)]">Extra State &amp; Cleanup Controls:</span>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={runningAction !== null} onClick={() => runTf("version")}>
                terraform version
              </Button>
              <Button size="sm" variant="outline" disabled={!targetFolder || runningAction !== null} onClick={() => runTf("state_list")}>
                terraform state list
              </Button>
              <Button
                size="sm"
                variant="danger"
                disabled={!targetFolder || runningAction !== null}
                onClick={() =>
                  runTf("destroy", {
                    title: "Destroy ALL Terraform-managed resources?",
                    description: `Runs "terraform destroy -auto-approve" inside ${targetFolder}. This permanently tears down cloud infrastructure tracked in state.`,
                    variant: "danger",
                  })
                }
              >
                <Trash2 className="w-3.5 h-3.5" />
                terraform destroy
              </Button>
            </div>
          </Card>

          {tfOutput && (
            <Card className="p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono font-semibold text-[var(--text)]">$ {tfOutput.label}</span>
                <Badge variant={tfOutput.ok ? "success" : "danger"}>
                  {tfOutput.ok ? "Succeeded" : "Failed"}
                </Badge>
              </div>
              <pre className="p-3 rounded-[4px] bg-[var(--bg)] border border-[var(--border)] font-mono text-[11px] max-h-72 overflow-auto whitespace-pre-wrap">
                {tfOutput.text}
              </pre>
              {!tfOutput.ok && tfOutput.text.toLowerCase().includes("not recognized") && (
                <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-amber-400">
                  <span>Terraform CLI is not installed on this machine yet.</span>
                  <Button size="sm" variant="primary" loading={installingTf} onClick={handleInstallTerraform}>
                    Install Terraform Now
                  </Button>
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {/* TAB 2: WHAT TO DO WHEN... HELPBOOK */}
      {tab === "helpbook" && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                className="pl-8"
                value={helpSearch}
                onChange={(e) => setHelpSearch(e.target.value)}
                placeholder="Search problem (e.g. lock, import, state, destroy, workspace)..."
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {tfHelp.map((entry) => (
              <Card key={entry.id} className="p-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-sm text-[var(--text)] flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    {entry.problem}
                  </div>
                  <Badge variant="info">Terraform</Badge>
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

      {/* TAB 3: MULTI-CLOUD TERRAFORM BLUEPRINTS */}
      {tab === "blueprints" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {TERRAFORM_BLUEPRINTS.map((bp) => {
            const fIdx = activeBlueprintFile[bp.id] ?? 0;
            const currentFile = bp.files[fIdx] ?? bp.files[0];
            return (
              <Card key={bp.id} className="p-4 space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold flex items-center gap-2">
                      <ServiceLogo name={bp.providerLogo} className="w-4 h-4" />
                      {bp.name}
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{bp.description}</p>
                  </div>
                  <Button size="sm" disabled={!targetFolder} onClick={() => writeBlueprint(bp.files)}>
                    <FolderPlus className="w-3.5 h-3.5" />
                    Write to Folder
                  </Button>
                </div>

                <div className="flex flex-wrap gap-1 border-b border-[var(--border)] pb-2">
                  {bp.files.map((f, idx) => (
                    <button
                      key={f.relative_path}
                      type="button"
                      onClick={() => setActiveBlueprintFile((prev) => ({ ...prev, [bp.id]: idx }))}
                      className={`px-2 py-0.5 rounded-[4px] font-mono text-[10px] border cursor-pointer ${
                        fIdx === idx
                          ? "bg-[#8B5CF6]/15 text-[#C4B5FD] border-[#8B5CF6]/40"
                          : "bg-[var(--bg)] text-[var(--text-muted)] border-[var(--border)]"
                      }`}
                    >
                      {f.relative_path}
                    </button>
                  ))}
                </div>

                <pre className="p-2.5 rounded-[4px] bg-[var(--bg)] border border-[var(--border)] font-mono text-[10px] max-h-56 overflow-auto">
                  {currentFile.content}
                </pre>
              </Card>
            );
          })}
        </div>
      )}

      {/* TAB 4: CI/CD WORKFLOWS */}
      {tab === "cicd" && (
        <StackTemplateGrid
          title="GitHub Actions & CI/CD Workflows"
          subtitle="Automated test, Docker build, and deploy pipelines"
          icon={<BookOpen className="w-4 h-4 text-[var(--primary)]" />}
          group="cicd_iac"
        />
      )}
    </div>
  );
};
