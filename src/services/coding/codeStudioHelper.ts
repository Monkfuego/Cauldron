export interface CodeStudioModelOption {
  id: string;
  label: string;
  provider: "openai" | "anthropic" | "gemini" | "openai_compatible";
  model: string;
  baseUrl: string;
  tag: string;
}

export const CODE_STUDIO_MODEL_OPTIONS: CodeStudioModelOption[] = [
  {
    id: "claude-3-7-sonnet",
    label: "Claude 3.7 Sonnet",
    provider: "anthropic",
    model: "claude-3-7-sonnet-latest",
    baseUrl: "https://api.anthropic.com/v1",
    tag: "Recommended",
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
    tag: "Fast",
  },
  {
    id: "gpt-4o",
    label: "GPT-4o",
    provider: "openai",
    model: "gpt-4o",
    baseUrl: "https://api.openai.com/v1",
    tag: "Strict JSON",
  },
  {
    id: "o3-mini",
    label: "OpenAI o3-mini",
    provider: "openai",
    model: "o3-mini",
    baseUrl: "https://api.openai.com/v1",
    tag: "Reasoning",
  },
  {
    id: "ollama-qwen",
    label: "Qwen 2.5 Coder (Local Ollama)",
    provider: "openai_compatible",
    model: "qwen2.5-coder:14b",
    baseUrl: "http://localhost:11434/v1",
    tag: "Local",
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

export function parseCodeStudioAiResponse(raw: string): CodeStudioPlanResponse {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const parsed = JSON.parse(cleaned) as Partial<CodeStudioPlanResponse>;
  const files: GeneratedCodeFile[] = Array.isArray(parsed.files)
    ? parsed.files
        .filter((f) => f && typeof f.relative_path === "string" && typeof f.content === "string")
        .map((f) => ({
          relative_path: f.relative_path.replace(/^\/+/, ""),
          content: f.content,
          action: f.action === "modify" ? "modify" : "create",
        }))
    : [];

  return {
    plan_summary: typeof parsed.plan_summary === "string" ? parsed.plan_summary : "Generated implementation plan.",
    steps: Array.isArray(parsed.steps) ? parsed.steps.map(String) : [],
    files,
    run_command: typeof parsed.run_command === "string" ? parsed.run_command : undefined,
  };
}
