import React, { useEffect, useState } from "react";
import { Command, FolderGit2, Layers, Minus, Moon, Plus, Search, Square, Sun, X } from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useAppStore } from "@/stores/useAppStore";
import { Button } from "@/components/ui/Primitives";
import { api } from "@/services/api";
import type { Project } from "@/types";

const ROUTE_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  architect: "Blue Wizard (Project & Service Orchestrator)",
  code_studio: "AI Code Studio (Natural Language Builder)",
  projects: "Projects",
  project_detail: "Project Workspace",
  playbooks: "Playbook Library",
  forms: "Dynamic Intake Forms",
  clients: "Clients CRM",
  finance: "Finance & Earnings",
  ml_lab: "ML Lab, ETL & Formats Bench",
  llm_agents: "LLM, LangGraph, Agentic Systems & Hugging Face",
  frontend_studio: "Frontend Studio (Motion, Parallax & Responsive Preview)",
  testing_lab: "Testing Lab & HTTP Toolkit",
  database_hub: "Database Studio & Providers",
  hosting_portfolio: "Hosting (Vercel) & Portfolio",
  infra_hub: "Docker, Kubernetes & Message Queues",
  github_hub: "GitHub, History Tree & Pull Requests",
  architecture_board: "System Design & Workflow Board",
  mobile_desktop: "Mobile & Desktop Apps",
  auth_billing: "Auth, Payments & Email",
  cicd_iac: "CI/CD & Terraform IaC",
  openapi_mock: "OpenAPI 3.1 & Local Mock Server",
  env_vault: "Per-Project .env & Secrets Vault",
  terminal: "Integrated Terminal",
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

  return (
    <header
      data-tauri-drag-region
      className="h-12 pl-4 pr-2 glass-panel border-b border-[var(--border)] flex items-center justify-between gap-4 shrink-0 select-none"
    >
      {/* Breadcrumbs */}
      <div className="flex items-center gap-2 text-xs min-w-0">
        <button
          onClick={() => navigate("dashboard")}
          className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer font-medium"
          title="Cauldron"
        >
          Cauldron
        </button>
        <span className="text-[var(--text-muted)]">/</span>
        {route === "project_detail" ? (
          <>
            <button
              onClick={() => navigate("projects")}
              className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              Projects
            </button>
            <span className="text-[var(--text-muted)]">/</span>
            <span className="font-medium text-[var(--text)] truncate">
              {activeProjectName ?? "Workspace"}
            </span>
          </>
        ) : (
          <span className="font-medium text-[var(--text)] truncate">
            {ROUTE_LABELS[route] ?? route}
          </span>
        )}
      </div>

      {/* Search + Live Blue Wizard Status + Multi-Project Switcher */}
      <div className="flex items-center gap-2 min-w-0">
        {(wizardSession.running || wizardSession.spells.length > 0) && (
          <button
            type="button"
            onClick={() => navigate("architect")}
            title="Open Blue Wizard Orchestrator"
            className="hidden md:flex items-center gap-1.5 px-2.5 h-7.5 border border-[#38BDF8]/40 bg-[#38BDF8]/10 text-[11px] font-mono text-[var(--text)] hover:border-[#38BDF8] cursor-pointer max-w-64 truncate"
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                wizardSession.running ? "bg-[#38BDF8] animate-ping" : "bg-emerald-400"
              }`}
            />
            <span className="truncate">
              {wizardSession.running
                ? `${wizardSession.activeWorker || "Blue Wizard"}: ${wizardSession.activeStatusText || "Working..."}`
                : `Blue Wizard: ${wizardSession.spells.filter((s) => s.status === "done").length}/${wizardSession.spells.length} Spells`}
            </span>
          </button>
        )}

        {projects.length > 0 && (
          <div className="hidden lg:flex items-center gap-1.5 px-2 h-7.5 rounded-md bg-[var(--bg)] border border-[var(--border)]">
            <FolderGit2 className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
            <select
              value={selectedProjectId ?? ""}
              onChange={(e) => {
                const nextId = e.target.value || null;
                setSelectedProjectId(nextId);
              }}
              title="Switch Active Project"
              className="bg-transparent text-xs text-[var(--text)] focus:outline-none max-w-44 truncate cursor-pointer"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id} className="bg-[var(--surface)] text-[var(--text)]">
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="relative w-44 xl:w-56 hidden md:block">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder="Filter current view..."
            className="w-full h-7.5 pl-8 pr-2.5 text-xs bg-[var(--bg)] border border-[var(--border)] rounded-md text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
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
          onClick={toggleTheme}
          title="Toggle theme"
          className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)] cursor-pointer"
        >
          {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* Custom Frameless Window Controls */}
        <div className="flex items-center gap-0.5 pl-1.5 ml-1 border-l border-[var(--border)]">
          <button
            onClick={() => handleWinAction("minimize")}
            title="Minimize"
            className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)] cursor-pointer transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => handleWinAction("maximize")}
            title="Maximize / Restore"
            className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)] cursor-pointer transition-colors"
          >
            <Square className="w-3 h-3" />
          </button>
          <button
            onClick={() => handleWinAction("close")}
            title="Close"
            className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--text-muted)] hover:text-white hover:bg-red-600 cursor-pointer transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
