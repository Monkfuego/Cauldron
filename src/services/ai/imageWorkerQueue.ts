import { api } from "../api";
import { useAppStore } from "../../stores/useAppStore";

export type ImageJobStatus = "queued" | "running" | "done" | "error";

export interface ImageWorkerJob {
  id: string;
  prompt: string;
  filename: string;
  saveToProject: boolean;
  workspaceFolder?: string | null;
  preferredProvider?: string | null;
  status: ImageJobStatus;
  createdAt: number;
  expiresAt?: number;
  finishedAt?: number;
  dataUrl?: string;
  modelUsed?: string;
  savedPath?: string;
  relativePath?: string;
  savedInProject?: boolean;
  error?: string;
}

const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const IDB_NAME = "cauldron_image_cache_v1";
const IDB_STORE = "image_jobs";
const STORAGE_KEY = "cauldron.image_worker_jobs.v1";

const jobsMap = new Map<string, ImageWorkerJob>();
const listeners = new Set<() => void>();
const queue: string[] = [];
let activeCount = 0;
const MAX_CONCURRENCY = 2;
let idbPromise: Promise<IDBDatabase | null> | null = null;
let hydratedFromDb = false;

function openImageDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || typeof window.indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  if (idbPromise) return idbPromise;
  idbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return idbPromise;
}

async function putJobInDb(job: ImageWorkerJob): Promise<void> {
  const db = await openImageDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put({
        ...job,
        expiresAt: job.expiresAt ?? job.createdAt + ONE_YEAR_MS,
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore IDB errors
  }
}

async function deleteJobFromDb(jobId: string): Promise<void> {
  const db = await openImageDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(jobId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore IDB errors
  }
}

export async function ensureImageJobsHydrated(): Promise<void> {
  if (hydratedFromDb) return;
  hydratedFromDb = true;
  const db = await openImageDb();
  if (!db) return;
  try {
    const all = await new Promise<ImageWorkerJob[]>((resolve) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as ImageWorkerJob[]) : []);
      req.onerror = () => resolve([]);
    });

    const now = Date.now();
    let changed = false;
    for (const item of all) {
      if (!item || typeof item.id !== "string") continue;
      const exp = item.expiresAt ?? item.createdAt + ONE_YEAR_MS;
      if (now > exp) {
        void deleteJobFromDb(item.id);
        continue;
      }
      if (!jobsMap.has(item.id)) {
        if (item.status === "queued" || item.status === "running") {
          jobsMap.set(item.id, {
            ...item,
            expiresAt: exp,
            status: "error",
            error: "App closed before generation finished. Click Retry to run again.",
          });
        } else {
          jobsMap.set(item.id, { ...item, expiresAt: exp });
        }
        changed = true;
      }
    }
    if (changed) {
      notifyListeners();
    }
  } catch {
    // Ignore IDB errors
  }
}

function loadSessionFallback(): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as ImageWorkerJob[];
    if (!Array.isArray(parsed)) return;
    const now = Date.now();
    for (const item of parsed) {
      if (!item || typeof item.id !== "string") continue;
      const exp = item.expiresAt ?? item.createdAt + ONE_YEAR_MS;
      if (now > exp) continue;
      if (!jobsMap.has(item.id)) {
        if (item.status === "queued" || item.status === "running") {
          jobsMap.set(item.id, {
            ...item,
            expiresAt: exp,
            status: "error",
            error: "Session reloaded before generation finished. Click Retry to run again.",
          });
        } else {
          jobsMap.set(item.id, { ...item, expiresAt: exp });
        }
      }
    }
  } catch {
    // Ignore storage errors
  }
}

loadSessionFallback();
void ensureImageJobsHydrated();

function notifyListeners(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Ignore listener errors
    }
  }
}

function emitChange(updatedJob?: ImageWorkerJob): void {
  if (updatedJob) {
    void putJobInDb(updatedJob);
  }
  notifyListeners();
}

export function subscribeImageJobs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getImageJob(id: string): ImageWorkerJob | undefined {
  return jobsMap.get(id);
}

export function listImageJobs(): ImageWorkerJob[] {
  return Array.from(jobsMap.values()).sort((a, b) => b.createdAt - a.createdAt);
}

function pumpQueue(): void {
  while (activeCount < MAX_CONCURRENCY && queue.length > 0) {
    const nextId = queue.shift();
    if (!nextId) break;
    const job = jobsMap.get(nextId);
    if (!job || job.status !== "queued") continue;
    void runJob(job.id);
  }
}

async function runJob(jobId: string): Promise<void> {
  const current = jobsMap.get(jobId);
  if (!current) return;

  activeCount += 1;
  const runningJob: ImageWorkerJob = { ...current, status: "running", error: undefined };
  jobsMap.set(jobId, runningJob);
  emitChange(runningJob);

  try {
    const res = await api.generateImageToWorkspace(
      current.prompt,
      current.saveToProject && current.workspaceFolder ? current.workspaceFolder : null,
      current.filename,
      current.preferredProvider ?? null,
    );

    const latest = jobsMap.get(jobId) ?? current;
    const savedInProject = Boolean(latest.saveToProject && latest.workspaceFolder);
    const doneJob: ImageWorkerJob = {
      ...latest,
      status: "done",
      finishedAt: Date.now(),
      expiresAt: latest.expiresAt ?? latest.createdAt + ONE_YEAR_MS,
      dataUrl: res.data_url,
      modelUsed: res.model_used,
      savedPath: res.saved_path,
      relativePath: res.relative_path,
      savedInProject,
      error: undefined,
    };
    jobsMap.set(jobId, doneJob);
    emitChange(doneJob);

    useAppStore.getState().addToast({
      type: "success",
      title: "Image ready",
      description: `${res.model_used} finished generating "${current.prompt.slice(0, 60)}${current.prompt.length > 60 ? "..." : ""}".`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const latest = jobsMap.get(jobId) ?? current;
    const errJob: ImageWorkerJob = {
      ...latest,
      status: "error",
      finishedAt: Date.now(),
      error: message,
    };
    jobsMap.set(jobId, errJob);
    emitChange(errJob);

    useAppStore.getState().addToast({
      type: "error",
      title: "Image generation failed",
      description: message.slice(0, 140),
    });
  } finally {
    activeCount = Math.max(0, activeCount - 1);
    pumpQueue();
  }
}

export function enqueueImageJob(opts: {
  prompt: string;
  filename?: string;
  saveToProject?: boolean;
  workspaceFolder?: string | null;
  preferredProvider?: string | null;
}): ImageWorkerJob {
  const id = `img_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const rawFilename = (opts.filename || "public/assets/generated_image.png").replace(/^\/+/, "");
  const cleanFilename = rawFilename.endsWith(".svg")
    ? rawFilename.replace(/\.svg$/i, ".png")
    : rawFilename;

  const now = Date.now();
  const job: ImageWorkerJob = {
    id,
    prompt: opts.prompt.trim() || "Cauldron Visual",
    filename: cleanFilename,
    saveToProject: Boolean(opts.saveToProject),
    workspaceFolder: opts.workspaceFolder ?? null,
    preferredProvider: opts.preferredProvider ?? null,
    status: "queued",
    createdAt: now,
    expiresAt: now + ONE_YEAR_MS,
  };

  jobsMap.set(id, job);
  queue.push(id);
  emitChange(job);
  pumpQueue();
  return job;
}

export function deleteImageJob(jobId: string): void {
  jobsMap.delete(jobId);
  void deleteJobFromDb(jobId);
  notifyListeners();
}

export function retryImageJob(
  jobId: string,
  fallbackMeta?: {
    prompt?: string;
    filename?: string;
    saveToProject?: boolean;
    workspaceFolder?: string | null;
  },
): ImageWorkerJob | undefined {
  let job = jobsMap.get(jobId);
  if (!job && fallbackMeta?.prompt) {
    job = {
      id: jobId,
      prompt: fallbackMeta.prompt,
      filename: fallbackMeta.filename || "public/assets/generated_image.png",
      saveToProject: Boolean(fallbackMeta.saveToProject),
      workspaceFolder: fallbackMeta.workspaceFolder ?? null,
      status: "queued",
      createdAt: Date.now(),
      expiresAt: Date.now() + ONE_YEAR_MS,
    };
  }
  if (!job) return undefined;
  if (job.status === "queued" || job.status === "running") return job;

  const updated: ImageWorkerJob = {
    ...job,
    status: "queued",
    error: undefined,
  };
  jobsMap.set(jobId, updated);
  queue.push(jobId);
  emitChange(updated);
  pumpQueue();
  return updated;
}

export async function saveJobImageToProject(
  jobId: string,
  workspaceFolder: string,
  relativePath?: string,
): Promise<{ savedPath: string; relativePath: string }> {
  const job = jobsMap.get(jobId);
  if (!job || !job.dataUrl) {
    throw new Error("Image is not ready yet.");
  }
  const targetRel = (relativePath || job.filename || "public/assets/generated_image.png").replace(/^\/+/, "");
  const base64Marker = ";base64,";
  const markerIdx = job.dataUrl.indexOf(base64Marker);
  if (markerIdx === -1) {
    throw new Error("Unsupported image data format.");
  }
  const base64Payload = job.dataUrl.slice(markerIdx + base64Marker.length);
  const savedPath = await api.saveBase64AssetToWorkspace(workspaceFolder, targetRel, base64Payload);

  const updatedJob: ImageWorkerJob = {
    ...job,
    savedInProject: true,
    savedPath,
    relativePath: targetRel,
  };
  jobsMap.set(jobId, updatedJob);
  emitChange(updatedJob);

  useAppStore.getState().addToast({
    type: "success",
    title: "Saved image to project",
    description: targetRel,
  });

  return { savedPath, relativePath: targetRel };
}
