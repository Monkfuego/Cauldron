export interface WizardAttachment {
  id: string;
  name: string;
  kind: "image" | "video" | "file";
  mimeType: string;
  sizeBytes: number;
  previewUrl?: string;
  textContent?: string;
  images: { mime_type: string; data_base64: string }[];
  summary: string;
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error || new Error("Failed reading file"));
    reader.readAsDataURL(file);
  });
}

async function extractVideoKeyframes(
  file: File
): Promise<{ durationSec: number; width: number; height: number; frames: { mime_type: string; data_base64: string }[]; previewUrl?: string }> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;
    video.src = url;

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("Could not decode video metadata"));
    });

    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    const width = video.videoWidth || 640;
    const height = video.videoHeight || 360;
    const targetWidth = Math.min(width, 640);
    const targetHeight = Math.round((targetWidth / Math.max(width, 1)) * height) || 360;

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");

    const times = duration > 1 ? [0.1, duration * 0.5, Math.max(0.2, duration - 0.3)] : [0];
    const frames: { mime_type: string; data_base64: string }[] = [];
    let previewUrl: string | undefined;

    for (const t of times) {
      video.currentTime = t;
      await new Promise<void>((resolve) => {
        const onSeeked = () => {
          video.removeEventListener("seeked", onSeeked);
          resolve();
        };
        video.addEventListener("seeked", onSeeked);
        setTimeout(resolve, 700);
      });
      if (ctx) {
        ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.75);
        if (!previewUrl) previewUrl = dataUrl;
        const b64 = dataUrl.split(",")[1];
        if (b64) frames.push({ mime_type: "image/jpeg", data_base64: b64 });
      }
    }

    return { durationSec: Math.round(duration * 10) / 10, width, height, frames, previewUrl };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function processUploadedFile(file: File): Promise<WizardAttachment> {
  const id = `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const mime = file.type || "application/octet-stream";

  if (mime.startsWith("image/")) {
    const dataUrl = await readAsDataUrl(file);
    const b64 = dataUrl.split(",")[1] || "";
    return {
      id,
      name: file.name,
      kind: "image",
      mimeType: mime,
      sizeBytes: file.size,
      previewUrl: dataUrl,
      images: b64 ? [{ mime_type: mime, data_base64: b64 }] : [],
      summary: `Image "${file.name}" (${Math.round(file.size / 1024)} KB, ${mime}) attached visually.`,
    };
  }

  if (mime.startsWith("video/")) {
    try {
      const vid = await extractVideoKeyframes(file);
      return {
        id,
        name: file.name,
        kind: "video",
        mimeType: mime,
        sizeBytes: file.size,
        previewUrl: vid.previewUrl,
        images: vid.frames,
        summary: `Video "${file.name}" (${vid.durationSec}s, ${vid.width}x${vid.height}) with ${vid.frames.length} extracted keyframes attached visually.`,
      };
    } catch {
      return {
        id,
        name: file.name,
        kind: "video",
        mimeType: mime,
        sizeBytes: file.size,
        images: [],
        summary: `Video "${file.name}" (${Math.round(file.size / 1024)} KB, ${mime}) attached.`,
      };
    }
  }

  // Text / code / JSON / CSV / Markdown / config files
  let textContent = "";
  try {
    const rawText = await file.text();
    textContent = rawText.slice(0, 14000);
  } catch {
    textContent = "";
  }
  return {
    id,
    name: file.name,
    kind: "file",
    mimeType: mime,
    sizeBytes: file.size,
    textContent,
    images: [],
    summary: textContent
      ? `File "${file.name}" (${Math.round(file.size / 1024)} KB):\n\`\`\`\n${textContent}\n\`\`\``
      : `Binary file "${file.name}" (${Math.round(file.size / 1024)} KB, ${mime}) attached.`,
  };
}

export function getModelContextLimit(modelId: string, tag?: string): number {
  const combined = `${modelId} ${tag || ""}`.toLowerCase();
  if (combined.includes("2m") || combined.includes("carbon") || combined.includes("argon")) return 2_000_000;
  if (
    combined.includes("1m") ||
    combined.includes("gemini") ||
    combined.includes("gpt-6") ||
    combined.includes("claude-opus-5") ||
    combined.includes("claude-sonnet-5") ||
    combined.includes("claude-haiku-5") ||
    combined.includes("claude-fable")
  ) {
    return 1_000_000;
  }
  if (combined.includes("200k") || combined.includes("claude") || combined.includes("o3")) return 200_000;
  return 128_000;
}

export function formatTokenCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2).replace(/\.00$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
}
