import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AtSign,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Code2,
  Copy,
  ExternalLink,
  FileCode2,
  FilePlus,
  Figma,
  Film,
  Folder,
  FolderOpen,
  FolderPlus,
  Globe,
  GripHorizontal,
  Image as ImageIcon,
  Laptop,
  Layers,
  Loader2,
  Monitor,
  MousePointerClick,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCw,
  Save,
  Send,
  Smartphone,
  Square,
  Tablet,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { WizardRichMessage } from "@/features/architect/WizardRichMessage";
import { ModelFallbackPrompt, type PendingModelFallbackState } from "@/components/ui/ModelFallbackPrompt";
import { api } from "@/services/api";
import {
  buildFileTree,
  CODE_STUDIO_MODEL_OPTIONS,
  type CodeStudioPlanResponse,
  type FileTreeNode as ExplorerTreeNode,
  isModelUnavailableError,
  pickFallbackModel,
} from "@/services/coding/codeStudioHelper";
import {
  runFrontendStudioAgentTurn,
  type FrontendAgentTrace,
  type FrontendTargetFramework,
} from "@/services/coding/frontendStudioEngine";
import {
  buildLivePreviewHtml,
  buildMultiFileReactPreviewHtml,
  DEFAULT_PREVIEW_HTML,
  DEVICE_PRESETS,
  LOCAL_STUDIO_CONNECTORS,
  type DevicePresetId,
} from "@/services/coding/frontendStudioCatalog";
import { highlightCodeTokens } from "@/services/coding/syntaxHighlight";
import { useAppStore } from "@/stores/useAppStore";
import type { FileTreeNode, Project } from "@/types";
import { Badge, Button, Input, Select } from "@/components/ui/Primitives";

interface SelectedDomElement {
  selector: string;
  tag: string;
  text: string;
}

interface StudioMediaAttachment {
  id: string;
  name: string;
  kind: "image" | "video" | "figma";
  previewUrl?: string;
  images: { mime_type: string; data_base64: string }[];
  note?: string;
}

interface StudioTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
  modelLabel?: string;
  isError?: boolean;
  retryPrompt?: string;
  plan?: CodeStudioPlanResponse;
}

export const FrontendStudioPage: React.FC = () => {
  const {
    selectedProjectId: globalProjectId,
    setSelectedProjectId: setGlobalProjectId,
    setPendingCodeStudioFile,
    openConfirm,
    settings,
    addToast,
    navigate,
  } = useAppStore();

  const [projects, setProjects] = useState<Project[]>([]);
  const [files, setFiles] = useState<FileTreeNode[]>([]);
  const [configuredProviders, setConfiguredProviders] = useState<string[]>([]);
  const [selectedModelId, setSelectedModelId] = useState("");
  const [agentMode, setAgentMode] = useState<"planning" | "fast">("planning");
  const [targetFramework, setTargetFramework] = useState<FrontendTargetFramework>("react_ts");
  const [agentTraces, setAgentTraces] = useState<FrontendAgentTrace[]>([]);
  const [showTraces, setShowTraces] = useState(true);
  const [autoApplyFiles, setAutoApplyFiles] = useState(true);

  // Inspiration media & Figma connect state
  const [mediaAttachments, setMediaAttachments] = useState<StudioMediaAttachment[]>([]);
  const [showPlusMenu, setShowPlusMenu] = useState(false);
  const [showFigmaModal, setShowFigmaModal] = useState(false);
  const [figmaUrlInput, setFigmaUrlInput] = useState("");
  const [figmaTokenInput, setFigmaTokenInput] = useState(() => {
    try {
      return localStorage.getItem("cauldron.figma_token") || "";
    } catch {
      return "";
    }
  });
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  // Multi-file code editor state (matching Code Studio)
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [activeFilePath, setActiveFilePath] = useState("");
  const [editorContent, setEditorContent] = useState("");
  const [savedContent, setSavedContent] = useState("");
  const [loadingFile, setLoadingFile] = useState(false);
  const [savingFile, setSavingFile] = useState(false);
  const [fileFilter, setFileFilter] = useState("");
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});
  const [creatingEntry, setCreatingEntry] = useState<{ kind: "file" | "folder"; baseDir: string } | null>(null);
  const [creatingName, setCreatingName] = useState("");
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renamingValue, setRenamingValue] = useState("");

  // Cross-module context & @mentions / drag-drop
  const [contextFiles, setContextFiles] = useState<string[]>([]);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [dragOverComposer, setDragOverComposer] = useState(false);

  // Preview & Device state
  const [viewMode, setViewMode] = useState<"preview" | "code" | "connectors">("preview");
  const [previewSource, setPreviewSource] = useState<"sandbox" | "localhost">("sandbox");
  const [localhostUrl, setLocalhostUrl] = useState("http://localhost:5173");
  const [previewHtml, setPreviewHtml] = useState<string>(DEFAULT_PREVIEW_HTML);
  const [workspaceSourceMap, setWorkspaceSourceMap] = useState<Record<string, string>>({});
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [standaloneModalOpen, setStandaloneModalOpen] = useState(false);
  const [cutoutPos, setCutoutPos] = useState<{ x: number; y: number }>({ x: 520, y: 64 });
  const dragOffsetRef = useRef<{ dx: number; dy: number } | null>(null);
  const [iframeKey, setIframeKey] = useState(0);
  const [deviceId, setDeviceId] = useState<DevicePresetId>("laptop");
  const [rotated, setRotated] = useState(false);
  const [zoomPct, setZoomPct] = useState<"fit" | 50 | 75 | 100>("fit");
  const [stageWidth, setStageWidth] = useState(960);
  const previewStageRef = useRef<HTMLDivElement>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedElement, setSelectedElement] = useState<SelectedDomElement | null>(null);

  // Agent state (persisted per project + shares common memory with Blue Wizard)
  const [prompt, setPrompt] = useState("");
  const [turns, setTurns] = useState<StudioTurn[]>(() => {
    try {
      const key = `cauldron.frontend_studio.turns.v1.${globalProjectId || "standalone"}`;
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as StudioTurn[]) : [];
    } catch {
      return [];
    }
  });
  const [generating, setGenerating] = useState(false);
  const [latestPlan, setLatestPlan] = useState<CodeStudioPlanResponse | null>(null);
  const [applying, setApplying] = useState(false);
  const [startingServer, setStartingServer] = useState(false);
  const [pendingModelFallback, setPendingModelFallback] = useState<PendingModelFallbackState | null>(null);

  const generationIdRef = useRef(0);
  const autoFixAttemptsRef = useRef(0);
  const lastAutoFixedErrRef = useRef<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Bolt/Lovable-style bottom Terminal & Console drawer state
  const [showBottomTerminal, setShowBottomTerminal] = useState(true);
  const [bottomTab, setBottomTab] = useState<"terminal" | "console">("terminal");
  const [termShell, setTermShell] = useState<"powershell" | "cmd" | "gitbash">("powershell");
  const [termInput, setTermInput] = useState("");
  const [termCwd, setTermCwd] = useState("");
  const [runningTermCmd, setRunningTermCmd] = useState(false);
  const [termEntries, setTermEntries] = useState<
    { id: string; cwd: string; cmd: string; ok: boolean; text: string; durationMs?: number }[]
  >([]);
  const [termHistory, setTermHistory] = useState<string[]>([]);
  const [termHistIdx, setTermHistIdx] = useState(-1);
  const termInputRef = useRef<HTMLInputElement>(null);
  const termEndRef = useRef<HTMLDivElement>(null);

  const selectedProjectId = globalProjectId ?? projects[0]?.id ?? "";
  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId],
  );

  useEffect(() => {
    api.listProjects().then(setProjects).catch(() => {});
  }, []);

  useEffect(() => {
    const providers = ["openai", "anthropic", "gemini", "openrouter", "openai_compatible"] as const;
    Promise.all(providers.map(async (p) => ((await api.checkAiApiKey(p).catch(() => false)) ? p : null))).then((res) =>
      setConfiguredProviders(res.filter((x): x is NonNullable<typeof x> => x !== null)),
    );
  }, [settings.ai_provider, settings.ai_model]);

  const availableModels = useMemo(() => {
    const list = CODE_STUDIO_MODEL_OPTIONS.filter((m) => configuredProviders.includes(m.provider));
    if (
      configuredProviders.includes(settings.ai_provider) &&
      settings.ai_model.trim() &&
      !list.some((m) => m.model.toLowerCase() === settings.ai_model.trim().toLowerCase())
    ) {
      list.unshift({
        id: `settings_${settings.ai_provider}`,
        label: settings.ai_model.trim(),
        provider: settings.ai_provider,
        model: settings.ai_model.trim(),
        baseUrl: settings.ai_base_url,
        tag: "Active",
      });
    }
    return list;
  }, [configuredProviders, settings.ai_provider, settings.ai_model, settings.ai_base_url]);

  const activeModel = useMemo(
    () => availableModels.find((m) => m.id === selectedModelId) ?? availableModels[0] ?? null,
    [availableModels, selectedModelId],
  );

  const loadWorkspacePreview = useCallback(async () => {
    if (!selectedProject?.folder_path) {
      setFiles([]);
      setWorkspaceSourceMap({});
      setPreviewHtml(DEFAULT_PREVIEW_HTML);
      setPreviewError(null);
      return;
    }
    try {
      const tree = await api.listProjectFiles(selectedProject.folder_path);
      const cleanTree = tree.filter(
        (f) =>
          !f.relative_path.startsWith("node_modules/") &&
          !f.relative_path.startsWith(".git/") &&
          !f.relative_path.startsWith("dist/") &&
          !f.relative_path.startsWith("target/") &&
          !f.relative_path.startsWith(".next/") &&
          !f.relative_path.startsWith("__pycache__/") &&
          !f.relative_path.startsWith(".cauldron_sandbox/"),
      );
      setFiles(cleanTree);
      const sourceCandidates = cleanTree
        .filter(
          (f) =>
            !f.is_dir &&
            f.exists &&
            /\.(tsx|ts|jsx|js|css|html)$/i.test(f.relative_path),
        )
        .slice(0, 35);

      const loadedEntries = await Promise.all(
        sourceCandidates.map(async (f) => {
          try {
            const content = await api.readProjectFile(selectedProject.folder_path!, f.relative_path);
            return [f.relative_path, content] as const;
          } catch {
            return null;
          }
        }),
      );
      const nextMap: Record<string, string> = {};
      for (const item of loadedEntries) {
        if (item) nextMap[item[0]] = item[1];
      }
      setWorkspaceSourceMap(nextMap);

      const htmlCandidate = tree.find(
        (f) => !f.is_dir && f.exists && (f.relative_path === "index.html" || f.relative_path.endsWith("/index.html")),
      );
      if (htmlCandidate && nextMap[htmlCandidate.relative_path]) {
        const content = nextMap[htmlCandidate.relative_path];
        if (content.includes("<html") || content.includes("<body")) {
          setPreviewHtml(content);
        }
      }
    } catch {
      // Keep current preview on read failure
    }
  }, [selectedProject?.folder_path]);

  useEffect(() => {
    setOpenTabs([]);
    setActiveFilePath("");
    setEditorContent("");
    setSavedContent("");
    setContextFiles([]);
    loadWorkspacePreview();
  }, [loadWorkspacePreview]);

  useEffect(() => {
    try {
      const key = `cauldron.frontend_studio.turns.v1.${selectedProjectId || "standalone"}`;
      const raw = localStorage.getItem(key);
      setTurns(raw ? (JSON.parse(raw) as StudioTurn[]) : []);
    } catch {
      setTurns([]);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    try {
      const key = `cauldron.frontend_studio.turns.v1.${selectedProjectId || "standalone"}`;
      localStorage.setItem(key, JSON.stringify(turns.slice(-40)));
    } catch {
      // Ignore storage quota errors
    }
  }, [turns, selectedProjectId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns, generating]);

  useEffect(() => {
    const el = previewStageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 100) setStageWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (ev.data && ev.data.type === "cauldron:preview-ready") {
        setPreviewError(null);
      }
      if (ev.data && ev.data.type === "cauldron:preview-error") {
        setPreviewError(`${String(ev.data.title || "Preview Error")}: ${String(ev.data.detail || "")}`);
      }
      if (ev.data && ev.data.type === "cauldron:select-element") {
        setSelectedElement({
          selector: String(ev.data.selector || ""),
          tag: String(ev.data.tag || "element"),
          text: String(ev.data.text || ""),
        });
        setSelectMode(false);
        addToast({
          type: "info",
          title: `Selected <${String(ev.data.tag || "element")}>`,
          description: `Target "${String(ev.data.selector || "")}" attached to AI prompt.`,
        });
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [addToast]);

  const activeDevice = useMemo(
    () => DEVICE_PRESETS.find((d) => d.id === deviceId) ?? DEVICE_PRESETS[1],
    [deviceId],
  );

  const frameDimensions = useMemo(() => {
    if (!activeDevice.width || !activeDevice.height) return null;
    return rotated
      ? { width: activeDevice.height, height: activeDevice.width }
      : { width: activeDevice.width, height: activeDevice.height };
  }, [activeDevice, rotated]);

  const effectiveScale = useMemo(() => {
    if (zoomPct !== "fit") return zoomPct / 100;
    if (!frameDimensions) return 1;
    const available = Math.max(240, stageWidth - 32);
    return Math.min(1, Number((available / frameDimensions.width).toFixed(3)));
  }, [zoomPct, frameDimensions, stageWidth]);

  const hasReactEntry = useMemo(
    () =>
      ["src/main.tsx", "src/main.jsx", "src/index.tsx", "src/App.tsx", "src/App.jsx", "App.tsx"].some(
        (p) => p in workspaceSourceMap,
      ),
    [workspaceSourceMap],
  );

  const renderedSrcDoc = useMemo(
    () =>
      hasReactEntry
        ? buildMultiFileReactPreviewHtml(workspaceSourceMap, selectMode)
        : buildLivePreviewHtml(previewHtml, selectMode),
    [hasReactEntry, workspaceSourceMap, previewHtml, selectMode],
  );

  const handlePopOut = () => {
    const defaultW = deviceId === "phone" ? 360 : deviceId === "tablet" ? 600 : 760;
    const x = typeof window !== "undefined" ? Math.max(24, window.innerWidth - defaultW - 48) : 520;
    const y = 56;
    setCutoutPos({ x, y });
    setStandaloneModalOpen(true);
  };

  const handleDragCutoutStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    e.preventDefault();
    dragOffsetRef.current = {
      dx: e.clientX - cutoutPos.x,
      dy: e.clientY - cutoutPos.y,
    };
    const onMove = (ev: PointerEvent) => {
      if (!dragOffsetRef.current) return;
      const nextX = Math.max(8, Math.min(window.innerWidth - 160, ev.clientX - dragOffsetRef.current.dx));
      const nextY = Math.max(8, Math.min(window.innerHeight - 100, ev.clientY - dragOffsetRef.current.dy));
      setCutoutPos({ x: nextX, y: nextY });
    };
    const onUp = () => {
      dragOffsetRef.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const handleOpenNativeWindow = async () => {
    const title = selectedProject?.name
      ? `${selectedProject.name} - ${deviceId === "phone" ? "Phone" : deviceId === "tablet" ? "Tablet" : "Web"} Preview`
      : "Cauldron Standalone Preview";
    const isUrl = previewSource === "localhost";
    const target = isUrl ? localhostUrl : renderedSrcDoc;
    const popW =
      deviceId === "phone" ? (rotated ? 860 : 420) : deviceId === "tablet" ? (rotated ? 1040 : 780) : 1280;
    const popH =
      deviceId === "phone" ? (rotated ? 430 : 860) : deviceId === "tablet" ? (rotated ? 780 : 1020) : 840;
    if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
      try {
        await api.openStandalonePreviewWindow(title, target, isUrl, popW, popH);
        return;
      } catch {
        // Ignore if native binary hasn't restarted yet
      }
    }
    const blob = new Blob([target], { type: "text/html" });
    const blobUrl = URL.createObjectURL(blob);
    window.open(isUrl ? localhostUrl : blobUrl, "_blank", `width=${popW},height=${popH}`);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
  };

  const extractImageFile = (file: File): Promise<StudioMediaAttachment | null> =>
    new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || "");
        const comma = dataUrl.indexOf(",");
        if (comma === -1) return resolve(null);
        const mime = file.type || "image/png";
        resolve({
          id: crypto.randomUUID(),
          name: file.name || "screenshot.png",
          kind: "image",
          previewUrl: dataUrl,
          images: [{ mime_type: mime, data_base64: dataUrl.slice(comma + 1) }],
        });
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });

  const extractVideoKeyframes = (file: File): Promise<StudioMediaAttachment | null> =>
    new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.src = url;
      video.onloadedmetadata = async () => {
        const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 2;
        const times = [0.05, 0.35, 0.65, 0.9].map((r) => Math.min(dur - 0.05, Math.max(0, dur * r)));
        const frames: { mime_type: string; data_base64: string }[] = [];
        let thumbUrl: string | undefined;
        const canvas = document.createElement("canvas");
        const w = Math.min(960, video.videoWidth || 640);
        const h = Math.round(((video.videoHeight || 360) / (video.videoWidth || 640)) * w);
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        for (const t of times) {
          await new Promise<void>((resSeek) => {
            video.onseeked = () => {
              if (ctx) {
                ctx.drawImage(video, 0, 0, w, h);
                const jpeg = canvas.toDataURL("image/jpeg", 0.78);
                if (!thumbUrl) thumbUrl = jpeg;
                frames.push({ mime_type: "image/jpeg", data_base64: jpeg.split(",")[1] || "" });
              }
              resSeek();
            };
            video.currentTime = t;
          });
        }
        URL.revokeObjectURL(url);
        resolve({
          id: crypto.randomUUID(),
          name: file.name,
          kind: "video",
          previewUrl: thumbUrl,
          images: frames,
          note: `Screen recording "${file.name}" (${frames.length} keyframes sampled across ${dur.toFixed(1)}s).`,
        });
      };
      video.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
    });

  const handleInspirationFiles = async (fileList: FileList | File[]) => {
    const items = Array.from(fileList);
    const processed: StudioMediaAttachment[] = [];
    for (const f of items) {
      if (f.type.startsWith("image/")) {
        const img = await extractImageFile(f);
        if (img) processed.push(img);
      } else if (f.type.startsWith("video/")) {
        const vid = await extractVideoKeyframes(f);
        if (vid) processed.push(vid);
      }
    }
    if (processed.length > 0) {
      setMediaAttachments((prev) => [...prev, ...processed].slice(0, 8));
    }
  };

  const handleAttachFigma = () => {
    const url = figmaUrlInput.trim();
    if (!url) return;
    try {
      if (figmaTokenInput.trim()) {
        localStorage.setItem("cauldron.figma_token", figmaTokenInput.trim());
      }
    } catch {
      // Ignore storage error
    }
    setMediaAttachments((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        name: "Figma Design",
        kind: "figma",
        images: [],
        note: `Figma URL: ${url}${figmaTokenInput.trim() ? ` (use fetch_figma_design with figma_token="${figmaTokenInput.trim()}")` : " (call fetch_figma_design to inspect key/node)"}`,
      },
    ]);
    setFigmaUrlInput("");
    setShowFigmaModal(false);
    addToast({ type: "success", title: "Figma design attached to prompt" });
  };

  // Multi-file explorer & editor helpers (matching Code Studio)
  const treePaths = useMemo(() => {
    const q = fileFilter.trim().toLowerCase();
    return files
      .filter((f) => f.exists)
      .filter((f) => !q || f.relative_path.toLowerCase().includes(q))
      .map((f) => (f.is_dir ? `${f.relative_path}/` : f.relative_path));
  }, [files, fileFilter]);

  const explorerTree = useMemo(() => buildFileTree(treePaths), [treePaths]);

  const isDirty = Boolean(activeFilePath) && editorContent !== savedContent;

  const openFile = useCallback(
    async (relPath: string, folderOverride?: string) => {
      const folder = folderOverride ?? selectedProject?.folder_path;
      if (!folder) return;
      setLoadingFile(true);
      try {
        const content = await api.readProjectFile(folder, relPath);
        setActiveFilePath(relPath);
        setEditorContent(content);
        setSavedContent(content);
        setOpenTabs((prev) => (prev.includes(relPath) ? prev : [...prev, relPath]));
      } catch (err) {
        addToast({ type: "error", title: `Failed reading ${relPath}`, description: String(err) });
      } finally {
        setLoadingFile(false);
      }
    },
    [selectedProject?.folder_path, addToast],
  );

  const closeTab = (relPath: string) => {
    setOpenTabs((prev) => {
      const next = prev.filter((t) => t !== relPath);
      if (activeFilePath === relPath) {
        const fallback = next[next.length - 1] ?? "";
        if (fallback) {
          void openFile(fallback);
        } else {
          setActiveFilePath("");
          setEditorContent("");
          setSavedContent("");
        }
      }
      return next;
    });
  };

  const handleSaveActiveFile = async () => {
    if (!selectedProject?.folder_path || !activeFilePath) return;
    setSavingFile(true);
    try {
      await api.writeProjectFilesBatch(
        selectedProject.folder_path,
        [{ relative_path: activeFilePath, content: editorContent }],
        true,
      );
      setSavedContent(editorContent);
      if (activeFilePath.toLowerCase().endsWith(".html")) {
        setPreviewHtml(editorContent);
        setIframeKey((k) => k + 1);
      }
      await loadWorkspacePreview();
      addToast({ type: "success", title: `Saved ${activeFilePath}` });
    } catch (err) {
      addToast({ type: "error", title: "Failed saving file", description: String(err) });
    } finally {
      setSavingFile(false);
    }
  };

  const toggleFolder = (folderPath: string, depth: number) => {
    setExpandedFolders((prev) => {
      const current = prev[folderPath] ?? depth === 0;
      return { ...prev, [folderPath]: !current };
    });
  };

  const startCreateEntry = (kind: "file" | "folder", baseDir = "") => {
    if (baseDir) {
      setExpandedFolders((prev) => ({ ...prev, [baseDir]: true }));
    }
    setCreatingEntry({ kind, baseDir });
    setCreatingName("");
  };

  const handleSubmitCreateEntry = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!selectedProject?.folder_path || !creatingEntry) return;
    const raw = creatingName.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
    if (!raw) {
      setCreatingEntry(null);
      return;
    }
    const rel = creatingEntry.baseDir ? `${creatingEntry.baseDir}/${raw}` : raw;
    try {
      if (creatingEntry.kind === "folder") {
        await api.createProjectFolder(selectedProject.folder_path, rel);
        setExpandedFolders((prev) => ({ ...prev, [rel]: true }));
      } else {
        await api.writeProjectFilesBatch(selectedProject.folder_path, [{ relative_path: rel, content: "" }], false);
      }
      setCreatingEntry(null);
      setCreatingName("");
      await loadWorkspacePreview();
      if (creatingEntry.kind === "file") {
        void openFile(rel);
      }
    } catch (err) {
      addToast({ type: "error", title: `Failed to create ${creatingEntry.kind}`, description: String(err) });
    }
  };

  const handleCommitRename = async (oldPath: string) => {
    if (!selectedProject?.folder_path) return;
    const nextName = renamingValue.trim().replace(/\\/g, "/");
    setRenamingPath(null);
    if (!nextName || nextName === oldPath.split("/").pop()) return;
    const parent = oldPath.includes("/") ? oldPath.slice(0, oldPath.lastIndexOf("/")) : "";
    const newRel = nextName.includes("/") ? nextName : parent ? `${parent}/${nextName}` : nextName;
    try {
      await api.renameProjectPath(selectedProject.folder_path, oldPath, newRel);
      setOpenTabs((prev) => prev.map((t) => (t === oldPath ? newRel : t)));
      if (activeFilePath === oldPath) {
        setActiveFilePath(newRel);
      }
      await loadWorkspacePreview();
    } catch (err) {
      addToast({ type: "error", title: "Rename failed", description: String(err) });
    }
  };

  const handleDeleteEntry = (relPath: string, isDir: boolean) => {
    if (!selectedProject?.folder_path) return;
    openConfirm({
      title: `Delete ${isDir ? "Folder" : "File"}?`,
      description: `Permanently delete "${relPath}" from ${selectedProject.folder_path}?`,
      confirmLabel: "Delete",
      onConfirm: async () => {
        try {
          await api.deleteProjectPath(selectedProject.folder_path!, relPath);
          setOpenTabs((prev) => prev.filter((t) => t !== relPath && !(isDir && t.startsWith(`${relPath}/`))));
          if (activeFilePath === relPath || (isDir && activeFilePath.startsWith(`${relPath}/`))) {
            setActiveFilePath("");
            setEditorContent("");
            setSavedContent("");
          }
          await loadWorkspacePreview();
        } catch (err) {
          addToast({ type: "error", title: "Delete failed", description: String(err) });
        }
      },
    });
  };

  const attachContextFile = (relPath: string) => {
    if (!relPath) return;
    setContextFiles((prev) => (prev.includes(relPath) ? prev : [...prev, relPath]));
  };

  const mentionCandidates = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return files
      .filter((f) => !f.is_dir && f.exists)
      .filter((f) => !q || f.relative_path.toLowerCase().includes(q))
      .slice(0, 8);
  }, [files, mentionQuery]);

  const handlePromptChange = (val: string) => {
    setPrompt(val);
    const match = val.match(/(?:^|\s)@([a-zA-Z0-9_./-]*)$/);
    setMentionQuery(match ? match[1] : null);
  };

  const insertMentionFile = (relPath: string) => {
    setPrompt((prev) => prev.replace(/@[a-zA-Z0-9_./-]*$/, `@${relPath} `));
    attachContextFile(relPath);
    setMentionQuery(null);
  };

  const handleStartDevServer = async () => {
    if (!selectedProject?.folder_path) return;
    setStartingServer(true);
    try {
      const hasPkg = files.some((f) => !f.is_dir && f.relative_path === "package.json");
      const cmd = hasPkg ? "npm run dev" : "python -m http.server 5173";
      setLocalhostUrl("http://localhost:5173");
      setPreviewSource("localhost");
      addToast({
        type: "info",
        title: "Starting dev server",
        description: `Running "${cmd}" in ${selectedProject.name}. Switch to Live Sandbox anytime if no server is bound.`,
      });
      await api.runUserTerminalCommand("powershell", selectedProject.folder_path, cmd);
    } catch (err) {
      addToast({ type: "warning", title: "Dev server notice", description: String(err) });
    } finally {
      setStartingServer(false);
    }
  };

  const handleStop = () => {
    generationIdRef.current += 1;
    setGenerating(false);
    addToast({ type: "info", title: "Generation cancelled" });
  };

  const handleApplyFiles = async (targetFiles: CodeStudioPlanResponse["files"]) => {
    if (!selectedProject?.folder_path || targetFiles.length === 0) return;
    setApplying(true);
    try {
      await api.writeProjectFilesBatch(
        selectedProject.folder_path,
        targetFiles.map((f) => ({ relative_path: f.relative_path, content: f.content })),
        true,
      );
      await loadWorkspacePreview();
      addToast({
        type: "success",
        title: `Applied ${targetFiles.length} file(s)`,
        description: `Saved into ${selectedProject.folder_path}`,
      });
    } catch (err) {
      addToast({ type: "error", title: "Failed to save files", description: String(err) });
    } finally {
      setApplying(false);
    }
  };

  const handleGenerate = async (overridePrompt?: string) => {
    const trimmed = (overridePrompt ?? prompt).trim();
    if (!trimmed || generating) return;
    if (!activeModel) {
      addToast({
        type: "warning",
        title: "No configured AI model",
        description: "Add an API key in Settings -> AI Provider first.",
      });
      return;
    }

    setTurns((prev) => [...prev, { id: crypto.randomUUID(), role: "user", text: trimmed }]);
    if (!overridePrompt) {
      setPrompt("");
      autoFixAttemptsRef.current = 0;
      lastAutoFixedErrRef.current = null;
    }

    const reqId = ++generationIdRef.current;
    setGenerating(true);
    setAgentTraces([]);
    setPreviewError(null);

    try {
      const folder = selectedProject?.folder_path ?? "";
      const activeMedia = [...mediaAttachments];
      const visionImages = activeMedia.flatMap((m) => m.images).slice(0, 6);
      const mediaNotes = activeMedia.map((m) => m.note).filter(Boolean).join("\n");
      if (!overridePrompt) setMediaAttachments([]);

      const contextCandidates = Array.from(
        new Set([
          ...contextFiles,
          ...(activeFilePath ? [activeFilePath] : []),
        ]),
      );

      const fileContextText = folder
        ? (
            await Promise.all(
              contextCandidates.slice(0, 6).map(async (rel) => {
                try {
                  const txt = await api.readProjectFile(folder, rel);
                  return `--- ${rel} ---\n${txt.slice(0, 2000)}`;
                } catch {
                  return "";
                }
              }),
            )
          )
            .filter(Boolean)
            .join("\n\n")
        : "";
      const contextSnippets = [fileContextText, mediaNotes].filter(Boolean).join("\n\n");

      if (reqId !== generationIdRef.current) return;

      const wizardMemory = useAppStore
        .getState()
        .wizardSession.turns.slice(-6)
        .map((t) => `[Blue Wizard] ${t.role === "user" ? "User" : "Assistant"}: ${t.text.slice(0, 350)}`);
      const studioMemory = turns
        .slice(-6)
        .map((t) => `[Frontend] ${t.role === "user" ? "User" : "Assistant"}: ${t.text.slice(0, 400)}`);
      const recentHistory = [...wizardMemory, ...studioMemory].join("\n");

      const agentRes = await runFrontendStudioAgentTurn({
        provider: activeModel.provider,
        model: activeModel.model,
        baseUrl: activeModel.baseUrl,
        fallbackModels: availableModels.filter((m) => m.id !== activeModel.id),
        userPrompt: trimmed,
        mode: agentMode,
        targetFramework,
        maxSteps: 24,
        projectName: selectedProject?.name,
        folderPath: folder,
        previewHtml,
        selectedElement,
        contextSnippets,
        recentHistory,
        images: visionImages.length > 0 ? visionImages : undefined,
        shouldAbort: () => reqId !== generationIdRef.current,
        onTrace: (tr) => {
          if (reqId === generationIdRef.current) {
            setAgentTraces((prev) => [...prev, tr]);
          }
        },
        onModelFallback: (nextModel) => {
          if (nextModel.id && nextModel.id !== "primary") {
            setSelectedModelId(nextModel.id);
          }
          addToast({
            type: "warning",
            title: "Switched fallback model",
            description: `Continuing with ${nextModel.label}`,
          });
        },
        onPreviewHtml: (html) => {
          setPreviewHtml(html);
          setPreviewSource("sandbox");
          setIframeKey((k) => k + 1);
        },
        onWorkspaceUpdated: loadWorkspacePreview,
      });

      if (reqId !== generationIdRef.current) return;

      const parsed = agentRes.plan;
      setLatestPlan(parsed);

      if (parsed.files.length > 0) {
        setWorkspaceSourceMap((prev) => {
          const next = { ...prev };
          for (const f of parsed.files) {
            if (/\.(tsx|ts|jsx|js|css|html)$/i.test(f.relative_path)) {
              next[f.relative_path.replace(/\\/g, "/").replace(/^\/+/, "")] = f.content;
            }
          }
          return next;
        });
      }

      if (folder && autoApplyFiles && parsed.files.length > 0) {
        await api.writeProjectFilesBatch(
          folder,
          parsed.files.map((f) => ({ relative_path: f.relative_path, content: f.content })),
          true,
        );
        await loadWorkspacePreview();
        const firstFile = parsed.files[0];
        if (firstFile) {
          setOpenTabs((prev) => {
            const merged = [...prev];
            for (const f of parsed.files) {
              if (!merged.includes(f.relative_path)) merged.push(f.relative_path);
            }
            return merged;
          });
          setActiveFilePath(firstFile.relative_path);
          setEditorContent(firstFile.content);
          setSavedContent(firstFile.content);
        }
      }

      const htmlFile = parsed.files.find((f) => f.relative_path.toLowerCase().endsWith(".html"));
      const hasReactCode = parsed.files.some((f) => /\.(tsx|jsx)$/i.test(f.relative_path));
      if (htmlFile) {
        setPreviewHtml(htmlFile.content);
      }
      if (htmlFile || hasReactCode) {
        setPreviewSource("sandbox");
        setViewMode("preview");
        setIframeKey((k) => k + 1);
      } else if (parsed.files.length > 0 && folder) {
        setViewMode("code");
      }

      setTurns((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: parsed.plan_summary,
          modelLabel: activeModel.label,
          plan: parsed,
        },
      ]);
      setSelectedElement(null);
    } catch (err) {
      if (reqId !== generationIdRef.current) return;
      const errStr = String(err);
      const isModelIssue = isModelUnavailableError(errStr);
      const fallback = pickFallbackModel(availableModels, activeModel, configuredProviders);
      if (isModelIssue) {
        setPendingModelFallback({
          requestedModel: activeModel,
          fallbackModel: fallback,
          userPrompt: trimmed,
          step: fallback ? "ask" : "setup",
        });
      }
      setTurns((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: isModelIssue
            ? `${activeModel.label} is unavailable right now (${errStr.slice(0, 120)}). Choose below whether you need this model or want to answer with ${fallback?.label ?? "an available model"}.`
            : `Error: ${errStr}`,
          modelLabel: activeModel.label,
          isError: true,
          retryPrompt: trimmed,
        },
      ]);
      addToast({ type: "error", title: "Frontend generation failed", description: errStr.slice(0, 140) });
    } finally {
      if (reqId === generationIdRef.current) {
        setGenerating(false);
      }
    }
  };

  // Automatically loop up to 4 times when Live Sandbox reports a compile/module/runtime error after generation
  useEffect(() => {
    if (
      !previewError ||
      generating ||
      turns.length === 0 ||
      !selectedProject?.folder_path ||
      !activeModel ||
      autoFixAttemptsRef.current >= 4 ||
      previewError === lastAutoFixedErrRef.current
    ) {
      return;
    }
    autoFixAttemptsRef.current += 1;
    lastAutoFixedErrRef.current = previewError;
    const errText = previewError;
    const timer = setTimeout(() => {
      void handleGenerate(
        `Auto-heal preview error (attempt ${autoFixAttemptsRef.current}/4): Fix this live preview compile/module/runtime error in the workspace files (and guard any optional .toLocaleString(), .toFixed(), .map(), or nested property accesses with ?? fallbacks) and re-verify:\n${errText.slice(0, 1400)}`,
      );
    }, 350);
    return () => clearTimeout(timer);
  }, [previewError, generating, turns.length, selectedProject?.folder_path, activeModel]);

  const activeTermCwd = termCwd || selectedProject?.folder_path || "";

  useEffect(() => {
    setTermCwd(selectedProject?.folder_path || "");
    setTermEntries([]);
  }, [selectedProject?.id, selectedProject?.folder_path]);

  useEffect(() => {
    termEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [termEntries, showBottomTerminal]);

  const handleRunBottomTerminal = async (overrideCmd?: string) => {
    const cmdToRun = (overrideCmd ?? termInput).trim();
    if (!activeTermCwd || !cmdToRun) return;
    if (!overrideCmd) setTermInput("");
    setShowBottomTerminal(true);
    setBottomTab("terminal");
    setTermHistory((prev) => [cmdToRun, ...prev.filter((x) => x !== cmdToRun)].slice(0, 50));
    setTermHistIdx(-1);

    if (cmdToRun === "clear" || cmdToRun === "cls") {
      setTermEntries([]);
      setTimeout(() => termInputRef.current?.focus(), 20);
      return;
    }

    if (/^cd\s+/i.test(cmdToRun)) {
      const target = cmdToRun.replace(/^cd\s+/i, "").trim().replace(/^["']|["']$/g, "");
      const sep = activeTermCwd.includes("\\") ? "\\" : "/";
      let nextCwd = activeTermCwd;
      if (target === "..") {
        const parts = activeTermCwd.split(/[/\\]+/).filter(Boolean);
        if (parts.length > 1) {
          parts.pop();
          nextCwd = (activeTermCwd.startsWith("/") ? "/" : "") + parts.join(sep);
        }
      } else if (/^[a-zA-Z]:[/\\]/.test(target) || target.startsWith("/")) {
        nextCwd = target;
      } else {
        nextCwd = `${activeTermCwd.replace(/[/\\]+$/, "")}${sep}${target}`;
      }
      setTermCwd(nextCwd);
      setTermEntries((prev) => [...prev, { id: crypto.randomUUID(), cwd: activeTermCwd, cmd: cmdToRun, ok: true, text: "" }]);
      setTimeout(() => termInputRef.current?.focus(), 20);
      return;
    }

    setRunningTermCmd(true);
    try {
      const res = await api.runUserTerminalCommand(termShell, activeTermCwd, cmdToRun);
      const output = (res.stdout || res.stderr || "").trimEnd();
      setTermEntries((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          cwd: activeTermCwd,
          cmd: cmdToRun,
          ok: res.success,
          text: output || (res.success ? "" : `Exited with code ${res.exit_code}`),
          durationMs: res.duration_ms,
        },
      ]);
      if (res.success) {
        void loadWorkspacePreview();
      }
    } catch (err) {
      setTermEntries((prev) => [
        ...prev,
        { id: crypto.randomUUID(), cwd: activeTermCwd, cmd: cmdToRun, ok: false, text: String(err) },
      ]);
    } finally {
      setRunningTermCmd(false);
      setTimeout(() => termInputRef.current?.focus(), 20);
    }
  };

  return (
    <div className="p-2.5 sm:p-3 w-full h-[calc(100vh-3rem)] flex flex-col gap-2 overflow-hidden">
      {/* Top Base44 / Layers-style Studio Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-[6px] glass-panel border border-[var(--border)] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Layers className="w-4 h-4 text-[var(--primary)] shrink-0" />
          <span className="text-xs font-semibold shrink-0">Frontend Studio</span>
          <Select
            className="h-7 text-[11px] w-40"
            value={selectedProjectId}
            onChange={(e) => setGlobalProjectId(e.target.value)}
          >
            {projects.length === 0 && <option value="">Standalone Sandbox</option>}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>

          <Select
            className="h-7 text-[11px] w-36"
            value={targetFramework}
            onChange={(e) => setTargetFramework(e.target.value as FrontendTargetFramework)}
            title="Target Frontend Framework"
          >
            <option value="react_ts">React / TypeScript</option>
            <option value="nextjs">Next.js (App Router)</option>
            <option value="react_native">React Native (Expo)</option>
            <option value="flutter">Flutter (Dart)</option>
          </Select>

          <div className="hidden md:flex items-center gap-1 bg-[var(--bg)] p-0.5 rounded border border-[var(--border)]">
            {(
              [
                { id: "preview", label: "Preview" },
                { id: "code", label: `Code & Diffs (${latestPlan?.files.length ?? 0})` },
                { id: "connectors", label: "Connectors" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`px-2 py-0.5 rounded text-[11px] cursor-pointer transition-colors ${
                  viewMode === tab.id
                    ? "bg-[var(--surface)] text-[var(--text)] font-medium shadow-xs"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSelectMode((v) => !v)}
            disabled={previewSource !== "sandbox" || viewMode !== "preview"}
            className={`px-2 py-1 rounded text-[11px] border flex items-center gap-1 cursor-pointer disabled:opacity-40 ${
              selectMode
                ? "bg-[#2DD4BF]/15 border-[#2DD4BF] text-[#2DD4BF] font-medium"
                : "bg-[var(--bg)] border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
            title="Click an element inside the preview to target it in the AI Agent"
          >
            <MousePointerClick className="w-3.5 h-3.5" />
            Select
          </button>
        </div>

        {/* Device Aspect Ratio & Pop-Out Controls */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <div className="flex items-center gap-0.5 bg-[var(--bg)] p-0.5 rounded border border-[var(--border)]">
            {(
              [
                { id: "desktop", icon: <Monitor className="w-3.5 h-3.5" />, title: "Desktop (1440x900)" },
                { id: "laptop", icon: <Laptop className="w-3.5 h-3.5" />, title: "Laptop (1280x800)" },
                { id: "tablet", icon: <Tablet className="w-3.5 h-3.5" />, title: "Tablet (768x1024)" },
                { id: "phone", icon: <Smartphone className="w-3.5 h-3.5" />, title: "Phone (390x844)" },
              ] as const
            ).map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setDeviceId(d.id)}
                title={d.title}
                className={`p-1 rounded cursor-pointer ${
                  deviceId === d.id
                    ? "bg-[var(--accent)] text-[var(--primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                {d.icon}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setDeviceId("responsive")}
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono cursor-pointer ${
                deviceId === "responsive"
                  ? "bg-[var(--accent)] text-[var(--primary)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
              title="Fluid 100% width"
            >
              100%
            </button>
          </div>

          {frameDimensions && (
            <button
              type="button"
              onClick={() => setRotated((r) => !r)}
              className="px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)] text-[10px] font-mono text-[var(--text-muted)] hover:text-[var(--text)] flex items-center gap-1 cursor-pointer"
              title="Rotate device orientation"
            >
              <RotateCw className="w-3 h-3" />
              {frameDimensions.width}x{frameDimensions.height}
            </button>
          )}

          <Select
            className="h-7 text-[10px] w-20 font-mono"
            value={String(zoomPct)}
            onChange={(e) => {
              const v = e.target.value;
              setZoomPct(v === "fit" ? "fit" : (Number(v) as 50 | 75 | 100));
            }}
          >
            <option value="fit">Fit</option>
            <option value="100">100%</option>
            <option value="75">75%</option>
            <option value="50">50%</option>
          </Select>

          <Button size="sm" variant="outline" onClick={handlePopOut} title="Pop out preview into standalone window">
            <ExternalLink className="w-3.5 h-3.5" />
            Pop Out
          </Button>
          {selectedProject?.folder_path && (
            <Button
              size="sm"
              variant="secondary"
              onClick={handleStartDevServer}
              disabled={startingServer}
              title="Run project dev server and preview localhost"
            >
              {startingServer ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              Dev Server
            </Button>
          )}
        </div>
      </div>

      {/* Main Split: Left Clever Design Agent + Right Live Browser Renderer */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-2 overflow-hidden">
        {/* LEFT: Blue Wizard Design & Code Agent */}
        <div className="w-full lg:w-[360px] shrink-0 rounded-xl glass-panel flex flex-col min-h-[240px] lg:min-h-0 overflow-hidden">
          <div className="px-3 py-2 border-b border-[var(--border)] flex items-center justify-between bg-[var(--surface)] shrink-0">
            <div className="flex items-center gap-1.5">
              <img src="/blue-wizard-logo.png" alt="Blue Wizard" className="w-4 h-4 object-contain" />
              <span className="text-[11px] font-semibold">Blue Wizard · Frontend Studio</span>
            </div>
            <div className="flex items-center gap-1.5">
              {!activeModel && (
                <button
                  type="button"
                  onClick={() => navigate("settings")}
                  className="text-[10px] text-amber-400 underline cursor-pointer"
                >
                  Add Key
                </button>
              )}
              {turns.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTurns([])}
                  className="p-1 text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                  title="Clear conversation"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {turns.length === 0 && (
              <div className="py-6 px-2 text-center space-y-1.5">
                <img src="/blue-wizard-logo.png" alt="Blue Wizard" className="w-7 h-7 mx-auto object-contain opacity-85" />
                <div className="text-xs font-medium text-[var(--text)]">Blue Wizard · Frontend</div>
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                  Shared project memory with Blue Wizard. Ask to build, edit, or connect UI components, paste screenshots, or attach Figma.
                </p>
              </div>
            )}

            {turns.map((turn, turnIdx) =>
              turn.role === "user" ? (
                <div key={turn.id} className="group flex flex-col items-end gap-1">
                  <div className="max-w-[88%] rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] px-3.5 py-2 text-xs text-[var(--text)] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                    {turn.text}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(turn.text);
                      addToast({ type: "success", title: "Copied message" });
                    }}
                    className="opacity-0 group-hover:opacity-100 transition-opacity text-[10px] text-[var(--text-muted)] hover:text-[var(--text)] p-0.5 cursor-pointer"
                    title="Copy prompt"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <div key={turn.id} className="group space-y-2 border-b border-[var(--border)]/60 pb-3 min-w-0">
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                    <span className="font-semibold text-[var(--text)] flex items-center gap-1.5">
                      <img src="/blue-wizard-logo.png" alt="BW" className="w-3.5 h-3.5 object-contain" />
                      Blue Wizard
                      {turn.modelLabel ? (
                        <span className="font-normal text-[10px] text-[var(--text-muted)]">· {turn.modelLabel}</span>
                      ) : null}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {turn.plan && turn.plan.files.length > 0 && (
                        <Badge variant="success">{turn.plan.files.length} files</Badge>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(turn.text);
                          addToast({ type: "success", title: "Copied response" });
                        }}
                        className="opacity-0 group-hover:opacity-100 transition-opacity text-[10px] text-[var(--text-muted)] hover:text-[var(--text)] p-0.5 cursor-pointer"
                        title="Copy response"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <WizardRichMessage text={turn.text} workspaceFolder={selectedProject?.folder_path} />
                  {turn.plan && turn.plan.steps.length > 0 && (
                    <ul className="list-disc pl-4 space-y-0.5 text-[10px] text-[var(--text-muted)]">
                      {turn.plan.steps.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  )}
                  {turn.plan && turn.plan.files.length > 0 && selectedProject?.folder_path && (
                    <div className="pt-1.5 flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={applying}
                        onClick={() => handleApplyFiles(turn.plan!.files)}
                      >
                        {applying ? <Loader2 className="w-3 h-3 animate-spin" /> : <FolderPlus className="w-3 h-3" />}
                        Save to Project
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setLatestPlan(turn.plan!);
                          setViewMode("code");
                        }}
                      >
                        <Code2 className="w-3 h-3" />
                        View Code
                      </Button>
                    </div>
                  )}
                  {(turn.isError || turn.text.startsWith("Error:")) && (
                    <div className="pt-1 flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={generating}
                        onClick={() => {
                          const fallbackPrompt =
                            turn.retryPrompt ??
                            turns
                              .slice(0, turnIdx)
                              .reverse()
                              .find((t) => t.role === "user")?.text;
                          if (fallbackPrompt) {
                            void handleGenerate(fallbackPrompt);
                          }
                        }}
                      >
                        <RefreshCw className="w-3 h-3" />
                        Retry
                      </Button>
                    </div>
                  )}
                </div>
              ),
            )}

            {pendingModelFallback && (
              <ModelFallbackPrompt
                state={pendingModelFallback}
                onYesNeedModel={() =>
                  setPendingModelFallback((prev) => (prev ? { ...prev, step: "setup" } : null))
                }
                onNoUseFallback={() => {
                  const fb = pendingModelFallback.fallbackModel;
                  const retryText = pendingModelFallback.userPrompt;
                  setPendingModelFallback(null);
                  if (fb) {
                    setSelectedModelId(fb.id);
                    setTimeout(() => void handleGenerate(retryText), 50);
                  }
                }}
                onOpenSettings={() => navigate("settings")}
                onDismiss={() => setPendingModelFallback(null)}
              />
            )}

            {agentTraces.length > 0 && (
              <div className="rounded-lg bg-[var(--bg)] border border-[var(--border)] p-2 space-y-1">
                <button
                  type="button"
                  onClick={() => setShowTraces((v) => !v)}
                  className="w-full flex items-center justify-between text-[10px] font-semibold text-[var(--text-muted)] cursor-pointer"
                >
                  <span>Agent Activity ({agentTraces.length} steps)</span>
                  <span>{showTraces ? "Hide" : "Show"}</span>
                </button>
                {showTraces && (
                  <div className="max-h-36 overflow-y-auto space-y-1 pt-1 border-t border-[var(--border)]/60">
                    {agentTraces.map((tr) => (
                      <div key={tr.id} className="text-[10px] font-mono leading-snug flex items-start gap-1.5">
                        <span
                          className={
                            tr.kind === "error"
                              ? "text-rose-400"
                              : tr.kind === "tool_result"
                                ? "text-emerald-400"
                                : "text-sky-400"
                          }
                        >
                          {tr.kind === "tool_call" ? ">" : tr.kind === "tool_result" ? "✓" : "!"}
                        </span>
                        <span className="text-[var(--text)] truncate" title={tr.detail || tr.message}>
                          {tr.message}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {generating && (
              <div className="p-2.5 rounded-lg bg-[var(--bg)] border border-[var(--primary)]/30 flex items-center gap-2 text-[11px]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--primary)] shrink-0" />
                <span className="text-[var(--text-muted)]">Running workspace, sandbox &amp; UI tool loop...</span>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Composer */}
          <div
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes("text/cauldron-file")) {
                e.preventDefault();
                setDragOverComposer(true);
              }
            }}
            onDragLeave={() => setDragOverComposer(false)}
            onDrop={(e) => {
              const dropped = e.dataTransfer.getData("text/cauldron-file");
              setDragOverComposer(false);
              if (dropped) {
                e.preventDefault();
                attachContextFile(dropped);
              }
            }}
            className={`relative p-2.5 border-t border-[var(--border)] bg-[var(--bg)] space-y-2 shrink-0 transition-colors ${
              dragOverComposer ? "ring-2 ring-[var(--primary)] bg-[var(--primary)]/5" : ""
            }`}
          >
            {mentionCandidates.length > 0 && (
              <div className="absolute left-2.5 right-2.5 bottom-full mb-1 z-30 rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-xl max-h-40 overflow-y-auto p-1">
                <div className="px-2 py-0.5 text-[10px] text-[var(--text-muted)] flex items-center gap-1">
                  <AtSign className="w-3 h-3" /> Mention workspace file
                </div>
                {mentionCandidates.map((cand) => (
                  <button
                    key={cand.relative_path}
                    type="button"
                    onClick={() => insertMentionFile(cand.relative_path)}
                    className="w-full text-left px-2 py-1 rounded text-[11px] font-mono hover:bg-[var(--accent)] text-[var(--text)] truncate cursor-pointer"
                  >
                    {cand.relative_path}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1 text-[10px]">
              <span className="px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]">
                {files.length} workspace files
              </span>
              {selectedProject?.folder_path && (
                <label className="px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoApplyFiles}
                    onChange={(e) => setAutoApplyFiles(e.target.checked)}
                    className="accent-[var(--primary)]"
                  />
                  Auto-apply multi-file
                </label>
              )}
              {selectedElement && (
                <span className="px-1.5 py-0.5 rounded bg-[#2DD4BF]/15 border border-[#2DD4BF]/40 text-[#2DD4BF] flex items-center gap-1">
                  Target: &lt;{selectedElement.tag}&gt;
                  <button
                    type="button"
                    onClick={() => setSelectedElement(null)}
                    className="ml-0.5 hover:text-[var(--text)] cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              )}
              {mediaAttachments.map((att) => (
                <span
                  key={att.id}
                  className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/35 text-sky-300 flex items-center gap-1"
                >
                  {att.previewUrl ? (
                    <img src={att.previewUrl} alt={att.name} className="w-3.5 h-3.5 rounded object-cover" />
                  ) : att.kind === "figma" ? (
                    <Figma className="w-3 h-3" />
                  ) : (
                    <Film className="w-3 h-3" />
                  )}
                  <span className="max-w-[90px] truncate">{att.name}</span>
                  <button
                    type="button"
                    onClick={() => setMediaAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                    className="ml-0.5 hover:text-[var(--text)] cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
              {contextFiles.map((cf) => (
                <span
                  key={cf}
                  className="px-1.5 py-0.5 rounded bg-purple-500/15 border border-purple-500/35 text-purple-300 font-mono flex items-center gap-1"
                >
                  @{cf.split("/").pop()}
                  <button
                    type="button"
                    onClick={() => setContextFiles((prev) => prev.filter((x) => x !== cf))}
                    className="ml-0.5 hover:text-[var(--text)] cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <input
              ref={mediaInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void handleInspirationFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <input
              ref={videoInputRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void handleInspirationFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => handlePromptChange(e.target.value)}
              onPaste={(e) => {
                const items = Array.from(e.clipboardData?.files ?? []);
                if (items.length > 0) {
                  void handleInspirationFiles(items);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleGenerate();
                }
              }}
              placeholder="Describe the UI, paste screenshots, type @file, or drop a file... (Enter to build)"
              className="w-full p-2 rounded bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text)] focus:outline-none focus:border-[var(--primary)] resize-none"
            />
            <div className="flex items-center justify-between gap-1.5">
              <div className="relative flex items-center gap-1.5 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setShowPlusMenu((v) => !v)}
                  className="h-7 w-7 shrink-0 rounded border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                  title="Attach screenshots, screen recordings, or Figma"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                {showPlusMenu && (
                  <div className="absolute left-0 bottom-full mb-1.5 z-40 w-56 rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl p-1.5 space-y-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setShowPlusMenu(false);
                        mediaInputRef.current?.click();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--accent)] text-[var(--text)] cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-sky-400" />
                      <span>Upload Screenshots (Multi)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPlusMenu(false);
                        videoInputRef.current?.click();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--accent)] text-[var(--text)] cursor-pointer"
                    >
                      <Film className="w-3.5 h-3.5 text-purple-400" />
                      <span>Screen Recording (Video)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPlusMenu(false);
                        setShowFigmaModal(true);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--accent)] text-[var(--text)] cursor-pointer"
                    >
                      <Figma className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Connect Figma File / Frame</span>
                    </button>
                  </div>
                )}
                <Select
                  className="h-7 text-[11px] flex-1"
                  value={activeModel?.id ?? ""}
                  onChange={(e) => setSelectedModelId(e.target.value)}
                >
                  {availableModels.length === 0 && <option value="">No AI keys configured</option>}
                  {availableModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} ({m.tag})
                    </option>
                  ))}
                </Select>
                <Select
                  className="h-7 text-[11px] w-24"
                  value={agentMode}
                  onChange={(e) => setAgentMode(e.target.value as "planning" | "fast")}
                >
                  <option value="planning">Planning</option>
                  <option value="fast">Fast</option>
                </Select>
              </div>
              {generating ? (
                <Button size="sm" variant="danger" onClick={handleStop} title="Stop">
                  <Square className="w-3 h-3 fill-current" />
                </Button>
              ) : (
                <Button size="sm" onClick={() => handleGenerate()} disabled={!prompt.trim()} title="Build">
                  <Send className="w-3.5 h-3.5" />
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT: Live Browser Renderer / Code & Diffs / Connectors */}
        <div className="flex-1 min-w-0 rounded-[6px] glass-panel border border-[var(--border)] flex flex-col overflow-hidden">
          {/* Browser Address & Source Bar */}
          <div className="px-3 py-1.5 border-b border-[var(--border)] bg-[var(--surface)] flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <Globe className="w-3.5 h-3.5 text-[#2DD4BF] shrink-0" />
              <Select
                className="h-6 text-[10px] w-32"
                value={previewSource}
                onChange={(e) => setPreviewSource(e.target.value as "sandbox" | "localhost")}
              >
                <option value="sandbox">Live Sandbox</option>
                <option value="localhost">Localhost URL</option>
              </Select>
              {previewSource === "localhost" ? (
                <Input
                  className="h-6 text-[11px] font-mono flex-1 min-w-[160px]"
                  value={localhostUrl}
                  onChange={(e) => setLocalhostUrl(e.target.value)}
                  placeholder="http://localhost:5173"
                />
              ) : (
                <div className="px-2 py-0.5 rounded bg-[var(--bg)] border border-[var(--border)] text-[11px] font-mono text-[var(--text-muted)] truncate flex-1">
                  cauldron://preview/{selectedProject?.name ? selectedProject.name.toLowerCase().replace(/\s+/g, "-") : "studio"}
                </div>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {previewError && (
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => {
                    const errText = previewError;
                    setPreviewError(null);
                    void handleGenerate(
                      `Fix this live preview compile/runtime error in the workspace files and re-verify:\n${errText.slice(0, 1200)}`,
                    );
                  }}
                  className="px-2 py-0.5 rounded border border-rose-500/40 bg-rose-500/15 text-[10px] font-medium text-rose-500 dark:text-rose-300 hover:bg-rose-500/25 cursor-pointer disabled:opacity-50"
                  title="Send preview error to Blue Wizard to debug and fix automatically"
                >
                  Auto-Fix Preview Error
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setPreviewError(null);
                  setIframeKey((k) => k + 1);
                }}
                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                title="Reload Preview"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewHtml(DEFAULT_PREVIEW_HTML);
                  setPreviewSource("sandbox");
                  setIframeKey((k) => k + 1);
                }}
                className="px-2 py-0.5 rounded border border-[var(--border)] text-[10px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                Reset Starter
              </button>
            </div>
          </div>

          {viewMode === "preview" && (
            <div
              ref={previewStageRef}
              className="flex-1 min-h-0 overflow-auto bg-[var(--bg)] p-3 flex items-start justify-center"
            >
              <div
                style={
                  frameDimensions
                    ? {
                        width: `${frameDimensions.width}px`,
                        height: `${frameDimensions.height}px`,
                        transform: `scale(${effectiveScale})`,
                        transformOrigin: "top center",
                      }
                    : {
                        width: "100%",
                        height: "100%",
                        transform: `scale(${effectiveScale})`,
                        transformOrigin: "top center",
                      }
                }
                className={`rounded-xl overflow-hidden border bg-white shadow-2xl transition-all duration-200 shrink-0 ${
                  selectMode ? "border-[#2DD4BF] ring-2 ring-[#2DD4BF]/30" : "border-[var(--border)]"
                }`}
              >
                {previewSource === "localhost" ? (
                  <iframe
                    key={`url-${iframeKey}-${localhostUrl}`}
                    src={localhostUrl}
                    title="Frontend Studio Localhost Preview"
                    className="w-full h-full border-0 bg-white"
                  />
                ) : (
                  <iframe
                    key={`doc-${iframeKey}-${selectMode}`}
                    srcDoc={renderedSrcDoc}
                    sandbox="allow-scripts allow-forms allow-modals"
                    title="Frontend Studio Live Sandbox"
                    className="w-full h-full border-0 bg-white"
                  />
                )}
              </div>
            </div>
          )}

          {viewMode === "code" && (
            <div className="flex-1 min-h-0 flex overflow-hidden bg-[var(--bg)]">
              {/* Multi-File Explorer (matching Code Studio) */}
              <div className="w-56 shrink-0 border-r border-[var(--border)] bg-[var(--surface)] flex flex-col min-h-0">
                <div className="px-2.5 py-1.5 border-b border-[var(--border)] flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-[var(--text)]">Files</span>
                  {selectedProject?.folder_path && (
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => startCreateEntry("file", "")}
                        className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                        title="New File"
                      >
                        <FilePlus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => startCreateEntry("folder", "")}
                        className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                        title="New Folder"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void loadWorkspacePreview()}
                        className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                        title="Refresh Files"
                      >
                        <RefreshCw className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="p-1.5 border-b border-[var(--border)]">
                  <Input
                    className="h-6 text-[11px]"
                    value={fileFilter}
                    onChange={(e) => setFileFilter(e.target.value)}
                    placeholder="Filter files..."
                  />
                </div>

                {creatingEntry && (
                  <form onSubmit={handleSubmitCreateEntry} className="p-1.5 border-b border-[var(--border)] flex gap-1">
                    <Input
                      autoFocus
                      className="h-6 text-[11px] flex-1"
                      value={creatingName}
                      onChange={(e) => setCreatingName(e.target.value)}
                      placeholder={creatingEntry.kind === "folder" ? "folder/name" : "src/Component.tsx"}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") setCreatingEntry(null);
                      }}
                    />
                    <Button size="sm" type="submit">
                      Add
                    </Button>
                  </form>
                )}

                <div className="flex-1 overflow-y-auto p-1 space-y-0.5">
                  {!selectedProject?.folder_path ? (
                    <div className="p-2.5 text-[11px] text-[var(--text-muted)] leading-relaxed">
                      Select or create a project to manage multi-file folders, tabs, and edits.
                    </div>
                  ) : explorerTree.length === 0 ? (
                    <div className="p-2.5 text-[11px] text-[var(--text-muted)]">No files match filter.</div>
                  ) : (
                    (() => {
                      const renderNode = (node: ExplorerTreeNode, depth = 0): React.ReactNode => {
                        const isOpen = expandedFolders[node.path] ?? depth === 0;
                        if (node.isDir) {
                          return (
                            <div key={node.path}>
                              <div
                                className="group flex items-center justify-between gap-1 px-1.5 py-1 rounded hover:bg-[var(--accent)]/60 text-[11px] cursor-pointer"
                                style={{ paddingLeft: `${depth * 10 + 6}px` }}
                                onClick={() => toggleFolder(node.path, depth)}
                              >
                                <div className="flex items-center gap-1 min-w-0">
                                  {isOpen ? (
                                    <ChevronDown className="w-3 h-3 shrink-0 text-[var(--text-muted)]" />
                                  ) : (
                                    <ChevronRight className="w-3 h-3 shrink-0 text-[var(--text-muted)]" />
                                  )}
                                  {isOpen ? (
                                    <FolderOpen className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                                  ) : (
                                    <Folder className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                                  )}
                                  <span className="truncate font-medium text-[var(--text)]">{node.name}</span>
                                </div>
                                <div className="hidden group-hover:flex items-center gap-0.5">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      startCreateEntry("file", node.path);
                                    }}
                                    className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text)]"
                                    title="New file here"
                                  >
                                    <FilePlus className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDeleteEntry(node.path, true);
                                    }}
                                    className="p-0.5 text-[var(--text-muted)] hover:text-rose-400"
                                    title="Delete folder"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                              {isOpen && node.children.map((child) => renderNode(child, depth + 1))}
                            </div>
                          );
                        }

                        const isActive = activeFilePath === node.path;
                        const isRenaming = renamingPath === node.path;
                        return (
                          <div
                            key={node.path}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData("text/cauldron-file", node.path);
                              e.dataTransfer.effectAllowed = "copy";
                            }}
                            className={`group flex items-center justify-between gap-1 px-1.5 py-1 rounded text-[11px] cursor-pointer ${
                              isActive
                                ? "bg-[var(--primary)]/15 text-[var(--primary)]"
                                : "hover:bg-[var(--accent)]/60 text-[var(--text)]"
                            }`}
                            style={{ paddingLeft: `${depth * 10 + 18}px` }}
                            onClick={() => void openFile(node.path)}
                          >
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              <FileCode2 className="w-3.5 h-3.5 shrink-0 text-sky-400" />
                              {isRenaming ? (
                                <input
                                  autoFocus
                                  value={renamingValue}
                                  onChange={(e) => setRenamingValue(e.target.value)}
                                  onBlur={() => void handleCommitRename(node.path)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") void handleCommitRename(node.path);
                                    if (e.key === "Escape") setRenamingPath(null);
                                  }}
                                  onClick={(e) => e.stopPropagation()}
                                  className="w-full bg-[var(--bg)] border border-[var(--primary)] rounded px-1 text-[11px]"
                                />
                              ) : (
                                <span className="truncate font-mono">{node.name}</span>
                              )}
                            </div>
                            {!isRenaming && (
                              <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    attachContextFile(node.path);
                                  }}
                                  className="p-0.5 text-[var(--text-muted)] hover:text-purple-300"
                                  title="Attach to Frontend Agent"
                                >
                                  <AtSign className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setRenamingPath(node.path);
                                    setRenamingValue(node.name);
                                  }}
                                  className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text)]"
                                  title="Rename"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteEntry(node.path, false);
                                  }}
                                  className="p-0.5 text-[var(--text-muted)] hover:text-rose-400"
                                  title="Delete"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      };
                      return explorerTree.map((node) => renderNode(node, 0));
                    })()
                  )}
                </div>
              </div>

              {/* Multi-File Tabs + Editable Code Editor */}
              <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
                <div className="px-2 py-1 border-b border-[var(--border)] bg-[var(--surface)] flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-1 overflow-x-auto min-w-0">
                    {openTabs.length === 0 ? (
                      <span className="px-2 py-0.5 text-[11px] font-mono text-[var(--text-muted)]">
                        {latestPlan?.files.length
                          ? `Generated ${latestPlan.files.length} plan file(s) - select a workspace file or apply plan`
                          : "Preview HTML (read-only sandbox)"}
                      </span>
                    ) : (
                      openTabs.map((tab) => {
                        const active = tab === activeFilePath;
                        const tabName = tab.split("/").pop() || tab;
                        return (
                          <div
                            key={tab}
                            onClick={() => void openFile(tab)}
                            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-mono cursor-pointer shrink-0 border ${
                              active
                                ? "bg-[var(--bg)] border-[var(--primary)]/50 text-[var(--text)]"
                                : "bg-transparent border-transparent text-[var(--text-muted)] hover:bg-[var(--bg)]/50"
                            }`}
                          >
                            <span>
                              {tabName}
                              {active && isDirty ? " *" : ""}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                closeTab(tab);
                              }}
                              className="hover:text-rose-400"
                              title="Close tab"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {activeFilePath && selectedProject?.folder_path && (
                      <>
                        <Button
                          size="sm"
                          variant={isDirty ? "primary" : "outline"}
                          disabled={savingFile || !isDirty}
                          onClick={() => void handleSaveActiveFile()}
                        >
                          {savingFile ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                          Save
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setPendingCodeStudioFile(activeFilePath);
                            navigate("code_studio", { projectId: selectedProject.id });
                          }}
                          title="Open this file directly in Code Studio"
                        >
                          <ExternalLink className="w-3 h-3" />
                          Open in Code Studio
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                {activeFilePath ? (
                  <div className="flex-1 min-h-0 flex flex-col">
                    {loadingFile ? (
                      <div className="flex-1 flex items-center justify-center text-xs text-[var(--text-muted)] gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" /> Loading {activeFilePath}...
                      </div>
                    ) : (
                      <textarea
                        value={editorContent}
                        onChange={(e) => setEditorContent(e.target.value)}
                        onKeyDown={(e) => {
                          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
                            e.preventDefault();
                            void handleSaveActiveFile();
                          }
                        }}
                        spellCheck={false}
                        className="flex-1 w-full p-3 bg-[var(--bg)] font-mono text-[12px] leading-5 text-[var(--text)] focus:outline-none resize-none"
                      />
                    )}
                  </div>
                ) : (
                  <div className="flex-1 min-h-0 overflow-auto p-3 space-y-3">
                    {!latestPlan || latestPlan.files.length === 0 ? (
                      <div className="space-y-2">
                        <div className="text-[11px] font-mono text-[var(--text-muted)]">Current Preview HTML</div>
                        <pre className="p-3 rounded-lg bg-[var(--surface)] border border-[var(--border)] font-mono text-[11px] leading-5 overflow-auto text-[var(--text)]">
                          {highlightCodeTokens(previewHtml)}
                        </pre>
                      </div>
                    ) : (
                      latestPlan.files.map((f) => (
                        <div
                          key={f.relative_path}
                          className="rounded-lg bg-[var(--surface)] border border-[var(--border)] p-3 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-semibold text-[var(--primary)]">
                              {f.relative_path}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <Badge variant={f.action === "modify" ? "warning" : "success"}>{f.action}</Badge>
                              {selectedProject?.folder_path && (
                                <Button size="sm" variant="outline" onClick={() => handleApplyFiles([f])}>
                                  Save File
                                </Button>
                              )}
                            </div>
                          </div>
                          <pre className="p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] font-mono text-[11px] leading-5 max-h-64 overflow-auto text-[var(--text)]">
                            {highlightCodeTokens(f.content)}
                          </pre>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {viewMode === "connectors" && (
            <div className="flex-1 min-h-0 overflow-auto p-4 space-y-3 bg-[var(--bg)]">
              <div className="text-xs font-semibold text-[var(--text)]">
                Active Local Connectors &amp; Design Context
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {LOCAL_STUDIO_CONNECTORS.map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-lg bg-[var(--surface)] border border-[var(--border)] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        {c.name}
                      </span>
                      <Badge variant="info">{c.kind}</Badge>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">{c.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bolt / Lovable-style Bottom Terminal & Console Drawer */}
          <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] flex flex-col">
            <div className="flex items-center justify-between gap-2 px-3 py-1 bg-[var(--surface-elevated)] border-b border-[var(--border)]">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (bottomTab === "terminal" && showBottomTerminal) {
                      setShowBottomTerminal(false);
                    } else {
                      setBottomTab("terminal");
                      setShowBottomTerminal(true);
                      setTimeout(() => termInputRef.current?.focus(), 30);
                    }
                  }}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                    showBottomTerminal && bottomTab === "terminal"
                      ? "bg-[var(--primary)]/15 text-[var(--text)] border border-[var(--primary)]/35"
                      : "text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  <Terminal className="w-3.5 h-3.5 text-[#2DD4BF]" />
                  <span>Terminal</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (bottomTab === "console" && showBottomTerminal) {
                      setShowBottomTerminal(false);
                    } else {
                      setBottomTab("console");
                      setShowBottomTerminal(true);
                    }
                  }}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                    showBottomTerminal && bottomTab === "console"
                      ? "bg-[var(--primary)]/15 text-[var(--text)] border border-[var(--primary)]/35"
                      : "text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  <span>Console</span>
                  {previewError && (
                    <span className="px-1 py-0 rounded bg-rose-500/20 text-rose-500 dark:text-rose-300 text-[9px] font-semibold">
                      1
                    </span>
                  )}
                </button>
                {activeTermCwd && (
                  <span className="hidden md:inline-block text-[10px] font-mono text-[var(--text-muted)] truncate max-w-[260px] ml-1">
                    {activeTermCwd.split(/[\\/]/).filter(Boolean).pop()}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {selectedProject?.folder_path && (
                  <>
                    <button
                      type="button"
                      disabled={runningTermCmd}
                      onClick={() => void handleRunBottomTerminal("npm install")}
                      className="hidden sm:inline-flex px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--bg)] text-[10px] font-mono text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer disabled:opacity-50"
                      title="Install dependencies"
                    >
                      npm i
                    </button>
                    <button
                      type="button"
                      disabled={runningTermCmd}
                      onClick={() => void handleRunBottomTerminal("npx tsc --noEmit")}
                      className="hidden sm:inline-flex px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--bg)] text-[10px] font-mono text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer disabled:opacity-50"
                      title="Run TypeScript typecheck"
                    >
                      tsc
                    </button>
                    <button
                      type="button"
                      disabled={runningTermCmd}
                      onClick={() => void handleRunBottomTerminal("npm run build")}
                      className="hidden sm:inline-flex px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--bg)] text-[10px] font-mono text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer disabled:opacity-50"
                      title="Build workspace"
                    >
                      build
                    </button>
                  </>
                )}
                <Select
                  className="h-5 text-[10px] w-24"
                  value={termShell}
                  onChange={(e) => setTermShell(e.target.value as "powershell" | "cmd" | "gitbash")}
                >
                  <option value="powershell">PowerShell</option>
                  <option value="cmd">CMD</option>
                  <option value="gitbash">Git Bash</option>
                </Select>
                <button
                  type="button"
                  onClick={() => setTermEntries([])}
                  className="px-1.5 py-0.5 rounded text-[10px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                  title="Clear terminal"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setShowBottomTerminal((v) => !v)}
                  className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                  title={showBottomTerminal ? "Collapse terminal" : "Expand terminal"}
                >
                  {showBottomTerminal ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {showBottomTerminal && bottomTab === "terminal" && (
              <div
                onClick={() => termInputRef.current?.focus()}
                className="h-44 overflow-y-auto px-3 py-2 bg-[var(--bg)] font-mono text-[11px] leading-5 space-y-1.5 cursor-text"
              >
                {termEntries.length === 0 && !runningTermCmd && (
                  <div className="text-[var(--text-muted)] text-[11px]">
                    {activeTermCwd
                      ? `Integrated terminal ready in ${activeTermCwd}. Type a command and press Enter.`
                      : "Select a project with a local folder to run commands."}
                  </div>
                )}
                {termEntries.map((entry) => (
                  <div key={entry.id} className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <span className="text-teal-600 dark:text-[#2DD4BF]">
                        {entry.cwd.split(/[\\/]/).filter(Boolean).pop() || "workspace"} $
                      </span>
                      <span className="text-[var(--text)] font-medium">{entry.cmd}</span>
                      {entry.durationMs !== undefined && (
                        <span className="text-[10px] text-[var(--text-muted)] ml-auto">{entry.durationMs}ms</span>
                      )}
                    </div>
                    {entry.text && (
                      <pre
                        className={`whitespace-pre-wrap break-words text-[11px] leading-4 ${
                          entry.ok ? "text-[var(--text)] opacity-85" : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {entry.text}
                      </pre>
                    )}
                  </div>
                ))}

                {runningTermCmd ? (
                  <div className="flex items-center gap-2 text-[var(--text)]">
                    <span className="text-teal-600 dark:text-[#2DD4BF]">
                      {activeTermCwd.split(/[\\/]/).filter(Boolean).pop() || "workspace"} $
                    </span>
                    <Loader2 className="w-3 h-3 animate-spin text-[var(--primary)]" />
                    <span className="text-[var(--text-muted)] text-[11px]">running...</span>
                    <button
                      type="button"
                      onClick={() => setRunningTermCmd(false)}
                      className="ml-2 px-1.5 py-0.5 rounded border border-[var(--border)] text-[10px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center min-w-0">
                    <span className="text-teal-600 dark:text-[#2DD4BF] shrink-0 select-none mr-1.5">
                      {activeTermCwd.split(/[\\/]/).filter(Boolean).pop() || "workspace"} $
                    </span>
                    <input
                      ref={termInputRef}
                      value={termInput}
                      onChange={(e) => setTermInput(e.target.value)}
                      disabled={!activeTermCwd}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleRunBottomTerminal();
                        } else if (e.key === "ArrowUp") {
                          e.preventDefault();
                          if (termHistory.length > 0) {
                            const nextIdx = Math.min(termHistory.length - 1, termHistIdx + 1);
                            setTermHistIdx(nextIdx);
                            setTermInput(termHistory[nextIdx]);
                          }
                        } else if (e.key === "ArrowDown") {
                          e.preventDefault();
                          if (termHistIdx > 0) {
                            const nextIdx = termHistIdx - 1;
                            setTermHistIdx(nextIdx);
                            setTermInput(termHistory[nextIdx]);
                          } else {
                            setTermHistIdx(-1);
                            setTermInput("");
                          }
                        }
                      }}
                      placeholder={activeTermCwd ? "npm install, npx tsc --noEmit, ls..." : "No project folder"}
                      className="flex-1 bg-transparent text-[var(--text)] outline-none border-none text-[11px] font-mono placeholder:text-[var(--text-muted)]"
                    />
                  </div>
                )}
                <div ref={termEndRef} />
              </div>
            )}

            {showBottomTerminal && bottomTab === "console" && (
              <div className="h-44 overflow-y-auto px-3 py-2 bg-[var(--bg)] font-mono text-[11px] space-y-2">
                {previewError ? (
                  <div className="p-2 rounded border border-rose-500/40 bg-rose-500/10 text-rose-500 dark:text-rose-300 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">Live Sandbox Error</span>
                      <button
                        type="button"
                        disabled={generating}
                        onClick={() => {
                          const errText = previewError;
                          void handleGenerate(
                            `Fix this live preview compile/runtime error in the workspace files and re-verify:\n${errText.slice(0, 1400)}`,
                          );
                        }}
                        className="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-[10px] cursor-pointer"
                      >
                        Fix with Agent
                      </button>
                    </div>
                    <pre className="whitespace-pre-wrap break-words text-[11px] leading-4">{previewError}</pre>
                  </div>
                ) : (
                  <div className="text-emerald-600 dark:text-emerald-400">
                    Preview console clean. No compile or runtime errors reported.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {standaloneModalOpen && (() => {
        const isPhone = deviceId === "phone";
        const isTablet = deviceId === "tablet";
        const cutoutW = isPhone
          ? rotated
            ? "min(700px, 86vw)"
            : "348px"
          : isTablet
            ? rotated
              ? "min(780px, 88vw)"
              : "560px"
            : "min(860px, 82vw)";
        const cutoutH = isPhone
          ? rotated
            ? "348px"
            : "min(710px, 84vh)"
          : isTablet
            ? rotated
              ? "540px"
              : "min(740px, 85vh)"
            : "min(580px, 78vh)";

        return (
          <div
            style={{ left: `${cutoutPos.x}px`, top: `${cutoutPos.y}px`, width: cutoutW, height: cutoutH }}
            className={`fixed z-50 flex flex-col shadow-[0_24px_70px_rgba(0,0,0,0.6)] border-2 border-[#323246] bg-[#12121a] overflow-hidden select-none ${
              isPhone ? "rounded-[42px] p-2.5" : isTablet ? "rounded-[24px] p-3" : "rounded-xl"
            }`}
          >
            {/* Draggable Handle Bar */}
            <div
              onPointerDown={handleDragCutoutStart}
              className={`flex items-center justify-between gap-2 px-3 py-1.5 cursor-grab active:cursor-grabbing shrink-0 ${
                isPhone || isTablet
                  ? "text-[10px] text-zinc-300"
                  : "bg-[var(--surface)] border-b border-[var(--border)] text-xs text-[var(--text)]"
              }`}
            >
              <div className="flex items-center gap-1.5 font-medium">
                <GripHorizontal className="w-3.5 h-3.5 opacity-70" />
                <span>{isPhone ? "Phone Cutout" : isTablet ? "Tablet Cutout" : "Web Cutout"}</span>
              </div>
              {isPhone && (
                <div className="h-3.5 w-20 rounded-full bg-black border border-zinc-800" />
              )}
              <div className="flex items-center gap-1">
                {(isPhone || isTablet) && (
                  <button
                    type="button"
                    onClick={() => setRotated((r) => !r)}
                    className="p-1 rounded hover:bg-white/10 cursor-pointer"
                    title="Rotate device"
                  >
                    <RotateCw className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleOpenNativeWindow()}
                  className="p-1 rounded hover:bg-white/10 cursor-pointer"
                  title="Open in separate OS window"
                >
                  <ExternalLink className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setStandaloneModalOpen(false)}
                  className="p-1 rounded hover:bg-rose-500/20 hover:text-rose-400 cursor-pointer"
                  title="Close cutout"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Live App Screen (direct iframe, no nested srcDoc) */}
            <div
              className={`flex-1 min-h-0 bg-white overflow-hidden ${
                isPhone ? "rounded-[32px]" : isTablet ? "rounded-[14px]" : ""
              }`}
            >
              {previewSource === "localhost" ? (
                <iframe
                  key={`cutout-url-${iframeKey}-${localhostUrl}`}
                  src={localhostUrl}
                  title="Floating Device Preview"
                  className="w-full h-full border-0 bg-white"
                />
              ) : (
                <iframe
                  key={`cutout-doc-${iframeKey}-${selectMode}`}
                  srcDoc={renderedSrcDoc}
                  sandbox="allow-scripts allow-forms allow-modals"
                  title="Floating Device Preview"
                  className="w-full h-full border-0 bg-white"
                />
              )}
            </div>
          </div>
        );
      })()}

      {showFigmaModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
                <Figma className="w-4 h-4 text-emerald-400" />
                <span>Connect Figma File / Frame</span>
              </div>
              <button
                type="button"
                onClick={() => setShowFigmaModal(false)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">Figma File or Frame URL</label>
                <Input
                  value={figmaUrlInput}
                  onChange={(e) => setFigmaUrlInput(e.target.value)}
                  placeholder="https://www.figma.com/design/abc123/App?node-id=1-2"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[var(--text-muted)] mb-1">
                  Figma Personal Access Token (optional, saved locally)
                </label>
                <Input
                  type="password"
                  value={figmaTokenInput}
                  onChange={(e) => setFigmaTokenInput(e.target.value)}
                  placeholder="figd_..."
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button size="sm" variant="outline" onClick={() => setShowFigmaModal(false)}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleAttachFigma} disabled={!figmaUrlInput.trim()}>
                Attach Figma Design
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
