import React, { useEffect, useState } from "react";
import { api } from "@/services/api";
import { defaultSettings, useAppStore } from "@/stores/useAppStore";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { ConfirmDialog, ToastContainer } from "@/components/ui/Primitives";
import { DashboardPage } from "@/features/dashboard/DashboardPage";
import { ArchitectPage } from "@/features/architect/ArchitectPage";
import { ProjectsPage } from "@/features/projects/ProjectsPage";
import { ProjectWorkspace } from "@/features/projects/ProjectWorkspace";
import { PlaybooksPage } from "@/features/playbooks/PlaybooksPage";
import { FormsPage } from "@/features/forms/FormsPage";
import { ClientsPage } from "@/features/clients/ClientsPage";
import { FinancePage } from "@/features/finance/FinancePage";
import { MlLabPage } from "@/features/ml/MlLabPage";
import { SettingsPage } from "@/features/settings/SettingsPage";

export const App: React.FC = () => {
  const { route, selectedProjectId, setSettings } = useAppStore();
  const [activeProjectName, setActiveProjectName] = useState<string | undefined>(undefined);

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
        });
      })
      .catch(() => {});
  }, [setSettings]);

  useEffect(() => {
    if (route === "project_detail" && selectedProjectId) {
      api
        .getProject(selectedProjectId)
        .then((p) => setActiveProjectName(p.name))
        .catch(() => setActiveProjectName(undefined));
    } else {
      setActiveProjectName(undefined);
    }
  }, [route, selectedProjectId]);

  const renderPage = () => {
    switch (route) {
      case "dashboard":
        return <DashboardPage />;
      case "architect":
        return <ArchitectPage />;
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
      case "settings":
        return <SettingsPage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--bg)] text-[var(--text)]">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <TopBar activeProjectName={activeProjectName} />
        <main className="flex-1 overflow-y-auto">{renderPage()}</main>
      </div>
      <CommandPalette />
      <ConfirmDialog />
      <ToastContainer />
    </div>
  );
};

export default App;
