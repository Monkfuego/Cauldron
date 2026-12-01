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
  finishedAt?: number;
  dataUrl?: string;
  modelUsed?: string;
  savedPath?: string;
  relativePath?: string;
  savedInProject?: boolean;
  error?: string;
}

const STORAGE_KEY = "cauldron.image_worker_jobs.v1";
const MAX_PERSISTED_JOBS = 18;

const jobsMap = new Map<string, ImageWorkerJob>();
const listeners = new Set<() => void>();
const queue: string[] = [];
let activeCount = 0;
const MAX_CONCURRENCY = 2;

function loadPersistedJobs(): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as ImageWorkerJob[];
    if (!Array.isArray(parsed)) return;
    for (const item of parsed) {
      if (item && typeof item.id === "string" && !jobsMap.has(item.id)) {
        // Interrupted in-flight jobs after reload should show retryable error instead of spinning forever.
        if (item.status === "queued" || item.status === "running") {
          jobsMap.set(item.id, {
            ...item,
            status: "error",
            error: "Session reloaded before generation finished. Click Retry to run again.",
          });
        } else {
          jobsMap.set(item.id, item);
        }
      }
    }
  } catch {
    // Ignore storage errors
  }
}

function persistJobs(): void {
  if (typeof window === "undefined") return;
  try {
    const recent = Array.from(jobsMap.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, MAX_PERSISTED_JOBS);
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(recent));
  } catch {
    // SessionStorage quota might be tight with large base64 data URLs; trim oldest done images if needed.
    try {
      const compact = Array.from(jobsMap.values())
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 6);
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore
    }
  }
}

loadPersistedJobs();

function emitChange(): void {
  persistJobs();
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Ignore listener errors
    }
  }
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
  jobsMap.set(jobId, { ...current, status: "running", error: undefined });
  emitChange();

  try {
    const res = await api.generateImageToWorkspace(
      current.prompt,
      current.saveToProject && current.workspaceFolder ? current.workspaceFolder : null,
      current.filename,
      current.preferredProvider ?? null,
    );

    const latest = jobsMap.get(jobId) ?? current;
    const savedInProject = Boolean(latest.saveToProject && latest.workspaceFolder);
    jobsMap.set(jobId, {
      ...latest,
      status: "done",
      finishedAt: Date.now(),
      dataUrl: res.data_url,
      modelUsed: res.model_used,
      savedPath: res.saved_path,
      relativePath: res.relative_path,
      savedInProject,
      error: undefined,
    });
    emitChange();

    useAppStore.getState().addToast({
      type: "success",
      title: "Image ready",
      description: `${res.model_used} finished generating "${current.prompt.slice(0, 60)}${current.prompt.length > 60 ? "..." : ""}".`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const latest = jobsMap.get(jobId) ?? current;
    jobsMap.set(jobId, {
      ...latest,
      status: "error",
      finishedAt: Date.now(),
      error: message,
    });
    emitChange();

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

  const job: ImageWorkerJob = {
    id,
    prompt: opts.prompt.trim() || "Cauldron Visual",
    filename: cleanFilename,
    saveToProject: Boolean(opts.saveToProject),
    workspaceFolder: opts.workspaceFolder ?? null,
    preferredProvider: opts.preferredProvider ?? null,
    status: "queued",
    createdAt: Date.now(),
  };

  jobsMap.set(id, job);
  queue.push(id);
  emitChange();
  pumpQueue();
  return job;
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
  emitChange();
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

  jobsMap.set(jobId, {
    ...job,
    savedInProject: true,
    savedPath,
    relativePath: targetRel,
  });
  emitChange();

  useAppStore.getState().addToast({
    type: "success",
    title: "Saved image to project",
    description: targetRel,
  });

  return { savedPath, relativePath: targetRel };
}
