import React, { useEffect, useState } from "react";
import {
  BookOpen,
  Bot,
  BrainCircuit,
  Briefcase,
  ClipboardList,
  Code2,
  Compass,
  Container,
  Database,
  FlaskConical,
  GitBranch,
  IndianRupee,
  KeyRound,
  LayoutDashboard,
  Rocket,
  Search,
  Server,
  Settings,
  Shield,
  Smartphone,
  Terminal,
  Users,
  Workflow,
} from "lucide-react";
import { useAppStore } from "@/stores/useAppStore";
import { api } from "@/services/api";
import type { AppRoute, Client, Project } from "@/types";

export const CommandPalette: React.FC = () => {
  const { commandPaletteOpen, setCommandPaletteOpen, navigate } = useAppStore();
  const [query, setQuery] = useState("");
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Client[]>([]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen(!commandPaletteOpen);
      } else if (e.key === "Escape" && commandPaletteOpen) {
        setCommandPaletteOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [commandPaletteOpen, setCommandPaletteOpen]);

  useEffect(() => {
    if (!commandPaletteOpen) {
      setQuery("");
      return;
    }
    Promise.all([api.listProjects(), api.listClients()])
      .then(([p, c]) => {
        setProjects(p);
        setClients(c);
      })
      .catch(() => {});
  }, [commandPaletteOpen]);

  if (!commandPaletteOpen) return null;

  const q = query.trim().toLowerCase();

  const allRoutes: { id: AppRoute; label: string; icon: React.ReactNode }[] = [
    { id: "dashboard", label: "Go to Dashboard", icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: "architect", label: "Open Project Architect", icon: <Compass className="w-4 h-4" /> },
    { id: "code_studio", label: "Open Code Studio (IDE)", icon: <Code2 className="w-4 h-4" /> },
    { id: "projects", label: "View All Projects", icon: <Briefcase className="w-4 h-4" /> },
    { id: "playbooks", label: "Playbook Library", icon: <BookOpen className="w-4 h-4" /> },
    { id: "forms", label: "Dynamic Intake Forms", icon: <ClipboardList className="w-4 h-4" /> },
    { id: "clients", label: "Clients CRM", icon: <Users className="w-4 h-4" /> },
    { id: "finance", label: "Finance & Earnings", icon: <IndianRupee className="w-4 h-4" /> },
    { id: "ml_lab", label: "ML Lab, ETL & Formats Bench", icon: <BrainCircuit className="w-4 h-4" /> },
    { id: "llm_agents", label: "LLM, LangGraph, Agentic Systems & Hugging Face", icon: <Bot className="w-4 h-4" /> },
    { id: "testing_lab", label: "Testing Lab & HTTP Toolkit (Postman)", icon: <FlaskConical className="w-4 h-4" /> },
    { id: "database_hub", label: "Database Studio & Providers", icon: <Database className="w-4 h-4" /> },
    { id: "hosting_portfolio", label: "Hosting (Vercel) & Portfolio Control", icon: <Rocket className="w-4 h-4" /> },
    { id: "infra_hub", label: "Docker, Kubernetes & Message Queues", icon: <Container className="w-4 h-4" /> },
    { id: "github_hub", label: "GitHub History Tree, Pull Requests & Helpbook", icon: <GitBranch className="w-4 h-4" /> },
    { id: "architecture_board", label: "System Design & Workflow Board", icon: <Workflow className="w-4 h-4" /> },
    { id: "mobile_desktop", label: "Mobile & Desktop Apps (Expo / Flutter / Tauri)", icon: <Smartphone className="w-4 h-4" /> },
    { id: "auth_billing", label: "Auth, Razorpay/Stripe Payments & Email", icon: <Shield className="w-4 h-4" /> },
    { id: "cicd_iac", label: "CI/CD & Terraform Infrastructure as Code", icon: <GitBranch className="w-4 h-4" /> },
    { id: "openapi_mock", label: "OpenAPI 3.1 & Local Mock Server", icon: <Server className="w-4 h-4" /> },
    { id: "env_vault", label: "Per-Project .env & Secrets Vault", icon: <KeyRound className="w-4 h-4" /> },
    { id: "terminal", label: "Open Integrated Terminal (PowerShell / CMD / Git Bash)", icon: <Terminal className="w-4 h-4" /> },
    { id: "settings", label: "Application Settings", icon: <Settings className="w-4 h-4" /> },
  ];
  const routes = allRoutes.filter((r) => !q || r.label.toLowerCase().includes(q));

  const matchedProjects = projects
    .filter((p) => !q || p.name.toLowerCase().includes(q) || (p.client_name ?? "").toLowerCase().includes(q))
    .slice(0, 6);

  const matchedClients = clients
    .filter((c) => !q || c.name.toLowerCase().includes(q) || c.company.toLowerCase().includes(q))
    .slice(0, 4);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-24 bg-black/60 backdrop-blur-xs p-4"
      onClick={() => setCommandPaletteOpen(false)}
    >
      <div
        className="w-full max-w-xl glass-panel border border-[var(--border)] rounded-[6px] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border)]">
          <Search className="w-4 h-4 text-[var(--text-muted)]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to module, project, or client..."
            className="flex-1 bg-transparent text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--text-muted)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-3">
          {routes.length > 0 && (
            <div>
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Navigation
              </div>
              {routes.map((r) => (
                <button
                  key={r.id}
                  onClick={() => {
                    navigate(r.id);
                    setCommandPaletteOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs text-[var(--text)] hover:bg-[var(--surface-elevated)] cursor-pointer"
                >
                  <span className="text-[var(--text-muted)]">{r.icon}</span>
                  <span>{r.label}</span>
                </button>
              ))}
            </div>
          )}

          {matchedProjects.length > 0 && (
            <div>
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Projects
              </div>
              {matchedProjects.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    navigate("project_detail", { projectId: p.id });
                    setCommandPaletteOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-md text-xs text-[var(--text)] hover:bg-[var(--surface-elevated)] cursor-pointer"
                >
                  <span className="truncate font-medium">{p.name}</span>
                  <span className="text-[11px] text-[var(--text-muted)]">{p.status}</span>
                </button>
              ))}
            </div>
          )}

          {matchedClients.length > 0 && (
            <div>
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Clients
              </div>
              {matchedClients.map((c) => (
                <button
                  key={c.id}
                  onClick={() => {
                    navigate("clients", { clientId: c.id });
                    setCommandPaletteOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-md text-xs text-[var(--text)] hover:bg-[var(--surface-elevated)] cursor-pointer"
                >
                  <span className="truncate font-medium">{c.name}</span>
                  <span className="text-[11px] text-[var(--text-muted)]">{c.company || c.status}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
