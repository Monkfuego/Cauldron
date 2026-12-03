export interface CodeStudioModelOption {
  id: string;
  label: string;
  provider: "openai" | "anthropic" | "gemini" | "openrouter" | "openai_compatible";
  model: string;
  baseUrl: string;
  tag: string;
}

export const CODE_STUDIO_MODEL_OPTIONS: CodeStudioModelOption[] = [
  {
    id: "nvidia-nemotron-super-49b",
    label: "NVIDIA Nemotron 70B Instruct",
    provider: "openai_compatible",
    model: "nvidia/llama-3.1-nemotron-70b-instruct",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    tag: "Primary · Recommended",
  },
  {
    id: "nvidia-llama-33-70b",
    label: "Llama 3.3 70B (NVIDIA NIM)",
    provider: "openai_compatible",
    model: "meta/llama-3.3-70b-instruct",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    tag: "Fast · General",
  },
  {
    id: "nvidia-qwen-25-coder-32b",
    label: "Qwen 2.5 Coder 32B",
    provider: "openai_compatible",
    model: "qwen/qwen2.5-coder-32b-instruct",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    tag: "Trading & Code",
  },
  {
    id: "nvidia-deepseek-r1",
    label: "DeepSeek R1",
    provider: "openai_compatible",
    model: "deepseek-ai/deepseek-r1",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    tag: "Math & Reasoning",
  },
  {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen",
    provider: "gemini",
    model: "gemini-4-hydrogen",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    tag: "Coding",
  },
  {
    id: "gemini-4-carbon",
    label: "Gemini 4 Carbon",
    provider: "gemini",
    model: "gemini-4-carbon",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    tag: "Frontier",
  },
  {
    id: "gemini-4-argon",
    label: "Gemini 4 Argon",
    provider: "gemini",
    model: "gemini-4-argon",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    tag: "Balanced",
  },
  {
    id: "gemini-3-5-flash-lite",
    label: "Gemini 3.5 Flash-Lite",
    provider: "gemini",
    model: "gemini-3.5-flash-lite",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    tag: "Fast",
  },
  {
    id: "gemini-2-5-pro",
    label: "Gemini 2.5 Pro",
    provider: "gemini",
    model: "gemini-2.5-pro",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    tag: "2M Ctx",
  },
  {
    id: "gemini-2-5-flash",
    label: "Gemini 2.5 Flash",
    provider: "gemini",
    model: "gemini-2.5-flash",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    tag: "1M Ctx",
  },
  {
    id: "claude-opus-5-5",
    label: "Claude Opus 5.5",
    provider: "anthropic",
    model: "claude-opus-5-5",
    baseUrl: "https://api.anthropic.com/v1",
    tag: "Agentic",
  },
  {
    id: "claude-sonnet-5-5",
    label: "Claude Sonnet 5.5",
    provider: "anthropic",
    model: "claude-sonnet-5-5",
    baseUrl: "https://api.anthropic.com/v1",
    tag: "Recommended",
  },
  {
    id: "claude-haiku-5-5",
    label: "Claude Haiku 5.5",
    provider: "anthropic",
    model: "claude-haiku-5-5",
    baseUrl: "https://api.anthropic.com/v1",
    tag: "Fast",
  },
  {
    id: "claude-sonnet-4-5",
    label: "Claude Sonnet 4.5",
    provider: "anthropic",
    model: "claude-sonnet-4-5",
    baseUrl: "https://api.anthropic.com/v1",
    tag: "Coding",
  },
  {
    id: "gpt-6-2-astra",
    label: "GPT-6.2 Astra",
    provider: "openai",
    model: "gpt-6.2-astra",
    baseUrl: "https://api.openai.com/v1",
    tag: "Reasoning",
  },
  {
    id: "gpt-6-2-sol",
    label: "GPT-6.2 Sol",
    provider: "openai",
    model: "gpt-6.2-sol",
    baseUrl: "https://api.openai.com/v1",
    tag: "Balanced",
  },
  {
    id: "gpt-6-luna",
    label: "GPT-6 Luna",
    provider: "openai",
    model: "gpt-6-luna",
    baseUrl: "https://api.openai.com/v1",
    tag: "Fast",
  },
  {
    id: "gpt-4o",
    label: "GPT-4o",
    provider: "openai",
    model: "gpt-4o",
    baseUrl: "https://api.openai.com/v1",
    tag: "Balanced",
  },
  {
    id: "ollama-qwen",
    label: "Qwen 2.5 Coder 14B",
    provider: "openai_compatible",
    model: "qwen2.5-coder:14b",
    baseUrl: "http://localhost:11434/v1",
    tag: "Local Ollama",
  },
];

export interface GeneratedCodeFile {
  relative_path: string;
  content: string;
  action: "create" | "modify";
}

export interface CodeStudioPlanResponse {
  plan_summary: string;
  steps: string[];
  files: GeneratedCodeFile[];
  run_command?: string;
}

export const CODE_STUDIO_STARTER_PROMPTS = [
  {
    label: "Full-Stack Next.js + Stripe SaaS",
    prompt:
      "Scaffold a production Next.js App Router SaaS starter with TypeScript, Zod validation, health endpoint, and Stripe checkout API route.",
  },
  {
    label: "FastAPI + LangGraph Agent Backend",
    prompt:
      "Create a FastAPI service with a stateful LangGraph agent endpoint, Pydantic v2 schemas, health check, and pytest unit tests.",
  },
  {
    label: "React + Tailwind Dashboard Component",
    prompt:
      "Build a reusable responsive analytics dashboard module in React + TypeScript with loading skeleton states and Vitest unit tests.",
  },
  {
    label: "Add Tests for Current File",
    prompt:
      "Write thorough unit tests covering happy paths, edge cases, and error handling for the currently open file.",
  },
];

export function isNonChatModel(modelId: string): boolean {
  return /(-tts\b|\btts\b|imagen|veo-|embedding|text-embedding|whisper|moderation|dall-e|audio|speech|transcribe|realtime|robotics|computer-use)/i.test(
    modelId,
  );
}

export function isModelUnavailableError(err: unknown): boolean {
  return /401|403|404|410|429|gone|deprecated|no longer available|not found|not supported|api key|credential|unauthorized|rate.?limit|quota|unavailable|model_not_found|does not exist/i.test(
    String(err),
  );
}

export function pickFallbackModel(
  availableModels: CodeStudioModelOption[],
  activeModel: CodeStudioModelOption | null,
  configuredProviders: string[],
): CodeStudioModelOption | null {
  const chatCandidates = availableModels.filter((m) => !isNonChatModel(m.model));
  if (!activeModel) return chatCandidates[0] ?? null;
  const others = chatCandidates.filter((m) => m.id !== activeModel.id && m.model !== activeModel.model);
  return (
    others.find(
      (m) =>
        configuredProviders.includes(m.provider) &&
        /gemini-2\.5-flash|gemini-2\.5-pro|nemotron|llama-3\.3|qwen|deepseek|claude|gpt-4o/i.test(m.model),
    ) ??
    others.find((m) => configuredProviders.includes(m.provider)) ??
    others[0] ??
    null
  );
}

export function parseCodeStudioAiResponse(raw: string): CodeStudioPlanResponse {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  let parsed: Partial<CodeStudioPlanResponse> & { intent?: string; reply?: string };
  try {
    parsed = JSON.parse(cleaned) as Partial<CodeStudioPlanResponse> & { intent?: string; reply?: string };
  } catch {
    // Conversational fallback if the model answered directly in markdown/prose
    return {
      plan_summary: raw.trim() || "Done.",
      steps: [],
      files: [],
    };
  }

  const rawFiles: GeneratedCodeFile[] = Array.isArray(parsed.files)
    ? parsed.files
        .filter((f) => f && typeof f.relative_path === "string" && typeof f.content === "string")
        .map((f) => ({
          relative_path: f.relative_path.replace(/\\/g, "/").replace(/^\/+/, "").trim(),
          content: f.content,
          action: f.action === "modify" ? ("modify" as const) : ("create" as const),
        }))
        .filter((f) => f.relative_path.length > 0)
    : [];
  const fileMap = new Map<string, GeneratedCodeFile>();
  for (const f of rawFiles) {
    fileMap.set(f.relative_path, f);
  }
  const files = Array.from(fileMap.values());

  const isChatReply = parsed.intent === "chat" || (typeof parsed.reply === "string" && files.length === 0);
  const summaryText =
    typeof parsed.reply === "string" && parsed.reply.trim()
      ? parsed.reply.trim()
      : typeof parsed.plan_summary === "string"
        ? parsed.plan_summary
        : "Generated implementation plan.";

  return {
    plan_summary: summaryText,
    steps: isChatReply ? [] : Array.isArray(parsed.steps) ? parsed.steps.map(String) : [],
    files,
    run_command: typeof parsed.run_command === "string" ? parsed.run_command : undefined,
  };
}

export interface FileTreeNode {
  name: string;
  path: string;
  isDir: boolean;
  children: FileTreeNode[];
}

/** Builds a sorted VS Code-style hierarchical folder/file tree from flat relative paths. */
export function buildFileTree(relativePaths: string[]): FileTreeNode[] {
  const root: FileTreeNode[] = [];

  for (const rawPath of relativePaths) {
    const isExplicitDir = rawPath.endsWith("/") || rawPath.endsWith("\\");
    const clean = rawPath.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
    if (!clean) continue;
    const parts = clean.split("/").filter(Boolean);
    let currentLevel = root;
    let accPath = "";

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      accPath = accPath ? `${accPath}/${part}` : part;
      const isDir = isExplicitDir || i < parts.length - 1;
      let existing = currentLevel.find((n) => n.name === part && n.isDir === isDir);
      if (!existing) {
        existing = { name: part, path: accPath, isDir, children: [] };
        currentLevel.push(existing);
      }
      currentLevel = existing.children;
    }
  }

  const sortNodes = (nodes: FileTreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    });
    for (const node of nodes) {
      if (node.isDir) sortNodes(node.children);
    }
  };
  sortNodes(root);
  return root;
}
