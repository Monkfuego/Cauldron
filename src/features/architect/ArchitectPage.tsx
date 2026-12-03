import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  AlertTriangle,
  ArrowUpRight,
  AtSign,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Cpu,
  ExternalLink,
  FileCode2,
  Folder,
  FolderPlus,
  Globe,
  HardDrive,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Loader2,
  MessageSquarePlus,
  Mic,
  MicOff,
  PanelLeft,
  Paperclip,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  Terminal,
  Trash2,
  Undo2,
  Video,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import { api } from "@/services/api";
import {
  clearWizardCache,
  evaluateCommandGuardrail,
  generateSvgIllustrationAsset,
  runBlueWizardAgentTurn,
  type WizardClarification,
  type WizardEventLogEntry,
  type WizardMode,
  type WizardSpell,
  type WizardToolTrace,
} from "@/services/ai/blueWizardEngine";
import {
  formatRelativeAge,
  getCachedWizardSessions,
  loadWizardSessions,
  saveWizardSessions,
  type WizardStoredSession,
} from "@/services/ai/wizardSessionsService";
import {
  CODE_STUDIO_MODEL_OPTIONS,
  isNonChatModel,
  pickFallbackModel,
  type CodeStudioModelOption,
} from "@/services/coding/codeStudioHelper";
import { highlightCodeTokens } from "@/services/coding/syntaxHighlight";
import { WizardRichMessage } from "@/features/architect/WizardRichMessage";
import { ModelFallbackPrompt, type PendingModelFallbackState } from "@/components/ui/ModelFallbackPrompt";
import {
  formatTokenCount,
  getModelContextLimit,
  processUploadedFile,
  type WizardAttachment,
} from "@/features/architect/attachmentUtils";
import { useAppStore } from "@/stores/useAppStore";
import type { Project } from "@/types";
import { Badge, Button, Input, Select } from "@/components/ui/Primitives";
import { formatCurrency, slugify } from "@/utils/format";

const STARTER_PROMPTS = [
  "Build a B2B surgical supplies portal for MedSupply India with animated parallax landing page, catalog, FastAPI backend, pytest suite, and Docker Compose",
  "Create a multi-tenant SaaS analytics dashboard with React, Node API, PostgreSQL schema, and automated tests",
  "Design a microservice backend in FastAPI with Redis queue workers, health checks, and Kubernetes deployment manifests",
  "Scaffold a local-first personal finance tracker with SQLite, CSV export, and clean responsive UI",
];

function getBlockingDeps(spell: WizardSpell, allSpells: WizardSpell[]): number[] {
  if (!spell.depends_on || spell.depends_on.length === 0) return [];
  return spell.depends_on.filter((depNum) => {
    const dep = allSpells.find((s) => s.spell_number === depNum);
    if (!dep) return false;
    return dep.status === "failed" || dep.status === "dismissed" || !dep.accepted;
  });
}

export const ArchitectPage: React.FC = () => {
  const {
    settings,
    navigate,
    addToast,
    openConfirm,
    triggerRefresh,
    setSelectedProjectId,
    wizardSession,
    setWizardSession,
    updateWizardSpell,
    resetWizardSession,
  } = useAppStore();

  const {
    activeSessionId,
    selectedModelId,
    sessionTokensUsed,
    turns,
    plan,
    spells,
    running,
    activeStatusText,
    projectName,
    clientName,
    budgetVal,
    createdProjectId,
    createdFolderPath,
  } = wizardSession;

  const [rawRequest, setRawRequest] = useState("");
  const [mode, setMode] = useState<WizardMode>("thinking");
  const [useCache, setUseCache] = useState(true);
  const [useOptimizer, setUseOptimizer] = useState(true);
  const [useGuardrails, setUseGuardrails] = useState(true);
  const [toolTraces, setToolTraces] = useState<WizardToolTrace[]>([]);
  const [eventLog, setEventLog] = useState<WizardEventLogEntry[]>([]);
  const [showEventLog, setShowEventLog] = useState(false);
  const [pendingClarifications, setPendingClarifications] = useState<WizardClarification[]>([]);
  const [clarifyMode, setClarifyMode] = useState<"clarify" | "build">("clarify");
  const [pendingModelFallback, setPendingModelFallback] = useState<PendingModelFallbackState | null>(null);
  const [showRunSettings, setShowRunSettings] = useState(false);
  const [showSessionsRail, setShowSessionsRail] = useState(true);
  const [projectsList, setProjectsList] = useState<Project[]>([]);
  const [storedSessions, setStoredSessions] = useState<WizardStoredSession[]>(() =>
    getCachedWizardSessions()
  );
  const [configuredProviders, setConfiguredProviders] = useState<string[]>([]);
  const [providerLiveModels, setProviderLiveModels] = useState<Record<string, string[]>>({});
  const setSelectedModelId = (id: string) => {
    setWizardSession({ selectedModelId: id });
    try {
      localStorage.setItem("cauldron_bw_model_id", id);
    } catch {
      // Ignore storage error
    }
  };
  const [attachments, setAttachments] = useState<WizardAttachment[]>([]);
  const [queuedMessages, setQueuedMessages] = useState<
    { id: string; text: string; attachments: WizardAttachment[] }[]
  >([]);
  const [showTokenPopover, setShowTokenPopover] = useState(false);
  const [showContextMenu, setShowContextMenu] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [creatingProject, setCreatingProject] = useState(false);
  const [expandedFiles, setExpandedFiles] = useState<Record<string, boolean>>({});
  const [credValues, setCredValues] = useState<Record<string, string>>({});
  const [clarifyAnswers, setClarifyAnswers] = useState<Record<string, string>>({});
  const [runningSpellId, setRunningSpellId] = useState<string | null>(null);
  const [executingQueue, setExecutingQueue] = useState(false);

  const [llamaStatus, setLlamaStatus] = useState<{
    ollama_installed: boolean;
    server_running: boolean;
    version: string;
    installed_models: string[];
  } | null>(null);
  const [useLocalLlama, setUseLocalLlama] = useState<boolean>(() => {
    try {
      return localStorage.getItem("cauldron.use_local_llama") !== "false";
    } catch {
      return true;
    }
  });
  const [localLlamaModel, setLocalLlamaModel] = useState<string>(() => {
    try {
      return localStorage.getItem("cauldron.local_llama_model") || "llama3.2:1b";
    } catch {
      return "llama3.2:1b";
    }
  });
  const [installingLlama, setInstallingLlama] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const speakRepliesRef = useRef(false);
  const voiceActiveRef = useRef(false);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<{ stop: () => void; abort?: () => void } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const stopSpeaking = useCallback(() => {
    if (voiceAudioRef.current) {
      try {
        voiceAudioRef.current.pause();
        voiceAudioRef.current.src = "";
      } catch {
        // Ignore audio cleanup errors
      }
      voiceAudioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore TTS cancel errors
      }
    }
  }, []);

  const stopSpeechInput = useCallback(() => {
    voiceActiveRef.current = false;
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      try {
        if (typeof rec.abort === "function") rec.abort();
        else rec.stop();
      } catch {
        // Ignore recognition stop errors
      }
    }
    setListening(false);
  }, []);

  useEffect(() => {
    speakRepliesRef.current = speakReplies;
    if (!speakReplies) {
      stopSpeaking();
    }
  }, [speakReplies, stopSpeaking]);

  useEffect(() => {
    return () => {
      stopSpeechInput();
      stopSpeaking();
    };
  }, [stopSpeechInput, stopSpeaking]);

  const toggleSpeechInput = () => {
    if (listening || voiceActiveRef.current) {
      stopSpeechInput();
      return;
    }
    stopSpeaking();
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRec) {
      addToast({
        type: "warning",
        title: "Voice input unavailable",
        description: "Speech recognition is not supported in this WebView runtime.",
      });
      return;
    }
    try {
      const baseText = rawRequest.trim();
      const rec = new SpeechRec() as {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: (ev: { error?: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
        abort?: () => void;
      };
      // Automatic utterance mode (like Antigravity): stops cleanly when you finish speaking, never re-injects sent text
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = "en-US";
      voiceActiveRef.current = true;
      rec.onresult = (ev) => {
        if (!voiceActiveRef.current) return;
        let transcript = "";
        for (let i = 0; i < ev.results.length; i++) {
          transcript += ev.results[i][0]?.transcript ?? "";
        }
        const clean = transcript.trim();
        if (clean) {
          setRawRequest(baseText ? `${baseText} ${clean}` : clean);
        }
      };
      rec.onerror = (ev) => {
        voiceActiveRef.current = false;
        recognitionRef.current = null;
        setListening(false);
        const errCode = ev?.error || "unknown";
        if (errCode === "aborted" || errCode === "no-speech") return;
        addToast({
          type: "warning",
          title: `Voice input stopped (${errCode})`,
          description:
            errCode === "not-allowed"
              ? "Allow microphone access in Windows Privacy settings."
              : errCode === "network"
                ? "WebView speech service requires network access to Google Speech API; you can still type or paste."
                : "Try clicking the mic again.",
        });
      };
      rec.onend = () => {
        voiceActiveRef.current = false;
        recognitionRef.current = null;
        setListening(false);
      };
      recognitionRef.current = rec;
      rec.start();
      setListening(true);
    } catch (err) {
      voiceActiveRef.current = false;
      recognitionRef.current = null;
      setListening(false);
      addToast({ type: "warning", title: "Could not start microphone", description: String(err) });
    }
  };

  const speakText = async (text: string) => {
    if (!speakRepliesRef.current || typeof window === "undefined") return;
    stopSpeaking();
    const spoken = text
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/https?:\/\/\S+/g, " ")
      .replace(/[*_#>|]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 320);
    if (!spoken) return;

    // Prefer local open-source Kokoro neural TTS server if running (localhost:8880)
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 1400);
      const kokoroRes = await fetch("http://localhost:8880/v1/audio/speech", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "kokoro", input: spoken, voice: "af_heart", response_format: "mp3" }),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (kokoroRes.ok && speakRepliesRef.current) {
        const blob = await kokoroRes.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        voiceAudioRef.current = audio;
        audio.onended = () => URL.revokeObjectURL(url);
        await audio.play();
        return;
      }
    } catch {
      // Kokoro not running locally; fall back cleanly to best neural WebView voice
    }

    if (!speakRepliesRef.current || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(spoken);
      const voices = window.speechSynthesis.getVoices();
      const natural =
        voices.find((v) => /natural|neural|aria|jenny|ava|samantha|google us english/i.test(v.name)) ??
        voices.find((v) => /^en/i.test(v.lang));
      if (natural) u.voice = natural;
      u.rate = 1.02;
      window.speechSynthesis.speak(u);
    } catch {
      // Ignore TTS errors
    }
  };

  useEffect(() => {
    api
      .listProjects()
      .then((list) => {
        setProjectsList(list);
        const live = useAppStore.getState().wizardSession;
        if (live.createdProjectId && !list.some((p) => p.id === live.createdProjectId)) {
          setWizardSession({ createdProjectId: null, createdFolderPath: "", projectName: "" });
        }
      })
      .catch(() => {});
    void loadWizardSessions().then((list) =>
      setStoredSessions(list.filter((s) => Array.isArray(s.turns) && s.turns.length > 0)),
    );
  }, [createdProjectId, useAppStore.getState().refreshCounter]);

  useEffect(() => {
    if (turns.length === 0) return;
    const pid = createdProjectId || useAppStore.getState().selectedProjectId || "general";
    const matchedProj = projectsList.find((p) => p.id === pid);
    const pName = projectName || matchedProj?.name || "General Workspace";
    const firstUserTurn = turns.find((t) => t.role === "user");
    const derivedTitle =
      plan?.project_name ||
      (firstUserTurn ? firstUserTurn.text.slice(0, 42) : "Blue Wizard Session");

    const updated: WizardStoredSession = {
      id: activeSessionId,
      projectId: pid,
      projectName: pName,
      title: derivedTitle,
      updatedAt: new Date().toISOString(),
      folderPath: createdFolderPath || matchedProj?.folder_path || "",
      turns,
      plan,
      toolTraces,
    };

    setStoredSessions((prev) => {
      const rest = prev.filter((s) => s.id !== activeSessionId);
      const next = [updated, ...rest];
      void saveWizardSessions(next);
      return next;
    });
  }, [turns, plan, createdProjectId, createdFolderPath, projectName, toolTraces, activeSessionId, projectsList]);

  const startNewSessionForProject = (proj?: Project) => {
    const newId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const fallbackProj =
      proj ??
      projectsList.find((p) => p.id === (createdProjectId || useAppStore.getState().selectedProjectId));
    const folder = fallbackProj?.folder_path || "";

    resetWizardSession();
    setToolTraces([]);
    setEventLog([]);
    setPendingClarifications([]);
    if (fallbackProj) {
      setSelectedProjectId(fallbackProj.id);
    }
    setWizardSession({
      activeSessionId: newId,
      createdProjectId: fallbackProj ? fallbackProj.id : null,
      createdFolderPath: folder,
      projectName: fallbackProj ? fallbackProj.name : "",
    });
    // Empty drafts are not added to stored history until the user sends the first message
  };

  const loadStoredSession = (sess: WizardStoredSession) => {
    setToolTraces(sess.toolTraces || []);
    setEventLog([]);
    setPendingClarifications([]);
    if (sess.projectId && sess.projectId !== "general") {
      setSelectedProjectId(sess.projectId);
    }
    setWizardSession({
      activeSessionId: sess.id,
      turns: sess.turns || [],
      plan: sess.plan || null,
      spells: sess.plan?.spells || [],
      createdProjectId: sess.projectId !== "general" ? sess.projectId : null,
      createdFolderPath: sess.folderPath || "",
      projectName: sess.projectName || "",
      running: false,
      activeWorker: "",
      activeStatusText: "",
    });
  };

  const deleteStoredSession = (sessId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const target = storedSessions.find((s) => s.id === sessId);
    openConfirm({
      title: "Delete conversation?",
      description: `Remove "${target?.title || "this chat"}" from Blue Wizard history? This cannot be undone.`,
      confirmLabel: "Delete",
      variant: "danger",
      onConfirm: () => {
        setStoredSessions((prev) => {
          const next = prev.filter((s) => s.id !== sessId);
          void saveWizardSessions(next);
          return next;
        });
        if (sessId === activeSessionId) {
          startNewSessionForProject();
        }
        addToast({ type: "info", title: "Conversation deleted" });
      },
    });
  };

  const handleOpenFolderAsProject = async () => {
    try {
      const picked = await open({ directory: true, title: "Open Project Folder" });
      if (typeof picked !== "string" || !picked) return;
      const folderName = picked.split(/[\\/]/).filter(Boolean).pop() || "Opened Project";
      const proj = await api.createProject({
        name: folderName,
        description: `Opened workspace folder: ${picked}`,
        status: "Active",
        priority: "Medium",
        folder_path: picked,
        category_ids: [],
      });
      setSelectedProjectId(proj.id);
      triggerRefresh();
      startNewSessionForProject(proj);
      addToast({ type: "success", title: "Opened workspace", description: folderName });
    } catch (err) {
      addToast({ type: "error", title: "Could not open folder", description: String(err) });
    }
  };

  const refreshLlamaStatus = () => {
    api.checkLocalLlamaStatus().then(setLlamaStatus).catch(() => {});
  };

  useEffect(() => {
    refreshLlamaStatus();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("cauldron.use_local_llama", String(useLocalLlama));
    } catch {
      // Ignore storage errors
    }
  }, [useLocalLlama]);

  useEffect(() => {
    try {
      localStorage.setItem("cauldron.local_llama_model", localLlamaModel);
    } catch {
      // Ignore storage errors
    }
  }, [localLlamaModel]);

  useEffect(() => {
    const providers = ["openai", "anthropic", "gemini", "openrouter", "openai_compatible"] as const;
    Promise.all(providers.map(async (p) => ((await api.checkAiApiKey(p).catch(() => false)) ? p : null))).then(
      async (res) => {
        const active = res.filter((x): x is NonNullable<typeof x> => x !== null);
        setConfiguredProviders(active);
        const entries = await Promise.all(
          active.map(async (p) => {
            const baseUrl =
              p === settings.ai_provider && settings.ai_base_url
                ? settings.ai_base_url
                : p === "gemini"
                  ? "https://generativelanguage.googleapis.com/v1beta"
                  : p === "anthropic"
                    ? "https://api.anthropic.com/v1"
                    : p === "openrouter"
                      ? "https://openrouter.ai/api/v1"
                      : "https://api.openai.com/v1";
            const ids = await api.listProviderModels(p, baseUrl).catch(() => []);
            return [p, ids] as const;
          })
        );
        const map: Record<string, string[]> = {};
        for (const [p, ids] of entries) {
          if (ids.length > 0) map[p] = ids;
        }
        setProviderLiveModels(map);
      }
    );
  }, [settings.ai_provider, settings.ai_model, settings.ai_base_url]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns, running]);

  const availableModels = useMemo(() => {
    const list: typeof CODE_STUDIO_MODEL_OPTIONS = [];
    const seen = new Set<string>();

    const pushModel = (item: (typeof CODE_STUDIO_MODEL_OPTIONS)[number]) => {
      if (isNonChatModel(item.model)) return;
      const key = `${item.provider}:${item.model.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      list.push(item);
    };

    if (configuredProviders.includes(settings.ai_provider) && settings.ai_model.trim()) {
      pushModel({
        id: `settings_${settings.ai_provider}`,
        label: settings.ai_model.trim(),
        provider: settings.ai_provider,
        model: settings.ai_model.trim(),
        baseUrl: settings.ai_base_url,
        tag: "Active",
      });
    }

    // Live models fetched directly from each configured provider's API key
    for (const p of configuredProviders) {
      const liveIds = providerLiveModels[p] ?? [];
      const baseUrl =
        p === settings.ai_provider && settings.ai_base_url
          ? settings.ai_base_url
          : p === "gemini"
            ? "https://generativelanguage.googleapis.com/v1beta"
            : p === "anthropic"
              ? "https://api.anthropic.com/v1"
              : "https://api.openai.com/v1";
      for (const mId of liveIds) {
        pushModel({
          id: `key_${p}_${mId}`,
          label: mId,
          provider: p as (typeof CODE_STUDIO_MODEL_OPTIONS)[number]["provider"],
          model: mId,
          baseUrl,
          tag: "API Key",
        });
      }
    }

    // Preset catalog models (including Gemini 4 Hydrogen/Carbon/Argon, Claude 5.5, GPT-6.2, etc.)
    for (const m of CODE_STUDIO_MODEL_OPTIONS) {
      if (configuredProviders.includes(m.provider)) {
        pushModel(m);
      }
    }

    return list;
  }, [configuredProviders, providerLiveModels, settings.ai_provider, settings.ai_model, settings.ai_base_url]);

  const activeModel = useMemo(
    () => availableModels.find((m) => m.id === selectedModelId) ?? availableModels[0] ?? null,
    [availableModels, selectedModelId],
  );

  const createGitCheckpoint = async (folderPath: string, label: string): Promise<string | undefined> => {
    if (!folderPath) return undefined;
    try {
      const cleanLabel = label.replace(/[^a-zA-Z0-9 _.-]/g, "").slice(0, 48) || "turn";
      // Only create a git commit when actual workspace files changed (never pollute history with empty chat commits)
      const cmd = `if (-not (Test-Path .git)) { git init | Out-Null }; $st = git status --porcelain; if ($st) { git add -A; git commit -m "checkpoint: ${cleanLabel}" | Out-Null }; if (git rev-parse --verify HEAD 2>$null) { git rev-parse HEAD }`;
      const res = await api.runUserTerminalCommand("powershell", folderPath, cmd);
      const hash = res.stdout.trim().split(/\r?\n/).pop()?.trim();
      return hash && /^[0-9a-f]{7,40}$/i.test(hash) ? hash : undefined;
    } catch {
      return undefined;
    }
  };

  const handleRevertToTurn = (turnIdx: number, turn: (typeof turns)[number]) => {
    openConfirm({
      title: "Revert chat and code to this message?",
      description:
        turn.gitCommitHash && createdFolderPath
          ? `Restores local Git workspace to commit ${turn.gitCommitHash.slice(0, 7)} and rewinds the chat to this prompt.`
          : "Rewinds the chat to this prompt so you can edit and re-run.",
      confirmLabel: "Revert",
      variant: "danger",
      onConfirm: async () => {
        if (turn.gitCommitHash && createdFolderPath) {
          try {
            await api.runUserTerminalCommand(
              "powershell",
              createdFolderPath,
              `git reset --hard ${turn.gitCommitHash}`
            );
            triggerRefresh();
          } catch (err) {
            addToast({ type: "warning", title: "Git revert warning", description: String(err) });
          }
        }
        const rewound = turns.slice(0, turnIdx);
        const lastPlan = [...rewound].reverse().find((t) => t.plan)?.plan ?? null;
        setWizardSession({
          turns: rewound,
          plan: lastPlan,
          spells: lastPlan?.spells ?? [],
        });
        setRawRequest(turn.text.replace(/\n\n\[Attachments:[^\]]+\]$/, ""));
        addToast({ type: "success", title: "Reverted to checkpoint" });
      },
    });
  };

  const handleAttachFolder = async () => {
    setShowContextMenu(false);
    try {
      const picked = await open({ directory: true, title: "Attach Folder Context" });
      if (typeof picked !== "string" || !picked) return;
      const tree = await api.listProjectFiles(picked).catch(() => []);
      const listing = tree
        .filter((f) => f.exists)
        .slice(0, 60)
        .map((f) => `${f.is_dir ? "[DIR] " : ""}${f.relative_path}`)
        .join("\n");
      const folderName = picked.split(/[\\/]/).pop() || picked;
      setAttachments((prev) => [
        ...prev,
        {
          id: `att_dir_${Date.now()}`,
          name: `${folderName}/`,
          kind: "file",
          mimeType: "inode/directory",
          sizeBytes: 0,
          images: [],
          summary: `Folder "${picked}" structure:\n\`\`\`\n${listing || "(empty folder)"}\n\`\`\``,
        },
      ]);
    } catch (err) {
      addToast({ type: "warning", title: "Could not attach folder", description: String(err) });
    }
  };

  const handleAttachFiles = async (fileList: FileList | File[]) => {
    const arr = Array.from(fileList);
    if (arr.length === 0) return;
    try {
      const processed = await Promise.all(arr.map(processUploadedFile));
      setAttachments((prev) => [...prev, ...processed].slice(0, 8));
    } catch (err) {
      addToast({ type: "error", title: "Attachment failed", description: String(err) });
    }
  };

  const handleRun = async (
    overridePrompt?: string,
    overrideAttachments?: WizardAttachment[],
    overrideModel?: CodeStudioModelOption,
  ) => {
    stopSpeechInput();
    stopSpeaking();
    const modelToUse = overrideModel ?? activeModel;
    const rawText = (overridePrompt ?? rawRequest).trim();
    const activeAtts = overrideAttachments ?? attachments;
    if (!rawText && activeAtts.length === 0) return;

    if (running || executingQueue) {
      setQueuedMessages((prev) => [
        ...prev,
        {
          id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          text: rawText || `[Attached ${activeAtts.map((a) => a.name).join(", ")}]`,
          attachments: activeAtts,
        },
      ]);
      if (!overridePrompt) {
        setRawRequest("");
        setAttachments([]);
      }
      return;
    }

    if (!modelToUse) {
      addToast({
        type: "warning",
        title: "No configured AI model",
        description: "Add an API key in Settings -> AI Provider first.",
      });
      return;
    }

    const displayUserText = rawText || (activeAtts.length > 0 ? "Analyze the attached files/media." : "");
    const turnAttachments = activeAtts.map((a) => ({
      id: a.id,
      name: a.name,
      kind: a.kind,
      previewUrl: a.images[0]
        ? `data:${a.images[0].mime_type};base64,${a.images[0].data_base64}`
        : a.previewUrl,
    }));
    const attachmentContext = activeAtts.map((a) => a.summary).join("\n\n");
    const promptWithAttachments = attachmentContext
      ? `${rawText || "Analyze the attached files/media and respond."}\n\nAttached Context:\n${attachmentContext}`
      : rawText;
    const visionImages = activeAtts.flatMap((a) => a.images).slice(0, 6);

    const gitHash = createdFolderPath ? await createGitCheckpoint(createdFolderPath, rawText || "prompt") : undefined;
    const nextTurns = [
      ...turns,
      {
        id: crypto.randomUUID(),
        role: "user" as const,
        text: displayUserText,
        timestamp: new Date().toISOString(),
        gitCommitHash: gitHash,
        attachments: turnAttachments.length > 0 ? turnAttachments : undefined,
      },
    ];
    setToolTraces([]);
    setWizardSession({
      turns: nextTurns,
      running: true,
      activeWorker: "Blue Wizard",
      activeStatusText: "Thinking & checking live tools...",
    });
    if (!overridePrompt) {
      setRawRequest("");
      setAttachments([]);
    }

    const historySummary = [
      projectName || clientName
        ? `Current Context: Project="${projectName || "Untitled"}", Client="${clientName || "Unassigned"}", Budget=${budgetVal || "0"}`
        : "",
      ...nextTurns
        .slice(-12)
        .map((t) => `${t.role === "user" ? "User" : "Assistant"}: ${t.text.slice(0, 1200)}`),
    ]
      .filter(Boolean)
      .join("\n");

    const llamaReady =
      useLocalLlama &&
      llamaStatus?.server_running &&
      llamaStatus.installed_models.some((m) => m.startsWith(localLlamaModel.split(":")[0]));

    try {

      const outcome = await runBlueWizardAgentTurn({
        provider: modelToUse.provider,
        model: modelToUse.model,
        baseUrl: modelToUse.baseUrl,
        rawPrompt: promptWithAttachments,
        mode,
        historySummary,
        activeProjectId: createdProjectId ?? useAppStore.getState().selectedProjectId,
        activeFolderPath: createdFolderPath,
        allowInternet: true,
        allowLiveContext: true,
        useCache,
        localLlamaModel: llamaReady ? localLlamaModel : undefined,
        images: visionImages.length > 0 ? visionImages : undefined,
        onEvent: (ev) => setEventLog((prev) => [...prev.slice(-49), ev]),
        onToolTrace: (tr) => {
          setToolTraces((prev) => {
            const idx = prev.findIndex((x) => x.id === tr.id);
            if (idx >= 0) {
              const copy = [...prev];
              copy[idx] = tr;
              return copy;
            }
            return [...prev, tr];
          });
          setWizardSession({
            activeWorker: "Tool Runner",
            activeStatusText: tr.humanLabel || `${tr.tool}(${tr.argsSummary})`,
          });
        },
      });

      if (outcome.kind === "clarify") {
        setPendingClarifications(outcome.questions);
        setClarifyMode("clarify");
        setClarifyAnswers({});
        setWizardSession({
          turns: [...nextTurns, { id: crypto.randomUUID(), role: "assistant", text: outcome.reply }],
          sessionTokensUsed: sessionTokensUsed + (outcome.tokens_used || 0),
          running: false,
          activeWorker: "",
          activeStatusText: "",
        });
        return;
      }

      if (outcome.kind === "chat") {
        setPendingClarifications([]);
        setWizardSession({
          turns: [...nextTurns, { id: crypto.randomUUID(), role: "assistant", text: outcome.reply }],
          sessionTokensUsed: sessionTokensUsed + (outcome.tokens_used || 0),
          running: false,
          activeWorker: "",
          activeStatusText: "",
        });
        speakText(outcome.reply);
        return;
      }

      const result = outcome.plan;
      // Auto-fill Client record in SQLite if client_name is present
      if (result.client_name?.trim()) {
        try {
          const existingClients = await api.listClients();
          const already = existingClients.find(
            (c) => c.name.toLowerCase() === result.client_name.trim().toLowerCase()
          );
          if (!already) {
            await api.saveClient({
              name: result.client_name.trim(),
              company: result.client_company?.trim() || result.client_name.trim(),
              email: "",
              phone: "",
              website: "",
              notes: `Auto-created by Blue Wizard for ${result.project_name}`,
              status: "Active",
              lead_source: "Blue Wizard",
            });
            setEventLog((prev) => [
              ...prev.slice(-49),
              {
                id: `ev_cli_${Date.now()}`,
                timestamp: new Date().toLocaleTimeString(),
                kind: "client_sync",
                message: `Auto-saved client "${result.client_name.trim()}" to Clients CRM`,
              },
            ]);
          }
        } catch {
          // Non-fatal client auto-fill
        }
      }

      setPendingClarifications(result.clarifying_questions ?? []);
      setClarifyMode("build");
      const liveWs = useAppStore.getState().wizardSession;
      const activeStoreProjectId = useAppStore.getState().selectedProjectId;
      const matchedActiveProject = projectsList.find(
        (p) => p.id === (liveWs.createdProjectId || activeStoreProjectId),
      );
      const keepActiveProject = Boolean(
        liveWs.createdProjectId ||
          (matchedActiveProject &&
            (matchedActiveProject.folder_path ||
              matchedActiveProject.name.trim().toLowerCase() === result.project_name.trim().toLowerCase())),
      );
      setWizardSession({
        plan: result,
        spells: result.spells,
        projectName: keepActiveProject && matchedActiveProject ? matchedActiveProject.name : result.project_name,
        clientName: result.client_name,
        clientCompany: result.client_company,
        budgetVal: String(result.cost_budget.estimated_project_value || 0),
        createdProjectId: keepActiveProject ? (liveWs.createdProjectId || matchedActiveProject?.id || null) : null,
        createdFolderPath: keepActiveProject ? (liveWs.createdFolderPath || matchedActiveProject?.folder_path || "") : "",
        sessionTokensUsed: sessionTokensUsed + (result.tokens_used || 0),
        turns: [...nextTurns, { id: crypto.randomUUID(), role: "assistant", text: result.summary, plan: result }],
        running: false,
        activeWorker: "",
        activeStatusText: "",
      });
      setClarifyAnswers({});

      addToast({
        type: "success",
        title: result.cache_hit ? "Loaded from Cache (0 tokens)" : "Blue Wizard Plan Ready",
        description: `${result.spells.length} Spells prepared. Review checkboxes before running.`,
      });
    } catch (err) {
      const errStr = String(err);
      const isModelUnavailable =
        /429|410|404|NOT_FOUND|not found|not supported|model_not_found|invalid model|does not exist|permission|403|400|502|503|too many requests|rate.?limit|quota|gone/i.test(
          errStr
        );

      if (isModelUnavailable && modelToUse) {
        const fallback = pickFallbackModel(availableModels, modelToUse, configuredProviders);

        setPendingModelFallback({
          requestedModel: modelToUse,
          fallbackModel: fallback,
          userPrompt: rawText,
          step: fallback ? "ask" : "setup",
        });
        setWizardSession({
          turns: [
            ...useAppStore.getState().wizardSession.turns,
            {
              id: crypto.randomUUID(),
              role: "assistant",
              text: `${modelToUse.label} is not available right now. Use the prompt below to choose whether you need this model or want to answer with ${fallback?.label ?? "an available model"}.`,
              timestamp: new Date().toISOString(),
            },
          ],
          running: false,
          activeWorker: "",
          activeStatusText: "",
        });
        return;
      }

      setWizardSession({
        turns: [
          ...useAppStore.getState().wizardSession.turns,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            text: `Error: ${isModelUnavailable ? `${activeModel?.label || "Model"} unavailable on this API key.` : errStr}`,
            timestamp: new Date().toISOString(),
            isError: true,
            retryPrompt: rawText,
          },
        ],
        running: false,
        activeWorker: "",
        activeStatusText: "",
      });
      addToast({
        type: "error",
        title: isModelUnavailable ? `${activeModel?.label || "Model"} unavailable on this API key` : "Blue Wizard run failed",
        description: isModelUnavailable ? "Select another model in Run settings." : errStr.slice(0, 140),
      });
    }
  };

  useEffect(() => {
    if (!running && !executingQueue && queuedMessages.length > 0) {
      const [nextItem, ...rest] = queuedMessages;
      setQueuedMessages(rest);
      void handleRun(nextItem.text, nextItem.attachments);
    }
  }, [running, executingQueue, queuedMessages]);

  const ensureProjectInitialized = async (): Promise<{ projectId: string; folderPath: string } | null> => {
    const live = useAppStore.getState().wizardSession;
    if (live.createdProjectId && live.createdFolderPath) {
      return { projectId: live.createdProjectId, folderPath: live.createdFolderPath };
    }
    if (!live.projectName.trim()) {
      addToast({ type: "warning", title: "Project name is required" });
      return null;
    }
    setCreatingProject(true);
    setWizardSession({ activeWorker: "Architect Worker", activeStatusText: "Initializing project & folder..." });
    try {
      // Reuse active project or existing project with the same normalized name instead of creating duplicates
      const existingProjects = await api.listProjects().catch(() => []);
      const activeStoreId = useAppStore.getState().selectedProjectId;
      const normalizedTarget = live.projectName.trim().toLowerCase();
      const duplicateMatch =
        (activeStoreId ? existingProjects.find((p) => p.id === activeStoreId) : undefined) ??
        existingProjects.find((p) => p.name.trim().toLowerCase() === normalizedTarget);
      if (duplicateMatch) {
        let folderPath = duplicateMatch.folder_path || "";
        if (!folderPath) {
          let wsRoot = settings.workspace_root.trim();
          if (!wsRoot) wsRoot = await api.getDefaultWorkspaceRoot();
          const folderName = slugify(live.projectName).replace(/-/g, "_") || "cauldron_project";
          const wsRes = await api.createProjectWorkspace(
            duplicateMatch.id,
            wsRoot,
            folderName,
            ["src", "tests", "assets", "infra"],
            [],
            false,
          );
          folderPath = wsRes.project_folder_path;
        }
        setWizardSession({
          createdProjectId: duplicateMatch.id,
          createdFolderPath: folderPath,
          activeWorker: "",
          activeStatusText: "",
        });
        setSelectedProjectId(duplicateMatch.id);
        triggerRefresh();
        return { projectId: duplicateMatch.id, folderPath };
      }

      let clientId: string | null = null;
      if (live.clientName.trim()) {
        const client = await api.saveClient({
          name: live.clientName.trim(),
          company: live.clientCompany.trim() || live.clientName.trim(),
          email: "",
          phone: "",
          website: "",
          notes: "Created by Blue Wizard",
          status: "Active",
          lead_source: "Blue Wizard",
        });
        clientId = client.id;
      }

      const project = await api.createProject({
        client_id: clientId,
        name: live.projectName.trim(),
        description: live.plan?.summary || "",
        raw_request: live.turns.find((t) => t.role === "user")?.text || "",
        status: "Approved",
        priority: "High",
        estimated_budget: Number(live.budgetVal) || 0,
        agreed_value: Number(live.budgetVal) || 0,
        currency: settings.default_currency || "INR",
        blueprint_json: JSON.stringify(live.plan ?? {}),
        category_ids: [],
      });

      let wsRoot = settings.workspace_root.trim();
      if (!wsRoot) {
        wsRoot = await api.getDefaultWorkspaceRoot();
      }
      const folderName = slugify(live.projectName).replace(/-/g, "_") || "cauldron_project";
      const wsRes = await api.createProjectWorkspace(
        project.id,
        wsRoot,
        folderName,
        ["src", "tests", "assets", "infra"],
        [],
        false,
      );

      setWizardSession({
        createdProjectId: project.id,
        createdFolderPath: wsRes.project_folder_path,
      });
      if (live.plan?.summary) {
        await api
          .createRequirement(
            project.id,
            `Architecture: ${live.plan.project_name}`,
            `${live.plan.summary}\nStack: ${Object.entries(live.plan.stack ?? {})
              .map(([k, v]) => `${k}=${v}`)
              .join(", ")}`,
            "Architecture",
            "High",
            true,
            "Blue Wizard"
          )
          .catch(() => {});
      }
      setSelectedProjectId(project.id);
      triggerRefresh();
      addToast({
        type: "success",
        title: "Workspace Initialized",
        description: wsRes.project_folder_path,
      });
      return { projectId: project.id, folderPath: wsRes.project_folder_path };
    } catch (err) {
      addToast({ type: "error", title: "Workspace initialization failed", description: String(err) });
      return null;
    } finally {
      setCreatingProject(false);
    }
  };

  const castSingleSpell = async (spell: WizardSpell): Promise<boolean> => {
    const currentSpells = useAppStore.getState().wizardSession.spells;
    const blocking = getBlockingDeps(spell, currentSpells);
    if (blocking.length > 0) {
      const msg = `Blocked until Spell ${blocking.join(", ")} is accepted and completed.`;
      updateWizardSpell(spell.id, { output_log: msg });
      addToast({ type: "warning", title: `Spell ${spell.spell_number} blocked`, description: msg });
      return false;
    }

    const ctx = await ensureProjectInitialized();
    if (!ctx) return false;

    setRunningSpellId(spell.id);
    setWizardSession({
      running: true,
      activeWorker: spell.worker,
      activeStatusText: `Spell ${spell.spell_number}: ${spell.title}`,
    });
    updateWizardSpell(spell.id, { status: "running" });

    try {
      const filesToWrite = [...spell.files.map((f) => ({ relative_path: f.relative_path, content: f.content }))];
      if (spell.image_asset) {
        filesToWrite.push({
          relative_path: spell.image_asset.filename,
          content: generateSvgIllustrationAsset(spell.image_asset.title, spell.image_asset.accent),
        });
      }
      if (filesToWrite.length > 0) {
        await api.writeProjectFilesBatch(ctx.folderPath, filesToWrite, true);
        triggerRefresh();
      }

      if (spell.run_command) {
        const guard = evaluateCommandGuardrail(spell.run_command);
        if (guard.level === "safe") {
          const res = await api.runUserTerminalCommand("powershell", ctx.folderPath, spell.run_command);
          const out = (res.stdout || res.stderr || `Exited ${res.exit_code}`).trim();
          updateWizardSpell(spell.id, {
            status: res.success ? "done" : "failed",
            output_log: out.slice(0, 1200),
          });
          return res.success;
        }
        updateWizardSpell(spell.id, {
          status: "awaiting_approval",
          output_log: `Files written (${filesToWrite.length}). Command awaiting human approval: ${spell.run_command}`,
        });
        return true;
      }

      updateWizardSpell(spell.id, {
        status: "done",
        output_log: `Applied ${filesToWrite.length} file(s) to ${ctx.folderPath}`,
      });
      return true;
    } catch (err) {
      updateWizardSpell(spell.id, { status: "failed", output_log: String(err) });
      return false;
    } finally {
      setRunningSpellId(null);
      setWizardSession({ running: false, activeWorker: "", activeStatusText: "" });
    }
  };

  const handleRunSelectedSequentially = async (acceptAllFirst = false) => {
    if (executingQueue) return;
    if (acceptAllFirst) {
      setWizardSession({
        spells: useAppStore.getState().wizardSession.spells.map((s) => ({ ...s, accepted: true })),
      });
    }
    setExecutingQueue(true);
    try {
      const ordered = [...useAppStore.getState().wizardSession.spells].sort(
        (a, b) => a.spell_number - b.spell_number,
      );
      for (const sp of ordered) {
        const fresh = useAppStore.getState().wizardSession.spells.find((x) => x.id === sp.id);
        if (!fresh || !fresh.accepted || fresh.status === "done" || fresh.status === "dismissed") continue;
        const ok = await castSingleSpell(fresh);
        if (!ok) {
          addToast({
            type: "warning",
            title: `Stopped at Spell ${fresh.spell_number}`,
            description: "Remaining dependent Spells paused to prevent conflicts.",
          });
          break;
        }
      }
    } finally {
      setExecutingQueue(false);
    }
  };

  const handleApproveSpellCommand = async (spell: WizardSpell) => {
    if (!spell.run_command) return;
    const guard = evaluateCommandGuardrail(spell.run_command);
    if (useGuardrails && guard.level === "blocked") {
      updateWizardSpell(spell.id, { status: "failed", output_log: guard.reason });
      addToast({ type: "error", title: "Blocked by Sandbox Guardrail", description: guard.reason });
      return;
    }
    const ctx = await ensureProjectInitialized();
    if (!ctx) return;

    setRunningSpellId(spell.id);
    setWizardSession({
      running: true,
      activeWorker: spell.worker,
      activeStatusText: `Running command for Spell ${spell.spell_number}...`,
    });
    updateWizardSpell(spell.id, { status: "running" });
    try {
      const res = await api.runUserTerminalCommand("powershell", ctx.folderPath, spell.run_command);
      const out = (res.stdout || res.stderr || `Exited ${res.exit_code}`).trim();
      updateWizardSpell(spell.id, {
        status: res.success ? "done" : "failed",
        output_log: out.slice(0, 1200),
      });
      addToast({
        type: res.success ? "success" : "warning",
        title: res.success ? `Spell ${spell.spell_number} verified` : `Spell ${spell.spell_number} exited ${res.exit_code}`,
      });
    } catch (err) {
      updateWizardSpell(spell.id, { status: "failed", output_log: String(err) });
    } finally {
      setRunningSpellId(null);
      setWizardSession({ running: false, activeWorker: "", activeStatusText: "" });
    }
  };

  const handleSaveSpellCredentials = async (spell: WizardSpell) => {
    const ctx = await ensureProjectInitialized();
    if (!ctx) return;
    try {
      let saved = 0;
      for (const cred of spell.required_credentials) {
        const val = credValues[`${spell.id}:${cred.key}`]?.trim();
        if (val) {
          await api.saveProjectEnvVar({
            projectId: ctx.projectId,
            environment: "dev",
            varKey: cred.key,
            varValue: val,
            isSecret: cred.is_secret,
          });
          saved++;
        }
      }
      if (saved > 0) {
        addToast({ type: "success", title: `Stored ${saved} credential(s) in .env Vault & OS Keyring` });
      }
    } catch (err) {
      addToast({ type: "error", title: "Failed to save credentials", description: String(err) });
    }
  };

  const completedCount = spells.filter((s) => s.status === "done").length;
  const acceptedCount = spells.filter((s) => s.accepted).length;
  const latestPlanTurnId = [...turns].reverse().find((t) => Boolean(t.plan))?.id;
  const modelContextLimit = getModelContextLimit(activeModel?.model || "", activeModel?.tag);
  const remainingTokens = Math.max(0, modelContextLimit - sessionTokensUsed);

  return (
    <div className="w-full h-[calc(100vh-3rem)] flex overflow-hidden bg-[var(--bg)]">
      {/* LEFT: Antigravity-style Project-Wise Chat Sessions */}
      {showSessionsRail && (
        <aside className="w-60 border-r border-[var(--border)] bg-[var(--surface)]/60 flex flex-col shrink-0 overflow-hidden">
          <div className="p-2.5 border-b border-[var(--border)] space-y-1.5 shrink-0">
            <button
              type="button"
              onClick={() => startNewSessionForProject()}
              className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--primary)]/50 text-xs font-medium text-[var(--text)] flex items-center gap-2 cursor-pointer transition-colors"
            >
              <MessageSquarePlus className="w-3.5 h-3.5 text-[var(--primary)]" />
              <span>New Conversation</span>
            </button>
            <div className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
              <button
                type="button"
                onClick={() => useAppStore.getState().navigate("playbooks")}
                className="flex-1 px-2 py-1 rounded hover:bg-[var(--surface-elevated)] hover:text-[var(--text)] text-left truncate cursor-pointer"
                title="Open Playbooks & Automations"
              >
                Automations
              </button>
              <button
                type="button"
                onClick={() => useAppStore.getState().navigate("settings")}
                className="flex-1 px-2 py-1 rounded hover:bg-[var(--surface-elevated)] hover:text-[var(--text)] text-left truncate cursor-pointer"
                title="Open Customizations & Providers"
              >
                Customizations
              </button>
            </div>
          </div>
          <div className="h-9 px-3 border-b border-[var(--border)] flex items-center justify-between shrink-0">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Projects</span>
            <button
              type="button"
              onClick={() => void handleOpenFolderAsProject()}
              className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              title="Open Local Project Folder"
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-3 text-xs">
            {(() => {
              // Merge duplicate legacy projects with the same normalized name under one sidebar folder
              const groups = new Map<string, { project?: Project; name: string; sessions: WizardStoredSession[] }>();
              const idToGroupKey = new Map<string, string>();
              for (const p of projectsList) {
                const nameKey = `name:${p.name.trim().toLowerCase() || p.id}`;
                idToGroupKey.set(p.id, nameKey);
                const cur = groups.get(nameKey);
                if (!cur) {
                  groups.set(nameKey, { project: p, name: p.name, sessions: [] });
                } else if (!cur.project?.folder_path && p.folder_path) {
                  cur.project = p;
                }
              }
              for (const s of storedSessions) {
                if (!s.turns || s.turns.length === 0) continue;
                const mappedById = s.projectId ? idToGroupKey.get(s.projectId) : undefined;
                const isExplicitGeneral =
                  !s.projectId || s.projectId === "general" || s.projectName === "General Workspace";
                const mappedByName =
                  !isExplicitGeneral && s.projectName ? `name:${s.projectName.trim().toLowerCase()}` : undefined;
                const key = isExplicitGeneral
                  ? "general"
                  : mappedById ?? (mappedByName && groups.has(mappedByName) ? mappedByName : "general");
                const existing = groups.get(key);
                if (existing) {
                  existing.sessions.push(s);
                } else {
                  groups.set(key, {
                    name: key === "general" ? "General Workspace" : s.projectName || "General Workspace",
                    sessions: [s],
                  });
                }
              }
              const entries = Array.from(groups.entries()).filter(
                ([, g]) => g.sessions.length > 0 || g.project
              );
              if (entries.length === 0) {
                return (
                  <div className="p-3 text-[11px] text-[var(--text-muted)]">
                    Start chatting to save project-wise Blue Wizard sessions.
                  </div>
                );
              }
              return entries.map(([pid, grp]) => (
                <div key={pid} className="space-y-1">
                  <div className="flex items-center justify-between gap-1 px-1.5 py-1 text-[11px] text-[var(--text-muted)]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Folder className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate font-medium">{grp.name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => startNewSessionForProject(grp.project)}
                      className="p-0.5 hover:text-[var(--text)] cursor-pointer shrink-0"
                      title={`New session in ${grp.name}`}
                    >
                      <MessageSquarePlus className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="space-y-0.5 pl-2">
                    {grp.sessions.map((sess) => {
                      const active = sess.id === activeSessionId;
                      return (
                        <div
                          key={sess.id}
                          onClick={() => loadStoredSession(sess)}
                          className={`group w-full text-left px-2 py-1.5 flex items-center justify-between gap-1.5 text-[11px] cursor-pointer transition-colors ${
                            active
                              ? "bg-[var(--surface-elevated)] text-[var(--text)] font-medium border border-[var(--border)]"
                              : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)]/40"
                          }`}
                        >
                          <span className="truncate flex-1">{sess.title}</span>
                          <span className="text-[10px] opacity-70 shrink-0 group-hover:hidden">
                            {formatRelativeAge(sess.updatedAt)}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => deleteStoredSession(sess.id, e)}
                            className="hidden group-hover:inline-flex p-0.5 text-[var(--text-muted)] hover:text-rose-400 shrink-0 cursor-pointer"
                            title="Delete session"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ));
            })()}
          </div>
        </aside>
      )}

      {/* CENTER: Google AI Studio Playground Stage */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <div className="h-11 px-5 border-b border-[var(--border)] flex items-center justify-between shrink-0 bg-[var(--bg)]">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowSessionsRail((v) => !v)}
              className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              title="Toggle project sessions"
            >
              <PanelLeft className="w-3.5 h-3.5" />
            </button>
            <img src="/blue-wizard-logo.png" alt="Blue Wizard" className="w-5 h-5 object-contain shrink-0" />
            <span className="text-xs font-semibold text-[var(--text)]">Blue Wizard</span>
            <span className="text-[11px] text-[var(--text-muted)]">Playground</span>
          </div>
          <div className="flex items-center gap-2">
            {turns.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const ctxLines = [
                      projectName ? `# Project: ${projectName}` : "# Blue Wizard Session",
                      clientName ? `Client: ${clientName}` : "",
                      createdFolderPath ? `Workspace: ${createdFolderPath}` : "",
                      plan?.stack
                        ? `Stack: ${Object.entries(plan.stack)
                            .map(([k, v]) => `${k}=${v}`)
                            .join(", ")}`
                        : "",
                      "",
                      ...turns.map((t) => `## ${t.role === "user" ? "You" : "Blue Wizard"}\n${t.text}`),
                    ]
                      .filter(Boolean)
                      .join("\n\n");
                    navigator.clipboard.writeText(ctxLines);
                    addToast({ type: "success", title: "Copied full chat context" });
                  }}
                  className="px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer inline-flex items-center gap-1"
                  title="Copy full chat + project context"
                >
                  <Copy className="w-3 h-3" />
                  Copy Context
                </button>
                <button
                  type="button"
                  onClick={(e) => deleteStoredSession(activeSessionId, e)}
                  className="px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-rose-400 cursor-pointer inline-flex items-center gap-1"
                  title="Delete current chat"
                >
                  <Trash2 className="w-3 h-3" />
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => startNewSessionForProject()}
                  className="px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  New session
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setShowRunSettings((v) => !v)}
              className={`p-1.5 border cursor-pointer ${
                showRunSettings
                  ? "border-[var(--primary)] text-[var(--primary)]"
                  : "border-[var(--border)] text-[var(--text-muted)]"
              }`}
              title="Toggle Run settings"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-6">
          <div className="max-w-4xl mx-auto space-y-6">
            {!activeModel && (
              <div className="p-3 border border-amber-500/40 bg-amber-500/5 flex items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Configure an AI Provider key in Settings before running Blue Wizard.</span>
                </div>
                <Button size="sm" onClick={() => navigate("settings")}>
                  Open Settings
                </Button>
              </div>
            )}

            {turns.length === 0 && (
              <div className="py-10 space-y-8">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div className="space-y-3 max-w-lg">
                    <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text)]">
                      Build with Blue Wizard
                    </h1>
                    <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
                      Lightweight intent routing, query optimization, cost budgeting, and sequential Spell execution across Frontend, Backend, Tests, Containers, and Hosting.
                    </p>
                  </div>
                  <div className="p-3 flex items-center gap-3.5 shrink-0">
                    <img src="/blue-wizard-logo.png" alt="Blue Wizard" className="w-16 h-16 object-contain shrink-0" />
                    <div className="text-xs space-y-0.5">
                      <div className="font-semibold text-[var(--text)]">Blue Wizard</div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {activeModel ? activeModel.label : "No model configured"}
                      </div>
                      <div className="text-[10px] font-mono text-emerald-500">
                        {useCache ? "Cache ON" : "Cache OFF"} · {mode.toUpperCase()}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 border-t border-[var(--border)] pt-5">
                  {STARTER_PROMPTS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => handleRun(sp)}
                      className="w-full text-left py-2 px-3 border border-transparent hover:border-[var(--border)] hover:bg-[var(--surface)] flex items-center justify-between gap-3 text-xs text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer transition-colors"
                    >
                      <span className="truncate">{sp}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {turns.map((turn, turnIdx) => (
              <div key={turn.id} className="space-y-2.5 pb-4">
                {turn.role === "user" ? (
                  <div className="group flex flex-col items-end gap-1.5">
                    {turn.attachments && turn.attachments.length > 0 && (
                      <div className="max-w-[82%] flex flex-wrap justify-end gap-1.5">
                        {turn.attachments.map((att) =>
                          att.previewUrl ? (
                            <div
                              key={att.id}
                              className="group/att relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-sm"
                              title={att.name}
                            >
                              <img
                                src={att.previewUrl}
                                alt={att.name}
                                className="h-14 w-14 object-cover"
                              />
                            </div>
                          ) : (
                            <span
                              key={att.id}
                              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[10px] text-[var(--text-muted)]"
                            >
                              <Paperclip className="h-3 w-3" />
                              <span className="max-w-[140px] truncate">{att.name}</span>
                            </span>
                          ),
                        )}
                      </div>
                    )}
                    <div className="max-w-[82%] rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] px-4 py-2.5 text-xs sm:text-[13px] text-[var(--text)] leading-relaxed whitespace-pre-wrap">
                      {turn.text.replace(/\n\n\[Attachments:[^\]]+\]$/, "")}
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition-opacity pr-1">
                      <span>{turn.timestamp ? formatRelativeAge(turn.timestamp) : "now"}</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(turn.text);
                          addToast({ type: "success", title: "Copied message" });
                        }}
                        className="hover:text-[var(--text)] cursor-pointer p-0.5"
                        title="Copy prompt"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRevertToTurn(turnIdx, turn)}
                        className="hover:text-amber-400 cursor-pointer p-0.5"
                        title={
                          turn.gitCommitHash
                            ? `Revert code & chat to commit ${turn.gitCommitHash.slice(0, 7)}`
                            : "Revert chat to this point"
                        }
                      >
                        <Undo2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="group space-y-2 border-b border-[var(--border)]/60 pb-4">
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span className="font-semibold text-[var(--text)] flex items-center gap-1.5">
                        <img src="/blue-wizard-logo.png" alt="BW" className="w-3.5 h-3.5 object-contain" />
                        Blue Wizard
                      </span>
                      <div className="flex items-center gap-2">
                        {turn.plan && (
                          <span className="font-mono text-[10px]">
                            {turn.plan.cache_hit ? "Cache Hit · 0 tokens" : `${turn.plan.tokens_used} tokens`}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(turn.text);
                            addToast({ type: "success", title: "Copied response" });
                          }}
                          className="opacity-0 group-hover:opacity-100 transition-opacity text-[10px] text-[var(--text-muted)] hover:text-[var(--text)] inline-flex items-center gap-1 cursor-pointer"
                          title="Copy response"
                        >
                          <Copy className="w-3 h-3" />
                          Copy
                        </button>
                      </div>
                    </div>
                    <WizardRichMessage text={turn.text} workspaceFolder={createdFolderPath} />
                    {(turn.isError || turn.text.startsWith("Error:")) && (
                      <div className="pt-1.5 flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={running}
                          onClick={() => {
                            const retryText =
                              turn.retryPrompt ??
                              turns
                                .slice(0, turnIdx)
                                .reverse()
                                .find((t) => t.role === "user")?.text;
                            if (retryText) {
                              void handleRun(retryText);
                            }
                          }}
                        >
                          <RefreshCw className="w-3 h-3" />
                          Retry
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                {turn.plan && turn.id === latestPlanTurnId && plan && (
                  <div className="space-y-5 pt-3">
                    {/* Workflow, Project Fields & Cost Budget */}
                    <div className="border border-[var(--border)] bg-[var(--surface)] p-4 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-semibold text-[var(--text)]">
                            Workflow, Project Fields &amp; Cost Budget
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            ${plan.cost_budget.monthly_infra_usd}/mo infra · ~{plan.cost_budget.token_budget_estimate.toLocaleString()} tokens · {plan.cost_budget.timeline_days} days
                          </div>
                        </div>
                        {createdFolderPath ? (
                          <Badge variant="success">Workspace Ready</Badge>
                        ) : (
                          <Button size="sm" onClick={ensureProjectInitialized} disabled={creatingProject}>
                            {creatingProject ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FolderPlus className="w-3.5 h-3.5" />}
                            Create Project &amp; Folder
                          </Button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[10px] text-[var(--text-muted)] mb-1">Project Name</label>
                          <Input value={projectName} onChange={(e) => setWizardSession({ projectName: e.target.value })} />
                        </div>
                        <div>
                          <label className="block text-[10px] text-[var(--text-muted)] mb-1">Client</label>
                          <Input value={clientName} onChange={(e) => setWizardSession({ clientName: e.target.value })} />
                        </div>
                        <div>
                          <label className="block text-[10px] text-[var(--text-muted)] mb-1">
                            Budget ({settings.default_currency})
                          </label>
                          <Input type="number" value={budgetVal} onChange={(e) => setWizardSession({ budgetVal: e.target.value })} />
                        </div>
                        <div className="p-2 border border-[var(--border)] bg-[var(--bg)] flex flex-col justify-center">
                          <span className="text-[10px] text-[var(--text-muted)]">Estimated Value</span>
                          <span className="text-xs font-mono font-semibold text-emerald-500">
                            {formatCurrency(Number(budgetVal) || 0, settings.default_currency)}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {Object.entries(plan.stack ?? {}).map(([layer, tech]) => (
                          <div key={layer} className="p-2 border border-[var(--border)] bg-[var(--bg)]">
                            <div className="text-[10px] uppercase font-mono text-[var(--text-muted)]">{layer}</div>
                            <div className="text-[11px] font-medium text-[var(--text)] truncate" title={tech}>
                              {tech}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Checkbox Spell Plan Toolbar: Accept Selected / Accept All */}
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border border-[var(--border)] bg-[var(--surface)]">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-semibold text-[var(--text)] flex items-center gap-1.5">
                          <Cpu className="w-3.5 h-3.5 text-[#38BDF8]" />
                          Spell Plan ({completedCount}/{spells.length} done · {acceptedCount} selected)
                        </span>
                        {Array.from(new Set((spells ?? []).map((s) => s.worker))).map((w) => (
                          <span
                            key={w}
                            className="px-2 py-0.5 border border-[var(--border)] bg-[var(--bg)] text-[10px] text-[var(--text-muted)] flex items-center gap-1"
                          >
                            <Bot className="w-3 h-3 text-[var(--primary)]" />
                            {w}
                          </span>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={executingQueue}
                          onClick={() => handleRunSelectedSequentially(false)}
                        >
                          {executingQueue ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                          Accept Selected ({acceptedCount})
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={executingQueue}
                          onClick={() => handleRunSelectedSequentially(true)}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          Accept All
                        </Button>
                        {createdProjectId && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => navigate("frontend_studio")}>
                              <Layers className="w-3 h-3" />
                              Frontend Studio
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => navigate("code_studio")}>
                              <FileCode2 className="w-3 h-3" />
                              Code Studio
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => navigate("infra_hub")}>
                              <ExternalLink className="w-3 h-3" />
                              Docker / K8s
                            </Button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Sequential Spells with Checkboxes & Dependency Guards */}
                    <div className="space-y-3">
                      {(spells ?? []).map((spell) => {
                        const isExpanded = Boolean(expandedFiles[spell.id]);
                        const blockingDeps = getBlockingDeps(spell, spells);
                        const guardrail = spell.run_command ? evaluateCommandGuardrail(spell.run_command) : null;
                        return (
                          <div key={spell.id} className="border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={spell.accepted}
                                  onChange={(e) => updateWizardSpell(spell.id, { accepted: e.target.checked })}
                                  className="accent-[var(--primary)] cursor-pointer"
                                  title="Include this Spell in sequential execution"
                                />
                                <span className="px-2 py-0.5 border border-[#38BDF8]/40 bg-[#38BDF8]/10 text-[#38BDF8] font-mono text-[11px] font-semibold">
                                  Spell {spell.spell_number}
                                </span>
                                <span className="text-xs font-semibold text-[var(--text)] truncate">{spell.title}</span>
                                <Badge variant="info">{spell.worker}</Badge>
                                {spell.depends_on.length > 0 && (
                                  <span className="text-[10px] font-mono text-[var(--text-muted)]">
                                    Requires: {spell.depends_on.map((n) => `S${n}`).join(", ")}
                                  </span>
                                )}
                              </div>
                              <Badge
                                variant={
                                  spell.status === "done"
                                    ? "success"
                                    : spell.status === "failed"
                                      ? "danger"
                                      : spell.status === "running"
                                        ? "warning"
                                        : "default"
                                }
                              >
                                {spell.status}
                              </Badge>
                            </div>

                            {blockingDeps.length > 0 && (
                              <div className="px-2.5 py-1.5 border border-amber-500/30 bg-amber-500/5 text-[11px] text-amber-400">
                                Paused: requires Spell {blockingDeps.join(", ")} to be accepted and healthy to avoid conflicts.
                              </div>
                            )}

                            <p className="text-xs text-[var(--text-muted)] leading-relaxed">{spell.summary}</p>

                            {(spell.files.length > 0 || spell.image_asset) && (
                              <div className="border border-[var(--border)] bg-[var(--bg)]">
                                <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setExpandedFiles((p) => ({ ...p, [spell.id]: !p[spell.id] }))}
                                    className="flex items-center gap-1.5 text-xs font-mono text-[var(--text)] cursor-pointer"
                                  >
                                    {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                                    <span>{spell.files.length} file(s)</span>
                                    {spell.image_asset && (
                                      <span className="text-[10px] text-[#2DD4BF] flex items-center gap-1 ml-2">
                                        <ImageIcon className="w-3 h-3" />
                                        {spell.image_asset.filename}
                                      </span>
                                    )}
                                  </button>
                                  <div className="flex items-center gap-1.5">
                                    <Button
                                      size="sm"
                                      variant="secondary"
                                      disabled={spell.status === "running"}
                                      onClick={() => castSingleSpell(spell)}
                                    >
                                      Apply Spell Files
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => updateWizardSpell(spell.id, { status: "dismissed", accepted: false })}
                                    >
                                      Dismiss
                                    </Button>
                                  </div>
                                </div>

                                {isExpanded && (
                                  <div className="border-t border-[var(--border)] p-3 space-y-2 max-h-72 overflow-auto">
                                    {(spell.files ?? []).map((f) => (
                                      <div key={f.relative_path} className="space-y-1">
                                        <div className="text-[11px] font-mono text-[var(--primary)]">{f.relative_path}</div>
                                        <pre className="p-2 border border-[var(--border)] bg-[var(--surface)] font-mono text-[10px] leading-4 overflow-auto text-[var(--text)]">
                                          {highlightCodeTokens(f.content.slice(0, 1400))}
                                        </pre>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}

                            {(spell.required_credentials ?? []).length > 0 && (
                              <div className="p-3 border border-amber-500/30 bg-[var(--bg)] space-y-2">
                                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-400">
                                  <KeyRound className="w-3.5 h-3.5" />
                                  Credentials Required
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {(spell.required_credentials ?? []).map((cred) => (
                                    <div key={cred.key}>
                                      <label className="block text-[10px] font-mono text-[var(--text-muted)] mb-1">
                                        {cred.label} ({cred.key})
                                      </label>
                                      <Input
                                        type={cred.is_secret ? "password" : "text"}
                                        placeholder={cred.placeholder}
                                        value={credValues[`${spell.id}:${cred.key}`] ?? ""}
                                        onChange={(e) =>
                                          setCredValues((prev) => ({
                                            ...prev,
                                            [`${spell.id}:${cred.key}`]: e.target.value,
                                          }))
                                        }
                                      />
                                    </div>
                                  ))}
                                </div>
                                <div className="flex justify-end">
                                  <Button size="sm" variant="outline" onClick={() => handleSaveSpellCredentials(spell)}>
                                    Store in .env Vault
                                  </Button>
                                </div>
                              </div>
                            )}

                            {spell.run_command && guardrail && (
                              <div className="p-3 border border-[var(--border)] bg-[var(--bg)] space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 text-xs font-mono text-[#2DD4BF]">
                                    <Terminal className="w-3.5 h-3.5" />
                                    <span>$ {spell.run_command}</span>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <Badge
                                      variant={
                                        guardrail.level === "blocked"
                                          ? "danger"
                                          : guardrail.level === "elevated"
                                            ? "warning"
                                            : "info"
                                      }
                                    >
                                      {guardrail.level}
                                    </Badge>
                                    <Button
                                      size="sm"
                                      variant="secondary"
                                      disabled={(useGuardrails && guardrail.level === "blocked") || runningSpellId === spell.id}
                                      onClick={() => handleApproveSpellCommand(spell)}
                                    >
                                      <Play className="w-3 h-3" />
                                      Approve &amp; Run
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => updateWizardSpell(spell.id, { status: "dismissed", accepted: false })}
                                    >
                                      Dismiss
                                    </Button>
                                  </div>
                                </div>
                                <div className="text-[10px] text-[var(--text-muted)] flex items-center gap-1">
                                  <ShieldAlert className="w-3 h-3 shrink-0" />
                                  {guardrail.reason}
                                </div>
                                {spell.output_log && (
                                  <pre className="p-2 border border-[var(--border)] bg-[var(--surface)] font-mono text-[10px] whitespace-pre-wrap break-words text-[var(--text)] max-h-40 overflow-auto">
                                    {spell.output_log}
                                  </pre>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ))}

            {(toolTraces.length > 0 || eventLog.length > 0) && (
              <div className="border border-[var(--border)] bg-[var(--surface)]/70">
                <button
                  type="button"
                  onClick={() => setShowEventLog((v) => !v)}
                  className="w-full px-3 py-2 flex items-center justify-between text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  <span>
                    {toolTraces.length > 0
                      ? toolTraces[toolTraces.length - 1].humanLabel || toolTraces[toolTraces.length - 1].tool
                      : "Agent Activity"}{" "}
                    ({toolTraces.length} step{toolTraces.length === 1 ? "" : "s"})
                  </span>
                  <span className="font-mono text-[10px]">{showEventLog ? "Hide" : "Details"}</span>
                </button>
                {showEventLog && (
                  <div className="border-t border-[var(--border)] p-3 space-y-1.5 max-h-48 overflow-y-auto">
                    {toolTraces.map((tr) => (
                      <div key={tr.id} className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="flex items-center gap-1.5 text-[var(--text)] truncate">
                          {tr.status === "running" ? (
                            <Loader2 className="w-3 h-3 animate-spin text-[var(--primary)] shrink-0" />
                          ) : (
                            <CheckCircle2
                              className={`w-3 h-3 shrink-0 ${
                                tr.status === "error" ? "text-rose-400" : "text-emerald-400"
                              }`}
                            />
                          )}
                          <span className="truncate">{tr.humanLabel || tr.tool}</span>
                        </span>
                        <span className="text-[10px] font-mono text-[var(--text-muted)] truncate max-w-xs">
                          {tr.resultSummary}
                        </span>
                      </div>
                    ))}
                    {eventLog.map((ev) => (
                      <div key={ev.id} className="flex items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
                        <span className="truncate">
                          [{ev.timestamp}] {ev.message}
                        </span>
                        {ev.detail && <span className="truncate max-w-xs font-mono opacity-75">{ev.detail}</span>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {running && (
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] py-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--primary)]" />
                <span>{activeStatusText || "Processing..."}</span>
              </div>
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
                    void handleRun(retryText, undefined, fb);
                  }
                }}
                onOpenSettings={() => useAppStore.getState().navigate("settings")}
                onDismiss={() => setPendingModelFallback(null)}
              />
            )}

            <div ref={endRef} />
          </div>
        </div>

        {/* Bottom Docked Clarification Form (only appears when agent has doubts) + Prompt Composer */}
        <div className="px-6 pb-4 pt-2 border-t border-[var(--border)] bg-[var(--bg)] shrink-0 space-y-2">
          {pendingClarifications.length > 0 && (
            <div className="max-w-4xl mx-auto border border-amber-500/40 bg-[var(--surface)] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-amber-400">
                  Blue Wizard needs quick clarification
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const wasClarifyOnly = clarifyMode === "clarify";
                    setPendingClarifications([]);
                    if (wasClarifyOnly) {
                      void handleRun("Continue without extra details using sensible production defaults.");
                    }
                  }}
                  className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Dismiss &amp; Continue
                </button>
              </div>
              <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                {pendingClarifications.map((q) => (
                  <div key={q.id} className="space-y-1">
                    <div className="text-xs text-[var(--text)]">{q.question}</div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(q.options ?? []).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setClarifyAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                          className={`px-2 py-0.5 border text-[11px] cursor-pointer ${
                            clarifyAnswers[q.id] === opt
                              ? "border-[var(--primary)] bg-[var(--accent)] text-[var(--text)] font-medium"
                              : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)]"
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                      <input
                        type="text"
                        value={clarifyAnswers[q.id] ?? ""}
                        onChange={(e) => setClarifyAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                        placeholder="Or type custom answer..."
                        className="px-2 py-0.5 text-[11px] bg-[var(--bg)] border border-[var(--border)] text-[var(--text)] min-w-[160px] focus:outline-none focus:border-[var(--primary)]"
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-end gap-2">
                <Button
                  size="sm"
                  onClick={() => {
                    const summary = pendingClarifications
                      .map((q) => `${q.question} -> ${clarifyAnswers[q.id]?.trim() || q.options?.[0] || "Default"}`)
                      .join("; ");
                    setPendingClarifications([]);
                    void handleRun(`Confirmed details: ${summary}`);
                  }}
                >
                  Accept &amp; Send
                </Button>
              </div>
            </div>
          )}

          {queuedMessages.length > 0 && (
            <div className="max-w-4xl mx-auto border border-[var(--border)] bg-[var(--surface)] px-3 py-2 space-y-1">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                Queued ({queuedMessages.length}) - will run automatically next
              </div>
              {queuedMessages.map((q) => (
                <div key={q.id} className="flex items-center justify-between gap-2 text-xs text-[var(--text)]">
                  <span className="truncate">{q.text}</span>
                  <button
                    type="button"
                    onClick={() => setQueuedMessages((prev) => prev.filter((item) => item.id !== q.id))}
                    className="text-[var(--text-muted)] hover:text-rose-400 cursor-pointer shrink-0"
                    title="Remove from queue"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files?.length) void handleAttachFiles(e.dataTransfer.files);
            }}
            className="max-w-4xl mx-auto border border-[var(--border)] bg-[var(--surface)] p-2.5 space-y-2 shadow-[0_0_24px_rgba(56,189,248,0.09)] focus-within:shadow-[0_0_28px_rgba(56,189,248,0.18)] focus-within:border-[#38BDF8]/50 transition-shadow relative"
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,video/*,.txt,.md,.json,.csv,.py,.ts,.tsx,.js,.jsx,.rs,.sql,.yaml,.yml,.toml,.env,.pdf"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) void handleAttachFiles(e.target.files);
                e.target.value = "";
              }}
            />

            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pb-1">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center gap-1.5 px-2 py-1 border border-[var(--border)] bg-[var(--bg)] text-[11px]"
                  >
                    {att.previewUrl ? (
                      <img src={att.previewUrl} alt={att.name} className="w-5 h-5 object-cover shrink-0" />
                    ) : att.kind === "video" ? (
                      <Video className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                    ) : (
                      <Paperclip className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                    )}
                    <span className="max-w-[140px] truncate text-[var(--text)]">{att.name}</span>
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                      className="text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <textarea
              rows={2}
              value={rawRequest}
              onChange={(e) => setRawRequest(e.target.value)}
              onPaste={(e) => {
                const files = Array.from(e.clipboardData?.files || []);
                if (files.length > 0) {
                  void handleAttachFiles(files);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleRun();
                }
              }}
              placeholder={
                listening
                  ? "Listening... speak your request"
                  : running
                    ? "Agent is working... type a follow-up to queue it above..."
                    : "Ask anything, paste/drop images, videos, or files, or describe an app to build..."
              }
              className="w-full bg-transparent text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none resize-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border)]/60">
              <div className="flex flex-wrap items-center gap-2 text-[10px] text-[var(--text-muted)] font-mono">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowContextMenu((v) => !v)}
                    className="p-1 border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:border-[var(--primary)] cursor-pointer inline-flex items-center gap-1"
                    title="Add Context (Files, Folder, Mentions, Actions, Browser, Drive/MCP)"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Attach</span>
                  </button>
                  {showContextMenu && (
                    <div className="absolute bottom-8 left-0 w-56 border border-[var(--border)] bg-[var(--surface)] shadow-xl z-40 py-1.5 text-xs font-sans">
                      <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        Add Context
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShowContextMenu(false);
                          fileInputRef.current?.click();
                        }}
                        className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left text-[var(--text)] hover:bg-[var(--surface-elevated)] cursor-pointer"
                      >
                        <Paperclip className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                        <span>Files / Photos / Videos</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleAttachFolder()}
                        className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left text-[var(--text)] hover:bg-[var(--surface-elevated)] cursor-pointer"
                      >
                        <Folder className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                        <span>Folder</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowContextMenu(false);
                          setRawRequest((p) => `${p ? `${p} ` : ""}@workspace `);
                        }}
                        className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left text-[var(--text)] hover:bg-[var(--surface-elevated)] cursor-pointer"
                      >
                        <AtSign className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                        <span>Mentions (@workspace)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowContextMenu(false);
                          setRawRequest("Generate an interactive Mermaid architecture diagram and tech stack breakdown for this project.");
                        }}
                        className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left text-[var(--text)] hover:bg-[var(--surface-elevated)] cursor-pointer"
                      >
                        <Zap className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                        <span>Actions (Diagram / Dockerize)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowContextMenu(false);
                          setRawRequest((p) => `${p ? `${p} ` : ""}Fetch and analyze https://`);
                        }}
                        className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left text-[var(--text)] hover:bg-[var(--surface-elevated)] cursor-pointer"
                      >
                        <Globe className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                        <span>Browser / Live URL</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowContextMenu(false);
                          navigate("settings");
                        }}
                        className="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left text-[var(--text)] hover:bg-[var(--surface-elevated)] cursor-pointer border-t border-[var(--border)] mt-1 pt-1.5"
                      >
                        <span className="flex items-center gap-2.5">
                          <HardDrive className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                          <span>Drive / MCPs</span>
                        </span>
                        <span className="text-[11px] text-[#38BDF8]">Set up</span>
                      </button>
                    </div>
                  )}
                </div>
                <span>{activeModel?.label || "No model"}</span>
                <span>· {mode}</span>
                {listening && <span className="text-[#38BDF8]">· Mic Active</span>}
                <div
                  className="relative"
                  onMouseEnter={() => setShowTokenPopover(true)}
                  onMouseLeave={() => setShowTokenPopover(false)}
                >
                  <button
                    type="button"
                    onClick={() => setShowTokenPopover((v) => !v)}
                    className="px-1.5 py-0.5 border border-[var(--border)] bg-[var(--bg)] hover:border-[var(--primary)] cursor-pointer"
                  >
                    {formatTokenCount(sessionTokensUsed)} / {formatTokenCount(modelContextLimit)} tok
                  </button>
                  {showTokenPopover && (
                    <div className="absolute bottom-7 left-0 w-64 p-3 border border-[var(--border)] bg-[var(--surface)] shadow-xl z-30 space-y-2 text-[11px] font-sans">
                      <div className="font-semibold text-[var(--text)]">Context &amp; Token Usage</div>
                      <div className="space-y-1 text-[var(--text-muted)]">
                        <div className="flex justify-between">
                          <span>Model</span>
                          <span className="font-mono text-[var(--text)] truncate max-w-[140px]">
                            {activeModel?.model || "None"}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>Used this session</span>
                          <span className="font-mono text-[var(--text)]">{sessionTokensUsed.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Remaining window</span>
                          <span className="font-mono text-emerald-400">{remainingTokens.toLocaleString()}</span>
                        </div>
                      </div>
                      <div className="h-1.5 w-full bg-[var(--bg)] border border-[var(--border)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--primary)]"
                          style={{
                            width: `${Math.min(100, Math.round((sessionTokensUsed / Math.max(modelContextLimit, 1)) * 100))}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const next = !speakReplies;
                    speakRepliesRef.current = next;
                    setSpeakReplies(next);
                    if (!next) stopSpeaking();
                  }}
                  className={`p-1.5 border cursor-pointer ${
                    speakReplies
                      ? "border-[#38BDF8]/60 text-[#38BDF8]"
                      : "border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                  title={speakReplies ? "Mute voice replies" : "Read replies aloud"}
                >
                  {speakReplies ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={toggleSpeechInput}
                  className={`p-1.5 border cursor-pointer ${
                    listening
                      ? "border-rose-500 text-rose-400"
                      : "border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                  title={listening ? "Stop voice input" : "Voice input (Speech-to-Text)"}
                >
                  {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                </button>
                <Button
                  size="sm"
                  onClick={() => handleRun()}
                  disabled={!rawRequest.trim() && attachments.length === 0}
                >
                  {running ? "Queue" : "Run Ctrl+Enter"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT: Google AI Studio Run Settings Panel */}
      {showRunSettings && (
        <aside className="w-72 border-l border-[var(--border)] bg-[var(--surface)] flex flex-col shrink-0 overflow-y-auto">
          <div className="h-11 px-4 border-b border-[var(--border)] flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text)]">Run settings</span>
          </div>

          <div className="p-4 space-y-5 text-xs">
            {/* Local Llama Intent Gate Helper (Stage-1 Wrapper, Always First) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">Local Llama Wrapper (Stage 1)</span>
                <span
                  className={`text-[10px] font-mono ${
                    llamaStatus?.server_running ? "text-emerald-500" : "text-[var(--text-muted)]"
                  }`}
                >
                  {llamaStatus?.server_running ? "Online" : llamaStatus?.ollama_installed ? "Stopped" : "Not installed"}
                </span>
              </div>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-xs text-[var(--text)]">Use Local Llama Router</span>
                <input
                  type="checkbox"
                  checked={useLocalLlama}
                  onChange={(e) => setUseLocalLlama(e.target.checked)}
                  className="accent-[var(--primary)]"
                />
              </label>

              <Select
                className="h-8 text-[11px]"
                value={localLlamaModel}
                onChange={(e) => setLocalLlamaModel(e.target.value)}
              >
                <option value="llama3.2:1b">llama3.2:1b (~1.3GB, Fast)</option>
                <option value="llama3.2:3b">llama3.2:3b (~2.0GB)</option>
                <option value="qwen2.5:1.5b">qwen2.5:1.5b (~1.0GB)</option>
                <option value="phi3:mini">phi3:mini (~2.2GB)</option>
              </Select>

              <Button
                size="sm"
                variant="outline"
                className="w-full"
                disabled={installingLlama}
                onClick={async () => {
                  setInstallingLlama(true);
                  try {
                    const msg = await api.installLocalLlamaModel(localLlamaModel);
                    refreshLlamaStatus();
                    addToast({ type: "success", title: "Local Llama Ready", description: msg });
                  } catch (err) {
                    addToast({ type: "error", title: "Local Llama setup failed", description: String(err) });
                  } finally {
                    setInstallingLlama(false);
                  }
                }}
              >
                {installingLlama ? <Loader2 className="w-3 h-3 animate-spin" /> : <Cpu className="w-3 h-3" />}
                {installingLlama ? "Installing / Pulling..." : `Install & Pull ${localLlamaModel}`}
              </Button>
            </div>

            <div className="space-y-1.5 border-t border-[var(--border)] pt-4">
              <label className="block text-[11px] font-medium text-[var(--text-muted)]">Model</label>
              <Select
                className="h-8 text-xs"
                value={activeModel?.id ?? ""}
                onChange={(e) => setSelectedModelId(e.target.value)}
              >
                {availableModels.length === 0 && <option value="">No configured models</option>}
                {availableModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({m.tag})
                  </option>
                ))}
              </Select>
              <p className="text-[10px] text-[var(--text-muted)] leading-snug">
                {Object.values(providerLiveModels).flat().length > 0
                  ? `${Object.values(providerLiveModels).flat().length} live model(s) unlocked across ${Object.keys(providerLiveModels).join(", ")}. Auto-fallback enabled.`
                  : "Stage 1 lightweight intent gate checks context before running full Spell orchestration."}
              </p>
            </div>

            <div className="space-y-1.5 border-t border-[var(--border)] pt-4">
              <label className="block text-[11px] font-medium text-[var(--text-muted)]">Thinking / Agent Mode</label>
              <Select
                className="h-8 text-xs"
                value={mode}
                onChange={(e) => setMode(e.target.value as WizardMode)}
              >
                <option value="fast">Fast</option>
                <option value="thinking">Thinking (Cost + Architecture)</option>
                <option value="coding">Coding (Production Files)</option>
              </Select>
            </div>

            <div className="space-y-3 border-t border-[var(--border)] pt-4">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">Tools &amp; Guardrails</div>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-xs text-[var(--text)]">Prompt Cache</span>
                <input
                  type="checkbox"
                  checked={useCache}
                  onChange={(e) => setUseCache(e.target.checked)}
                  className="accent-[var(--primary)]"
                />
              </label>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-xs text-[var(--text)]">Query Optimizer</span>
                <input
                  type="checkbox"
                  checked={useOptimizer}
                  onChange={(e) => setUseOptimizer(e.target.checked)}
                  className="accent-[var(--primary)]"
                />
              </label>

              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-xs text-[var(--text)]">Sandbox Guardrails</span>
                <input
                  type="checkbox"
                  checked={useGuardrails}
                  onChange={(e) => setUseGuardrails(e.target.checked)}
                  className="accent-[var(--primary)]"
                />
              </label>

              <button
                type="button"
                onClick={() => {
                  clearWizardCache();
                  addToast({ type: "info", title: "Blue Wizard cache cleared" });
                }}
                className="w-full py-1.5 px-2.5 border border-[var(--border)] bg-[var(--bg)] text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Clear Prompt Cache
              </button>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
};
