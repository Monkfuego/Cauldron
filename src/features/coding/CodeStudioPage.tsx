import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  Code2,
  CheckCircle2,
  FileCode2,
  FilePlus,
  Folder,
  FolderOpen,
  FolderPlus,
  GitBranch,
  Loader2,
  Maximize2,
  Minimize2,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Pencil,
  Play,
  RefreshCw,
  Save,
  Search,
  Send,
  Square,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { api } from "@/services/api";
import {
  getCachedCatalogSnapshot,
  subscribeCatalogSnapshot,
  type LiveCatalogSnapshot,
} from "@/services/ai/catalogRefreshService";
import {
  buildFileTree,
  CODE_STUDIO_MODEL_OPTIONS,
  CODE_STUDIO_STARTER_PROMPTS,
  isModelUnavailableError,
  parseCodeStudioAiResponse,
  pickFallbackModel,
  type CodeStudioPlanResponse,
  type FileTreeNode as ExplorerTreeNode,
  type GeneratedCodeFile,
} from "@/services/coding/codeStudioHelper";
import { highlightCodeTokens } from "@/services/coding/syntaxHighlight";
import { WizardRichMessage } from "@/features/architect/WizardRichMessage";
import { ModelFallbackPrompt, type PendingModelFallbackState } from "@/components/ui/ModelFallbackPrompt";
import {
  APP_SCAFFOLDER_TEMPLATES,
  type AppScaffoldTemplate,
} from "@/services/coding/appScaffolderCatalog";
import { useAppStore } from "@/stores/useAppStore";
import type { FileTreeNode, Project } from "@/types";
import { Badge, Button, Input, Select } from "@/components/ui/Primitives";
import { GitHelpbookModal } from "@/components/github/GitHelpbookModal";

type AgentStepStatus = "pending" | "running" | "done" | "error";
type MaximizedPane = "none" | "editor" | "agent" | "terminal";

interface AgentProgressStep {
  id: string;
  label: string;
  status: AgentStepStatus;
}

interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
  modelLabel?: string;
  plan?: CodeStudioPlanResponse;
}

interface ProjectWorkspaceMemory {
  openFile?: string;
  draftPrompt?: string;
  selectedModelId?: string;
  agentMode?: "planning" | "fast";
  shellType?: "powershell" | "cmd" | "gitbash" | "zsh";
  runCmd?: string;
}

interface StudioLayoutMemory {
  explorerWidth: number;
  agentWidth: number;
  terminalHeight: number;
  showExplorer: boolean;
  showTerminal: boolean;
  showAgent: boolean;
  perProject: Record<string, ProjectWorkspaceMemory>;
}

const STUDIO_MEM_KEY = "rexx_os_code_studio_v1";

function loadStudioMemory(): StudioLayoutMemory {
  try {
    const raw = localStorage.getItem(STUDIO_MEM_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StudioLayoutMemory>;
      return {
        explorerWidth: parsed.explorerWidth ?? 230,
        agentWidth: parsed.agentWidth ?? 370,
        terminalHeight: parsed.terminalHeight ?? 150,
        showExplorer: parsed.showExplorer ?? true,
        showTerminal: parsed.showTerminal ?? true,
        showAgent: parsed.showAgent ?? true,
        perProject: parsed.perProject ?? {},
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    explorerWidth: 230,
    agentWidth: 370,
    terminalHeight: 150,
    showExplorer: true,
    showTerminal: true,
    showAgent: true,
    perProject: {},
  };
}

function saveStudioMemory(mem: StudioLayoutMemory) {
  try {
    localStorage.setItem(STUDIO_MEM_KEY, JSON.stringify(mem));
  } catch {
    // Ignore storage errors
  }
}

export const CodeStudioPage: React.FC = () => {
  const {
    addToast,
    navigate,
    openConfirm,
    settings,
    selectedProjectId: globalProjectId,
    setSelectedProjectId: setGlobalProjectId,
  } = useAppStore();

  const initialMem = useMemo(() => loadStudioMemory(), []);
  const [studioMem, setStudioMem] = useState<StudioLayoutMemory>(initialMem);
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedModelId, setSelectedModelId] = useState(CODE_STUDIO_MODEL_OPTIONS[0].id);
  const [configuredProviders, setConfiguredProviders] = useState<string[]>([]);
  const [agentMode, setAgentMode] = useState<"planning" | "fast">("planning");
  const [hasAiKey, setHasAiKey] = useState(false);

  // Responsive & Resizable Pane state
  const [explorerWidth, setExplorerWidth] = useState(initialMem.explorerWidth);
  const [agentWidth, setAgentWidth] = useState(initialMem.agentWidth);
  const [terminalHeight, setTerminalHeight] = useState(initialMem.terminalHeight);
  const [showExplorer, setShowExplorer] = useState(initialMem.showExplorer);
  const [showTerminal, setShowTerminal] = useState(initialMem.showTerminal);
  const [showAgent, setShowAgent] = useState(initialMem.showAgent);
  const [maximizedPane, setMaximizedPane] = useState<MaximizedPane>("none");

  // Explorer & Editor state
  const [files, setFiles] = useState<FileTreeNode[]>([]);
  const [fileFilter, setFileFilter] = useState("");
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});
  const [creatingEntry, setCreatingEntry] = useState<{ kind: "file" | "folder"; baseDir: string } | null>(null);
  const [creatingName, setCreatingName] = useState("");
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renamingValue, setRenamingValue] = useState("");
  const editorPreRef = useRef<HTMLPreElement>(null);
  const [loadingTree, setLoadingTree] = useState(false);
  const [activeFilePath, setActiveFilePath] = useState("");
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [tabBuffers, setTabBuffers] = useState<Record<string, { content: string; savedContent: string }>>({});
  const [pendingModelFallback, setPendingModelFallback] = useState<PendingModelFallbackState | null>(null);
  const [editorContent, setEditorContent] = useState("");
  const [savedContent, setSavedContent] = useState("");
  const [loadingFile, setLoadingFile] = useState(false);
  const [savingFile, setSavingFile] = useState(false);
  const [centerTab, setCenterTab] = useState<"editor" | "proposed">("editor");
  const [assistantTab, setAssistantTab] = useState<"chat" | "builder">("chat");
  const [selectedScaffoldId, setSelectedScaffoldId] = useState(APP_SCAFFOLDER_TEMPLATES[0].id);
  const [gitHelpOpen, setGitHelpOpen] = useState(false);

  // Antigravity Chat & Pipeline state
  const [prompt, setPrompt] = useState("");
  const [chatTurns, setChatTurns] = useState<ChatTurn[]>([]);
  const [generating, setGenerating] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [progressSteps, setProgressSteps] = useState<AgentProgressStep[]>([]);
  const [planResult, setPlanResult] = useState<CodeStudioPlanResponse | null>(null);
  const [applying, setApplying] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const generationIdRef = useRef(0);

  const handleStopGeneration = () => {
    generationIdRef.current += 1;
    setGenerating(false);
    setProgressSteps((prev) =>
      prev.map((s) => (s.status === "running" || s.status === "pending" ? { ...s, status: "error" } : s)),
    );
    addToast({ type: "info", title: "Generation stopped", description: "Cancelled in-flight AI request." });
  };

  // VS Code / Antigravity-style interactive terminal state
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
  const [shellType, setShellType] = useState<"powershell" | "cmd" | "gitbash" | "zsh">(isMac ? "zsh" : "powershell");
  const [runCmd, setRunCmd] = useState("");
  const [runningCmd, setRunningCmd] = useState(false);
  const [termCwd, setTermCwd] = useState("");
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [terminalEntries, setTerminalEntries] = useState<
    { id: string; cwd: string; cmd: string; ok: boolean; text: string; durationMs?: number }[]
  >([]);
  const termEndRef = useRef<HTMLDivElement>(null);
  const termInputRef = useRef<HTMLInputElement>(null);

  const selectedProjectId = globalProjectId ?? projects[0]?.id ?? "";

  const [catalogSnapshot, setCatalogSnapshot] = useState<LiveCatalogSnapshot>(() => getCachedCatalogSnapshot());

  useEffect(() => {
    return subscribeCatalogSnapshot(setCatalogSnapshot);
  }, []);

  useEffect(() => {
    const providers = ["openai", "anthropic", "gemini", "openrouter", "openai_compatible"] as const;
    Promise.all(providers.map(async (p) => ((await api.checkAiApiKey(p).catch(() => false)) ? p : null)))
      .then((res) => setConfiguredProviders(res.filter((x): x is NonNullable<typeof x> => x !== null)));
  }, [settings.ai_provider, settings.ai_model]);

  const availableModels = useMemo(() => {
    const list = CODE_STUDIO_MODEL_OPTIONS.filter((m) => configuredProviders.includes(m.provider));
    for (const lm of catalogSnapshot.llmModels) {
      const mappedProvider =
        lm.provider === "OpenAI"
          ? "openai"
          : lm.provider === "Anthropic"
            ? "anthropic"
            : lm.provider === "Google Gemini"
              ? "gemini"
              : null;
      if (
        mappedProvider &&
        configuredProviders.includes(mappedProvider) &&
        !list.some((x) => x.model.toLowerCase() === lm.modelId.toLowerCase())
      ) {
        list.push({
          id: `live_${lm.id}`,
          label: lm.name,
          provider: mappedProvider,
          model: lm.modelId,
          baseUrl:
            mappedProvider === "anthropic"
              ? "https://api.anthropic.com/v1"
              : mappedProvider === "gemini"
                ? "https://generativelanguage.googleapis.com/v1beta"
                : "https://api.openai.com/v1",
          tag: lm.contextWindow,
        });
      }
    }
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
  }, [configuredProviders, settings.ai_provider, settings.ai_model, settings.ai_base_url, catalogSnapshot]);

  const activeModel = useMemo(
    () => availableModels.find((m) => m.id === selectedModelId) ?? availableModels[0] ?? null,
    [availableModels, selectedModelId]
  );

  const persistProjectPatch = useCallback(
    (projectId: string, patch: Partial<ProjectWorkspaceMemory>) => {
      if (!projectId) return;
      setStudioMem((prev) => {
        const next: StudioLayoutMemory = {
          ...prev,
          explorerWidth,
          agentWidth,
          terminalHeight,
          showExplorer,
          showTerminal,
          showAgent,
          perProject: {
            ...prev.perProject,
            [projectId]: {
              ...prev.perProject[projectId],
              ...patch,
            },
          },
        };
        saveStudioMemory(next);
        return next;
      });
    },
    [explorerWidth, agentWidth, terminalHeight, showExplorer, showTerminal, showAgent]
  );

  // Save layout geometry whenever panes resize or toggle
  useEffect(() => {
    setStudioMem((prev) => {
      const next: StudioLayoutMemory = {
        ...prev,
        explorerWidth,
        agentWidth,
        terminalHeight,
        showExplorer,
        showTerminal,
        showAgent,
      };
      saveStudioMemory(next);
      return next;
    });
  }, [explorerWidth, agentWidth, terminalHeight, showExplorer, showTerminal, showAgent]);

  useEffect(() => {
    api
      .listProjects()
      .then((list) => {
        setProjects(list);
        if (!globalProjectId && list.length > 0) {
          const withFolder = list.find((p) => p.folder_path);
          setGlobalProjectId((withFolder ?? list[0]).id);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!activeModel) {
      setHasAiKey(false);
      return;
    }
    if (activeModel.provider === "openai_compatible") {
      setHasAiKey(true);
      return;
    }
    api.checkAiApiKey(activeModel.provider).then(setHasAiKey).catch(() => setHasAiKey(false));
  }, [activeModel?.provider]);

  useEffect(() => {
    if (!generating) return;
    setElapsedSec(0);
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [generating]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatTurns, progressSteps]);

  const selectedProject = projects.find((p) => p.id === selectedProjectId);
  const isDirty = activeFilePath !== "" && editorContent !== savedContent;

  const openFile = useCallback(
    async (relativePath: string, folderOverride?: string) => {
      const folder = folderOverride ?? selectedProject?.folder_path;
      if (!folder || !relativePath) return;
      setCenterTab("editor");
      setActiveFilePath(relativePath);
      setOpenTabs((prev) => (prev.includes(relativePath) ? prev : [...prev, relativePath]));
      const existingBuf = tabBuffers[relativePath];
      if (existingBuf) {
        setEditorContent(existingBuf.content);
        setSavedContent(existingBuf.savedContent);
        if (selectedProjectId) persistProjectPatch(selectedProjectId, { openFile: relativePath });
        return;
      }
      setLoadingFile(true);
      try {
        const content = await api.readProjectFile(folder, relativePath);
        setEditorContent(content);
        setSavedContent(content);
        setTabBuffers((prev) => ({ ...prev, [relativePath]: { content, savedContent: content } }));
        if (selectedProjectId) persistProjectPatch(selectedProjectId, { openFile: relativePath });
      } catch (err) {
        const msg = `// Unable to preview file: ${String(err)}`;
        setEditorContent(msg);
        setSavedContent(msg);
      } finally {
        setLoadingFile(false);
      }
    },
    [selectedProject?.folder_path, selectedProjectId, persistProjectPatch, tabBuffers]
  );

  const closeTab = (pathToClose: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setOpenTabs((prev) => {
      const next = prev.filter((p) => p !== pathToClose);
      if (activeFilePath === pathToClose) {
        const nextActive = next[next.length - 1] ?? "";
        setActiveFilePath(nextActive);
        if (nextActive && tabBuffers[nextActive]) {
          setEditorContent(tabBuffers[nextActive].content);
          setSavedContent(tabBuffers[nextActive].savedContent);
        } else {
          setEditorContent("");
          setSavedContent("");
        }
      }
      return next;
    });
  };

  const loadTree = useCallback(
    async (folderPath?: string) => {
      const target = folderPath ?? selectedProject?.folder_path;
      if (!target) {
        setFiles([]);
        return;
      }
      setLoadingTree(true);
      try {
        const nodes = await api.listProjectFiles(target);
        setFiles(nodes);
      } catch {
        setFiles([]);
      } finally {
        setLoadingTree(false);
      }
    },
    [selectedProject?.folder_path]
  );

  // Hydrate per-project memory & persistent SQLite chat history whenever project changes
  useEffect(() => {
    if (!selectedProjectId) return;
    const mem = studioMem.perProject[selectedProjectId];
    setPrompt(mem?.draftPrompt ?? "");
    if (mem?.selectedModelId) setSelectedModelId(mem.selectedModelId);
    if (mem?.agentMode) setAgentMode(mem.agentMode);
    if (mem?.shellType) setShellType(mem.shellType);
    if (mem?.runCmd) setRunCmd(mem.runCmd);

    setActiveFilePath("");
    setEditorContent("");
    setSavedContent("");
    loadTree(selectedProject?.folder_path);

    const targetPendingFile = useAppStore.getState().pendingCodeStudioFile;
    if (targetPendingFile && selectedProject?.folder_path) {
      useAppStore.getState().setPendingCodeStudioFile(null);
      openFile(targetPendingFile, selectedProject.folder_path);
    } else if (mem?.openFile && selectedProject?.folder_path) {
      openFile(mem.openFile, selectedProject.folder_path);
    }

    api
      .listProjectAiMessages(selectedProjectId)
      .then((msgs) => {
        const turns: ChatTurn[] = msgs
          .filter((m) => m.role === "user" || m.role === "assistant")
          .map((m) => ({
            id: m.id,
            role: m.role as "user" | "assistant",
            text: m.content,
            modelLabel: m.model || undefined,
          }));
        setChatTurns(turns);
      })
      .catch(() => setChatTurns([]));
  }, [selectedProjectId, selectedProject?.folder_path]);

  // Drag resize handlers
  const startResizeX = (
    initialVal: number,
    min: number,
    max: number,
    invert: boolean,
    setter: (v: number) => void
  ) => {
    return (e: React.MouseEvent) => {
      e.preventDefault();
      const startX = e.clientX;
      const onMove = (ev: MouseEvent) => {
        const delta = invert ? startX - ev.clientX : ev.clientX - startX;
        setter(Math.min(max, Math.max(min, initialVal + delta)));
      };
      const onUp = () => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    };
  };

  const startResizeTerminal = (e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = terminalHeight;
    const onMove = (ev: MouseEvent) => {
      const delta = startY - ev.clientY;
      setTerminalHeight(Math.min(440, Math.max(96, startH + delta)));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const saveCurrentFile = async () => {
    if (!selectedProject?.folder_path || !activeFilePath) return;
    setSavingFile(true);
    try {
      await api.writeProjectFilesBatch(
        selectedProject.folder_path,
        [{ relative_path: activeFilePath, content: editorContent }],
        true
      );
      setSavedContent(editorContent);
      addToast({ type: "success", title: `Saved ${activeFilePath}` });
      await loadTree();
    } catch (err) {
      addToast({ type: "error", title: "Save failed", description: String(err) });
    } finally {
      setSavingFile(false);
    }
  };

  const updateStep = (id: string, status: AgentStepStatus) => {
    setProgressSteps((prev) => prev.map((s) => (s.id === id ? { ...s, status } : s)));
  };

  const handleGenerateCode = async () => {
    const trimmed = prompt.trim();
    if (!trimmed || generating) return;
    if (!activeModel) {
      addToast({
        type: "warning",
        title: "No configured AI model",
        description: "Add an API key in Settings -> AI Provider first.",
      });
      return;
    }
    if (!selectedProject?.folder_path) {
      addToast({
        type: "warning",
        title: "Select a project with a local folder",
        description: "Initialize a folder in Projects first.",
      });
      return;
    }

    setChatTurns((prev) => [...prev, { id: crypto.randomUUID(), role: "user", text: trimmed }]);
    setPrompt("");
    persistProjectPatch(selectedProject.id, { draftPrompt: "" });
    api.saveProjectAiMessage(selectedProject.id, "user", trimmed, 0, activeModel.model).catch(() => {});

    // Direct run intent: execute existing/known run command instead of regenerating a full file plan
    if (/^(now\s+run|run(\s+it|\s+now|\s+app|\s+server|\s+tests?)?|start\s+(dev|server|app)|execute)$/i.test(trimmed)) {
      const candidateCmd =
        (planResult?.run_command || "").trim() ||
        (runCmd || "").trim() ||
        (files.some((f) => !f.is_dir && f.relative_path === "package.json") ? "npm run build" : "");
      if (candidateCmd) {
        setShowTerminal(true);
        setChatTurns((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            text: `Running \`${candidateCmd}\` in the integrated terminal.`,
          },
        ]);
        void handleRunCommand(candidateCmd);
        return;
      }
    }

    const reqId = ++generationIdRef.current;
    setGenerating(true);
    setProgressSteps([
      { id: "scan", label: "Scanning workspace tree, manifests & active file", status: "running" },
      {
        id: "ai",
        label: `${agentMode === "planning" ? "Planning & generating" : "Fast coding"} with ${activeModel.label}`,
        status: "pending",
      },
      { id: "parse", label: "Validating non-conflicting file diff & command", status: "pending" },
    ]);

    try {
      const treeSample = files
        .filter((f) => !f.is_dir)
        .slice(0, 80)
        .map((f) => f.relative_path)
        .join("\n");

      const manifestCandidates = ["package.json", "requirements.txt", "pyproject.toml", "Cargo.toml", "tsconfig.json"];
      const manifestPaths = manifestCandidates.filter((m) => files.some((f) => !f.is_dir && f.relative_path === m)).slice(0, 3);
      const manifestContents = (
        await Promise.all(
          manifestPaths.map(async (rel) => {
            try {
              const txt = await api.readProjectFile(selectedProject.folder_path!, rel);
              return `--- ${rel} ---\n${txt.slice(0, 1400)}`;
            } catch {
              return "";
            }
          }),
        )
      )
        .filter(Boolean)
        .join("\n\n");

      if (reqId !== generationIdRef.current) return;
      updateStep("scan", "done");
      updateStep("ai", "running");

      const systemPrompt = `You are Blue Wizard inside Cauldron Code Studio: an expert, surgical full-stack software engineer.
Mode: ${agentMode === "planning" ? "Plan architecture steps thoroughly, then output complete non-conflicting files" : "Fast, minimal, non-conflicting implementation"}.
Conversational vs Code-Edit rule:
- If the user is greeting you ("hi", "hello"), asking a general question, or asking for an explanation WITHOUT requesting file edits: set "intent": "chat", write a direct, natural human response in "reply" speaking in first person as Blue Wizard (NEVER write third-person instructions like "Respond to user greeting..."), and leave "steps": [] and "files": [].
- If the user asks to build, modify, debug, or write code/tests: set "intent": "edit", write a clear summary in "plan_summary", and follow the engineering rules below:
  1. Match the exact language, framework, imports, and folder structure already in the workspace.
  2. Never create duplicate or conflicting files/routes/symbols, and preserve existing exports and working code when modifying a file ("action": "modify").
  3. Only include files that actually need creation or modification; provide complete, runnable file contents (no "... existing code" placeholders).
  4. The integrated terminal auto-activates project-local .venv/Scripts and node_modules/.bin. If adding dependencies, include installing them in run_command.
Return ONLY valid JSON matching:
{
  "intent": "chat" | "edit",
  "reply": "direct conversational answer when intent is chat",
  "plan_summary": "concise summary when intent is edit",
  "steps": ["step 1", "step 2"],
  "files": [
    { "relative_path": "src/example.ts", "action": "create", "content": "complete working file content" }
  ],
  "run_command": "optional test/build command"
}`;

      const recentHistory = chatTurns
        .slice(-6)
        .map((t) => `${t.role === "user" ? "User" : "Assistant"}: ${t.text.slice(0, 500)}`)
        .join("\n");

      const lastTerm = terminalEntries[terminalEntries.length - 1];
      const termContext = lastTerm
        ? `\nLast terminal command: ${lastTerm.cmd} (${lastTerm.ok ? "OK" : "FAILED"})\n${lastTerm.text.slice(0, 1500)}`
        : "";

      const isSensitiveFile = /(^|\/)(\.env(\..+)?|credentials\.json|secrets?\.(json|ya?ml|toml)|id_rsa.*)$|\.(pem|key|pfx|p12)$/i.test(
        activeFilePath,
      );
      const safeActiveContent = !activeFilePath
        ? "(none)"
        : isSensitiveFile
          ? "[REDACTED: sensitive secret/key file contents are not sent to external AI providers]"
          : editorContent.slice(0, 4500);

      const userPrompt = `Project: ${selectedProject.name}
Existing files:
${treeSample || "(empty workspace)"}
${manifestContents ? `\nProject manifests:\n${manifestContents}\n` : ""}
Open file (${activeFilePath || "none"}):
${safeActiveContent}${termContext}
${recentHistory ? `\nRecent conversation:\n${recentHistory}\n` : ""}
Request:
${trimmed}`;

      if (!activeModel) {
        addToast({
          type: "warning",
          title: "No configured AI model",
          description: "Add an API key in Settings -> AI Provider first.",
        });
        setGenerating(false);
        return;
      }

      const aiResp = await api.runAiCompletion({
        provider: activeModel.provider,
        model: activeModel.model,
        base_url: activeModel.baseUrl,
        system_prompt: systemPrompt,
        user_prompt: userPrompt,
        temperature: 0.2,
        json_mode: true,
      });

      if (reqId !== generationIdRef.current) return;
      updateStep("ai", "done");
      updateStep("parse", "running");

      const parsed = parseCodeStudioAiResponse(aiResp.content);
      setPlanResult(parsed);
      if (parsed.run_command) {
        setRunCmd(parsed.run_command);
        persistProjectPatch(selectedProject.id, { runCmd: parsed.run_command });
      }
      updateStep("parse", "done");
      if (parsed.files.length > 0) setCenterTab("proposed");

      setChatTurns((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: parsed.plan_summary,
          modelLabel: activeModel.label,
          plan: parsed,
        },
      ]);

      await api
        .saveProjectAiMessage(
          selectedProject.id,
          "assistant",
          parsed.plan_summary,
          aiResp.tokens_used,
          aiResp.model
        )
        .catch(() => {});
    } catch (err) {
      if (reqId !== generationIdRef.current) return;
      setProgressSteps((prev) =>
        prev.map((s) => (s.status === "running" ? { ...s, status: "error" } : s))
      );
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
      setChatTurns((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: isModelIssue
            ? `${activeModel.label} is currently unavailable (${errStr.slice(0, 120)}). Choose below whether you need this model or want to answer with ${fallback?.label ?? "an available model"}.`
            : `Error: ${errStr}`,
          modelLabel: activeModel.label,
        },
      ]);
      addToast({ type: "error", title: "Generation failed", description: errStr.slice(0, 140) });
    } finally {
      if (reqId === generationIdRef.current) {
        setGenerating(false);
      }
    }
  };

  const applyProposedFiles = async (targetFiles: GeneratedCodeFile[]) => {
    if (!selectedProject?.folder_path || targetFiles.length === 0) return;
    setApplying(true);
    try {
      const res = await api.writeProjectFilesBatch(
        selectedProject.folder_path,
        targetFiles.map((f) => ({ relative_path: f.relative_path, content: f.content })),
        true
      );
      addToast({
        type: "success",
        title: `Applied ${res.created_files.length} file(s) to disk`,
        description: selectedProject.folder_path,
      });
      await loadTree();
      const editedCurrent = targetFiles.find((f) => f.relative_path === activeFilePath);
      if (editedCurrent) {
        await openFile(editedCurrent.relative_path);
        setCenterTab("editor");
      } else if (targetFiles[0]) {
        await openFile(targetFiles[0].relative_path);
      }
    } catch (err) {
      addToast({ type: "error", title: "Failed to apply files", description: String(err) });
    } finally {
      setApplying(false);
    }
  };

  const activeTermCwd = termCwd || selectedProject?.folder_path || "";

  useEffect(() => {
    setTermCwd(selectedProject?.folder_path ?? "");
    setTerminalEntries([]);
  }, [selectedProject?.folder_path]);

  useEffect(() => {
    termEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [terminalEntries, runningCmd]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "`") {
        e.preventDefault();
        setShowTerminal((prev) => {
          const next = !prev;
          if (next) setTimeout(() => termInputRef.current?.focus(), 40);
          return next;
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const formatTermPrompt = (cwd: string) => {
    const leaf = cwd.split(/[/\\]+/).filter(Boolean).pop() || cwd || "workspace";
    if (shellType === "powershell") return `PS ${cwd || leaf}>`;
    if (shellType === "cmd") return `${cwd || leaf}>`;
    if (shellType === "zsh") return `${leaf} %`;
    return `${leaf} $`;
  };

  const handleRunCommand = async (overrideCmd?: string) => {
    const cmdToRun = (overrideCmd ?? runCmd).trim();
    if (!activeTermCwd || !cmdToRun) return;
    if (!overrideCmd) setRunCmd("");
    setCmdHistory((prev) => [cmdToRun, ...prev.filter((x) => x !== cmdToRun)].slice(0, 50));
    setHistoryIdx(-1);

    if (cmdToRun === "clear" || cmdToRun === "cls") {
      setTerminalEntries([]);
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
      setTerminalEntries((prev) => [
        ...prev,
        { id: crypto.randomUUID(), cwd: activeTermCwd, cmd: cmdToRun, ok: true, text: "" },
      ]);
      setTimeout(() => termInputRef.current?.focus(), 20);
      return;
    }

    setRunningCmd(true);
    try {
      const res = await api.runUserTerminalCommand(shellType, activeTermCwd, cmdToRun);
      const output = (res.stdout || res.stderr || "").trimEnd();
      setTerminalEntries((prev) => [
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
    } catch (err) {
      setTerminalEntries((prev) => [
        ...prev,
        { id: crypto.randomUUID(), cwd: activeTermCwd, cmd: cmdToRun, ok: false, text: String(err) },
      ]);
    } finally {
      setRunningCmd(false);
      setTimeout(() => termInputRef.current?.focus(), 20);
    }
  };

  const handleAutoSetupEnv = () => {
    const hasPy = files.some((f) => f.relative_path.endsWith("requirements.txt"));
    const hasNode = files.some((f) => f.relative_path.endsWith("package.json"));
    const pyCmd =
      isMac || shellType === "zsh" || shellType === "gitbash"
        ? "python3 -m venv .venv && .venv/bin/pip install -r requirements.txt"
        : "python -m venv .venv; .venv\\Scripts\\pip install -r requirements.txt";
    const cmd = hasPy ? pyCmd : hasNode ? "npm install" : "";
    if (!cmd) {
      addToast({ type: "info", title: "No requirements.txt or package.json found" });
      return;
    }
    openConfirm({
      title: "Setup Environment & Install Dependencies?",
      description: `Runs "${cmd}" inside ${activeTermCwd}.`,
      confirmLabel: "Install Dependencies",
      onConfirm: () => handleRunCommand(cmd),
    });
  };

  const handleScaffoldApp = async (tpl: AppScaffoldTemplate) => {
    if (!selectedProject?.folder_path) {
      addToast({
        type: "warning",
        title: "No local folder for selected project",
        description: "Initialize a folder in Projects -> Files tab first.",
      });
      return;
    }
    setApplying(true);
    try {
      const res = await api.writeProjectFilesBatch(selectedProject.folder_path, tpl.files, false);
      setRunCmd(tpl.testCmd);
      addToast({
        type: "success",
        title: `Scaffolded ${tpl.name}`,
        description: `Created ${res.created_files.length} files (${res.skipped_existing_files.length} skipped).`,
      });
      await loadTree();
      if (tpl.files[0]) await openFile(tpl.files[0].relative_path);
    } catch (err) {
      addToast({ type: "error", title: "Scaffold failed", description: String(err) });
    } finally {
      setApplying(false);
    }
  };

  const isNoisePath = (rel: string) =>
    rel === ".git" ||
    rel.startsWith(".git/") ||
    rel === "node_modules" ||
    rel.startsWith("node_modules/") ||
    rel === ".cauldron_sandbox" ||
    rel.startsWith(".cauldron_sandbox/") ||
    rel === "dist" ||
    rel.startsWith("dist/") ||
    rel === "target" ||
    rel.startsWith("target/") ||
    rel === "__pycache__" ||
    rel.startsWith("__pycache__/");

  const fileList = files
    .filter((f) => !f.is_dir && f.exists && (fileFilter.trim() || !isNoisePath(f.relative_path)))
    .filter((f) => !fileFilter.trim() || f.relative_path.toLowerCase().includes(fileFilter.toLowerCase()));
  const treePaths = useMemo(() => {
    const q = fileFilter.trim().toLowerCase();
    return files
      .filter((f) => f.exists && (q || !isNoisePath(f.relative_path)))
      .filter((f) => !q || f.relative_path.toLowerCase().includes(q))
      .map((f) => (f.is_dir ? `${f.relative_path}/` : f.relative_path));
  }, [files, fileFilter]);
  const explorerTree = useMemo(() => buildFileTree(treePaths), [treePaths]);
  const highlightedCode = useMemo(() => highlightCodeTokens(editorContent), [editorContent]);

  const toggleFolder = (folderPath: string, depth: number) => {
    setExpandedFolders((prev) => {
      const current = prev[folderPath] ?? depth === 0;
      return { ...prev, [folderPath]: !current };
    });
  };
  const handleCollapseAll = () => {
    const collapsed: Record<string, boolean> = {};
    for (const f of files) {
      if (f.is_dir) collapsed[f.relative_path.replace(/\\/g, "/")] = false;
    }
    setExpandedFolders(collapsed);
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
      await loadTree();
      if (creatingEntry.kind === "file") {
        openFile(rel);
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
      if (activeFilePath === oldPath) {
        setActiveFilePath(newRel);
      }
      await loadTree();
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
          if (activeFilePath === relPath || (isDir && activeFilePath.startsWith(`${relPath}/`))) {
            setActiveFilePath("");
            setEditorContent("");
            setSavedContent("");
          }
          await loadTree();
        } catch (err) {
          addToast({ type: "error", title: "Delete failed", description: String(err) });
        }
      },
    });
  };
  const getFileIconColor = (name: string) => {
    const lower = name.toLowerCase();
    if (lower.endsWith(".py")) return "text-[#2DD4BF]";
    if (lower.endsWith(".ts") || lower.endsWith(".tsx")) return "text-sky-400";
    if (lower.endsWith(".js") || lower.endsWith(".jsx")) return "text-amber-300";
    if (lower.endsWith(".json") || lower.endsWith(".yaml") || lower.endsWith(".yml")) return "text-amber-400";
    if (lower.endsWith(".md")) return "text-emerald-400";
    if (lower.endsWith(".rs") || lower.endsWith(".toml")) return "text-orange-400";
    return "text-[var(--text-muted)]";
  };
  const renderExplorerNodes = (nodes: ExplorerTreeNode[], depth = 0): React.ReactNode =>
    nodes.map((node) => {
      const isRenaming = renamingPath === node.path;
      if (node.isDir) {
        const isOpen = fileFilter.trim() ? true : (expandedFolders[node.path] ?? depth === 0);
        return (
          <div key={`dir:${node.path}`}>
            <div
              style={{ paddingLeft: `${depth * 12 + 4}px` }}
              className="group flex items-center justify-between gap-1 pr-1 py-0.5 rounded font-mono text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--bg)]"
            >
              {isRenaming ? (
                <input
                  autoFocus
                  value={renamingValue}
                  onChange={(e) => setRenamingValue(e.target.value)}
                  onBlur={() => handleCommitRename(node.path)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleCommitRename(node.path);
                    if (e.key === "Escape") setRenamingPath(null);
                  }}
                  className="flex-1 min-w-0 bg-[var(--surface)] border border-[var(--primary)] rounded px-1.5 py-0.5 text-[11px] text-[var(--text)] focus:outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => toggleFolder(node.path, depth)}
                  className="flex-1 min-w-0 text-left py-0.5 flex items-center gap-1 cursor-pointer"
                >
                  {isOpen ? (
                    <ChevronDown className="w-3 h-3 shrink-0 opacity-75" />
                  ) : (
                    <ChevronRight className="w-3 h-3 shrink-0 opacity-75" />
                  )}
                  {isOpen ? (
                    <FolderOpen className="w-3.5 h-3.5 shrink-0 text-[#A78BFA]" />
                  ) : (
                    <Folder className="w-3.5 h-3.5 shrink-0 text-[#A78BFA]/80" />
                  )}
                  <span className="truncate font-medium text-[var(--text)]">{node.name}</span>
                </button>
              )}
              {!isRenaming && (
                <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => startCreateEntry("file", node.path)}
                    className="p-0.5 rounded hover:bg-[var(--surface)] text-[var(--text-muted)] hover:text-[#2DD4BF] cursor-pointer"
                    title="New File inside folder"
                  >
                    <FilePlus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => startCreateEntry("folder", node.path)}
                    className="p-0.5 rounded hover:bg-[var(--surface)] text-[var(--text-muted)] hover:text-[#A78BFA] cursor-pointer"
                    title="New Subfolder"
                  >
                    <FolderPlus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingPath(node.path);
                      setRenamingValue(node.name);
                    }}
                    className="p-0.5 rounded hover:bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                    title="Rename Folder"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteEntry(node.path, true)}
                    className="p-0.5 rounded hover:bg-[var(--surface)] text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                    title="Delete Folder"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
            {isOpen && (
              <div className="border-l border-[var(--border)]/50 ml-2.5">
                {creatingEntry && creatingEntry.baseDir === node.path && (
                  <form onSubmit={handleSubmitCreateEntry} className="px-2 py-1">
                    <input
                      autoFocus
                      value={creatingName}
                      onChange={(e) => setCreatingName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") setCreatingEntry(null);
                      }}
                      placeholder={creatingEntry.kind === "folder" ? "subfolder..." : "filename.ts..."}
                      className="w-full bg-[var(--surface)] border border-[var(--primary)] rounded px-1.5 py-0.5 font-mono text-[11px] text-[var(--text)] focus:outline-none"
                    />
                  </form>
                )}
                {renderExplorerNodes(node.children, depth + 1)}
              </div>
            )}
          </div>
        );
      }
      return (
        <div
          key={`file:${node.path}`}
          style={{ paddingLeft: `${depth * 12 + 16}px` }}
          className={`group flex items-center justify-between gap-1 pr-1 py-0.5 rounded font-mono text-[11px] ${
            activeFilePath === node.path
              ? "bg-[var(--accent)] text-[var(--primary)] font-medium"
              : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--bg)]"
          }`}
        >
          {isRenaming ? (
            <input
              autoFocus
              value={renamingValue}
              onChange={(e) => setRenamingValue(e.target.value)}
              onBlur={() => handleCommitRename(node.path)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCommitRename(node.path);
                if (e.key === "Escape") setRenamingPath(null);
              }}
              className="flex-1 min-w-0 bg-[var(--surface)] border border-[var(--primary)] rounded px-1.5 py-0.5 text-[11px] text-[var(--text)] focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => openFile(node.path)}
              className="flex-1 min-w-0 text-left py-0.5 truncate flex items-center gap-1.5 cursor-pointer"
              title={node.path}
            >
              <FileCode2 className={`w-3.5 h-3.5 shrink-0 ${getFileIconColor(node.name)}`} />
              <span className="truncate">{node.name}</span>
            </button>
          )}
          {!isRenaming && (
            <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setRenamingPath(node.path);
                  setRenamingValue(node.name);
                }}
                className="p-0.5 rounded hover:bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                title="Rename File"
              >
                <Pencil className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => handleDeleteEntry(node.path, false)}
                className="p-0.5 rounded hover:bg-[var(--surface)] text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                title="Delete File"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      );
    });
  const lineCount = Math.max(1, editorContent.split("\n").length);

  return (
    <div className="p-2.5 sm:p-3 w-full h-[calc(100vh-3rem)] flex flex-col gap-2 overflow-hidden">
      {/* Multi-Project Quick Tabs + Antigravity IDE Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl glass-panel shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1 overflow-x-auto">
          <div className="flex items-center gap-1.5 shrink-0">
            <Code2 className="w-4 h-4 text-[var(--primary)]" />
            <span className="text-xs font-semibold">Code Studio</span>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto py-0.5">
            {Array.from(
              projects
                .reduce((acc, p) => {
                  const key = p.name.trim().toLowerCase() || p.id;
                  const existing = acc.get(key);
                  if (!existing || p.id === selectedProjectId || (!existing.folder_path && p.folder_path)) {
                    acc.set(key, p);
                  }
                  return acc;
                }, new Map<string, Project>())
                .values()
            )
              .slice(0, 6)
              .map((p) => (
                <button
                  key={p.id}
                  onClick={() => setGlobalProjectId(p.id)}
                  className={`px-2.5 py-1 rounded text-[11px] whitespace-nowrap cursor-pointer border transition-colors ${
                    selectedProjectId === p.id
                      ? "bg-[var(--accent)] border-[var(--primary)]/50 text-[var(--primary)] font-medium"
                      : "bg-[var(--bg)] border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {p.name}
                </button>
              ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setShowExplorer((v) => !v)}
            className={`p-1.5 rounded border cursor-pointer ${
              showExplorer ? "border-[var(--primary)] text-[var(--primary)]" : "border-[var(--border)] text-[var(--text-muted)]"
            }`}
            title="Toggle Explorer"
          >
            <PanelLeft className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setShowTerminal((v) => !v)}
            className={`p-1.5 rounded border cursor-pointer ${
              showTerminal ? "border-[var(--primary)] text-[var(--primary)]" : "border-[var(--border)] text-[var(--text-muted)]"
            }`}
            title="Toggle Terminal"
          >
            <PanelBottom className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setShowAgent((v) => !v)}
            className={`p-1.5 rounded border cursor-pointer ${
              showAgent ? "border-[var(--primary)] text-[var(--primary)]" : "border-[var(--border)] text-[var(--text-muted)]"
            }`}
            title="Toggle Blue Wizard"
          >
            <PanelRight className="w-3.5 h-3.5" />
          </button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setGitHelpOpen(true)}
            title="GitHub History Tree & Command Helpbook"
          >
            <GitBranch className="w-3.5 h-3.5" />
            Git Help
          </Button>
          {!hasAiKey && (
            <Button size="sm" variant="outline" onClick={() => navigate("settings")}>
              Add Key
            </Button>
          )}
          {selectedProject?.folder_path && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => api.openProjectFolder(selectedProject.folder_path)}
              title="Open project folder"
            >
              <FolderOpen className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Responsive Split Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden gap-2 lg:gap-0">
        {/* LEFT EXPLORER */}
        {showExplorer && maximizedPane === "none" && (
          <>
            <div
              style={{ width: undefined }}
              className="lg:w-[var(--exp-w)] shrink-0 rounded-[6px] glass-panel border border-[var(--border)] p-2.5 flex flex-col min-h-[180px] lg:min-h-0 text-xs"
              ref={(el) => {
                if (el) el.style.setProperty("--exp-w", `${explorerWidth}px`);
              }}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  Explorer ({fileList.length})
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startCreateEntry("file", "")}
                    disabled={!selectedProject?.folder_path}
                    className="p-0.5 rounded text-[var(--text-muted)] hover:text-[#2DD4BF] cursor-pointer disabled:opacity-40"
                    title="New File..."
                  >
                    <FilePlus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => startCreateEntry("folder", "")}
                    disabled={!selectedProject?.folder_path}
                    className="p-0.5 rounded text-[var(--text-muted)] hover:text-[#A78BFA] cursor-pointer disabled:opacity-40"
                    title="New Folder..."
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleCollapseAll}
                    className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                    title="Collapse Folders in Explorer"
                  >
                    <ChevronsDownUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => loadTree()}
                    className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                    title="Refresh Explorer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingTree ? "animate-spin" : ""}`} />
                  </button>
                </div>
              </div>

              <div className="relative mb-1.5">
                <Search className="w-3 h-3 text-[var(--text-muted)] absolute left-2 top-1/2 -translate-y-1/2" />
                <Input
                  className="pl-6 h-7 text-[11px]"
                  value={fileFilter}
                  onChange={(e) => setFileFilter(e.target.value)}
                  placeholder="Filter files..."
                />
              </div>

              {creatingEntry && creatingEntry.baseDir === "" && (
                <form onSubmit={handleSubmitCreateEntry} className="mb-1.5">
                  <input
                    autoFocus
                    value={creatingName}
                    onChange={(e) => setCreatingName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") setCreatingEntry(null);
                    }}
                    placeholder={creatingEntry.kind === "folder" ? "folder/name..." : "src/newFile.ts..."}
                    className="w-full bg-[var(--surface)] border border-[var(--primary)] rounded px-2 py-1 font-mono text-[11px] text-[var(--text)] focus:outline-none"
                  />
                </form>
              )}

              <div className="flex-1 overflow-y-auto space-y-0.5 pr-1">
                {loadingTree ? (
                  <div className="space-y-1.5 animate-pulse py-2">
                    <div className="h-3.5 bg-[var(--bg)] rounded w-4/5" />
                    <div className="h-3.5 bg-[var(--bg)] rounded w-3/5" />
                    <div className="h-3.5 bg-[var(--bg)] rounded w-5/6" />
                  </div>
                ) : explorerTree.length === 0 ? (
                  <p className="text-[11px] text-[var(--text-muted)] py-4 text-center">No files</p>
                ) : (
                  renderExplorerNodes(explorerTree)
                )}
              </div>
            </div>

            {/* Explorer <-> Center Resize Handle */}
            <div
              onMouseDown={startResizeX(explorerWidth, 170, 420, false, setExplorerWidth)}
              className="hidden lg:flex w-2 cursor-col-resize items-center justify-center group shrink-0"
              title="Drag to resize Explorer"
            >
              <div className="w-0.5 h-10 rounded bg-[var(--border)] group-hover:bg-[var(--primary)]" />
            </div>
          </>
        )}

        {/* CENTER EDITOR + TERMINAL */}
        {(maximizedPane === "none" || maximizedPane === "editor" || maximizedPane === "terminal") && (
          <div className="flex-1 min-w-0 min-h-[320px] lg:min-h-0 rounded-[6px] glass-panel border border-[var(--border)] flex flex-col text-xs overflow-hidden">
            {maximizedPane !== "terminal" && (
              <>
                <div className="flex items-center justify-between px-2 py-1 bg-[var(--surface)]/60 border-b border-[var(--border)] shrink-0 gap-2">
                  <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto">
                    {openTabs.length === 0 ? (
                      <button
                        onClick={() => setCenterTab("editor")}
                        className={`px-2.5 py-1 rounded text-[11px] font-mono cursor-pointer flex items-center gap-1.5 shrink-0 ${
                          centerTab === "editor"
                            ? "bg-[var(--bg)] text-[var(--text)] border border-[var(--border)]"
                            : "text-[var(--text-muted)]"
                        }`}
                      >
                        <span>Welcome</span>
                      </button>
                    ) : (
                      openTabs.map((tabPath) => {
                        const isTabActive = centerTab === "editor" && activeFilePath === tabPath;
                        const buf = tabBuffers[tabPath];
                        const tabDirty = isTabActive
                          ? isDirty
                          : Boolean(buf && buf.content !== buf.savedContent);
                        const leaf = tabPath.split("/").pop() || tabPath;
                        return (
                          <div
                            key={tabPath}
                            onClick={() => void openFile(tabPath)}
                            title={tabPath}
                            className={`group px-2.5 py-1 rounded text-[11px] font-mono cursor-pointer flex items-center gap-1.5 shrink-0 border transition-colors ${
                              isTabActive
                                ? "bg-[var(--bg)] text-[var(--text)] border-[var(--primary)]/50 font-medium"
                                : "bg-transparent border-transparent text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--bg)]/50"
                            }`}
                          >
                            <span className="truncate max-w-[140px]">{leaf}</span>
                            {tabDirty && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />}
                            <button
                              type="button"
                              onClick={(e) => closeTab(tabPath, e)}
                              className="opacity-60 hover:opacity-100 hover:text-rose-400 p-0.5 rounded cursor-pointer"
                              title="Close tab"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        );
                      })
                    )}
                    <button
                      onClick={() => setCenterTab("proposed")}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer shrink-0 border ${
                        centerTab === "proposed"
                          ? "bg-[var(--bg)] text-[var(--primary)] border-[var(--border)]"
                          : "border-transparent text-[var(--text-muted)] hover:text-[var(--text)]"
                      }`}
                    >
                      Changes ({planResult?.files.length ?? 0})
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {centerTab === "editor" && activeFilePath && (
                      <Button size="sm" onClick={saveCurrentFile} disabled={savingFile || !isDirty}>
                        {savingFile ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                        Save
                      </Button>
                    )}
                    {centerTab === "proposed" && planResult && planResult.files.length > 0 && (
                      <Button size="sm" onClick={() => applyProposedFiles(planResult.files)} disabled={applying}>
                        {applying ? <Loader2 className="w-3 h-3 animate-spin" /> : <FolderPlus className="w-3 h-3" />}
                        Accept All
                      </Button>
                    )}
                    <button
                      onClick={() => setMaximizedPane((m) => (m === "editor" ? "none" : "editor"))}
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                      title={maximizedPane === "editor" ? "Restore layout" : "Expand Editor"}
                    >
                      {maximizedPane === "editor" ? (
                        <Minimize2 className="w-3.5 h-3.5" />
                      ) : (
                        <Maximize2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Code Area */}
                <div className="flex-1 min-h-0 overflow-auto bg-[var(--bg)]">
                  {centerTab === "editor" ? (
                    loadingFile ? (
                      <div className="space-y-2 p-4 animate-pulse">
                        <div className="h-3.5 bg-[var(--surface)] rounded w-1/3" />
                        <div className="h-3.5 bg-[var(--surface)] rounded w-5/6" />
                        <div className="h-3.5 bg-[var(--surface)] rounded w-2/3" />
                      </div>
                    ) : activeFilePath ? (
                      <div className="flex min-h-full bg-[var(--bg)] font-mono text-[12px] leading-5">
                        <div className="select-none py-3 px-2.5 text-right text-[var(--text-muted)] opacity-60 border-r border-[var(--border)] bg-[var(--surface)]/40 shrink-0">
                          {Array.from({ length: lineCount }, (_, i) => (
                            <div key={i}>{i + 1}</div>
                          ))}
                        </div>
                        <div className="relative flex-1 min-w-0 min-h-[240px]">
                          <pre
                            ref={editorPreRef}
                            aria-hidden="true"
                            className="m-0 p-3 font-mono text-[12px] leading-5 whitespace-pre overflow-hidden pointer-events-none text-[var(--text)]"
                          >
                            {highlightedCode}
                          </pre>
                          <textarea
                            value={editorContent}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setEditorContent(nextVal);
                              if (activeFilePath) {
                                setTabBuffers((prev) => ({
                                  ...prev,
                                  [activeFilePath]: {
                                    content: nextVal,
                                    savedContent: prev[activeFilePath]?.savedContent ?? savedContent,
                                  },
                                }));
                              }
                            }}
                            onScroll={(e) => {
                              if (editorPreRef.current) {
                                editorPreRef.current.scrollTop = e.currentTarget.scrollTop;
                                editorPreRef.current.scrollLeft = e.currentTarget.scrollLeft;
                              }
                            }}
                            onKeyDown={(e) => {
                              if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
                                e.preventDefault();
                                saveCurrentFile();
                              } else if (e.key === "Tab") {
                                e.preventDefault();
                                const el = e.currentTarget;
                                const start = el.selectionStart;
                                const end = el.selectionEnd;
                                const next = `${editorContent.slice(0, start)}  ${editorContent.slice(end)}`;
                                setEditorContent(next);
                                requestAnimationFrame(() => {
                                  el.selectionStart = el.selectionEnd = start + 2;
                                });
                              }
                            }}
                            spellCheck={false}
                            wrap="off"
                            className="absolute inset-0 w-full h-full p-3 bg-transparent text-transparent caret-[var(--text)] selection:bg-[var(--primary)]/25 font-mono text-[12px] leading-5 whitespace-pre overflow-auto focus:outline-none resize-none"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center text-[var(--text-muted)] p-8 text-center space-y-2">
                        <Code2 className="w-8 h-8 opacity-30" />
                        <div className="text-xs font-medium text-[var(--text)]">
                          {selectedProject ? `Active Project: ${selectedProject.name}` : "Ready to build"}
                        </div>
                        <p className="text-[11px] max-w-sm">
                          Switch between projects above, drag pane dividers to resize, or prompt Blue Wizard.
                        </p>
                      </div>
                    )
                  ) : !planResult ? (
                    <div className="h-full flex items-center justify-center text-[var(--text-muted)] p-6">
                      No AI edits queued yet.
                    </div>
                  ) : (
                    <div className="p-3 space-y-3">
                      <div className="p-2.5 rounded bg-[var(--surface)] border border-[var(--border)]">
                        <div className="font-semibold">{planResult.plan_summary}</div>
                      </div>
                      {planResult.files.map((f) => (
                        <div key={f.relative_path} className="p-2.5 rounded bg-[var(--surface)] border border-[var(--border)] space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-[var(--primary)]">{f.relative_path}</span>
                            <div className="flex items-center gap-1.5">
                              <Badge variant={f.action === "modify" ? "warning" : "success"}>{f.action}</Badge>
                              <Button size="sm" variant="outline" onClick={() => applyProposedFiles([f])}>
                                Accept
                              </Button>
                            </div>
                          </div>
                          <pre className="p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] font-mono text-[11px] leading-5 max-h-48 overflow-auto text-[var(--text)]">
                            {highlightCodeTokens(f.content)}
                          </pre>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Terminal Resize Handle & Drawer */}
            {(showTerminal || maximizedPane === "terminal") && (
              <>
                {maximizedPane === "none" && (
                  <div
                    onMouseDown={startResizeTerminal}
                    className="h-1.5 cursor-row-resize bg-[var(--border)]/40 hover:bg-[var(--primary)] transition-colors shrink-0"
                    title="Drag to resize Terminal"
                  />
                )}
                <div
                  style={maximizedPane === "terminal" ? undefined : { height: `${terminalHeight}px` }}
                  className={`${
                    maximizedPane === "terminal" ? "flex-1" : "shrink-0"
                  } bg-[var(--bg)] text-[var(--text)] flex flex-col min-h-[120px] border-t border-[var(--border)]`}
                >
                  {/* VS Code / Antigravity Terminal Header Bar */}
                  <div className="flex items-center justify-between gap-2 px-3 py-1 bg-[var(--surface)] border-b border-[var(--border)] shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-[11px] font-mono font-semibold text-[var(--text)] border-b-2 border-[var(--primary)] pb-0.5 flex items-center gap-1.5 shrink-0">
                        <Terminal className="w-3 h-3 text-[var(--primary)]" />
                        TERMINAL
                      </span>
                      <span className="text-[10px] font-mono text-[var(--text-muted)] truncate hidden sm:inline">
                        {shellType === "powershell" ? "pwsh" : shellType === "cmd" ? "cmd" : shellType === "zsh" ? "zsh" : "bash"} — {activeTermCwd}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Select
                        className="w-26 h-6 text-[10px]"
                        value={shellType}
                        onChange={(e) => {
                          const nextShell = e.target.value as "powershell" | "cmd" | "gitbash" | "zsh";
                          setShellType(nextShell);
                          if (selectedProjectId) persistProjectPatch(selectedProjectId, { shellType: nextShell });
                          setTimeout(() => termInputRef.current?.focus(), 20);
                        }}
                      >
                        <option value="powershell">PowerShell</option>
                        <option value="cmd">CMD</option>
                        <option value="gitbash">Git Bash / Bash</option>
                        <option value="zsh">Zsh (macOS)</option>
                      </Select>
                      <button
                        type="button"
                        onClick={handleAutoSetupEnv}
                        disabled={runningCmd || !activeTermCwd}
                        className="px-2 py-0.5 rounded-[4px] border border-[var(--border)] text-[10px] font-mono text-[#2DD4BF] hover:border-[#2DD4BF] cursor-pointer disabled:opacity-40"
                        title="Create .venv / install requirements.txt or npm install"
                      >
                        Setup Env
                      </button>
                      {terminalEntries.length > 0 && !terminalEntries[terminalEntries.length - 1].ok && (
                        <button
                          type="button"
                          onClick={() => {
                            const last = terminalEntries[terminalEntries.length - 1];
                            setPrompt(`Fix this terminal failure for "${last.cmd}":\n${last.text.slice(0, 600)}`);
                          }}
                          className="px-2 py-0.5 rounded-[4px] bg-[#8B5CF6]/15 border border-[#8B5CF6]/40 text-[10px] font-mono text-[#C4B5FD] hover:bg-[#8B5CF6]/25 cursor-pointer"
                        >
                          Fix with AI
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setTerminalEntries([]);
                          setTimeout(() => termInputRef.current?.focus(), 20);
                        }}
                        className="px-1.5 py-0.5 rounded-[4px] text-[10px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                        title="Clear terminal (Ctrl+L)"
                      >
                        Clear
                      </button>
                      <button
                        onClick={() => setMaximizedPane((m) => (m === "terminal" ? "none" : "terminal"))}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                        title={maximizedPane === "terminal" ? "Restore layout" : "Maximize Terminal"}
                      >
                        {maximizedPane === "terminal" ? (
                          <Minimize2 className="w-3.5 h-3.5" />
                        ) : (
                          <Maximize2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMaximizedPane("none");
                          setShowTerminal(false);
                        }}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer text-[11px] leading-none"
                        title="Close Terminal (Ctrl+`)"
                      >
                        ×
                      </button>
                    </div>
                  </div>

                  {/* Unified Interactive Terminal Surface (click anywhere to type at prompt) */}
                  <div
                    onClick={() => termInputRef.current?.focus()}
                    className="flex-1 overflow-y-auto px-3 py-2 font-mono text-[12px] leading-5 cursor-text select-text bg-[var(--bg)] text-[var(--text)]"
                  >
                    <div className="text-[11px] text-[var(--text-muted)] mb-1.5">
                      {shellType === "powershell"
                        ? "Windows PowerShell (Cauldron Integrated) · .venv & node_modules/.bin auto-activated · Ctrl+L clear · Tab autocomplete"
                        : shellType === "cmd"
                          ? "Command Prompt (Cauldron Integrated) · .venv & node_modules/.bin auto-activated"
                          : shellType === "zsh"
                            ? "macOS Zsh (Cauldron Integrated) · .venv & node_modules/.bin auto-activated · Ctrl+L clear · Tab autocomplete"
                            : "Bash (Cauldron Integrated) · .venv & node_modules/.bin auto-activated · Ctrl+L clear · Tab autocomplete"}
                    </div>

                    {terminalEntries.map((entry) => (
                      <div key={entry.id} className="mb-2 group">
                        <div className="flex items-baseline justify-between gap-2">
                          <div className="min-w-0 break-all">
                            <span className="text-teal-600 dark:text-[#2DD4BF] select-none">{formatTermPrompt(entry.cwd)} </span>
                            <span className="text-[var(--text)] font-medium">{entry.cmd}</span>
                          </div>
                          <span className="text-[10px] text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                            <span className={entry.ok ? "text-emerald-500" : "text-rose-500"}>●</span>
                            {entry.durationMs !== undefined ? ` ${entry.durationMs}ms` : ""}
                          </span>
                        </div>
                        {entry.text && (
                          <pre
                            className={`whitespace-pre-wrap break-words font-mono text-[12px] leading-5 mt-0.5 ${
                              entry.ok ? "text-[var(--text)] opacity-85" : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {entry.text}
                          </pre>
                        )}
                      </div>
                    ))}

                    {/* Live Inline Shell Prompt */}
                    {runningCmd ? (
                      <div className="flex items-center gap-2 text-[var(--text)]">
                        <span className="text-teal-600 dark:text-[#2DD4BF]">{formatTermPrompt(activeTermCwd)}</span>
                        <Loader2 className="w-3 h-3 animate-spin text-[var(--primary)]" />
                        <span className="text-[var(--text-muted)] text-[11px]">running...</span>
                        <button
                          type="button"
                          onClick={() => setRunningCmd(false)}
                          className="ml-2 px-1.5 py-0.5 rounded border border-[var(--border)] text-[10px] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] cursor-pointer"
                          title="Reset terminal busy indicator"
                        >
                          Reset
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center min-w-0">
                        <span className="text-teal-600 dark:text-[#2DD4BF] shrink-0 select-none mr-1.5">
                          {formatTermPrompt(activeTermCwd)}
                        </span>
                        <input
                          ref={termInputRef}
                          value={runCmd}
                          onChange={(e) => setRunCmd(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleRunCommand();
                            } else if (e.key === "ArrowUp") {
                              e.preventDefault();
                              if (cmdHistory.length > 0) {
                                const nextIdx = Math.min(cmdHistory.length - 1, historyIdx + 1);
                                setHistoryIdx(nextIdx);
                                setRunCmd(cmdHistory[nextIdx]);
                              }
                            } else if (e.key === "ArrowDown") {
                              e.preventDefault();
                              if (historyIdx > 0) {
                                const nextIdx = historyIdx - 1;
                                setHistoryIdx(nextIdx);
                                setRunCmd(cmdHistory[nextIdx]);
                              } else {
                                setHistoryIdx(-1);
                                setRunCmd("");
                              }
                            } else if (e.key === "Tab") {
                              e.preventDefault();
                              const parts = runCmd.split(/\s+/);
                              const last = parts[parts.length - 1] ?? "";
                              if (last) {
                                const match = files.find((f) =>
                                  f.relative_path.toLowerCase().startsWith(last.toLowerCase()),
                                );
                                if (match) {
                                  parts[parts.length - 1] = match.relative_path;
                                  setRunCmd(parts.join(" "));
                                }
                              }
                            } else if (e.ctrlKey && e.key.toLowerCase() === "l") {
                              e.preventDefault();
                              setTerminalEntries([]);
                            }
                          }}
                          disabled={!activeTermCwd}
                          spellCheck={false}
                          autoComplete="off"
                          aria-label="Integrated terminal prompt"
                          className="flex-1 min-w-0 bg-transparent text-[var(--text)] caret-[var(--primary)] font-mono text-[12px] leading-5 focus:outline-none"
                        />
                      </div>
                    )}
                    <div ref={termEndRef} />
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* RIGHT ANTIGRAVITY AGENT PANEL */}
        {showAgent && (maximizedPane === "none" || maximizedPane === "agent") && (
          <>
            {maximizedPane === "none" && (
              <div
                onMouseDown={startResizeX(agentWidth, 280, 680, true, setAgentWidth)}
                className="hidden lg:flex w-2 cursor-col-resize items-center justify-center group shrink-0"
                title="Drag to resize Agent Panel"
              >
                <div className="w-0.5 h-10 rounded bg-[var(--border)] group-hover:bg-[var(--primary)]" />
              </div>
            )}
            <div
              style={maximizedPane === "agent" ? undefined : { width: undefined }}
              ref={(el) => {
                if (el && maximizedPane !== "agent") el.style.setProperty("--agent-w", `${agentWidth}px`);
              }}
              className={`${
                maximizedPane === "agent" ? "flex-1" : "lg:w-[var(--agent-w)] shrink-0"
              } min-h-[320px] lg:min-h-0 rounded-[6px] glass-panel border border-[var(--border)] flex flex-col text-xs overflow-hidden`}
            >
              <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--border)] bg-[var(--bg)]/60 shrink-0">
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setAssistantTab("chat")}
                    className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer flex items-center gap-1 ${
                      assistantTab === "chat"
                        ? "bg-[var(--accent)] text-[var(--primary)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    <img src="/blue-wizard-logo.png" alt="Blue Wizard" className="w-3.5 h-3.5 object-contain" />
                    Blue Wizard · Agent
                  </button>
                  <button
                    onClick={() => setAssistantTab("builder")}
                    className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                      assistantTab === "builder"
                        ? "bg-[var(--accent)] text-[var(--primary)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    Blue Wizard · Builder
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  {generating ? (
                    <Badge variant="info">
                      <Loader2 className="w-3 h-3 animate-spin mr-1 inline" />
                      {elapsedSec}s
                    </Badge>
                  ) : (
                    <Badge variant={hasAiKey ? "success" : "warning"}>
                      {hasAiKey ? "Memory Synced" : "Key Missing"}
                    </Badge>
                  )}
                  <button
                    onClick={() => setMaximizedPane((m) => (m === "agent" ? "none" : "agent"))}
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                    title={maximizedPane === "agent" ? "Restore layout" : "Expand Agent Panel"}
                  >
                    {maximizedPane === "agent" ? (
                      <Minimize2 className="w-3.5 h-3.5" />
                    ) : (
                      <Maximize2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Persistent Conversation Thread OR Guided App Builder */}
              {assistantTab === "builder" ? (
                <div className="flex-1 overflow-y-auto p-3 space-y-3">
                  <div className="p-2.5 rounded-lg bg-[var(--bg)]/70 border border-[var(--border)] space-y-1">
                    <div className="font-semibold text-[11px] text-[var(--text)]">
                      Guided Runnable App Builder (Works Offline)
                    </div>
                    <p className="text-[10px] text-[var(--text-muted)]">
                      Scaffold a complete runnable app with dependencies & tests in 1 click, then install & run right below.
                    </p>
                  </div>

                  {(() => {
                    const tpl =
                      APP_SCAFFOLDER_TEMPLATES.find((t) => t.id === selectedScaffoldId) ??
                      APP_SCAFFOLDER_TEMPLATES[0];
                    return (
                      <div className="space-y-2.5">
                        <Select
                          value={selectedScaffoldId}
                          onChange={(e) => setSelectedScaffoldId(e.target.value)}
                        >
                          {APP_SCAFFOLDER_TEMPLATES.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </Select>

                        <div className="p-2.5 rounded-lg bg-[var(--bg)]/70 border border-[var(--border)] space-y-2">
                          <div className="text-[10px] font-mono text-[var(--primary)]">{tpl.stack}</div>
                          <p className="text-[11px] text-[var(--text-muted)]">{tpl.description}</p>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            Files: {tpl.files.map((f) => f.relative_path).join(", ")}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <Button
                            size="sm"
                            className="w-full justify-start"
                            disabled={applying || !selectedProject?.folder_path}
                            onClick={() => handleScaffoldApp(tpl)}
                          >
                            <FolderPlus className="w-3.5 h-3.5" />
                            1. Scaffold {tpl.name} to Project
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            className="w-full justify-start"
                            disabled={runningCmd || !selectedProject?.folder_path}
                            onClick={() => handleRunCommand(tpl.installCmd)}
                          >
                            <Terminal className="w-3.5 h-3.5" />
                            2. Install Deps ({tpl.installCmd})
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="w-full justify-start"
                            disabled={runningCmd || !selectedProject?.folder_path}
                            onClick={() => handleRunCommand(tpl.testCmd)}
                          >
                            <Play className="w-3.5 h-3.5" />
                            3. Verify & Run Tests ({tpl.testCmd})
                          </Button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto p-3 space-y-3">
                {chatTurns.length === 0 && progressSteps.length === 0 && (
                  <div className="space-y-2.5">
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Per-project conversation & workspace memory is preserved automatically in SQLite.
                    </p>
                    <div className="grid grid-cols-1 gap-1.5">
                      {CODE_STUDIO_STARTER_PROMPTS.map((sp) => (
                        <button
                          key={sp.label}
                          onClick={() => {
                            setPrompt(sp.prompt);
                            if (selectedProjectId) persistProjectPatch(selectedProjectId, { draftPrompt: sp.prompt });
                          }}
                          className="p-2 rounded bg-[var(--bg)] border border-[var(--border)] hover:border-[var(--primary)] text-left cursor-pointer"
                        >
                          <div className="font-medium text-[11px]">{sp.label}</div>
                          <div className="text-[10px] text-[var(--text-muted)] line-clamp-1">{sp.prompt}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {chatTurns.map((turn) => (
                  <div key={turn.id} className="space-y-2 pb-3 min-w-0">
                    {turn.role === "user" ? (
                      <div className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] px-3.5 py-2 text-xs text-[var(--text)] leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                          {turn.text}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2 border-b border-[var(--border)]/60 pb-3">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                          <span className="flex items-center gap-1.5 font-semibold text-[var(--text)] min-w-0 truncate">
                            <img src="/blue-wizard-logo.png" alt="Blue Wizard" className="w-3.5 h-3.5 object-contain shrink-0" />
                            <span className="truncate">Blue Wizard{turn.modelLabel ? ` · ${turn.modelLabel}` : ""}</span>
                          </span>
                          {turn.plan && turn.plan.files.length > 0 && (
                            <Badge variant="success">{turn.plan.files.length} files</Badge>
                          )}
                        </div>
                        <WizardRichMessage text={turn.text} workspaceFolder={selectedProject?.folder_path} />
                      </div>
                    )}
                    {turn.plan && turn.plan.steps.length > 0 && (
                      <ul className="list-disc pl-4 space-y-1 text-[10px] text-[var(--text-muted)] text-justify break-words [overflow-wrap:anywhere]">
                        {turn.plan.steps.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ul>
                    )}
                    {turn.plan && turn.plan.files.length > 0 && (
                      <div className="pt-1.5 flex flex-wrap items-center gap-1.5 border-t border-[var(--border)]">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setPlanResult(turn.plan!);
                            setCenterTab("proposed");
                          }}
                        >
                          Review Diffs
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={applying}
                          onClick={() => applyProposedFiles(turn.plan!.files)}
                        >
                          {applying ? <Loader2 className="w-3 h-3 animate-spin" /> : <FolderPlus className="w-3 h-3" />}
                          Apply All
                        </Button>
                      </div>
                    )}
                    {turn.plan?.run_command && (
                      <div className="pt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)]">
                        <code className="text-[10px] font-mono text-[#2DD4BF] break-all min-w-0">
                          $ {turn.plan.run_command}
                        </code>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={!selectedProject?.folder_path}
                          onClick={() => {
                            const cmd = turn.plan!.run_command!;
                            openConfirm({
                              title: "Approve Terminal Command?",
                              description: `Run "${cmd}" inside ${selectedProject?.folder_path}?`,
                              confirmLabel: "Approve & Run",
                              onConfirm: () => {
                                setShowTerminal(true);
                                handleRunCommand(cmd);
                              },
                            });
                          }}
                        >
                          <Terminal className="w-3 h-3" />
                          Approve &amp; Run
                        </Button>
                      </div>
                    )}
                  </div>
                ))}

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
                        if (selectedProjectId) persistProjectPatch(selectedProjectId, { selectedModelId: fb.id });
                        setPrompt(retryText);
                      }
                    }}
                    onOpenSettings={() => navigate("settings")}
                    onDismiss={() => setPendingModelFallback(null)}
                  />
                )}

                {progressSteps.length > 0 && generating && (
                  <div className="space-y-2 p-2.5 rounded-lg bg-[var(--bg)] border border-[var(--primary)]/30">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--primary)]">
                      Live Progress
                    </div>
                    {progressSteps.map((step) => (
                      <div key={step.id} className="flex items-center gap-2 text-[11px]">
                        {step.status === "running" && (
                          <Loader2 className="w-3.5 h-3.5 text-[var(--primary)] animate-spin shrink-0" />
                        )}
                        {step.status === "done" && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        )}
                        {step.status === "pending" && (
                          <div className="w-3.5 h-3.5 rounded-full border border-[var(--border)] shrink-0" />
                        )}
                        <span
                          className={
                            step.status === "running"
                              ? "font-medium animate-pulse"
                              : "text-[var(--text-muted)]"
                          }
                        >
                          {step.label}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>
              )}

              {/* Bottom Composer with Context Bar + Model + Mode + Stop/Send */}
              <div className="p-2.5 border-t border-[var(--border)] bg-[var(--bg)] space-y-2 shrink-0">
                <div className="flex items-center justify-between gap-1.5 text-[10px] text-[var(--text-muted)]">
                  <div className="flex items-center gap-1.5 min-w-0 truncate">
                    <span className="px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] truncate max-w-[140px]">
                      {activeFilePath ? `File: ${activeFilePath.split("/").pop()}` : "Workspace context"}
                    </span>
                    {terminalEntries.length > 0 && !terminalEntries[terminalEntries.length - 1].ok && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-500/10 border border-rose-500/30 text-rose-300 shrink-0">
                        + Term Error
                      </span>
                    )}
                  </div>
                  {chatTurns.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setChatTurns([]);
                        setProgressSteps([]);
                      }}
                      disabled={generating}
                      className="flex items-center gap-1 text-[10px] text-[var(--text-muted)] hover:text-rose-400 cursor-pointer disabled:opacity-40 shrink-0"
                      title="Clear chat history"
                    >
                      <Trash2 className="w-3 h-3" />
                      Clear
                    </button>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={prompt}
                  onChange={(e) => {
                    setPrompt(e.target.value);
                    if (selectedProjectId) persistProjectPatch(selectedProjectId, { draftPrompt: e.target.value });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleGenerateCode();
                    }
                  }}
                  placeholder="Ask anything... (Enter to send, Shift+Enter for newline)"
                  className="w-full p-2 rounded bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--text)] focus:outline-none focus:border-[var(--primary)] resize-none"
                />
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <Select
                      className="h-7 text-[11px] flex-1"
                      value={activeModel?.id ?? ""}
                      onChange={(e) => {
                        setSelectedModelId(e.target.value);
                        if (selectedProjectId) persistProjectPatch(selectedProjectId, { selectedModelId: e.target.value });
                      }}
                    >
                      {availableModels.length === 0 && (
                        <option value="">No API keys configured (open Settings)</option>
                      )}
                      {availableModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label} ({m.tag})
                        </option>
                      ))}
                    </Select>
                    <Select
                      className="h-7 text-[11px] w-20 shrink-0"
                      value={agentMode}
                      onChange={(e) => {
                        const mode = e.target.value as "planning" | "fast";
                        setAgentMode(mode);
                        if (selectedProjectId) persistProjectPatch(selectedProjectId, { agentMode: mode });
                      }}
                    >
                      <option value="planning">Planning</option>
                      <option value="fast">Fast</option>
                    </Select>
                  </div>
                  {generating ? (
                    <Button size="sm" variant="danger" onClick={handleStopGeneration} title="Stop generation">
                      <Square className="w-3 h-3 fill-current" />
                    </Button>
                  ) : (
                    <Button size="sm" onClick={handleGenerateCode} disabled={!prompt.trim()} title="Send (Enter)">
                      <Send className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* VS Code / Antigravity IDE Status Bar */}
      <div className="h-6 px-3 bg-[var(--surface)] border-t border-[var(--border)] flex items-center justify-between text-[10px] font-mono text-[var(--text-muted)] shrink-0 select-none">
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex items-center gap-1 text-[#A78BFA] truncate">
            <GitBranch className="w-3 h-3 shrink-0" />
            {selectedProject?.name || "No Workspace"}
          </span>
          <button
            type="button"
            onClick={() => {
              setShowTerminal((v) => !v);
              setTimeout(() => termInputRef.current?.focus(), 40);
            }}
            className="hover:text-[var(--text)] cursor-pointer flex items-center gap-1"
            title="Toggle Integrated Terminal (Ctrl+`)"
          >
            <Terminal className="w-3 h-3 text-[#2DD4BF]" />
            <span>Terminal (Ctrl+`)</span>
          </button>
          {terminalEntries.length > 0 && (
            <span className={terminalEntries[terminalEntries.length - 1].ok ? "text-emerald-400" : "text-rose-400"}>
              ● {terminalEntries[terminalEntries.length - 1].ok ? "Exit 0" : "Last Cmd Failed"}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {activeFilePath && (
            <>
              <span>Ln {editorContent.split("\n").length}</span>
              <span>UTF-8</span>
              <span className="text-[var(--text)]">{activeFilePath.split(".").pop()?.toUpperCase() || "TEXT"}</span>
            </>
          )}
          <span className="text-[#C4B5FD]">
            {availableModels.find((m) => m.id === selectedModelId)?.label || "No Model"}
          </span>
        </div>
      </div>

      <GitHelpbookModal
        open={gitHelpOpen}
        onClose={() => setGitHelpOpen(false)}
        folderPath={selectedProject?.folder_path}
      />
    </div>
  );
};
