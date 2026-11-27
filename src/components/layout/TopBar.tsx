import React from "react";
import { Command, Moon, Plus, Search, Sparkles, Sun } from "lucide-react";
import { useAppStore } from "@/stores/useAppStore";
import { Button } from "@/components/ui/Primitives";
import { api } from "@/services/api";

const ROUTE_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  architect: "AI Project Architect",
  projects: "Projects",
  project_detail: "Project Workspace",
  playbooks: "Playbook Library",
  forms: "Dynamic Intake Forms",
  clients: "Clients CRM",
  finance: "Finance & Earnings",
  ml_lab: "ML Lab, ETL & Formats Bench",
  settings: "Settings",
};

export const TopBar: React.FC<{ activeProjectName?: string }> = ({ activeProjectName }) => {
  const {
    route,
    navigate,
    theme,
    setTheme,
    settings,
    setSettings,
    globalSearch,
    setGlobalSearch,
    setCommandPaletteOpen,
  } = useAppStore();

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

  return (
    <header className="h-12 px-4 bg-[var(--surface)] border-b border-[var(--border)] flex items-center justify-between gap-4 shrink-0">
      {/* Breadcrumbs */}
      <div className="flex items-center gap-2 text-xs min-w-0">
        <button
          onClick={() => navigate("dashboard")}
          className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
        >
          Rexx OS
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

      {/* Search + Command + Actions */}
      <div className="flex items-center gap-2">
        <div className="relative w-56 hidden md:block">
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
          <Sparkles className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">New AI Project</span>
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
      </div>
    </header>
  );
};
