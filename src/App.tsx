import React, { Suspense, lazy, useEffect, useState } from "react";
import { api } from "@/services/api";
import { startBackgroundCatalogRefresh } from "@/services/ai/catalogRefreshService";
import { loadMcpServers } from "@/services/ai/mcpConnectorService";
import { setLiveExchangeRates } from "@/utils/format";
import { defaultSettings, useAppStore } from "@/stores/useAppStore";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { AuthGate } from "@/components/auth/AuthGate";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { ConfirmDialog, ToastContainer } from "@/components/ui/Primitives";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { PageLoadingFallback } from "@/components/ui/PageLoadingFallback";
import { DashboardPage } from "@/features/dashboard/DashboardPage";
import { ProjectsPage } from "@/features/projects/ProjectsPage";
import { PlaybooksPage } from "@/features/playbooks/PlaybooksPage";
import { FormsPage } from "@/features/forms/FormsPage";
import { ClientsPage } from "@/features/clients/ClientsPage";
import { FinancePage } from "@/features/finance/FinancePage";
import { SettingsPage } from "@/features/settings/SettingsPage";

const ArchitectPage = lazy(() =>
  import("@/features/architect/ArchitectPage").then((m) => ({ default: m.ArchitectPage }))
);
const CodeStudioPage = lazy(() =>
  import("@/features/coding/CodeStudioPage").then((m) => ({ default: m.CodeStudioPage }))
);
const FrontendStudioPage = lazy(() =>
  import("@/features/coding/FrontendStudioPage").then((m) => ({ default: m.FrontendStudioPage }))
);
const ProjectWorkspace = lazy(() =>
  import("@/features/projects/ProjectWorkspace").then((m) => ({ default: m.ProjectWorkspace }))
);
const MlLabPage = lazy(() =>
  import("@/features/ml/MlLabPage").then((m) => ({ default: m.MlLabPage }))
);
const LlmAgentsPage = lazy(() =>
  import("@/features/llm/LlmAgentsPage").then((m) => ({ default: m.LlmAgentsPage }))
);
const TestingLabPage = lazy(() =>
  import("@/features/testing/TestingLabPage").then((m) => ({ default: m.TestingLabPage }))
);
const DatabaseHubPage = lazy(() =>
  import("@/features/database/DatabaseHubPage").then((m) => ({ default: m.DatabaseHubPage }))
);
const HostingPortfolioPage = lazy(() =>
  import("@/features/hosting/HostingPortfolioPage").then((m) => ({
    default: m.HostingPortfolioPage,
  }))
);
const InfraHubPage = lazy(() =>
  import("@/features/infra/InfraHubPage").then((m) => ({ default: m.InfraHubPage }))
);
const GitHubHubPage = lazy(() =>
  import("@/features/github/GitHubHubPage").then((m) => ({ default: m.GitHubHubPage }))
);
const ArchitectureBoardPage = lazy(() =>
  import("@/features/architecture/ArchitectureBoardPage").then((m) => ({
    default: m.ArchitectureBoardPage,
  }))
);
const MobileDesktopPage = lazy(() =>
  import("@/features/stacks/MobileDesktopPage").then((m) => ({ default: m.MobileDesktopPage }))
);
const AuthBillingPage = lazy(() =>
  import("@/features/stacks/AuthBillingPage").then((m) => ({ default: m.AuthBillingPage }))
);
const CicdIacPage = lazy(() =>
  import("@/features/stacks/CicdIacPage").then((m) => ({ default: m.CicdIacPage }))
);
const OpenApiMockPage = lazy(() =>
  import("@/features/stacks/OpenApiMockPage").then((m) => ({ default: m.OpenApiMockPage }))
);
const EnvVaultPage = lazy(() =>
  import("@/features/stacks/EnvVaultPage").then((m) => ({ default: m.EnvVaultPage }))
);
const TerminalPage = lazy(() =>
  import("@/features/terminal/TerminalPage").then((m) => ({ default: m.TerminalPage }))
);

export const App: React.FC = () => {
  const { route, selectedProjectId, settings, setSettings } = useAppStore();
  const [activeProjectName, setActiveProjectName] = useState<string | undefined>(undefined);
  const [visitedRoutes, setVisitedRoutes] = useState<string[]>(() => [route]);

  useEffect(() => {
    setVisitedRoutes((prev) => (prev.includes(route) ? prev : [...prev, route]));
  }, [route]);

  useEffect(() => {
    const splash = document.getElementById("cauldron-boot-splash");
    if (splash) {
      const hideTimer = setTimeout(() => {
        splash.classList.add("is-hidden");
        setTimeout(() => splash.remove(), 450);
      }, 650);
      return () => clearTimeout(hideTimer);
    }
  }, []);

  useEffect(() => {
    api
      .getAppSettings()
      .then((raw) => {
        setSettings({
          theme: (raw.theme === "light" ? "light" : "dark") as "dark" | "light",
          default_currency: raw.default_currency || defaultSettings.default_currency,
          workspace_root: raw.workspace_root || "",
          ai_provider: (raw.ai_provider as typeof defaultSettings.ai_provider) || "openai",
          ai_model: raw.ai_model || "gpt-4o-mini",
          ai_base_url: raw.ai_base_url || "https://api.openai.com/v1",
          confirm_before_external_ai: raw.confirm_before_external_ai !== "false",
          sidebar_collapsed: raw.sidebar_collapsed === "true",
          discord_rpc_enabled: raw.discord_rpc_enabled === "true",
          discord_client_id: raw.discord_client_id || "",
        });
      })
      .catch(() => {});

    api
      .getLiveExchangeRates()
      .then((fx) => setLiveExchangeRates(fx.rates))
      .catch(() => {});

    const stopCatalogRefresh = startBackgroundCatalogRefresh();
    void loadMcpServers();

    // Prefetch lazy chunks during idle time so switching modules is instant
    const timer = setTimeout(() => {
      void import("@/features/coding/CodeStudioPage");
      void import("@/features/architecture/ArchitectureBoardPage");
      void import("@/features/database/DatabaseHubPage");
      void import("@/features/infra/InfraHubPage");
      void import("@/features/llm/LlmAgentsPage");
      void import("@/features/testing/TestingLabPage");
      void import("@/features/hosting/HostingPortfolioPage");
      void import("@/features/terminal/TerminalPage");
    }, 600);
    return () => {
      clearTimeout(timer);
      stopCatalogRefresh();
    };
  }, [setSettings]);

  useEffect(() => {
    if (selectedProjectId) {
      api
        .getProject(selectedProjectId)
        .then((p) => setActiveProjectName(p.name))
        .catch(() => setActiveProjectName(undefined));
    } else {
      setActiveProjectName(undefined);
    }
  }, [route, selectedProjectId]);

  useEffect(() => {
    if (!settings.discord_rpc_enabled || !settings.discord_client_id?.trim()) {
      api.clearDiscordPresence().catch(() => {});
      return;
    }
    const routeNames: Record<string, string> = {
      dashboard: "Dashboard · Overview",
      architect: "Project Architect",
      code_studio: "Coding in Code Studio IDE",
      projects: "Managing Projects",
      project_detail: "Project Workspace",
      playbooks: "Playbook Library",
      forms: "Dynamic Intake Forms",
      clients: "Clients CRM",
      finance: "Finance & Earnings",
      ml_lab: "ML Lab & ETL Bench",
      llm_agents: "LLM, LangGraph & Hugging Face",
      testing_lab: "Testing Lab & HTTP Toolkit",
      database_hub: "Database Studio",
      hosting_portfolio: "Hosting (Vercel) & Portfolio",
      infra_hub: "Docker, Kubernetes & Queues",
      architecture_board: "System Design & Workflow Board",
      mobile_desktop: "Mobile & Desktop Studio",
      auth_billing: "Auth, Razorpay/Stripe & Email",
      cicd_iac: "CI/CD & Terraform IaC",
      openapi_mock: "OpenAPI 3.1 & Mock Server",
      env_vault: ".env & Secrets Vault",
      terminal: "Integrated Terminal",
      settings: "Configuring Settings",
    };
    const stateLabel = routeNames[route] ?? `Cauldron · ${route}`;
    const detailsLabel = activeProjectName
      ? `Project: ${activeProjectName}`
      : "Cauldron";
    api
      .setDiscordPresence(settings.discord_client_id.trim(), detailsLabel, stateLabel)
      .catch(() => {});
  }, [route, activeProjectName, settings.discord_rpc_enabled, settings.discord_client_id]);

  const renderRouteComponent = (targetRoute: string) => {
    switch (targetRoute) {
      case "dashboard":
        return <DashboardPage />;
      case "architect":
        return <ArchitectPage />;
      case "code_studio":
        return <CodeStudioPage />;
      case "frontend_studio":
        return <FrontendStudioPage />;
      case "projects":
        return <ProjectsPage />;
      case "project_detail":
        return selectedProjectId ? (
          <ProjectWorkspace projectId={selectedProjectId} />
        ) : (
          <ProjectsPage />
        );
      case "playbooks":
        return <PlaybooksPage />;
      case "forms":
        return <FormsPage />;
      case "clients":
        return <ClientsPage />;
      case "finance":
        return <FinancePage />;
      case "ml_lab":
        return <MlLabPage />;
      case "llm_agents":
        return <LlmAgentsPage />;
      case "testing_lab":
        return <TestingLabPage />;
      case "database_hub":
        return <DatabaseHubPage />;
      case "hosting_portfolio":
        return <HostingPortfolioPage />;
      case "infra_hub":
        return <InfraHubPage />;
      case "github_hub":
        return <GitHubHubPage />;
      case "architecture_board":
        return <ArchitectureBoardPage />;
      case "mobile_desktop":
        return <MobileDesktopPage />;
      case "auth_billing":
        return <AuthBillingPage />;
      case "cicd_iac":
        return <CicdIacPage />;
      case "openapi_mock":
        return <OpenApiMockPage />;
      case "env_vault":
        return <EnvVaultPage />;
      case "terminal":
        return <TerminalPage />;
      case "settings":
        return <SettingsPage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <AuthGate>
      <div className="flex flex-col h-screen w-screen overflow-hidden bg-[var(--bg)] text-[var(--text)]">
        <TopBar activeProjectName={activeProjectName} />
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <Sidebar />
          <main className="flex-1 overflow-y-auto">
            {visitedRoutes.map((visited) => {
              const isActive = visited === route;
              return (
                <div
                  key={visited}
                  className={isActive ? "h-full w-full" : "hidden"}
                  aria-hidden={!isActive}
                >
                  <ErrorBoundary key={visited}>
                    <Suspense fallback={<PageLoadingFallback />}>
                      {renderRouteComponent(visited)}
                    </Suspense>
                  </ErrorBoundary>
                </div>
              );
            })}
          </main>
        </div>
        <CommandPalette />
        <ConfirmDialog />
        <ToastContainer />
      </div>
    </AuthGate>
  );
};

export default App;
