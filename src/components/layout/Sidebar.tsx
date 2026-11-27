import React from "react";
import {
  BookOpen,
  BrainCircuit,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  IndianRupee,
  LayoutDashboard,
  Settings,
  Sparkles,
  Users,
} from "lucide-react";
import { useAppStore } from "@/stores/useAppStore";
import type { AppRoute } from "@/types";
import { cn } from "@/components/ui/Primitives";

const NAV_ITEMS: { id: AppRoute; label: string; icon: React.ReactNode; badge?: string }[] = [
  { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: "architect", label: "AI Architect", icon: <Sparkles className="w-4 h-4" />, badge: "Core" },
  { id: "projects", label: "Projects", icon: <Briefcase className="w-4 h-4" /> },
  { id: "playbooks", label: "Playbooks", icon: <BookOpen className="w-4 h-4" /> },
  { id: "forms", label: "Intake Forms", icon: <ClipboardList className="w-4 h-4" /> },
  { id: "clients", label: "Clients", icon: <Users className="w-4 h-4" /> },
  { id: "finance", label: "Finance", icon: <IndianRupee className="w-4 h-4" /> },
  { id: "ml_lab", label: "ML & ETL Lab", icon: <BrainCircuit className="w-4 h-4" /> },
  { id: "settings", label: "Settings", icon: <Settings className="w-4 h-4" /> },
];

export const Sidebar: React.FC = () => {
  const { route, navigate, sidebarCollapsed, setSidebarCollapsed } = useAppStore();

  const activeId = route === "project_detail" ? "projects" : route;

  return (
    <aside
      className={cn(
        "h-screen bg-[var(--surface)] border-r border-[var(--border)] flex flex-col shrink-0 transition-all duration-150 select-none",
        sidebarCollapsed ? "w-14" : "w-56"
      )}
    >
      {/* Brand */}
      <div className="h-12 px-3 flex items-center justify-between border-b border-[var(--border)]">
        {!sidebarCollapsed && (
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded-md bg-[var(--primary)] text-white flex items-center justify-center text-xs font-bold shrink-0">
              R
            </div>
            <div className="truncate">
              <div className="text-xs font-semibold tracking-tight text-[var(--text)]">Rexx OS</div>
              <div className="text-[10px] text-[var(--text-muted)] leading-none">Freelance OS</div>
            </div>
          </div>
        )}
        <button
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)] cursor-pointer mx-auto"
        >
          {sidebarCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-2 space-y-0.5 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const isActive = activeId === item.id;
          return (
            <button
              key={item.id}
              onClick={() => navigate(item.id)}
              title={sidebarCollapsed ? item.label : undefined}
              className={cn(
                "w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer",
                isActive
                  ? "bg-[var(--accent)] text-[var(--primary)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)]"
              )}
            >
              <span className="shrink-0">{item.icon}</span>
              {!sidebarCollapsed && (
                <>
                  <span className="flex-1 text-left truncate">{item.label}</span>
                  {item.badge && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--primary)]/15 text-[var(--primary)] font-semibold">
                      {item.badge}
                    </span>
                  )}
                </>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer shortcut hint */}
      {!sidebarCollapsed && (
        <div className="p-3 border-t border-[var(--border)] text-[11px] text-[var(--text-muted)] flex items-center justify-between">
          <span>Command Palette</span>
          <kbd className="px-1.5 py-0.5 text-[10px] rounded bg-[var(--surface-elevated)] border border-[var(--border)] font-mono">
            Ctrl+K
          </kbd>
        </div>
      )}
    </aside>
  );
};
