import React from "react";
import {
  BookOpen,
  Bot,
  BrainCircuit,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Code2,
  Container,
  Database,
  FlaskConical,
  GitBranch,
  IndianRupee,
  KeyRound,
  Layers,
  LayoutDashboard,
  Rocket,
  Server,
  Settings,
  Shield,
  Smartphone,
  Terminal,
  Users,
  Workflow,
} from "lucide-react";
import { useAppStore } from "@/stores/useAppStore";
import type { AppRoute } from "@/types";
import { cn } from "@/components/ui/Primitives";
import { BrandLogo } from "@/components/ui/BrandLogo";

interface NavItem {
  id: AppRoute;
  label: string;
  icon: React.ReactNode;
  badge?: string;
}

const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: "Workspace",
    items: [
      { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard className="w-3.5 h-3.5" strokeWidth={1.75} /> },
      {
        id: "architect",
        label: "Blue Wizard",
        icon: (
          <img
            src="/blue-wizard-logo.png"
            alt="Blue Wizard"
            className="w-4 h-4 object-contain shrink-0"
          />
        ),
      },
      { id: "code_studio", label: "Code Studio", icon: <Code2 className="w-3.5 h-3.5" strokeWidth={1.75} /> },
      { id: "frontend_studio", label: "Frontend Studio", icon: <Layers className="w-3.5 h-3.5" strokeWidth={1.75} />, badge: "NEW" },
      { id: "projects", label: "Projects", icon: <Briefcase className="w-3.5 h-3.5" strokeWidth={1.75} /> },
      { id: "playbooks", label: "Playbooks", icon: <BookOpen className="w-3.5 h-3.5" strokeWidth={1.75} /> },
      { id: "forms", label: "Intake Forms", icon: <ClipboardList className="w-3.5 h-3.5" strokeWidth={1.75} /> },
    ],
  },
  {
    title: "Engineering & AI",
    items: [
      { id: "llm_agents", label: "LLM & LangGraph", icon: <Bot className="w-3.5 h-3.5" strokeWidth={1.75} /> },
      { id: "ml_lab", label: "ML & ETL Lab", icon: <BrainCircuit className="w-3.5 h-3.5" strokeWidth={1.75} /> },
      { id: "architecture_board", label: "Workflow Board", icon: <Workflow className="w-3.5 h-3.5" strokeWidth={1.75} /> },
      { id: "database_hub", label: "Databases", icon: <Database className="w-3.5 h-3.5" strokeWidth={1.75} /> },
      { id: "openapi_mock", label: "OpenAPI & Mock", icon: <Server className="w-3.5 h-3.5" strokeWidth={1.75} /> },
      { id: "testing_lab", label: "Testing & HTTP", icon: <FlaskConical className="w-3.5 h-3.5" strokeWidth={1.75} /> },
    ],
  },
  {
    title: "Infra & Deploy",
    items: [
      { id: "infra_hub", label: "Docker · K8s · Queues", icon: <Container className="w-3.5 h-3.5" strokeWidth={1.75} /> },
      { id: "github_hub", label: "GitHub & PRs", icon: <GitBranch className="w-3.5 h-3.5" strokeWidth={1.75} /> },
      { id: "cicd_iac", label: "CI/CD & Terraform", icon: <GitBranch className="w-3.5 h-3.5" strokeWidth={1.75} /> },
      { id: "hosting_portfolio", label: "Hosting & Portfolio", icon: <Rocket className="w-3.5 h-3.5" strokeWidth={1.75} /> },
      { id: "mobile_desktop", label: "Mobile & Desktop", icon: <Smartphone className="w-3.5 h-3.5" strokeWidth={1.75} /> },
      { id: "auth_billing", label: "Auth & Payments", icon: <Shield className="w-3.5 h-3.5" strokeWidth={1.75} /> },
      { id: "env_vault", label: ".env & Secrets Vault", icon: <KeyRound className="w-3.5 h-3.5" strokeWidth={1.75} /> },
    ],
  },
  {
    title: "Business & System",
    items: [
      { id: "clients", label: "Clients", icon: <Users className="w-3.5 h-3.5" strokeWidth={1.75} /> },
      { id: "finance", label: "Finance", icon: <IndianRupee className="w-3.5 h-3.5" strokeWidth={1.75} /> },
      { id: "terminal", label: "Terminal", icon: <Terminal className="w-3.5 h-3.5" strokeWidth={1.75} /> },
      { id: "settings", label: "Settings", icon: <Settings className="w-3.5 h-3.5" strokeWidth={1.75} /> },
    ],
  },
];

export const Sidebar: React.FC = () => {
  const { route, navigate, sidebarCollapsed, setSidebarCollapsed } = useAppStore();

  const activeId = route === "project_detail" ? "projects" : route;

  return (
    <aside
      className={cn(
        "h-screen glass-panel border-r border-[var(--border)] flex flex-col shrink-0 transition-all duration-150 select-none",
        sidebarCollapsed ? "w-14" : "w-56"
      )}
    >
      {/* Brand (draggable window header) */}
      <div
        data-tauri-drag-region
        className="h-12 px-3 flex items-center justify-between border-b border-[var(--border)] shrink-0"
      >
        {!sidebarCollapsed && (
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo className="w-8 h-8 shrink-0" />
            <div className="truncate">
              <div className="text-[15px] font-bold tracking-tight text-[var(--text)] leading-tight">
                Cauldron
              </div>
            </div>
          </div>
        )}
        <button
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)] cursor-pointer mx-auto transition-colors"
        >
          {sidebarCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 p-2 space-y-3 overflow-y-auto">
        {NAV_SECTIONS.map((section) => (
          <div key={section.title} className="space-y-0.5">
            {!sidebarCollapsed && (
              <div className="px-2.5 pt-1 pb-1 text-[10px] font-mono font-semibold uppercase tracking-widest text-[var(--text-muted)]/75">
                {section.title}
              </div>
            )}
            {section.items.map((item) => {
              const isActive = activeId === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => navigate(item.id)}
                  title={sidebarCollapsed ? item.label : undefined}
                  className={cn(
                    "relative w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-[4px] text-[12px] font-medium transition-colors duration-100 cursor-pointer",
                    isActive
                      ? "bg-[var(--accent)] text-[var(--text)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)]/60"
                  )}
                >
                  {isActive && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-[var(--primary)]" />
                  )}
                  <span className={cn("shrink-0", isActive ? "text-[var(--primary)]" : "")}>
                    {item.icon}
                  </span>
                  {!sidebarCollapsed && (
                    <>
                      <span className="flex-1 text-left truncate">{item.label}</span>
                      {item.badge && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded-[4px] bg-[#8B5CF6]/15 text-[#C4B5FD] border border-[#8B5CF6]/30 font-mono font-semibold tracking-wide">
                          {item.badge}
                        </span>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {!sidebarCollapsed && (
        <div className="px-3 py-2 border-t border-[var(--border)] flex items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
          <a
            href="https://github.com/Monkfuego"
            target="_blank"
            rel="noreferrer"
            title="Developer: Monkfuego (GitHub)"
            className="flex items-center gap-1.5 min-w-0 hover:text-[var(--text)] transition-colors"
          >
            <img
              src="https://github.com/Monkfuego.png"
              alt="Monkfuego"
              className="w-4 h-4 rounded-full border border-[var(--border)] shrink-0 object-cover"
            />
            <span className="truncate font-medium">by Monkfuego</span>
          </a>
          <kbd className="px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] border border-[var(--border)] font-mono text-[9px] shrink-0">
            Ctrl+K
          </kbd>
        </div>
      )}
    </aside>
  );
};
