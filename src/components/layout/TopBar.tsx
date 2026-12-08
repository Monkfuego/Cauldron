import React, { useEffect, useState } from "react";
import {
  Command,
  FolderGit2,
  Layers,
  Lock,
  Minus,
  Moon,
  Plus,
  Search,
  Square,
  Sun,
  X,
} from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useAppStore } from "@/stores/useAppStore";
import { Button } from "@/components/ui/Primitives";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { getActiveAuthUser, lockCauldronSession } from "@/components/auth/AuthGate";
import { api } from "@/services/api";
import type { Project } from "@/types";

const ROUTE_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  architect: "Blue Wizard",
  code_studio: "Code Studio",
  projects: "Projects",
  project_detail: "Workspace",
  playbooks: "Playbooks",
  forms: "Intake Forms",
  clients: "Clients CRM",
  finance: "Finance",
  ml_lab: "ML & ETL Lab",
  llm_agents: "LLM & LangGraph",
  frontend_studio: "Frontend Studio",
  testing_lab: "Testing & HTTP",
  database_hub: "Databases",
  hosting_portfolio: "Hosting & Portfolio",
  infra_hub: "Docker & K8s",
  github_hub: "GitHub & PRs",
  architecture_board: "Workflow Board",
  mobile_desktop: "Mobile & Desktop",
  auth_billing: "Auth & Payments",
  cicd_iac: "CI/CD & Terraform",
  openapi_mock: "OpenAPI & Mock",
  env_vault: "Secrets Vault",
  terminal: "Terminal",
  settings: "Settings",
};

export const TopBar: React.FC<{ activeProjectName?: string }> = ({ activeProjectName }) => {
  const {
    route,
    navigate,
    selectedProjectId,
    setSelectedProjectId,
    refreshCounter,
    theme,
    setTheme,
    settings,
    setSettings,
    globalSearch,
    setGlobalSearch,
    setCommandPaletteOpen,
    wizardSession,
  } = useAppStore();
  const [projects, setProjects] = useState<Project[]>([]);

  useEffect(() => {
    api
      .listProjects()
      .then((list) => {
        setProjects(list);
        if (!selectedProjectId && list.length > 0) {
          const withFolder = list.find((p) => p.folder_path);
          setSelectedProjectId((withFolder ?? list[0]).id);
        }
      })
      .catch(() => {});
  }, [refreshCounter]);

  const toggleTheme = async () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    setSettings({ ...settings, theme: next });
    try {
      await api.updateAppSettings({ theme: next });
    } catch {
      // Ignore if outside Tauri
    }
  };

  const handleWinAction = async (action: "minimize" | "maximize" | "close") => {
    try {
      const win = getCurrentWindow();
      if (action === "minimize") await win.minimize();
      else if (action === "maximize") await win.toggleMaximize();
      else await win.close();
    } catch {
      // Ignore outside Tauri
    }
  };

  const activeRouteLabel =
    route === "project_detail"
      ? activeProjectName ?? "Workspace"
      : ROUTE_LABELS[route] ?? route;

  const spellsDone = wizardSession.spells.filter((s) => s.status === "done").length;

  return (
    <header
      data-tauri-drag-region
      className="h-12 px-3 bg-[var(--surface)] text-[var(--text)] border-b border-[var(--border)] grid grid-cols-[1fr_auto_1fr] items-center gap-3 shrink-0 select-none"
    >
      {/* LEFT: Live Status + Active Project + Breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0 justify-self-start">
        {/* Clean inline status indicator */}
        <button
          type="button"
          onClick={() => navigate("architect")}
          title={
            wizardSession.running
              ? "Blue Wizard is active"
              : "Open Blue Wizard Orchestrator"
          }
          className="flex items-center gap-2 px-1.5 py-1 rounded-md hover:bg-[var(--surface-elevated)] text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer max-w-56 truncate shrink-0 transition-colors"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              wizardSession.running
                ? "bg-[#38BDF8] animate-pulse"
                : "bg-emerald-500"
            }`}
          />
          <span className="truncate">
            {wizardSession.running
              ? `${wizardSession.activeWorker || "Wizard"}: ${wizardSession.activeStatusText || "Running"}`
              : wizardSession.spells.length > 0
                ? `${spellsDone}/${wizardSession.spells.length} Spells`
                : "Ready"}
          </span>
        </button>

        {projects.length > 0 && (
          <div className="hidden lg:flex items-center gap-1.5 px-2 h-7 rounded-md bg-[var(--bg)] border border-[var(--border)] shrink-0">
            <FolderGit2 className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
            <select
              value={selectedProjectId ?? ""}
              onChange={(e) => {
                const nextId = e.target.value || null;
                setSelectedProjectId(nextId);
              }}
              title="Switch Active Project"
              className="bg-transparent text-xs text-[var(--text)] focus:outline-none max-w-40 truncate cursor-pointer"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id} className="bg-[var(--surface)] text-[var(--text)]">
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="hidden 2xl:flex items-center gap-1.5 text-xs text-[var(--text-muted)] min-w-0 pl-1">
          <span>/</span>
          <span className="font-medium text-[var(--text)] truncate">
            {activeRouteLabel}
          </span>
        </div>
      </div>

      {/* MIDDLE: Centered Cauldron Logo */}
      <button
        type="button"
        onClick={() => navigate("dashboard")}
        title="Cauldron Home"
        className="justify-self-center flex items-center gap-2 px-2.5 py-1 rounded-md hover:bg-[var(--surface-elevated)] cursor-pointer transition-colors"
      >
        <BrandLogo className="w-6 h-6 shrink-0" />
        <span className="text-[14px] font-bold tracking-tight text-[var(--text)]">
          Cauldron
        </span>
      </button>

      {/* RIGHT: Search, Actions, Theme & Window Controls */}
      <div className="flex items-center gap-1.5 justify-self-end min-w-0">
        <div className="relative w-40 xl:w-52 hidden xl:block">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder="Filter services..."
            className="w-full h-7 pl-8 pr-2.5 text-xs bg-[var(--bg)] border border-[var(--border)] rounded-md text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
          />
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => setCommandPaletteOpen(true)}
          title="Open Command Palette (Ctrl+K)"
        >
          <Command className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Search</span>
        </Button>

        <Button size="sm" onClick={() => navigate("architect")}>
          <Layers className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">New Project</span>
        </Button>

        <Button variant="secondary" size="sm" onClick={() => navigate("projects")}>
          <Plus className="w-3.5 h-3.5" />
        </Button>

        <button
          type="button"
          onClick={toggleTheme}
          title="Toggle theme"
          className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)] cursor-pointer transition-colors"
        >
          {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={lockCauldronSession}
          title={`Lock workspace (${getActiveAuthUser()?.email || "Signed in"})`}
          className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)] cursor-pointer transition-colors"
        >
          <Lock className="w-3.5 h-3.5" />
        </button>

        {/* Custom Frameless Window Controls */}
        <div className="flex items-center gap-0.5 pl-1.5 ml-1 border-l border-[var(--border)]">
          <button
            type="button"
            onClick={() => handleWinAction("minimize")}
            title="Minimize"
            className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)] cursor-pointer transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleWinAction("maximize")}
            title="Maximize / Restore"
            className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)] cursor-pointer transition-colors"
          >
            <Square className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => handleWinAction("close")}
            title="Close"
            className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-white hover:bg-red-600 cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
