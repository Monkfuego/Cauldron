import { api } from "@/services/api";

export const CATALOG_REFRESH_INTERVAL_MS = 3 * 24 * 60 * 60 * 1000; // 3 days
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000; // Check every 6 hours if >= 3 days elapsed
const CACHE_STORAGE_KEY = "cauldron_live_catalog_cache_v1";

export interface LiveLlmModelEntry {
  id: string;
  provider: string;
  modelId: string;
  name: string;
  contextWindow: string;
  costTier: string;
  notes: string;
}

export interface LiveHfModelEntry {
  id: string;
  repoId: string;
  task: string;
  downloads: number;
  likes: number;
  summary: string;
}

export interface LivePackageVersion {
  name: string;
  ecosystem: "pypi" | "npm";
  version: string;
  summary: string;
}

export interface LiveCatalogSnapshot {
  lastRefreshedAt: string | null;
  nextRefreshAt: string | null;
  llmModels: LiveLlmModelEntry[];
  hfModels: LiveHfModelEntry[];
  packageVersions: LivePackageVersion[];
  localOllamaModels: string[];
  sourcesOk: string[];
  lastError: string | null;
}

const EMPTY_SNAPSHOT: LiveCatalogSnapshot = {
  lastRefreshedAt: null,
  nextRefreshAt: null,
  llmModels: [],
  hfModels: [],
  packageVersions: [],
  localOllamaModels: [],
  sourcesOk: [],
  lastError: null,
};

const listeners = new Set<(snapshot: LiveCatalogSnapshot) => void>();
let memorySnapshot: LiveCatalogSnapshot | null = null;
let inFlightRefresh: Promise<LiveCatalogSnapshot> | null = null;

function notifyListeners(snapshot: LiveCatalogSnapshot) {
  for (const fn of listeners) {
    try {
      fn(snapshot);
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function subscribeCatalogSnapshot(
  listener: (snapshot: LiveCatalogSnapshot) => void
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function normalizeSnapshot(raw: Partial<LiveCatalogSnapshot> | null | undefined): LiveCatalogSnapshot {
  return {
    lastRefreshedAt: raw?.lastRefreshedAt ?? null,
    nextRefreshAt: raw?.nextRefreshAt ?? null,
    llmModels: Array.isArray(raw?.llmModels) ? raw.llmModels : [],
    hfModels: Array.isArray(raw?.hfModels) ? raw.hfModels : [],
    packageVersions: Array.isArray(raw?.packageVersions) ? raw.packageVersions : [],
    localOllamaModels: Array.isArray(raw?.localOllamaModels) ? raw.localOllamaModels : [],
    sourcesOk: Array.isArray(raw?.sourcesOk) ? raw.sourcesOk : [],
    lastError: raw?.lastError ?? null,
  };
}

function readLocalCache(): LiveCatalogSnapshot {
  if (memorySnapshot) return memorySnapshot;
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(CACHE_STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LiveCatalogSnapshot>;
      if (parsed && typeof parsed === "object") {
        memorySnapshot = normalizeSnapshot(parsed);
        return memorySnapshot;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return EMPTY_SNAPSHOT;
}

function writeLocalCache(snapshot: LiveCatalogSnapshot) {
  memorySnapshot = snapshot;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(snapshot));
    }
  } catch {
    // Ignore storage quota errors
  }
  notifyListeners(snapshot);
}

export function getCachedCatalogSnapshot(): LiveCatalogSnapshot {
  return readLocalCache();
}

export function isCatalogStale(snapshot: LiveCatalogSnapshot = readLocalCache()): boolean {
  if (!snapshot.lastRefreshedAt) return true;
  const ts = Date.parse(snapshot.lastRefreshedAt);
  if (Number.isNaN(ts)) return true;
  return Date.now() - ts >= CATALOG_REFRESH_INTERVAL_MS;
}

function formatContextLen(ctx?: number): string {
  if (!ctx || !Number.isFinite(ctx)) return "128k";
  if (ctx >= 1_000_000) return `${Math.round((ctx / 1_000_000) * 10) / 10}M`;
  return `${Math.round(ctx / 1000)}k`;
}

function inferProviderLabel(rawId: string): string {
  const prefix = rawId.split("/")[0]?.toLowerCase() ?? "";
  if (prefix === "openai") return "OpenAI";
  if (prefix === "anthropic") return "Anthropic";
  if (prefix === "google") return "Google Gemini";
  if (prefix === "nvidia") return "NVIDIA";
  if (prefix === "deepseek") return "DeepSeek";
  if (prefix === "mistralai") return "Mistral";
  if (prefix === "cohere") return "Cohere";
  if (prefix === "perplexity") return "Perplexity";
  if (prefix === "meta-llama" || prefix === "qwen") {
    return "Hugging Face / Local";
  }
  if (prefix === "x-ai") return "xAI";
  return prefix || "OpenRouter";
}

function inferCostTier(promptPriceStr?: string): string {
  const val = Number(promptPriceStr ?? 0);
  if (!Number.isFinite(val) || val === 0) return "Free (Self-Hosted)";
  const per1M = val * 1_000_000;
  if (per1M <= 0.6) return "Low";
  if (per1M <= 4.0) return "Medium";
  return "High";
}

async function fetchLiveLlmModels(): Promise<LiveLlmModelEntry[]> {
  const res = await api.executeHttpRequest({
    method: "GET",
    url: "https://openrouter.ai/api/v1/models",
    headers: { Accept: "application/json" },
    timeout_ms: 12000,
  });
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`OpenRouter HTTP ${res.status}`);
  }
  const parsed = JSON.parse(res.body) as {
    data?: {
      id: string;
      name?: string;
      context_length?: number;
      description?: string;
      pricing?: { prompt?: string; completion?: string };
    }[];
  };
  const wantedPrefixes = [
    "openai/",
    "anthropic/",
    "google/",
    "nvidia/",
    "deepseek/",
    "mistralai/",
    "cohere/",
    "perplexity/",
    "meta-llama/",
    "qwen/",
    "x-ai/",
  ];
  const byProvider = new Map<string, LiveLlmModelEntry[]>();

  for (const m of parsed.data ?? []) {
    if (!m.id || !wantedPrefixes.some((p) => m.id.startsWith(p))) continue;
    if (m.id.includes(":free") || m.id.includes("preview") && m.id.includes("audio")) continue;
    const provider = inferProviderLabel(m.id);
    const list = byProvider.get(provider) ?? [];
    if (list.length >= 4) continue;
    const shortId = m.id.includes("/") ? m.id.split("/").slice(1).join("/") : m.id;
    list.push({
      id: shortId,
      provider,
      modelId: shortId,
      name: m.name || shortId,
      contextWindow: formatContextLen(m.context_length),
      costTier: inferCostTier(m.pricing?.prompt),
      notes: (m.description || "Live synced from OpenRouter model registry.").slice(0, 140),
    });
    byProvider.set(provider, list);
  }

  return Array.from(byProvider.values()).flat();
}

async function fetchLiveHfModels(): Promise<LiveHfModelEntry[]> {
  const res = await api.executeHttpRequest({
    method: "GET",
    url: "https://huggingface.co/api/models?sort=trending&limit=10",
    headers: { Accept: "application/json" },
    timeout_ms: 12000,
  });
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`HuggingFace HTTP ${res.status}`);
  }
  const rows = JSON.parse(res.body) as {
    id?: string;
    modelId?: string;
    pipeline_tag?: string;
    downloads?: number;
    likes?: number;
    tags?: string[];
  }[];
  return (rows ?? [])
    .filter((r) => r.id || r.modelId)
    .slice(0, 10)
    .map((r) => {
      const repoId = r.id ?? r.modelId ?? "";
      return {
        id: repoId.replace(/[^a-zA-Z0-9_-]/g, "-").toLowerCase(),
        repoId,
        task: r.pipeline_tag || "text-generation",
        downloads: r.downloads ?? 0,
        likes: r.likes ?? 0,
        summary: `Trending on Hugging Face (${(r.likes ?? 0).toLocaleString()} likes, ${(r.downloads ?? 0).toLocaleString()} downloads).`,
      };
    });
}

async function fetchLivePackageVersions(): Promise<LivePackageVersion[]> {
  const pypiPackages = ["langchain", "langgraph", "fastapi", "scikit-learn", "sqlalchemy"];
  const npmPackages = ["react", "next", "prisma", "@langchain/core"];

  const pypiTasks = pypiPackages.map(async (pkg): Promise<LivePackageVersion | null> => {
    try {
      const res = await api.executeHttpRequest({
        method: "GET",
        url: `https://pypi.org/pypi/${pkg}/json`,
        headers: { Accept: "application/json" },
        timeout_ms: 8000,
      });
      if (res.status < 200 || res.status >= 300) return null;
      const data = JSON.parse(res.body) as { info?: { version?: string; summary?: string } };
      if (!data.info?.version) return null;
      return {
        name: pkg,
        ecosystem: "pypi",
        version: data.info.version,
        summary: (data.info.summary || "").slice(0, 120),
      };
    } catch {
      return null;
    }
  });

  const npmTasks = npmPackages.map(async (pkg): Promise<LivePackageVersion | null> => {
    try {
      const res = await api.executeHttpRequest({
        method: "GET",
        url: `https://registry.npmjs.org/${encodeURIComponent(pkg)}/latest`,
        headers: { Accept: "application/json" },
        timeout_ms: 8000,
      });
      if (res.status < 200 || res.status >= 300) return null;
      const data = JSON.parse(res.body) as { version?: string; description?: string };
      if (!data.version) return null;
      return {
        name: pkg,
        ecosystem: "npm",
        version: data.version,
        summary: (data.description || "").slice(0, 120),
      };
    } catch {
      return null;
    }
  });

  const results = await Promise.all([...pypiTasks, ...npmTasks]);
  return results.filter((x): x is LivePackageVersion => x !== null);
}

async function fetchLocalOllamaTags(): Promise<string[]> {
  try {
    const res = await api.executeHttpRequest({
      method: "GET",
      url: "http://localhost:11434/api/tags",
      headers: { Accept: "application/json" },
      timeout_ms: 2500,
    });
    if (res.status < 200 || res.status >= 300) return [];
    const data = JSON.parse(res.body) as { models?: { name: string }[] };
    return (data.models ?? []).map((m) => m.name).filter(Boolean);
  } catch {
    return [];
  }
}

export async function refreshLiveCatalogs(force = false): Promise<LiveCatalogSnapshot> {
  const current = readLocalCache();
  if (!force && !isCatalogStale(current)) {
    return current;
  }
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  inFlightRefresh = (async () => {
    const sourcesOk: string[] = [];
    const errors: string[] = [];

    const [llmRes, hfRes, pkgRes, ollamaRes] = await Promise.allSettled([
      fetchLiveLlmModels(),
      fetchLiveHfModels(),
      fetchLivePackageVersions(),
      fetchLocalOllamaTags(),
    ]);

    const llmModels =
      llmRes.status === "fulfilled" && llmRes.value.length > 0
        ? (sourcesOk.push("openrouter"), llmRes.value)
        : (llmRes.status === "rejected" && errors.push(`LLM registry: ${String(llmRes.reason)}`), current.llmModels);

    const hfModels =
      hfRes.status === "fulfilled" && hfRes.value.length > 0
        ? (sourcesOk.push("huggingface"), hfRes.value)
        : (hfRes.status === "rejected" && errors.push(`HuggingFace: ${String(hfRes.reason)}`), current.hfModels);

    const packageVersions =
      pkgRes.status === "fulfilled" && pkgRes.value.length > 0
        ? (sourcesOk.push("pypi+npm"), pkgRes.value)
        : (pkgRes.status === "rejected" && errors.push(`Packages: ${String(pkgRes.reason)}`), current.packageVersions);

    const localOllamaModels =
      ollamaRes.status === "fulfilled"
        ? (ollamaRes.value.length > 0 && sourcesOk.push("ollama"), ollamaRes.value)
        : current.localOllamaModels;

    const now = new Date();
    const next = new Date(now.getTime() + CATALOG_REFRESH_INTERVAL_MS);
    const updated: LiveCatalogSnapshot = {
      lastRefreshedAt: sourcesOk.length > 0 ? now.toISOString() : current.lastRefreshedAt,
      nextRefreshAt: sourcesOk.length > 0 ? next.toISOString() : current.nextRefreshAt,
      llmModels,
      hfModels,
      packageVersions,
      localOllamaModels,
      sourcesOk,
      lastError: errors.length > 0 ? errors.join(" | ") : null,
    };

    writeLocalCache(updated);
    try {
      await api.updateAppSettings({
        [CACHE_STORAGE_KEY]: JSON.stringify(updated),
      });
    } catch {
      // Ignore if running outside Tauri / unit test
    }
    return updated;
  })().finally(() => {
    inFlightRefresh = null;
  });

  return inFlightRefresh;
}

export function startBackgroundCatalogRefresh(): () => void {
  let cancelled = false;

  const checkAndRefresh = async () => {
    if (cancelled) return;
    try {
      const rawSettings = await api.getAppSettings().catch(() => ({} as Record<string, string>));
      const dbRaw = rawSettings[CACHE_STORAGE_KEY];
      if (dbRaw && !memorySnapshot) {
        try {
          const parsed = JSON.parse(dbRaw) as LiveCatalogSnapshot;
          writeLocalCache({ ...EMPTY_SNAPSHOT, ...parsed });
        } catch {
          // Ignore malformed DB cache
        }
      }
    } catch {
      // Ignore startup settings error
    }
    if (!cancelled && isCatalogStale()) {
      void refreshLiveCatalogs(false);
    }
  };

  const bootTimer = setTimeout(() => {
    void checkAndRefresh();
  }, 2500);

  const intervalId = setInterval(() => {
    if (!cancelled && isCatalogStale()) {
      void refreshLiveCatalogs(false);
    }
  }, CHECK_INTERVAL_MS);

  return () => {
    cancelled = true;
    clearTimeout(bootTimer);
    clearInterval(intervalId);
  };
}

export function formatCatalogContextForAgent(): string {
  const snap = readLocalCache();
  if (!snap.lastRefreshedAt) {
    return "Live catalog cache: not yet synced (use web_search or fetch_url for latest versions).";
  }
  const modelsSummary = snap.llmModels
    .slice(0, 12)
    .map((m) => `${m.provider}:${m.modelId}(${m.contextWindow})`)
    .join(", ");
  const pkgSummary = snap.packageVersions
    .map((p) => `${p.name}@${p.version}`)
    .join(", ");
  const ollamaSummary =
    snap.localOllamaModels.length > 0 ? ` | Local Ollama: ${snap.localOllamaModels.join(", ")}` : "";
  return `Live catalog synced at ${snap.lastRefreshedAt} (refreshes every 3d): Models=[${modelsSummary}] | Packages=[${pkgSummary}]${ollamaSummary}`;
}
