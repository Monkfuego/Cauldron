import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bot,
  Code2,
  CheckCircle2,
  FileCode2,
  FolderOpen,
  FolderPlus,
  GitBranch,
  Loader2,
  Maximize2,
  Minimize2,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Sparkles,
  Terminal,
  User,
} from "lucide-react";
import { api } from "@/services/api";
import {
  CODE_STUDIO_MODEL_OPTIONS,
  CODE_STUDIO_STARTER_PROMPTS,
  parseCodeStudioAiResponse,
  type CodeStudioPlanResponse,
  type GeneratedCodeFile,
} from "@/services/coding/codeStudioHelper";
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
  shellType?: "powershell" | "cmd" | "gitbash";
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
    selectedProjectId: globalProjectId,
    setSelectedProjectId: setGlobalProjectId,
  } = useAppStore();

  const initialMem = useMemo(() => loadStudioMemory(), []);
  const [studioMem, setStudioMem] = useState<StudioLayoutMemory>(initialMem);
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedModelId, setSelectedModelId] = useState(CODE_STUDIO_MODEL_OPTIONS[0].id);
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
  const [loadingTree, setLoadingTree] = useState(false);
  const [activeFilePath, setActiveFilePath] = useState("");
  const [editorContent, setEditorContent] = useState("");
  const [savedContent, setSavedContent] = useState("");
  const [loadingFile, setLoadingFile] = useState(false);
  const [savingFile, setSavingFile] = useState(false);
  const [newFilePath, setNewFilePath] = useState("");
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

  // Quick runner state
  const [shellType, setShellType] = useState<"powershell" | "cmd" | "gitbash">("powershell");
  const [runCmd, setRunCmd] = useState("npm test");
  const [runningCmd, setRunningCmd] = useState(false);
  const [cmdOutput, setCmdOutput] = useState<{ ok: boolean; text: string } | null>(null);

  const selectedProjectId = globalProjectId ?? projects[0]?.id ?? "";

  const activeModel = useMemo(
    () => CODE_STUDIO_MODEL_OPTIONS.find((m) => m.id === selectedModelId) ?? CODE_STUDIO_MODEL_OPTIONS[0],
    [selectedModelId]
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
    if (activeModel.provider === "openai_compatible") {
      setHasAiKey(true);
      return;
    }
    api.checkAiApiKey(activeModel.provider).then(setHasAiKey).catch(() => setHasAiKey(false));
  }, [activeModel.provider]);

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
      setLoadingFile(true);
      try {
        const content = await api.readProjectFile(folder, relativePath);
        setEditorContent(content);
        setSavedContent(content);
        if (selectedProjectId) persistProjectPatch(selectedProjectId, { openFile: relativePath });
      } catch (err) {
        const msg = `// Unable to preview file: ${String(err)}`;
        setEditorContent(msg);
        setSavedContent(msg);
      } finally {
        setLoadingFile(false);
      }
    },
    [selectedProject?.folder_path, selectedProjectId, persistProjectPatch]
  );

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

    if (mem?.openFile && selectedProject?.folder_path) {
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

  const handleCreateNewFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject?.folder_path || !newFilePath.trim()) return;
    const rel = newFilePath.trim().replace(/^\/+/, "");
    await api.writeProjectFilesBatch(selectedProject.folder_path, [{ relative_path: rel, content: "" }], false);
    setNewFilePath("");
    await loadTree();
    await openFile(rel);
  };

  const updateStep = (id: string, status: AgentStepStatus) => {
    setProgressSteps((prev) => prev.map((s) => (s.id === id ? { ...s, status } : s)));
  };

  const handleGenerateCode = async () => {
    const trimmed = prompt.trim();
    if (!trimmed || generating) return;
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

    setGenerating(true);
    setProgressSteps([
      { id: "scan", label: "Scanning workspace tree & active file", status: "running" },
      {
        id: "ai",
        label: `${agentMode === "planning" ? "Planning & generating" : "Fast coding"} with ${activeModel.label}`,
        status: "pending",
      },
      { id: "parse", label: "Preparing file diff & verification command", status: "pending" },
    ]);

    try {
      const treeSample = files
        .filter((f) => !f.is_dir)
        .slice(0, 70)
        .map((f) => f.relative_path)
        .join("\n");
      updateStep("scan", "done");
      updateStep("ai", "running");

      const systemPrompt = `You are Antigravity inside Rexx OS Code Studio — an expert full-stack software engineer.
Mode: ${agentMode === "planning" ? "Plan architecture steps thoroughly, then output complete files" : "Fast direct implementation"}.
Return ONLY valid JSON matching:
{
  "plan_summary": "concise summary",
  "steps": ["step 1", "step 2"],
  "files": [
    { "relative_path": "src/example.ts", "action": "create", "content": "complete working file content" }
  ],
  "run_command": "optional test/build command"
}`;

      const userPrompt = `Project: ${selectedProject.name}
Existing files:
${treeSample || "(empty workspace)"}

Open file (${activeFilePath || "none"}):
${activeFilePath ? editorContent.slice(0, 4000) : "(none)"}

Request:
${trimmed}`;

      const aiResp = await api.runAiCompletion({
        provider: activeModel.provider,
        model: activeModel.model,
        base_url: activeModel.baseUrl,
        system_prompt: systemPrompt,
        user_prompt: userPrompt,
        temperature: 0.2,
        json_mode: true,
      });

      updateStep("ai", "done");
      updateStep("parse", "running");

      const parsed = parseCodeStudioAiResponse(aiResp.content);
      setPlanResult(parsed);
      if (parsed.run_command) {
        setRunCmd(parsed.run_command);
        persistProjectPatch(selectedProject.id, { runCmd: parsed.run_command });
      }
      updateStep("parse", "done");
      setCenterTab("proposed");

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
      setProgressSteps((prev) =>
        prev.map((s) => (s.status === "running" ? { ...s, status: "error" } : s))
      );
      setChatTurns((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: `Error: ${String(err)}`,
          modelLabel: activeModel.label,
        },
      ]);
      addToast({ type: "error", title: "Generation failed", description: String(err) });
    } finally {
      setGenerating(false);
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
      if (targetFiles[0]) await openFile(targetFiles[0].relative_path);
    } catch (err) {
      addToast({ type: "error", title: "Failed to apply files", description: String(err) });
    } finally {
      setApplying(false);
    }
  };

  const handleRunCommand = async (overrideCmd?: string) => {
    const cmdToRun = (overrideCmd ?? runCmd).trim();
    if (!selectedProject?.folder_path || !cmdToRun) return;
    if (overrideCmd) setRunCmd(overrideCmd);
    setRunningCmd(true);
    try {
      const res = await api.runUserTerminalCommand(shellType, selectedProject.folder_path, cmdToRun);
      setCmdOutput({
        ok: res.success,
        text: (res.stdout || res.stderr || `Exited ${res.exit_code}`).trim(),
      });
    } catch (err) {
      setCmdOutput({ ok: false, text: String(err) });
    } finally {
      setRunningCmd(false);
    }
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

  const fileList = files
    .filter((f) => !f.is_dir && f.exists)
    .filter((f) => !fileFilter.trim() || f.relative_path.toLowerCase().includes(fileFilter.toLowerCase()));
  const lineCount = Math.max(1, editorContent.split("\n").length);

  return (
    <div className="p-2.5 sm:p-3 w-full h-[calc(100vh-3rem)] flex flex-col gap-2 overflow-hidden">
      {/* Multi-Project Quick Tabs + Antigravity IDE Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-[6px] glass-panel border border-[var(--border)] shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1 overflow-x-auto">
          <div className="flex items-center gap-1.5 shrink-0">
            <Code2 className="w-4 h-4 text-[var(--primary)]" />
            <span className="text-xs font-semibold">Code Studio</span>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto py-0.5">
            {projects.slice(0, 6).map((p) => (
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
            title="Toggle Antigravity Agent"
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
                <button
                  onClick={() => loadTree()}
                  className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingTree ? "animate-spin" : ""}`} />
                </button>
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

              <form onSubmit={handleCreateNewFile} className="flex gap-1 mb-2">
                <Input
                  className="text-[11px] h-7"
                  value={newFilePath}
                  onChange={(e) => setNewFilePath(e.target.value)}
                  placeholder="src/file.ts"
                />
                <Button size="sm" type="submit" disabled={!selectedProject?.folder_path}>
                  <Plus className="w-3 h-3" />
                </Button>
              </form>

              <div className="flex-1 overflow-y-auto space-y-0.5 pr-1">
                {loadingTree ? (
                  <div className="space-y-1.5 animate-pulse py-2">
                    <div className="h-3.5 bg-[var(--bg)] rounded w-4/5" />
                    <div className="h-3.5 bg-[var(--bg)] rounded w-3/5" />
                    <div className="h-3.5 bg-[var(--bg)] rounded w-5/6" />
                  </div>
                ) : fileList.length === 0 ? (
                  <p className="text-[11px] text-[var(--text-muted)] py-4 text-center">No files</p>
                ) : (
                  fileList.map((f) => (
                    <button
                      key={f.relative_path}
                      onClick={() => openFile(f.relative_path)}
                      className={`w-full text-left px-2 py-1 rounded font-mono text-[11px] truncate flex items-center gap-1.5 cursor-pointer ${
                        activeFilePath === f.relative_path
                          ? "bg-[var(--accent)] text-[var(--primary)] font-medium"
                          : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--bg)]"
                      }`}
                    >
                      <FileCode2 className="w-3 h-3 shrink-0" />
                      <span className="truncate">{f.relative_path}</span>
                    </button>
                  ))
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
                <div className="flex items-center justify-between px-3 py-1.5 bg-[var(--bg)] border-b border-[var(--border)] shrink-0">
                  <div className="flex items-center gap-1 min-w-0">
                    <button
                      onClick={() => setCenterTab("editor")}
                      className={`px-2.5 py-1 rounded text-[11px] font-mono cursor-pointer flex items-center gap-1.5 truncate ${
                        centerTab === "editor"
                          ? "bg-[var(--surface)] text-[var(--text)] border border-[var(--border)]"
                          : "text-[var(--text-muted)]"
                      }`}
                    >
                      <span className="truncate">{activeFilePath || "Welcome"}</span>
                      {isDirty && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />}
                    </button>
                    <button
                      onClick={() => setCenterTab("proposed")}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium cursor-pointer shrink-0 ${
                        centerTab === "proposed"
                          ? "bg-[var(--surface)] text-[var(--primary)] border border-[var(--border)]"
                          : "text-[var(--text-muted)]"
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
                      <div className="flex min-h-full font-mono text-[11px]">
                        <div className="select-none py-3 px-2.5 text-right text-[var(--text-muted)] opacity-50 border-r border-[var(--border)] bg-[var(--surface)]/40 leading-relaxed">
                          {Array.from({ length: lineCount }, (_, i) => (
                            <div key={i}>{i + 1}</div>
                          ))}
                        </div>
                        <textarea
                          value={editorContent}
                          onChange={(e) => setEditorContent(e.target.value)}
                          onKeyDown={(e) => {
                            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
                              e.preventDefault();
                              saveCurrentFile();
                            }
                          }}
                          spellCheck={false}
                          className="flex-1 p-3 bg-transparent text-[var(--text)] focus:outline-none resize-none leading-relaxed min-h-[220px]"
                        />
                      </div>
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center text-[var(--text-muted)] p-8 text-center space-y-2">
                        <Code2 className="w-8 h-8 opacity-30" />
                        <div className="text-xs font-medium text-[var(--text)]">
                          {selectedProject ? `Active Project: ${selectedProject.name}` : "Ready to build"}
                        </div>
                        <p className="text-[11px] max-w-sm">
                          Switch between projects above, drag pane dividers to resize, or prompt the Antigravity agent.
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
                          <pre className="p-2 rounded bg-[var(--bg)] border border-[var(--border)] font-mono text-[10px] max-h-48 overflow-auto">
                            {f.content}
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
                  } bg-[var(--surface)] p-2.5 flex flex-col gap-1.5 min-h-[96px]`}
                >
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Terminal className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                    <Select
                      className="w-28 h-7 text-[11px]"
                      value={shellType}
                      onChange={(e) => {
                        const nextShell = e.target.value as "powershell" | "cmd" | "gitbash";
                        setShellType(nextShell);
                        if (selectedProjectId) persistProjectPatch(selectedProjectId, { shellType: nextShell });
                      }}
                    >
                      <option value="powershell">PowerShell</option>
                      <option value="cmd">CMD</option>
                      <option value="gitbash">Git Bash</option>
                    </Select>
                    <Input
                      className="flex-1 h-7 font-mono text-[11px]"
                      value={runCmd}
                      onChange={(e) => {
                        setRunCmd(e.target.value);
                        if (selectedProjectId) persistProjectPatch(selectedProjectId, { runCmd: e.target.value });
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleRunCommand();
                      }}
                      placeholder="npm test"
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleRunCommand()}
                      disabled={runningCmd || !selectedProject?.folder_path}
                    >
                      {runningCmd ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                      Run
                    </Button>
                    <button
                      onClick={() => setMaximizedPane((m) => (m === "terminal" ? "none" : "terminal"))}
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                      title={maximizedPane === "terminal" ? "Restore layout" : "Expand Terminal"}
                    >
                      {maximizedPane === "terminal" ? (
                        <Minimize2 className="w-3.5 h-3.5" />
                      ) : (
                        <Maximize2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  {runningCmd && (
                    <div className="h-1 w-full bg-[var(--bg)] rounded overflow-hidden shrink-0">
                      <div className="h-full w-1/2 bg-[var(--primary)] animate-pulse" />
                    </div>
                  )}
                  <pre
                    className={`flex-1 p-2 rounded border font-mono text-[10px] overflow-auto ${
                      cmdOutput && !cmdOutput.ok
                        ? "bg-red-950/20 border-red-500/40 text-red-300"
                        : "bg-[var(--bg)] border-[var(--border)] text-[var(--text-muted)]"
                    }`}
                  >
                    {cmdOutput ? cmdOutput.text : "Terminal ready. Press Run or Enter."}
                  </pre>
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
                    <Sparkles className="w-3 h-3" />
                    Agent
                  </button>
                  <button
                    onClick={() => setAssistantTab("builder")}
                    className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                      assistantTab === "builder"
                        ? "bg-[var(--accent)] text-[var(--primary)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    App Builder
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
                  <div
                    key={turn.id}
                    className={`p-2.5 rounded-lg border space-y-1.5 ${
                      turn.role === "user"
                        ? "bg-[var(--accent)]/60 border-[var(--primary)]/30 ml-4"
                        : "bg-[var(--bg)] border-[var(--border)] mr-2"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                      <span className="flex items-center gap-1 font-semibold text-[var(--text)]">
                        {turn.role === "user" ? (
                          <User className="w-3 h-3" />
                        ) : (
                          <Bot className="w-3 h-3 text-[var(--primary)]" />
                        )}
                        {turn.role === "user" ? "You" : turn.modelLabel ?? "Agent"}
                      </span>
                      {turn.plan && <Badge variant="success">{turn.plan.files.length} files</Badge>}
                    </div>
                    <div className="text-[11px] leading-relaxed whitespace-pre-wrap">{turn.text}</div>
                    {turn.plan && turn.plan.steps.length > 0 && (
                      <ul className="list-disc pl-4 space-y-0.5 text-[10px] text-[var(--text-muted)]">
                        {turn.plan.steps.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}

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

              {/* Bottom Composer with Model + Mode Select */}
              <div className="p-2.5 border-t border-[var(--border)] bg-[var(--bg)] space-y-2 shrink-0">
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
                      value={selectedModelId}
                      onChange={(e) => {
                        setSelectedModelId(e.target.value);
                        if (selectedProjectId) persistProjectPatch(selectedProjectId, { selectedModelId: e.target.value });
                      }}
                    >
                      {CODE_STUDIO_MODEL_OPTIONS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label} ({m.tag})
                        </option>
                      ))}
                    </Select>
                    <Select
                      className="h-7 text-[11px] w-24"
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
                  <Button size="sm" onClick={handleGenerateCode} disabled={generating || !prompt.trim()}>
                    {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  </Button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
      <GitHelpbookModal
        open={gitHelpOpen}
        onClose={() => setGitHelpOpen(false)}
        folderPath={selectedProject?.folder_path}
      />
    </div>
  );
};
