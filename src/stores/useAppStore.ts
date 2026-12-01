import { create } from "zustand";
import type { AppRoute, AppSettings } from "@/types";
import type { BlueWizardPlan, WizardSpell } from "@/services/ai/blueWizardEngine";

export interface WizardTurnAttachment {
  id: string;
  name: string;
  kind: "image" | "video" | "file";
  previewUrl?: string;
}

export interface WizardPlaygroundTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp?: string;
  gitCommitHash?: string;
  attachments?: WizardTurnAttachment[];
  isError?: boolean;
  retryPrompt?: string;
  plan?: BlueWizardPlan;
}

export interface WizardSessionState {
  activeSessionId: string;
  selectedModelId: string;
  sessionTokensUsed: number;
  turns: WizardPlaygroundTurn[];
  plan: BlueWizardPlan | null;
  spells: WizardSpell[];
  running: boolean;
  activeStatusText: string;
  activeWorker: string;
  projectName: string;
  clientName: string;
  clientCompany: string;
  budgetVal: string;
  createdProjectId: string | null;
  createdFolderPath: string;
}

export interface ToastItem {
  id: string;
  type: "success" | "error" | "info" | "warning";
  title: string;
  description?: string;
}

export interface ConfirmDialogState {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  variant?: "danger" | "primary";
  onConfirm: () => void | Promise<void>;
}

const SESSION_STORAGE_KEY = "rexx_os_session_v1";

interface PersistedSession {
  route?: AppRoute;
  selectedProjectId?: string | null;
  selectedClientId?: string | null;
  sidebarCollapsed?: boolean;
  theme?: "dark" | "light";
}

function loadSession(): PersistedSession {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PersistedSession) : {};
  } catch {
    return {};
  }
}

function saveSession(patch: PersistedSession) {
  try {
    const current = loadSession();
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ ...current, ...patch }));
  } catch {
    // Ignore storage quota errors
  }
}

interface AppState {
  route: AppRoute;
  selectedProjectId: string | null;
  selectedClientId: string | null;
  sidebarCollapsed: boolean;
  commandPaletteOpen: boolean;
  globalSearch: string;
  theme: "dark" | "light";
  settings: AppSettings;
  toasts: ToastItem[];
  confirmDialog: ConfirmDialogState | null;
  refreshCounter: number;
  pendingCodeStudioFile: string | null;
  wizardSession: WizardSessionState;

  navigate: (route: AppRoute, opts?: { projectId?: string; clientId?: string }) => void;
  setPendingCodeStudioFile: (path: string | null) => void;
  setWizardSession: (patch: Partial<WizardSessionState>) => void;
  updateWizardSpell: (id: string, patch: Partial<WizardSpell>) => void;
  resetWizardSession: () => void;
  setSelectedProjectId: (projectId: string | null) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setGlobalSearch: (q: string) => void;
  setTheme: (theme: "dark" | "light") => void;
  setSettings: (settings: AppSettings) => void;
  addToast: (toast: Omit<ToastItem, "id">) => void;
  removeToast: (id: string) => void;
  openConfirm: (dialog: Omit<ConfirmDialogState, "open">) => void;
  closeConfirm: () => void;
  triggerRefresh: () => void;
}

export const defaultSettings: AppSettings = {
  theme: "dark",
  default_currency: "INR",
  workspace_root: "",
  ai_provider: "openai",
  ai_model: "gpt-4o-mini",
  ai_base_url: "https://api.openai.com/v1",
  confirm_before_external_ai: true,
  sidebar_collapsed: false,
  discord_rpc_enabled: false,
  discord_client_id: "",
};

const initialSession = typeof window !== "undefined" ? loadSession() : {};
if (typeof document !== "undefined") {
  document.documentElement.classList.toggle("dark", (initialSession.theme ?? "dark") === "dark");
}

export const useAppStore = create<AppState>((set) => ({
  route: initialSession.route ?? "dashboard",
  selectedProjectId: initialSession.selectedProjectId ?? null,
  selectedClientId: initialSession.selectedClientId ?? null,
  sidebarCollapsed: initialSession.sidebarCollapsed ?? false,
  commandPaletteOpen: false,
  globalSearch: "",
  theme: initialSession.theme ?? "dark",
  settings: defaultSettings,
  toasts: [],
  confirmDialog: null,
  refreshCounter: 0,
  pendingCodeStudioFile: null,
  wizardSession: {
    activeSessionId: `sess_${Date.now()}`,
    selectedModelId:
      typeof window !== "undefined" && typeof localStorage?.getItem === "function"
        ? localStorage.getItem("cauldron_bw_model_id") || ""
        : "",
    sessionTokensUsed: 0,
    turns: [],
    plan: null,
    spells: [],
    running: false,
    activeStatusText: "",
    activeWorker: "",
    projectName: "",
    clientName: "",
    clientCompany: "",
    budgetVal: "0",
    createdProjectId: null,
    createdFolderPath: "",
  },

  setWizardSession: (patch) =>
    set((s) => ({ wizardSession: { ...s.wizardSession, ...patch } })),
  setPendingCodeStudioFile: (path) => set({ pendingCodeStudioFile: path }),
  updateWizardSpell: (id, patch) =>
    set((s) => ({
      wizardSession: {
        ...s.wizardSession,
        spells: s.wizardSession.spells.map((sp) => (sp.id === id ? { ...sp, ...patch } : sp)),
      },
    })),
  resetWizardSession: () =>
    set((s) => ({
      wizardSession: {
        activeSessionId: `sess_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        selectedModelId: s.wizardSession.selectedModelId,
        sessionTokensUsed: 0,
        turns: [],
        plan: null,
        spells: [],
        running: false,
        activeStatusText: "",
        activeWorker: "",
        projectName: "",
        clientName: "",
        clientCompany: "",
        budgetVal: "0",
        createdProjectId: null,
        createdFolderPath: "",
      },
    })),

  navigate: (route, opts) =>
    set((state) => {
      const nextProjectId = opts?.projectId !== undefined ? opts.projectId : state.selectedProjectId;
      const nextClientId = opts?.clientId !== undefined ? opts.clientId : state.selectedClientId;
      saveSession({
        route,
        selectedProjectId: nextProjectId,
        selectedClientId: nextClientId,
      });
      return {
        route,
        selectedProjectId: nextProjectId,
        selectedClientId: nextClientId,
      };
    }),

  setSelectedProjectId: (selectedProjectId) => {
    saveSession({ selectedProjectId });
    set({ selectedProjectId });
  },

  setSidebarCollapsed: (sidebarCollapsed) => {
    saveSession({ sidebarCollapsed });
    set({ sidebarCollapsed });
  },
  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
  setGlobalSearch: (globalSearch) => set({ globalSearch }),
  setTheme: (theme) => {
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", theme === "dark");
    }
    saveSession({ theme });
    set({ theme });
  },
  setSettings: (settings) => {
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", settings.theme === "dark");
    }
    set({
      settings,
      theme: settings.theme,
      sidebarCollapsed: settings.sidebar_collapsed,
    });
  },
  addToast: (toast) => {
    const id = crypto.randomUUID();
    set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 4500);
  },
  removeToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  openConfirm: (dialog) => set({ confirmDialog: { ...dialog, open: true } }),
  closeConfirm: () => set({ confirmDialog: null }),
  triggerRefresh: () => set((s) => ({ refreshCounter: s.refreshCounter + 1 })),
}));
