import { api } from "@/services/api";
import type { BlueWizardPlan, WizardToolTrace } from "@/services/ai/blueWizardEngine";
import type { WizardPlaygroundTurn } from "@/stores/useAppStore";

const SESSIONS_STORAGE_KEY = "blue_wizard_sessions_v1";

export interface WizardStoredSession {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  updatedAt: string;
  folderPath: string;
  turns: WizardPlaygroundTurn[];
  plan: BlueWizardPlan | null;
  toolTraces: WizardToolTrace[];
}

export function formatRelativeAge(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "now";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 90) return "now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d`;
}

export function getCachedWizardSessions(): WizardStoredSession[] {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(SESSIONS_STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw) as WizardStoredSession[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage errors
  }
  return [];
}

export async function loadWizardSessions(): Promise<WizardStoredSession[]> {
  try {
    const settings = await api.getAppSettings();
    if (settings[SESSIONS_STORAGE_KEY]) {
      const parsed = JSON.parse(settings[SESSIONS_STORAGE_KEY]) as WizardStoredSession[];
      if (Array.isArray(parsed)) {
        try {
          localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(parsed));
        } catch {
          // Ignore
        }
        return parsed;
      }
    }
  } catch {
    // Fallback to localStorage
  }
  return getCachedWizardSessions();
}

export async function saveWizardSessions(sessions: WizardStoredSession[]): Promise<void> {
  const trimmed = sessions.slice(0, 60);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(trimmed));
    }
  } catch {
    // Ignore
  }
  try {
    await api.updateAppSettings({
      [SESSIONS_STORAGE_KEY]: JSON.stringify(trimmed),
    });
  } catch {
    // Ignore outside Tauri
  }
}
