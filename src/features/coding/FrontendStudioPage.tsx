import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AtSign,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  ExternalLink,
  FileCode2,
  FilePlus,
  Folder,
  FolderOpen,
  FolderPlus,
  Globe,
  Laptop,
  Layers,
  Loader2,
  Maximize2,
  Monitor,
  MousePointerClick,
  Pencil,
  Play,
  RefreshCw,
  RotateCw,
  Save,
  Send,
  Smartphone,
  Sparkles,
  Square,
  Tablet,
  Trash2,
  User,
  X,
} from "lucide-react";
import { api } from "@/services/api";
import {
  buildFileTree,
  CODE_STUDIO_MODEL_OPTIONS,
  parseCodeStudioAiResponse,
  type CodeStudioPlanResponse,
  type FileTreeNode as ExplorerTreeNode,
} from "@/services/coding/codeStudioHelper";
import {
  buildLivePreviewHtml,
  DEFAULT_PREVIEW_HTML,
  DEVICE_PRESETS,
  FRONTEND_DESIGN_PATTERNS,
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

interface StudioTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
  modelLabel?: string;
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
  const [autoApplyFiles, setAutoApplyFiles] = useState(true);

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
  const [standaloneModalOpen, setStandaloneModalOpen] = useState(false);
  const [iframeKey, setIframeKey] = useState(0);
  const [deviceId, setDeviceId] = useState<DevicePresetId>("laptop");
  const [rotated, setRotated] = useState(false);
  const [zoomPct, setZoomPct] = useState<"fit" | 50 | 75 | 100>("fit");
  const [stageWidth, setStageWidth] = useState(960);
  const previewStageRef = useRef<HTMLDivElement>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedElement, setSelectedElement] = useState<SelectedDomElement | null>(null);

  // Agent state
  const [prompt, setPrompt] = useState("");
  const [turns, setTurns] = useState<StudioTurn[]>([]);
  const [generating, setGenerating] = useState(false);
  const [latestPlan, setLatestPlan] = useState<CodeStudioPlanResponse | null>(null);
  const [applying, setApplying] = useState(false);
  const [startingServer, setStartingServer] = useState(false);

  const generationIdRef = useRef(0);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const selectedProjectId = globalProjectId ?? projects[0]?.id ?? "";
  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId],
  );

  useEffect(() => {
    api.listProjects().then(setProjects).catch(() => {});
  }, []);

  useEffect(() => {
    const providers = ["openai", "anthropic", "gemini", "openai_compatible"] as const;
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
      return;
    }
    try {
      const tree = await api.listProjectFiles(selectedProject.folder_path);
      setFiles(tree);
      const htmlCandidate = tree.find(
        (f) => !f.is_dir && f.exists && (f.relative_path === "index.html" || f.relative_path.endsWith("/index.html")),
      );
      if (htmlCandidate) {
        const content = await api.readProjectFile(selectedProject.folder_path, htmlCandidate.relative_path);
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

  const renderedSrcDoc = useMemo(
    () => buildLivePreviewHtml(previewHtml, selectMode),
    [previewHtml, selectMode],
  );

  const handlePopOut = async () => {
    const title = selectedProject?.name
      ? `${selectedProject.name} - Standalone Preview`
      : "Cauldron Standalone Preview";
    const isUrl = previewSource === "localhost";
    const target = isUrl ? localhostUrl : previewHtml;

    if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
      try {
        await api.openStandalonePreviewWindow(title, target, isUrl);
        return;
      } catch {
        // Fall through to browser pop-out or in-app standalone modal
      }
    }

    if (isUrl) {
      const win = window.open(localhostUrl, "_blank", "noopener,noreferrer");
      if (!win) {
        setStandaloneModalOpen(true);
      }
      return;
    }

    const blob = new Blob([previewHtml], { type: "text/html" });
    const blobUrl = URL.createObjectURL(blob);
    const win = window.open(blobUrl, "_blank", "width=1280,height=840");
    if (!win) {
      URL.revokeObjectURL(blobUrl);
      setStandaloneModalOpen(true);
      return;
    }
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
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
    if (!overridePrompt) setPrompt("");

    const reqId = ++generationIdRef.current;
    setGenerating(true);

    try {
      const folder = selectedProject?.folder_path ?? "";
      const treeSample = files
        .filter((f) => !f.is_dir)
        .slice(0, 70)
        .map((f) => f.relative_path)
        .join("\n");

      const contextCandidates = Array.from(
        new Set([
          ...contextFiles,
          ...(activeFilePath ? [activeFilePath] : []),
          ...[
            "package.json",
            "requirements.txt",
            "src/main.py",
            "src/App.tsx",
            "index.html",
          ].filter((p) => files.some((f) => !f.is_dir && f.relative_path === p)),
        ]),
      );

      const contextSnippets = folder
        ? (
            await Promise.all(
              contextCandidates.slice(0, 8).map(async (rel) => {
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

      if (reqId !== generationIdRef.current) return;

      const selectedTargetNote = selectedElement
        ? `\nUser selected target element in live preview: <${selectedElement.tag}> (${selectedElement.selector}) with text "${selectedElement.text}". Prioritize updating this element.\n`
        : "";

      const recentHistory = turns
        .slice(-4)
        .map((t) => `${t.role === "user" ? "User" : "Assistant"}: ${t.text.slice(0, 400)}`)
        .join("\n");

      const isMultiFileWorkspace = Boolean(folder) && files.some((f) => !f.is_dir);

      const systemPrompt = `You are the Cauldron Frontend Studio Architect (motion-first multi-file UI engineer).
Mode: ${agentMode === "planning" ? "Thoughtful visual architecture + complete responsive multi-file code" : "Fast direct multi-file frontend edit"}.
Design & Engineering Rules:
1. Build state-of-the-art, responsive UIs (Desktop, Laptop, Tablet, Mobile) with smooth CSS scroll-driven reveals, multi-layer parallax, animated SVG vector illustrations, and clean typography.
2. Never use em dashes in copy or UI text.
3. MULTI-FILE ARCHITECTURE: ${
        isMultiFileWorkspace
          ? "You are editing a multi-file workspace. Split components, styles, hooks, and pages into clean modular files (e.g., src/components/*.tsx, src/styles/*.css, src/App.tsx, index.html) matching the existing stack and manifests. Return every created or modified file in the \"files\" array."
          : "Include a self-contained runnable \"index.html\" in \"files\" alongside modular CSS/JS/TS component files if appropriate."
      }
4. CRITICAL STYLING RULE: For standalone HTML previews, write complete self-contained inline <style> CSS so every element renders cleanly even offline.
5. Do NOT break existing backend routes or unrelated files.
Return ONLY valid JSON:
{
  "plan_summary": "concise summary of design & multi-file updates",
  "steps": ["step 1", "step 2"],
  "files": [
    { "relative_path": "src/components/Hero.tsx", "action": "create", "content": "..." },
    { "relative_path": "index.html", "action": "modify", "content": "complete html/css/js" }
  ],
  "run_command": "optional dev/test command"
}`;

      const userPrompt = `Project: ${selectedProject?.name || "Standalone Studio"}
Workspace Files:
${treeSample || "(none yet)"}
${contextSnippets ? `\nProject Context & Backend Manifests:\n${contextSnippets}\n` : ""}
Current Preview HTML (excerpt):
${previewHtml.slice(0, 2200)}
${selectedTargetNote}${recentHistory ? `\nRecent History:\n${recentHistory}\n` : ""}
Request:
${trimmed}`;

      const aiResp = await api.runAiCompletion({
        provider: activeModel.provider,
        model: activeModel.model,
        base_url: activeModel.baseUrl,
        system_prompt: systemPrompt,
        user_prompt: userPrompt,
        temperature: 0.25,
        json_mode: true,
      });

      if (reqId !== generationIdRef.current) return;

      const parsed = parseCodeStudioAiResponse(aiResp.content);
      setLatestPlan(parsed);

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
      if (htmlFile) {
        setPreviewHtml(htmlFile.content);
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
      setTurns((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: `Error: ${String(err)}`,
          modelLabel: activeModel.label,
        },
      ]);
      addToast({ type: "error", title: "Frontend generation failed", description: String(err) });
    } finally {
      if (reqId === generationIdRef.current) {
        setGenerating(false);
      }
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
        {/* LEFT: AI Design & Code Agent */}
        <div className="w-full lg:w-[360px] shrink-0 rounded-[6px] glass-panel border border-[var(--border)] flex flex-col min-h-[240px] lg:min-h-0 overflow-hidden">
          <div className="px-3 py-2 border-b border-[var(--border)] flex items-center justify-between bg-[var(--surface)] shrink-0">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[var(--primary)]" />
              <span className="text-[11px] font-semibold">Frontend Architect Agent</span>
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

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {turns.length === 0 && (
              <div className="space-y-2.5">
                <p className="text-[11px] text-[var(--text-muted)] text-justify leading-relaxed">
                  Prompt the agent to design parallax scroll sections, animated SVG illustrations, responsive layouts,
                  and backend-connected components.
                </p>
                <div className="space-y-1.5">
                  {FRONTEND_DESIGN_PATTERNS.map((pat) => (
                    <button
                      key={pat.id}
                      type="button"
                      onClick={() => setPrompt(pat.prompt)}
                      className="w-full text-left p-2 rounded-lg bg-[var(--bg)] border border-[var(--border)] hover:border-[var(--primary)] cursor-pointer space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[var(--text)]">{pat.title}</span>
                        <Badge variant="info">{pat.tag}</Badge>
                      </div>
                      <p className="text-[10px] text-[var(--text-muted)] leading-snug">{pat.description}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {turns.map((turn) => (
              <div
                key={turn.id}
                className={`p-2.5 rounded-lg border space-y-1.5 min-w-0 ${
                  turn.role === "user"
                    ? "bg-[var(--accent)]/60 border-[var(--primary)]/30 ml-3"
                    : "bg-[var(--bg)] border-[var(--border)] mr-1"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
                  <span className="flex items-center gap-1 font-semibold text-[var(--text)]">
                    {turn.role === "user" ? (
                      <User className="w-3 h-3" />
                    ) : (
                      <Bot className="w-3 h-3 text-[var(--primary)]" />
                    )}
                    {turn.role === "user" ? "You" : turn.modelLabel ?? "Agent"}
                  </span>
                  {turn.plan && turn.plan.files.length > 0 && (
                    <Badge variant="success">{turn.plan.files.length} files</Badge>
                  )}
                </div>
                <div className="text-[11px] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-justify">
                  {turn.text}
                </div>
                {turn.plan && turn.plan.steps.length > 0 && (
                  <ul className="list-disc pl-4 space-y-0.5 text-[10px] text-[var(--text-muted)] text-justify">
                    {turn.plan.steps.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                )}
                {turn.plan && turn.plan.files.length > 0 && selectedProject?.folder_path && (
                  <div className="pt-1.5 flex items-center gap-1.5 border-t border-[var(--border)]">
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
              </div>
            ))}

            {generating && (
              <div className="p-2.5 rounded-lg bg-[var(--bg)] border border-[var(--primary)]/30 flex items-center gap-2 text-[11px]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--primary)] shrink-0" />
                <span className="text-[var(--text-muted)]">Designing motion, layout &amp; live preview...</span>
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
                    className="ml-0.5 hover:text-white cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              )}
              {contextFiles.map((cf) => (
                <span
                  key={cf}
                  className="px-1.5 py-0.5 rounded bg-purple-500/15 border border-purple-500/35 text-purple-300 font-mono flex items-center gap-1"
                >
                  @{cf.split("/").pop()}
                  <button
                    type="button"
                    onClick={() => setContextFiles((prev) => prev.filter((x) => x !== cf))}
                    className="ml-0.5 hover:text-white cursor-pointer"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => handlePromptChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleGenerate();
                }
              }}
              placeholder="Describe the UI, type @file to reference, or drop a file here... (Enter to build)"
              className="w-full p-2 rounded bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text)] focus:outline-none focus:border-[var(--primary)] resize-none"
            />
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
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
              <button
                type="button"
                onClick={() => setIframeKey((k) => k + 1)}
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
                                    className="p-0.5 text-[var(--text-muted)] hover:text-white"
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
                                  className="p-0.5 text-[var(--text-muted)] hover:text-white"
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
        </div>
      </div>

      {standaloneModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex flex-col">
          <div className="h-11 px-4 border-b border-[var(--border)] bg-[var(--surface)] flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
              <Maximize2 className="w-3.5 h-3.5 text-[var(--primary)]" />
              <span>Standalone Preview</span>
            </div>
            <button
              type="button"
              onClick={() => setStandaloneModalOpen(false)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border)] text-xs text-[var(--text)] hover:bg-[var(--bg)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Close
            </button>
          </div>
          <div className="flex-1 bg-white">
            {previewSource === "localhost" ? (
              <iframe src={localhostUrl} title="Standalone Preview" className="w-full h-full border-0" />
            ) : (
              <iframe
                srcDoc={renderedSrcDoc}
                sandbox="allow-scripts allow-forms allow-modals"
                title="Standalone Preview"
                className="w-full h-full border-0"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
