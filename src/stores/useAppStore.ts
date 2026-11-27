import { create } from "zustand";
import type { AppRoute, AppSettings } from "@/types";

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

  navigate: (route: AppRoute, opts?: { projectId?: string; clientId?: string }) => void;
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
};

export const useAppStore = create<AppState>((set) => ({
  route: "dashboard",
  selectedProjectId: null,
  selectedClientId: null,
  sidebarCollapsed: false,
  commandPaletteOpen: false,
  globalSearch: "",
  theme: "dark",
  settings: defaultSettings,
  toasts: [],
  confirmDialog: null,
  refreshCounter: 0,

  navigate: (route, opts) =>
    set((state) => ({
      route,
      selectedProjectId: opts?.projectId !== undefined ? opts.projectId : state.selectedProjectId,
      selectedClientId: opts?.clientId !== undefined ? opts.clientId : state.selectedClientId,
    })),

  setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),
  setGlobalSearch: (globalSearch) => set({ globalSearch }),
  setTheme: (theme) => {
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", theme === "dark");
    }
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
