import { api } from "@/services/api";
import { formatCatalogContextForAgent } from "@/services/ai/catalogRefreshService";
import { enqueueImageJob } from "@/services/ai/imageWorkerQueue";
import {
  callExternalMcpTool,
  getConnectedMcpContextForAgent,
} from "@/services/ai/mcpConnectorService";
import type { GeneratedCodeFile } from "@/services/coding/codeStudioHelper";
import { useAppStore } from "@/stores/useAppStore";

export type WizardMode = "fast" | "thinking" | "coding";

export type WorkerKind =
  | "Architect Worker"
  | "Frontend Worker"
  | "Backend Worker"
  | "QA Worker"
  | "DevOps Worker";

export type SpellStatus =
  | "pending"
  | "running"
  | "awaiting_approval"
  | "done"
  | "dismissed"
  | "failed";

export interface WizardCredentialRequest {
  key: string;
  label: string;
  placeholder: string;
  is_secret: boolean;
}

export interface WizardSpell {
  id: string;
  spell_number: number;
  title: string;
  worker: WorkerKind;
  service_module:
    | "projects"
    | "frontend_studio"
    | "code_studio"
    | "database_hub"
    | "testing_lab"
    | "infra_hub"
    | "cicd_iac"
    | "hosting_portfolio"
    | "env_vault";
  summary: string;
  status: SpellStatus;
  files: GeneratedCodeFile[];
  run_command?: string;
  docker_action?: "build" | "up" | "ps";
  terraform_action?: "init" | "plan" | "apply";
  required_credentials: WizardCredentialRequest[];
  depends_on: number[];
  accepted: boolean;
  image_asset?: { filename: string; title: string; accent: string };
  output_log?: string;
}

export interface WizardClarifyingQuestion {
  id: string;
  question: string;
  options: string[];
}

export type WizardClarification = WizardClarifyingQuestion;

export interface BlueWizardPlan {
  project_name: string;
  client_name: string;
  client_company: string;
  summary: string;
  clarifying_questions?: WizardClarifyingQuestion[];
  stack: {
    frontend: string;
    backend: string;
    database: string;
    infra: string;
    hosting: string;
  };
  cost_budget: {
    estimated_project_value: number;
    monthly_infra_usd: number;
    token_budget_estimate: number;
    timeline_days: number;
  };
  spells: WizardSpell[];
  tokens_used: number;
  cache_hit: boolean;
  optimized_prompt: string;
}

const WIZARD_CACHE_KEY = "cauldron_blue_wizard_cache_v1";

export function optimizeWizardQuery(
  rawPrompt: string,
  workspaceFiles: string[],
  mode: WizardMode,
): { optimized: string; detectedTags: string[]; savedChars: number } {
  const normalized = rawPrompt.trim().replace(/\s+/g, " ");
  const lower = normalized.toLowerCase();
  const tagMap: [RegExp, string][] = [
    [/\b(react|vite|next|vue|svelte|frontend|ui|landing|tailwind)\b/, "frontend"],
    [/\b(fastapi|flask|django|express|node|nest|rust|api|backend)\b/, "backend"],
    [/\b(postgres|sqlite|mysql|mongo|supabase|prisma|database|db)\b/, "database"],
    [/\b(docker|compose|kubernetes|k8s|pod|container|redis|kafka|queue)\b/, "containers"],
    [/\b(terraform|ci\/cd|github actions|vercel|netlify|deploy|hosting)\b/, "hosting"],
    [/\b(test|pytest|vitest|jest|playwright|e2e)\b/, "testing"],
    [/\b(stripe|razorpay|cashfree|auth|jwt|oauth|login|payment)\b/, "auth_billing"],
  ];
  const detectedTags = tagMap.filter(([re]) => re.test(lower)).map(([, tag]) => tag);
  const treeHint =
    workspaceFiles.length > 0
      ? `Existing files (${workspaceFiles.length}): ${workspaceFiles.slice(0, 25).join(", ")}`
      : "New empty workspace";
  const optimized = `[Mode:${mode}|Domains:${detectedTags.join(",") || "fullstack"}] ${normalized}\n${treeHint}`;
  const savedChars = Math.max(0, rawPrompt.length - normalized.length);
  return { optimized, detectedTags, savedChars };
}

export function evaluateCommandGuardrail(cmd: string): {
  level: "safe" | "elevated" | "blocked";
  reason: string;
} {
  const c = cmd.trim().toLowerCase();
  const blockedPatterns = [
    /\brm\s+-rf\s+[/\\]/,
    /\bdel\s+\/[sq]/,
    /\bformat\s+[a-z]:/,
    /\bshutdown\b/,
    /\bmkfs\b/,
    /\bdrop\s+database\b/,
  ];
  if (blockedPatterns.some((re) => re.test(c))) {
    return { level: "blocked", reason: "Blocked destructive system command by sandbox guardrail." };
  }
  const elevatedPatterns = [
    /\bdocker\s+(compose\s+)?(up|rm|rmi)\b/,
    /\bkubectl\s+(apply|delete)\b/,
    /\bterraform\s+(apply|destroy)\b/,
    /\b(pip|npm|pnpm|cargo)\s+install\b/,
  ];
  if (elevatedPatterns.some((re) => re.test(c))) {
    return { level: "elevated", reason: "Modifies environment, packages, or containers. Explicit human approval required." };
  }
  return { level: "safe", reason: "Read/verify command inside project sandbox. Approve to run." };
}

function hashKey(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `bw_${(h >>> 0).toString(16)}`;
}

function readCache(key: string): Omit<BlueWizardPlan, "cache_hit" | "tokens_used" | "optimized_prompt"> | null {
  try {
    const raw = localStorage.getItem(WIZARD_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, Omit<BlueWizardPlan, "cache_hit" | "tokens_used" | "optimized_prompt">>;
    return map[key] ?? null;
  } catch {
    return null;
  }
}

function writeCache(key: string, val: Omit<BlueWizardPlan, "cache_hit" | "tokens_used" | "optimized_prompt">) {
  try {
    const raw = localStorage.getItem(WIZARD_CACHE_KEY);
    const map = raw
      ? (JSON.parse(raw) as Record<string, Omit<BlueWizardPlan, "cache_hit" | "tokens_used" | "optimized_prompt">>)
      : {};
    const keys = Object.keys(map);
    if (keys.length >= 20) {
      delete map[keys[0]];
    }
    map[key] = val;
    localStorage.setItem(WIZARD_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota
  }
}

export function clearWizardCache(): void {
  try {
    localStorage.removeItem(WIZARD_CACHE_KEY);
  } catch {
    // Ignore
  }
}

export interface WizardIntentResult {
  intent: "chat" | "build";
  reply?: string;
  tokens_used: number;
}

export async function routeWizardIntent(opts: {
  provider: string;
  model: string;
  baseUrl: string;
  rawPrompt: string;
  historySummary?: string;
  localLlamaModel?: string;
}): Promise<WizardIntentResult> {
  if (!opts.rawPrompt.trim()) {
    return { intent: "chat", reply: "", tokens_used: 0 };
  }

  // Try Local Llama (Ollama) Intent Gate first when enabled & installed (0 cloud tokens)
  if (opts.localLlamaModel?.trim()) {
    try {
      const localRes = await api.runLocalLlamaGate(
        opts.localLlamaModel.trim(),
        opts.rawPrompt,
        opts.historySummary || "",
      );
      if (localRes.used_local_llama) {
        return {
          intent: localRes.intent === "chat" ? "chat" : "build",
          reply: localRes.reply,
          tokens_used: 0,
        };
      }
    } catch {
      // Gracefully fall back to main configured provider if Ollama is offline
    }
  }

  const resp = await api.runAiCompletion({
    provider: opts.provider,
    model: opts.model,
    base_url: opts.baseUrl,
    system_prompt: `You are the lightweight intent router for Blue Wizard.
Classify whether the user's message is:
- "chat": a greeting, vague remark, question, or discussion that does NOT yet ask to build/architect a concrete project. Reply helpfully in 1-3 sentences asking what they want to build (never invent a fake project or workspace!).
- "build": a concrete request to plan, architect, scaffold, or build an application/service.
Never use em dashes.
Return ONLY valid JSON: { "intent": "chat" | "build", "reply": "optional chat reply when intent is chat" }`,
    user_prompt: `${opts.historySummary ? `Context:\n${opts.historySummary}\n` : ""}Message: ${opts.rawPrompt.trim()}`,
    temperature: 0.1,
    json_mode: true,
  });

  try {
    const cleaned = resp.content
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    const parsed = JSON.parse(cleaned) as { intent?: string; reply?: string };
    if (parsed.intent === "chat") {
      return {
        intent: "chat",
        reply:
          parsed.reply?.trim() ||
          "Tell me what kind of application or service you would like to build, and I will plan the architecture and Spells.",
        tokens_used: resp.tokens_used,
      };
    }
  } catch {
    // Fall through to build if router JSON parse fails
  }
  return { intent: "build", tokens_used: resp.tokens_used };
}

export function generateSvgIllustrationAsset(title: string, accent = "#8b5cf6"): string {
  const safeTitle = title.replace(/[<>&"]/g, "");
  return `<svg width="640" height="360" viewBox="0 0 640 360" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="640" y2="360" gradientUnits="userSpaceOnUse">
      <stop stop-color="#0B0B12"/>
      <stop offset="1" stop-color="#141422"/>
    </linearGradient>
    <linearGradient id="accentGrad" x1="0" y1="0" x2="1" y2="1">
      <stop stop-color="${accent}"/>
      <stop offset="1" stop-color="#2DD4BF"/>
    </linearGradient>
  </defs>
  <rect width="640" height="360" rx="20" fill="url(#bgGrad)"/>
  <circle cx="510" cy="95" r="76" stroke="${accent}" stroke-opacity="0.35" stroke-width="1.5" stroke-dasharray="6 6"/>
  <circle cx="510" cy="95" r="46" fill="url(#accentGrad)" fill-opacity="0.16"/>
  <rect x="48" y="64" width="320" height="232" rx="16" fill="#181824" stroke="#2D2D42"/>
  <rect x="72" y="92" width="110" height="12" rx="6" fill="url(#accentGrad)"/>
  <rect x="72" y="120" width="240" height="10" rx="5" fill="#32324A"/>
  <rect x="72" y="140" width="190" height="10" rx="5" fill="#32324A"/>
  <rect x="72" y="176" width="120" height="34" rx="10" fill="${accent}"/>
  <text x="72" y="266" fill="#A1A1AA" font-family="system-ui, sans-serif" font-size="13">${safeTitle}</text>
</svg>`;
}

export async function runBlueWizardPlan(opts: {
  provider: string;
  model: string;
  baseUrl: string;
  rawPrompt: string;
  mode: WizardMode;
  workspaceFiles: string[];
  useCache: boolean;
}): Promise<BlueWizardPlan> {
  const { optimized } = optimizeWizardQuery(opts.rawPrompt, opts.workspaceFiles, opts.mode);
  const cacheKey = hashKey(`${opts.mode}|${opts.provider}|${opts.model}|${optimized}`);

  if (opts.useCache) {
    const cached = readCache(cacheKey);
    if (cached) {
      return {
        ...cached,
        tokens_used: 0,
        cache_hit: true,
        optimized_prompt: optimized,
      };
    }
  }

  const systemPrompt = `You are Blue Wizard, the autonomous full-stack Project Architect inside Cauldron.
Mode: ${opts.mode} (fast = concise minimal spells; thinking = thorough cost, workflow, and architecture; coding = rich production starter files).
Rules:
1. Never use em dashes in any text.
2. Parse the natural-language request into structured project fields, optimal workflow, cost/token budget, and an ordered Spell checklist (Spell 1..N) covering Initialization, Frontend, Backend/DB, Testing, and Container/Hosting.
3. For Spell files, produce real, context-aware starter code tailored to the request (not generic placeholders), with normalized relative paths.
4. ONLY include required_credentials if the user explicitly requested a third-party paid service or external DB connection requiring a secret (otherwise return []). Every entry MUST have non-empty "key", "label", and "placeholder".
5. Set "depends_on" on each Spell (e.g. [] for Spell 1, [1] for Spell 2/3, [1,2,3] for tests/deploy) so later steps never run if an earlier prerequisite fails.
6. If any key choice (DB engine, auth method, or hosting target) is genuinely ambiguous, add up to 2 short multiple-choice items in "clarifying_questions".
Return ONLY valid JSON:
{
  "project_name": "Short Project Name",
  "client_name": "Client or Owner",
  "client_company": "Company Name",
  "summary": "2-sentence architectural summary",
  "clarifying_questions": [],
  "stack": {
    "frontend": "e.g. React + Vite + Tailwind",
    "backend": "e.g. FastAPI Python",
    "database": "e.g. PostgreSQL / SQLite",
    "infra": "e.g. Docker + Compose",
    "hosting": "e.g. Vercel + Railway"
  },
  "cost_budget": {
    "estimated_project_value": 45000,
    "monthly_infra_usd": 25,
    "token_budget_estimate": 12000,
    "timeline_days": 14
  },
  "spells": [
    {
      "spell_number": 1,
      "title": "Workspace & Context Initialization",
      "worker": "Architect Worker",
      "service_module": "projects",
      "depends_on": [],
      "summary": "Initialize project workspace, manifests, and architecture docs.",
      "files": [{ "relative_path": "README.md", "action": "create", "content": "# Project..." }],
      "run_command": "",
      "required_credentials": [],
      "image_asset": { "filename": "assets/hero.svg", "title": "Hero Illustration", "accent": "#8b5cf6" }
    }
  ]
}`;

  const resp = await api.runAiCompletion({
    provider: opts.provider,
    model: opts.model,
    base_url: opts.baseUrl,
    system_prompt: systemPrompt,
    user_prompt: optimized,
    temperature: opts.mode === "thinking" ? 0.2 : 0.15,
    json_mode: true,
  });

  const cleaned = resp.content
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const raw = JSON.parse(cleaned) as Partial<BlueWizardPlan>;

  const spells: WizardSpell[] = Array.isArray(raw.spells)
    ? raw.spells.map((s, idx) => {
        const fileMap = new Map<string, GeneratedCodeFile>();
        if (Array.isArray(s.files)) {
          for (const f of s.files) {
            if (f && typeof f.relative_path === "string" && typeof f.content === "string") {
              const rel = f.relative_path.replace(/\\/g, "/").replace(/^\/+/, "").trim();
              if (rel) {
                fileMap.set(rel, {
                  relative_path: rel,
                  content: f.content,
                  action: f.action === "modify" ? "modify" : "create",
                });
              }
            }
          }
        }
        const validCreds: WizardCredentialRequest[] = Array.isArray(s.required_credentials)
          ? s.required_credentials
              .filter(
                (c): c is WizardCredentialRequest =>
                  Boolean(c) &&
                  typeof c.key === "string" &&
                  c.key.trim().length > 0 &&
                  typeof c.label === "string" &&
                  c.label.trim().length > 0,
              )
              .map((c) => ({
                key: c.key.trim(),
                label: c.label.trim(),
                placeholder: typeof c.placeholder === "string" ? c.placeholder : `Enter ${c.key.trim()}`,
                is_secret: c.is_secret !== false,
              }))
          : [];
        const spellNum = Number(s.spell_number) || idx + 1;
        const deps = Array.isArray(s.depends_on)
          ? s.depends_on.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0 && n < spellNum)
          : spellNum > 1
            ? [1]
            : [];
        return {
          id: `spell_${idx + 1}_${Date.now()}`,
          spell_number: spellNum,
          title: String(s.title || `Spell ${idx + 1}`),
          worker: (s.worker as WorkerKind) || "Architect Worker",
          service_module: s.service_module || "code_studio",
          summary: String(s.summary || ""),
          status: "pending",
          accepted: true,
          depends_on: deps,
          files: Array.from(fileMap.values()),
          run_command: typeof s.run_command === "string" && s.run_command.trim() ? s.run_command.trim() : undefined,
          required_credentials: validCreds,
          image_asset: s.image_asset,
        };
      })
    : [];

  const normalizedPlan: Omit<BlueWizardPlan, "cache_hit" | "tokens_used" | "optimized_prompt"> = {
    project_name: String(raw.project_name || "New Cauldron Project"),
    client_name: String(raw.client_name || ""),
    client_company: String(raw.client_company || ""),
    summary: String(raw.summary || "Full-stack project architecture planned by Blue Wizard."),
    stack: {
      frontend: raw.stack?.frontend || "React + Vite",
      backend: raw.stack?.backend || "FastAPI / Node",
      database: raw.stack?.database || "SQLite / PostgreSQL",
      infra: raw.stack?.infra || "Docker",
      hosting: raw.stack?.hosting || "Cloud / VPS",
    },
    cost_budget: {
      estimated_project_value: Number(raw.cost_budget?.estimated_project_value) || 0,
      monthly_infra_usd: Number(raw.cost_budget?.monthly_infra_usd) || 0,
      token_budget_estimate: Number(raw.cost_budget?.token_budget_estimate) || 8000,
      timeline_days: Number(raw.cost_budget?.timeline_days) || 7,
    },
    spells,
  };

  if (opts.useCache && spells.length > 0) {
    writeCache(cacheKey, normalizedPlan);
  }

  return {
    ...normalizedPlan,
    tokens_used: resp.tokens_used,
    cache_hit: false,
    optimized_prompt: optimized,
  };
}


export interface WizardToolTrace {
  id: string;
  tool: string;
  humanLabel?: string;
  argsSummary: string;
  resultSummary: string;
  status: "running" | "done" | "error";
}

function describeToolAction(tool: string, args: Record<string, unknown>): string {
  switch (tool) {
    case "web_search":
      return `Searching live web for "${String(args.query ?? "")}"`;
    case "fetch_url":
      return `Fetching live documentation from ${String(args.url ?? "")}`;
    case "get_live_datetime":
      return "Checking current local date, time, and timezone";
    case "get_app_context":
      return "Inspecting Cauldron projects, stats, and installed CLIs";
    case "list_project_files":
      return "Scanning project workspace directory structure";
    case "read_project_file":
      return `Reading ${String(args.relative_path ?? "file")} from workspace`;
    case "rag_search":
      return `Running precision RAG search for "${String(args.query ?? "")}"`;
    case "run_sandbox_script":
      return `Running ${String(args.runtime ?? "python")} code in isolated sandbox`;
    case "write_project_files":
      return "Writing generated files into project workspace";
    case "run_workspace_command":
      return `Running workspace command: ${String(args.command ?? "").slice(0, 60)}`;
    case "run_readonly_sql":
      return "Querying local Cauldron SQLite database";
    case "call_mcp_tool":
      return `Calling external MCP tool ${String(args.tool_name ?? "")} on ${String(args.server_id ?? "")}`;
    case "manage_project_state":
      return `Updating project ${String(args.action ?? "state")}: "${String(args.title ?? "")}"`;
    case "navigate_module":
      return `Opening Cauldron ${String(args.route ?? "")} module`;
    case "inspect_api_keys_and_models":
      return "Checking configured API keys, available models, and usage limits";
    case "search_stock_images":
      return `Searching stock images for "${String(args.query ?? "")}"`;
    case "generate_image_asset":
      return `Generating visual illustration "${String(args.title ?? "asset")}"`;
    default:
      return `Running ${tool}`;
  }
}

export async function buildLiveRuntimeContext(activeProjectId?: string | null): Promise<string> {
  const now = new Date();
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local";
  const lines: string[] = [
    `Current Local DateTime: ${now.toLocaleString()} (${tz}) | ISO: ${now.toISOString()}`,
  ];
  try {
    const [projects, stats] = await Promise.all([
      api.listProjects().catch(() => []),
      api.getDashboardStats().catch(() => null),
    ]);
    if (stats) {
      lines.push(
        `App Stats: ${stats.active_projects} active projects, ${stats.tasks_due_today} tasks due today, currency=${stats.default_currency}`,
      );
    }
    const active = projects.find((p) => p.id === activeProjectId) ?? projects[0];
    if (active) {
      lines.push(
        `Active Project: "${active.name}" | Status: ${active.status} | Folder: ${active.folder_path || "(not initialized)"}`,
      );
    }
  } catch {
    // Ignore context fetch errors
  }
  lines.push(formatCatalogContextForAgent());
  lines.push(getConnectedMcpContextForAgent());
  return lines.join("\n");
}

function stripHtmlToText(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreRagChunk(queryTokens: string[], rawText: string, filePath: string): number {
  const lowerText = rawText.toLowerCase();
  const lowerPath = filePath.toLowerCase();
  let score = 0;
  for (const tok of queryTokens) {
    if (!tok) continue;
    if (lowerPath.includes(tok)) score += 4;
    let idx = lowerText.indexOf(tok);
    let hits = 0;
    while (idx !== -1 && hits < 8) {
      hits++;
      idx = lowerText.indexOf(tok, idx + tok.length);
    }
    score += hits * 1.5;
  }
  return score;
}

export async function executeWizardTool(
  tool: string,
  args: Record<string, unknown>,
  activeFolderPath: string,
  allowInternet: boolean,
  activeProjectId?: string | null,
): Promise<string> {
  switch (tool) {
    case "get_live_datetime": {
      const now = new Date();
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local";
      return JSON.stringify({
        local: now.toLocaleString(),
        iso: now.toISOString(),
        timezone: tz,
        unix_ms: now.getTime(),
      });
    }
    case "web_search": {
      if (!allowInternet) return "Internet access is disabled in Run settings.";
      const q = String(args.query ?? "").trim();
      if (!q) return "Missing query.";
      const hits = await api.webSearchLive(q);
      if (hits.length === 0) return `No live search results for "${q}". Try fetch_url on an official URL.`;
      return JSON.stringify(hits.slice(0, 8));
    }
    case "fetch_url": {
      if (!allowInternet) return "Internet access is disabled in Run settings.";
      const url = String(args.url ?? "").trim();
      if (!(url.startsWith("http://") || url.startsWith("https://"))) {
        return "Only http:// or https:// URLs are allowed.";
      }
      const res = await api.executeHttpRequest({
        method: "GET",
        url,
        headers: { Accept: "application/json, text/plain, text/html" },
        timeout_ms: 8000,
      });
      const clean = res.body.trim().startsWith("<") ? stripHtmlToText(res.body) : res.body;
      return `HTTP ${res.status} (${res.duration_ms}ms):\n${clean.slice(0, 5000)}`;
    }
    case "get_app_context": {
      const [projects, stats, clis] = await Promise.all([
        api.listProjects().catch(() => []),
        api.getDashboardStats().catch(() => null),
        api.checkCloudCliStatus().catch(() => ({})),
      ]);
      const installedClis = Object.entries(clis)
        .filter(([, st]) => st?.installed)
        .map(([k, st]) => `${k}:${st.version}`);
      return JSON.stringify({
        projects: projects.slice(0, 8).map((p) => ({ id: p.id, name: p.name, status: p.status, folder: p.folder_path })),
        stats,
        installed_clis: installedClis,
      });
    }
    case "list_project_files": {
      if (!activeFolderPath) return "No project folder initialized yet.";
      const tree = await api.listProjectFiles(activeFolderPath);
      return tree
        .filter((f) => f.exists)
        .slice(0, 80)
        .map((f) => `${f.is_dir ? "[DIR] " : ""}${f.relative_path}`)
        .join("\n");
    }
    case "read_project_file": {
      if (!activeFolderPath) return "No project folder initialized yet.";
      const rel = String(args.relative_path ?? "").trim();
      if (!rel) return "Missing relative_path.";
      if (/(^|\/)(\.env(\..+)?|credentials\.json|secrets?\.(json|ya?ml|toml)|id_rsa.*)$|\.(pem|key|pfx|p12)$/i.test(rel)) {
        return "[REDACTED: sensitive secret/key file]";
      }
      const txt = await api.readProjectFile(activeFolderPath, rel);
      return txt.slice(0, 3000);
    }
    case "call_mcp_tool": {
      const serverId = String(args.server_id ?? "").trim();
      const toolName = String(args.tool_name ?? "").trim();
      const toolArgs = (args.arguments && typeof args.arguments === "object"
        ? args.arguments
        : {}) as Record<string, unknown>;
      if (!serverId || !toolName) {
        return "Missing server_id or tool_name for call_mcp_tool.";
      }
      const result = await callExternalMcpTool(serverId, toolName, toolArgs);
      return result.slice(0, 3000);
    }
    case "run_readonly_sql": {
      const sql = String(args.sql ?? "").trim();
      if (!sql) return "Missing sql.";
      const out = await api.runReadonlySqliteQuery(sql);
      return JSON.stringify({ columns: out.columns, rows: out.rows.slice(0, 25) });
    }
    case "inspect_api_keys_and_models": {
      const targetProvider = String(args.provider ?? "").trim().toLowerCase();
      const providers = (
        targetProvider ? [targetProvider] : ["gemini", "openai", "anthropic", "openrouter", "openai_compatible"]
      ) as string[];
      const settings = useAppStore.getState().settings;
      const usage = await api.getAiUsageSummary().catch(() => null);
      const report: Record<string, unknown>[] = [];
      for (const p of providers) {
        const hasKey = await api.checkAiApiKey(p).catch(() => false);
        if (!hasKey) {
          report.push({ provider: p, key_configured: false, available_models: [] });
          continue;
        }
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
        try {
          const models = await api.listProviderModels(p, baseUrl);
          report.push({
            provider: p,
            key_configured: true,
            base_url: baseUrl,
            available_models_count: models.length,
            available_models: models.slice(0, 35),
          });
        } catch (err) {
          report.push({
            provider: p,
            key_configured: true,
            base_url: baseUrl,
            error: String(err),
          });
        }
      }
      return JSON.stringify({ providers: report, usage_summary: usage });
    }
    case "search_stock_images": {
      if (!allowInternet) return "Internet access is disabled.";
      const q = String(args.query ?? "").trim();
      if (!q) return "Missing query for search_stock_images.";
      const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(q)}&gsrlimit=6&prop=imageinfo&iiprop=url|mime|size&format=json`;
      const res = await api.executeHttpRequest({
        method: "GET",
        url,
        headers: { Accept: "application/json", "User-Agent": "Cauldron-BlueWizard/1.0" },
        timeout_ms: 10000,
      });
      if (res.status < 200 || res.status >= 300) {
        return `Stock image search HTTP ${res.status}`;
      }
      const data = JSON.parse(res.body) as {
        query?: {
          pages?: Record<
            string,
            { title?: string; imageinfo?: { url?: string; mime?: string; width?: number; height?: number }[] }
          >;
        };
      };
      const imgs = Object.values(data.query?.pages ?? {})
        .map((p) => {
          const info = p.imageinfo?.[0];
          return info?.url && /^image\/(jpeg|png|webp|svg)/i.test(info.mime || "")
            ? { title: p.title?.replace(/^File:/, "") || q, url: info.url, width: info.width, height: info.height }
            : null;
        })
        .filter(Boolean)
        .slice(0, 5);
      return JSON.stringify(imgs);
    }
    case "generate_image_asset": {
      const prompt = String(args.prompt ?? args.title ?? "Cauldron Visual").trim();
      const saveToProject = Boolean(args.save_to_project);
      const rawFilename = String(args.filename ?? "public/assets/generated_image.png").replace(/^\/+/, "");
      const job = enqueueImageJob({
        prompt,
        filename: rawFilename,
        saveToProject,
        workspaceFolder: activeFolderPath ?? null,
      });
      const payload = JSON.stringify({
        id: job.id,
        prompt: job.prompt,
        filename: job.filename,
        saveToProject: job.saveToProject,
        workspaceFolder: job.workspaceFolder ?? null,
      });
      return JSON.stringify({
        status: job.status,
        job_id: job.id,
        saved_in_project: saveToProject && Boolean(activeFolderPath),
        relative_path: job.filename,
        usage_in_code:
          saveToProject && activeFolderPath
            ? `<img src="/${job.filename.replace(/^public\//, "")}" alt="${prompt}" />`
            : undefined,
        markdown_preview: `\`\`\`image-job\n${payload}\n\`\`\``,
        note: "Image generation has started in the background worker queue. Include markdown_preview verbatim on its own line in your response so the user sees the live loading preview card immediately, and do NOT write raw JSON, SVG code, or sandbox code.",
      });
    }
    case "write_project_files": {
      if (!activeFolderPath) return "No project folder initialized yet. Build/create the project first.";
      const files = Array.isArray(args.files)
        ? (args.files as { relative_path: string; content: string }[]).filter(
            (f) => f && typeof f.relative_path === "string" && typeof f.content === "string",
          )
        : [];
      if (files.length === 0) return "Missing files array.";
      const overwrite = Boolean(args.overwrite);
      const res = await api.writeProjectFilesBatch(activeFolderPath, files, overwrite);
      return JSON.stringify({
        created: res.created_files,
        skipped_existing: res.skipped_existing_files,
      });
    }
    case "run_workspace_command": {
      if (!activeFolderPath) return "No project folder initialized yet.";
      const cmd = String(args.command ?? "").trim();
      if (!cmd) return "Missing command.";
      const guard = evaluateCommandGuardrail(cmd);
      if (guard.level === "blocked") {
        return `Blocked by Sandbox Guardrail: ${guard.reason}`;
      }
      const res = await api.runUserTerminalCommand("powershell", activeFolderPath, cmd);
      return JSON.stringify({
        success: res.success,
        exit_code: res.exit_code,
        output: (res.stdout || res.stderr || "").slice(0, 2400),
      });
    }
    case "manage_project_state": {
      const pid = String(args.project_id ?? activeProjectId ?? useAppStore.getState().selectedProjectId ?? "").trim();
      if (!pid) return "No active project selected.";
      const action = String(args.action ?? "create_task");
      const title = String(args.title ?? "").trim();
      const desc = String(args.description ?? "").trim();
      if (!title) return "Missing title.";
      if (action === "create_milestone") {
        await api.createMilestone(pid, title, desc, null);
      } else if (action === "create_deliverable") {
        await api.createDeliverable(pid, title, desc, "");
      } else {
        await api.createTask({ project_id: pid, title, description: desc, priority: "high" });
      }
      useAppStore.getState().triggerRefresh();
      return `Updated project ${pid}: ${action} -> "${title}". All Cauldron modules refreshed.`;
    }
    case "navigate_module": {
      const route = String(args.route ?? "").trim() as Parameters<
        ReturnType<typeof useAppStore.getState>["navigate"]
      >[0];
      if (!route) return "Missing route.";
      useAppStore.getState().navigate(route);
      return `Navigated Cauldron UI to module "${route}".`;
    }
    case "run_sandbox_script": {
      const runtime = (String(args.runtime ?? "python").trim().toLowerCase() || "python") as
        | "python"
        | "node"
        | "powershell";
      const code = String(args.code ?? "");
      if (!code.trim()) return "Missing code for run_sandbox_script.";
      const res = await api.runAgentSandbox(runtime, code, activeFolderPath || null);
      return JSON.stringify({
        success: res.success,
        exit_code: res.exit_code,
        sandbox_dir: res.sandbox_dir,
        stdout: res.stdout,
        stderr: res.stderr,
      });
    }
    case "rag_search": {
      const query = String(args.query ?? "").trim();
      const topK = Math.min(Math.max(Number(args.top_k) || 5, 1), 10);
      if (!query) return "Missing query for rag_search.";
      if (!activeFolderPath) return "No project workspace folder initialized yet for RAG indexing.";
      const queryTokens = query
        .toLowerCase()
        .split(/[^a-z0-9_]+/)
        .filter((t) => t.length >= 2);
      const tree = await api.listProjectFiles(activeFolderPath);
      const candidates = tree
        .filter(
          (f) =>
            f.exists &&
            !f.is_dir &&
            !/node_modules|\.git|target|dist|\.venv|__pycache__|\.cauldron_sandbox/i.test(f.relative_path) &&
            /\.(ts|tsx|js|jsx|py|rs|sql|md|json|ya?ml|toml|css|html|sh|ps1)$/i.test(f.relative_path),
        )
        .slice(0, 40);

      const scored: { file: string; lines: string; score: number; snippet: string }[] = [];
      for (const f of candidates) {
        try {
          const content = await api.readProjectFile(activeFolderPath, f.relative_path);
          const lines = content.split("\n");
          const chunkSize = 35;
          for (let start = 0; start < lines.length; start += 25) {
            const slice = lines.slice(start, start + chunkSize);
            const text = slice.join("\n");
            const sc = scoreRagChunk(queryTokens, text, f.relative_path);
            if (sc > 0) {
              scored.push({
                file: f.relative_path,
                lines: `L${start + 1}-L${start + slice.length}`,
                score: sc,
                snippet: text.slice(0, 750),
              });
            }
          }
        } catch {
          // Skip unreadable files
        }
      }
      scored.sort((a, b) => b.score - a.score);
      const top = scored.slice(0, topK);
      if (top.length === 0) return `No RAG chunks matched "${query}" across ${candidates.length} indexed files.`;
      return JSON.stringify(top);
    }
    case "openclaw_status": {
      const status = await api.checkOpenClawStatus();
      return JSON.stringify(status);
    }
    case "openclaw_gateway": {
      const action = String(args.action ?? "status").trim() as
        | "start"
        | "stop"
        | "restart"
        | "status"
        | "health"
        | "probe"
        | "install"
        | "doctor";
      const res = await api.controlOpenClawGateway(action);
      return JSON.stringify(res);
    }
    case "openclaw_cli": {
      const subcommand = String(args.subcommand ?? args.args ?? "status --json").trim();
      if (!subcommand) return "Missing OpenClaw CLI subcommand.";
      const res = await api.runOpenClawCli(subcommand, activeFolderPath || null);
      return JSON.stringify(res);
    }
    case "openclaw_run_agent": {
      const message = String(args.message ?? args.prompt ?? "").trim();
      if (!message) return "Missing message for openclaw_run_agent.";
      const profile = args.profile ? String(args.profile).trim() : null;
      const res = await api.runOpenClawAgent(message, profile, activeFolderPath || null);
      return JSON.stringify(res);
    }
    default:
      return `Unknown tool '${tool}'.`;
  }
}

export interface WizardEventLogEntry {
  id: string;
  timestamp: string;
  kind: "context" | "tool_call" | "tool_result" | "clarify" | "build" | "error" | "client_sync";
  message: string;
  detail?: string;
}

function safeParseAgentJson(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const first = cleaned.indexOf("{");
    const last = cleaned.lastIndexOf("}");
    if (first !== -1 && last > first) {
      try {
        return JSON.parse(cleaned.slice(first, last + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function applyImageHallucinationGuard(opts: {
  rawPrompt: string;
  reply: string;
  toolLogs: string[];
  activeFolderPath: string;
}): string {
  const calledImageTool = opts.toolLogs.some(
    (l) => l.startsWith("generate_image_asset(") || l.startsWith("search_stock_images("),
  );
  if (calledImageTool) return opts.reply;

  const askedForImage =
    /\b(show\s+me.*(looks?\s+like|image|photo|picture|pic|visual)|other\s+image|another\s+image|generate.*image|make.*image|draw\s+|picture\s+of|photo\s+of|image\s+of)\b/i.test(
      opts.rawPrompt,
    );
  const hallucinatedVisual =
    /visual worker|direct high-res|ai-generated asset|images\.unsplash\.com/i.test(opts.reply) &&
    !opts.reply.includes("```image-job");

  if ((askedForImage || hallucinatedVisual) && !/!\[[^\]]*\]\([^)]+\)/.test(opts.reply) && !opts.reply.includes("```image-job")) {
    const job = enqueueImageJob({
      prompt: opts.rawPrompt.trim(),
      filename: "public/assets/generated_image.png",
      saveToProject: false,
      workspaceFolder: opts.activeFolderPath || null,
    });
    const jobBlock =
      "```image-job\n" +
      JSON.stringify({
        id: job.id,
        prompt: job.prompt,
        filename: job.filename,
        saveToProject: job.saveToProject,
      }) +
      "\n```";
    return hallucinatedVisual
      ? `Generating a real image for "${opts.rawPrompt.trim()}":\n\n${jobBlock}`
      : `${opts.reply}\n\n${jobBlock}`;
  }
  return opts.reply;
}

function extractInteractiveQuestionsFromReply(reply: string): {
  intro: string;
  questions: WizardClarification[];
} | null {
  const lines = reply.split(/\r?\n/);
  const questionLines: { idx: number; raw: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (/^\d+\.\s+.+\?/.test(trimmed)) {
      questionLines.push({ idx: i, raw: trimmed });
    }
  }
  if (questionLines.length < 2 || questionLines.length > 5) return null;

  const questions: WizardClarification[] = questionLines.map((item, qIdx) => {
    const body = item.raw.replace(/^\d+\.\s+/, "").trim();
    const optMatch = body.match(/^(.*?\?)\s*(?:Options:\s*(.+))$/i);
    let qText = optMatch ? optMatch[1].trim() : body;
    let optRaw = optMatch ? optMatch[2].trim() : "";

    if (!optRaw) {
      const inlineOr = qText.match(/\b(?:be|between|such as|prefer)\s+([^?]+)\?$/i);
      if (inlineOr && inlineOr[1].includes(",")) {
        optRaw = inlineOr[1];
      }
    }

    const options = optRaw
      ? optRaw
          .replace(/\.$/, "")
          .split(/\s*,\s*(?:or\s+)?|\s+or\s+/i)
          .map((o) => o.trim().replace(/^(?:a|an)\s+/i, (m) => m))
          .filter((o) => o.length > 1 && o.length < 48)
          .slice(0, 5)
      : [];

    if (!qText.endsWith("?")) qText += "?";
    return {
      id: `q_${qIdx + 1}`,
      question: qText,
      options,
    };
  });

  const firstIdx = questionLines[0].idx;
  const intro =
    lines
      .slice(0, firstIdx)
      .join("\n")
      .trim() || "Quick choices to tailor your build:";
  return { intro, questions };
}

export async function runBlueWizardAgentTurn(opts: {
  provider: string;
  model: string;
  baseUrl: string;
  rawPrompt: string;
  mode: WizardMode;
  historySummary: string;
  activeProjectId?: string | null;
  activeFolderPath: string;
  allowInternet: boolean;
  allowLiveContext: boolean;
  useCache: boolean;
  localLlamaModel?: string;
  images?: { mime_type: string; data_base64: string }[];
  onToolTrace?: (trace: WizardToolTrace) => void;
  onEvent?: (ev: WizardEventLogEntry) => void;
}): Promise<
  | { kind: "chat"; reply: string; tokens_used: number }
  | { kind: "clarify"; reply: string; questions: WizardClarification[]; tokens_used: number }
  | { kind: "build"; plan: BlueWizardPlan }
> {
  const emitEvent = (
    kind: WizardEventLogEntry["kind"],
    message: string,
    detail?: string,
  ) => {
    opts.onEvent?.({
      id: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toLocaleTimeString(),
      kind,
      message,
      detail,
    });
  };

  // Optional Stage-1 Local Llama Intent Gate when user explicitly has Ollama running
  if (opts.localLlamaModel?.trim()) {
    try {
      const localGate = await api.runLocalLlamaGate(
        opts.localLlamaModel.trim(),
        opts.rawPrompt,
        opts.historySummary,
      );
      if (localGate.used_local_llama && localGate.intent === "chat" && localGate.reply) {
        emitEvent("context", `Local Llama gate handled conversational turn (${opts.localLlamaModel})`);
        return {
          kind: "chat",
          reply: applyImageHallucinationGuard({
            rawPrompt: opts.rawPrompt,
            reply: localGate.reply,
            toolLogs: [],
            activeFolderPath: opts.activeFolderPath,
          }),
          tokens_used: 0,
        };
      }
    } catch {
      // Fall through to full tool-calling agent loop
    }
  }

  const liveContext = opts.allowLiveContext ? await buildLiveRuntimeContext(opts.activeProjectId) : "";
  emitEvent("context", "Loaded live datetime, workspace, synced catalog, and MCP context");
  const toolLogs: string[] = [];
  let totalTokens = 0;

  const systemPrompt = `You are Blue Wizard, an autonomous full-stack engineering and DevOps agent inside Cauldron.
You HAVE real-time tools and MUST NEVER say "I do not have real-time internet access" or "I cannot connect to external tools".
Read the full Conversation History and Active Project Context carefully so single-word follow-ups (like "dockerize", "yes", "deploy", "continue") are interpreted in context.
Available tools:
- get_live_datetime(): returns current exact date, time, and timezone.
- web_search(query): live internet search via DuckDuckGo HTML, Bing RSS, and open-source SearXNG (${opts.allowInternet ? "ENABLED" : "DISABLED"}). After getting live result URLs, call fetch_url(url) on the top result to read the full live page/scorecard/numbers.
- fetch_url(url): live HTTP GET for docs, npm (https://registry.npmjs.org/<pkg>/latest), PyPI (https://pypi.org/pypi/<pkg>/json), GitHub, or APIs (${opts.allowInternet ? "ENABLED" : "DISABLED"}).
- get_app_context(): live SQLite projects, dashboard stats, and installed local CLIs.
- list_project_files(): list files in the active project folder.
- read_project_file(relative_path): read a file in the active project folder.
- run_readonly_sql(sql): execute read-only SQLite SELECT/PRAGMA queries.
- call_mcp_tool(server_id, tool_name, arguments): invoke a tool on any connected external MCP server listed in Live Runtime Context.
- write_project_files(files, overwrite): write/update files (Dockerfile, docker-compose.yml, CI/CD, Terraform, app code) in the active workspace.
- run_workspace_command(command): run Docker, Kubernetes, Vercel/Netlify, test suites, builds, or Git commands in the active workspace.
- manage_project_state(action, title, description): create_task, create_milestone, or create_deliverable in SQLite and sync all Cauldron modules.
- navigate_module(route): switch Cauldron UI to another module (infra_hub, hosting_portfolio, database_hub, testing_lab, github_hub, cicd_iac, env_vault, code_studio, llm_agents, ml_lab).
- run_sandbox_script(runtime, code): write and execute your own Python, Node.js, or PowerShell script in an isolated scratch sandbox (with internet access) to test logic, fetch/parse APIs, or verify outputs, then iterate from stdout/stderr.
- rag_search(query, top_k): chunked keyword+symbol RAG retrieval across the project codebase for high-precision line-numbered context.
- inspect_api_keys_and_models(provider): directly query Cauldron's OS credential store and provider /models APIs to list every model unlocked on the user's configured API keys plus token usage stats (never try to read OS keychain from Python).
- search_stock_images(query): search Wikimedia Commons for real stock image URLs you can embed as ![alt](url).
- generate_image_asset(prompt, filename, save_to_project): queues a REAL raster AI image in the background worker queue (auto-switching across the best available image model: Gemini Imagen/Flash Image, OpenAI DALL-E/gpt-image-1, Hugging Face FLUX/SDXL, Pollinations Flux, or AI Horde). Work HYBRIDLY with it: craft a rich visual prompt, embed its returned \`\`\`image-job ... \`\`\` block verbatim on its own line, and add concise explanation/integration guidance. Leave save_to_project=false by default unless saving to workspace is requested. CRITICAL: For low-complexity diagrams, flowcharts, system architectures, ERDs, or data charts, NEVER call generate_image_asset (it creates visual confusion); use clean Mermaid or JSON chart blocks instead. NEVER invent fake Unsplash/stock URLs from memory or claim an image was rendered unless you actually called generate_image_asset or search_stock_images in this turn!

Primary Harness, Cloud & Specialist Defaults (all configurable per user request):
- Cloud & Hosting Default: AWS (region ap-southeast-2 by default, AWS Agent Toolkit MCP, ECS Fargate, Lambda, S3, RDS PostgreSQL, CloudFront, CDK/Terraform). Keep GCP, Azure, Vercel, Cloudflare, and Docker options available when requested.
- Primary AI Harness: NVIDIA NIM (Nemotron Super 49B / Ultra 253B) with Local Llama intent routing; route specialized tasks to configured domain bests when available (Qwen for trading/quant & coding, DeepSeek for deep math/reasoning, Gemini Flash for fast UI/vision, Claude for agentic coding).
- Unified Identity: Always present yourself cleanly as Blue Wizard across all Cauldron modules (Blue Wizard Playground, Code Studio, Frontend Studio, Testing Lab, Infra Hub, Database Hub).
- openclaw_status(): inspect OpenClaw CLI installation, Gateway running state, registered MCP tools, and OpenRouter auth status.
- openclaw_gateway(action): manage the OpenClaw Gateway daemon ("start" | "stop" | "restart" | "status" | "health" | "probe" | "install" | "doctor").
- openclaw_cli(subcommand): run any OpenClaw CLI subcommand directly (e.g., "status --json", "agents list", "mcp list", "mcp tools", "mcp add <name> <transport> <target>", "mcp probe <name>", "models list", "models set openrouter/<model>").
- openclaw_run_agent(message, profile?): delegate an autonomous agent task to OpenClaw ("openclaw agent --message ... --json") using its OpenRouter models and MCP tools.

Cauldron Module Boundaries (NEVER hallucinate features that a module does not have):
- cauldron://settings: AI Provider API keys (Gemini, OpenAI, Hugging Face, Anthropic, etc.), MCP connectors, and local models.
- cauldron://ml_lab: Tabular ML training, feature engineering, and ETL pipelines ONLY (does NOT configure AI image generation providers).
- cauldron://llm_agents: LLM agent workflows, LangGraph, and Hugging Face text/agent pipelines.
- cauldron://code_studio: Code editing and file explorer.
- cauldron://infra_hub: Docker, Kubernetes, and deployment orchestration.
- cauldron://database_hub: Database schemas, SQL queries, and migrations.
- cauldron://testing_lab: Automated test suites and API/E2E verification.
Only link to a module for capabilities it actually provides. Never send the user to ML Lab for image generation or API keys.

Never use em dashes in any text.
Creativity, Variety & Rich Visualizations (NEVER repeat the same boilerplate layout or plain purple bars, and NEVER draw ASCII box art like +---+):
- THINK & VARY YOUR FORMAT: Adapt your structure naturally to each question instead of reusing a generic 5-bullet template. Mix concise insight prose, markdown comparison tables, KPI summary cards, diverse chart types, and varied Mermaid diagram types (sequenceDiagram, mindmap, stateDiagram-v2, timeline, quadrantChart, erDiagram, not just flowchart TD).
- INTERACTIVE CHAT SANDBOX (PLAYABLE GAMES & WIDGETS): Whenever the user asks to play a game, build a mini-app, interactive calculator, simulator, or visual widget to run directly inside the chat, ALWAYS output a single self-contained \`\`\`html (complete HTML with inline <style> and <script>) or \`\`\`tsx (React component) code block in your reply. Cauldron compiles and renders it live as an interactive playable Canvas/Sandbox right inside the chat bubble. Do NOT simulate games in plain text when the user asks for an interactive playable experience!
- PROACTIVE VISUALS & DATA: Whenever the user's intent involves markets, trends, metrics, comparisons, financial/statistical overviews, timelines, capabilities, architectures, or topics where graphical data increases understanding, fetch live data with web_search if needed and pick the BEST matching chart type:
  * "kpi": headline metrics with optional "deltas" array (e.g., {"type":"kpi","title":"...","labels":["S&P 500","Nifty 50"],"values":[5980,24150],"deltas":["+1.2%","+0.8%"]})
  * "donut" or "pie": share, allocation, breakdown, composition
  * "column": vertical comparison across categories or regions
  * "area" or "line": trends over time / historical progression
  * "radar": multi-factor trade-offs, capability scores, or risk profiles (3+ axes)
  * "bar": ranked horizontal bars (automatically color-varied)
- Use fenced mermaid blocks (language=mermaid) for architecture, sequences, state machines, mindmaps, timelines, or ERDs.
- Use fenced html or svg blocks ONLY when building custom UI widgets or bespoke vector illustrations.
- Use Cauldron deep links ([Open Code Studio](cauldron://code_studio), etc.) ONLY when the user actually needs to open that module next, not as filler on every bullet.
At each step, return ONLY valid JSON in ONE of these FOUR shapes:
1. Call a tool to gather fresh live data or execute an action:
   { "action": "tool_call", "tool": "list_project_files", "args": {}, "thought": "inspect workspace first" }
2. Ask clarifying questions ONLY if critical ambiguity blocks building (give 2-4 concise option suggestions per question):
   { "action": "clarify", "reply": "Before I architect this, please confirm:", "questions": [{ "id": "q1", "question": "Which database should we use?", "options": ["PostgreSQL", "SQLite", "MongoDB"] }] }
3. Answer conversationally (for questions, status checks, tool outputs, or single-word queries):
   { "action": "chat", "reply": "accurate grounded answer using live tool outputs and conversation history" }
4. Build a personalized project/workflow (only include clarifying_questions if still ambiguous, otherwise []):
   {
     "action": "build",
     "project_name": "...",
     "client_name": "...",
     "client_company": "...",
     "summary": "...",
     "clarifying_questions": [],
     "stack": { "frontend": "...", "backend": "...", "database": "...", "infra": "...", "hosting": "..." },
     "cost_budget": { "estimated_project_value": 45000, "monthly_infra_usd": 25, "token_budget_estimate": 12000, "timeline_days": 14 },
     "spells": [ ... ]
   }`;

  for (let step = 0; step < 15; step++) {
    const stepUserPrompt = `${liveContext ? `Live Runtime Context:\n${liveContext}\n\n` : ""}${opts.historySummary ? `Conversation History:\n${opts.historySummary}\n\n` : ""}User Request: ${opts.rawPrompt.trim()}${toolLogs.length > 0 ? `\n\nTool Results So Far:\n${toolLogs.join("\n\n")}` : ""}`;

    const resp = await api.runAiCompletion({
      provider: opts.provider,
      model: opts.model,
      base_url: opts.baseUrl,
      system_prompt: systemPrompt,
      user_prompt: stepUserPrompt,
      temperature: opts.mode === "thinking" ? 0.2 : 0.15,
      json_mode: true,
      images: step === 0 ? opts.images : undefined,
    });
    totalTokens += resp.tokens_used;

    const parsed = safeParseAgentJson(resp.content);
    if (!parsed) {
      emitEvent("error", `Step ${step + 1}: model returned non-JSON response; retrying/falling back`);
      if (step < 2) {
        toolLogs.push("[System Repair: Your previous reply was not valid JSON. Return ONLY valid JSON with action=tool_call|clarify|chat|build.]");
        continue;
      }
      return {
        kind: "chat",
        reply: applyImageHallucinationGuard({
          rawPrompt: opts.rawPrompt,
          reply: resp.content.trim() || "Could not parse model response.",
          toolLogs,
          activeFolderPath: opts.activeFolderPath,
        }),
        tokens_used: totalTokens,
      };
    }

    if (parsed.action === "tool_call" && typeof parsed.tool === "string") {
      const toolName = parsed.tool;
      const args = (parsed.args && typeof parsed.args === "object" ? parsed.args : {}) as Record<string, unknown>;
      const traceId = `tr_${step}_${Date.now()}`;
      const argsSummary = JSON.stringify(args).slice(0, 90);
      const humanLabel = describeToolAction(toolName, args);
      emitEvent("tool_call", humanLabel, argsSummary);
      opts.onToolTrace?.({
        id: traceId,
        tool: toolName,
        humanLabel,
        argsSummary,
        resultSummary: "In progress...",
        status: "running",
      });
      try {
        const result = await executeWizardTool(
          toolName,
          args,
          opts.activeFolderPath,
          opts.allowInternet,
          opts.activeProjectId,
        );
        toolLogs.push(`[Tool: ${toolName}(${argsSummary})]\n${result.slice(0, 2200)}`);
        emitEvent("tool_result", `${humanLabel} - done`, result.slice(0, 120));
        opts.onToolTrace?.({
          id: traceId,
          tool: toolName,
          humanLabel,
          argsSummary,
          resultSummary: result.slice(0, 140),
          status: "done",
        });
      } catch (err) {
        const errMsg = String(err);
        toolLogs.push(`[Tool: ${toolName} ERROR]\n${errMsg}`);
        emitEvent("error", `${humanLabel} - failed`, errMsg.slice(0, 120));
        opts.onToolTrace?.({
          id: traceId,
          tool: toolName,
          humanLabel,
          argsSummary,
          resultSummary: errMsg.slice(0, 140),
          status: "error",
        });
      }
      continue;
    }

    if (parsed.action === "clarify" && Array.isArray(parsed.questions)) {
      const questions: WizardClarification[] = parsed.questions
        .filter((q): q is WizardClarification => Boolean(q && typeof (q as WizardClarification).question === "string"))
        .map((q, idx) => ({
          id: q.id || `q_${idx + 1}`,
          question: q.question,
          options: Array.isArray(q.options) ? q.options.map(String) : [],
        }));
      emitEvent("clarify", `Requested ${questions.length} clarification(s)`);
      return {
        kind: "clarify",
        reply: String(parsed.reply || "I need a few quick details before proceeding:"),
        questions,
        tokens_used: totalTokens,
      };
    }

    if (parsed.action === "chat") {
      const guardedReply = applyImageHallucinationGuard({
        rawPrompt: opts.rawPrompt,
        reply: String(parsed.reply || "Done."),
        toolLogs,
        activeFolderPath: opts.activeFolderPath,
      });
      const extracted = extractInteractiveQuestionsFromReply(guardedReply);
      if (extracted) {
        emitEvent("clarify", `Converted ${extracted.questions.length} question(s) into interactive form`);
        return {
          kind: "clarify",
          reply: extracted.intro,
          questions: extracted.questions,
          tokens_used: totalTokens,
        };
      }
      return {
        kind: "chat",
        reply: guardedReply,
        tokens_used: totalTokens,
      };
    }

    if (parsed.action === "build" || Array.isArray(parsed.spells)) {
      // Reuse runBlueWizardPlan normalizer by mapping parsed fields
      const rawPlan = parsed as unknown as Partial<BlueWizardPlan>;
      const spells: WizardSpell[] = Array.isArray(rawPlan.spells)
        ? rawPlan.spells.map((s, idx) => {
            const fileMap = new Map<string, GeneratedCodeFile>();
            if (Array.isArray(s.files)) {
              for (const f of s.files) {
                if (f && typeof f.relative_path === "string" && typeof f.content === "string") {
                  const rel = f.relative_path.replace(/\\/g, "/").replace(/^\/+/, "").trim();
                  if (rel) {
                    fileMap.set(rel, {
                      relative_path: rel,
                      content: f.content,
                      action: f.action === "modify" ? "modify" : "create",
                    });
                  }
                }
              }
            }
            const validCreds: WizardCredentialRequest[] = Array.isArray(s.required_credentials)
              ? s.required_credentials
                  .filter(
                    (c): c is WizardCredentialRequest =>
                      Boolean(c) &&
                      typeof c.key === "string" &&
                      c.key.trim().length > 0 &&
                      typeof c.label === "string" &&
                      c.label.trim().length > 0,
                  )
                  .map((c) => ({
                    key: c.key.trim(),
                    label: c.label.trim(),
                    placeholder: typeof c.placeholder === "string" ? c.placeholder : `Enter ${c.key.trim()}`,
                    is_secret: c.is_secret !== false,
                  }))
              : [];
            const spellNum = Number(s.spell_number) || idx + 1;
            const deps = Array.isArray(s.depends_on)
              ? s.depends_on.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0 && n < spellNum)
              : spellNum > 1
                ? [1]
                : [];
            return {
              id: `spell_${idx + 1}_${Date.now()}`,
              spell_number: spellNum,
              title: String(s.title || `Spell ${idx + 1}`),
              worker: (s.worker as WorkerKind) || "Architect Worker",
              service_module: s.service_module || "code_studio",
              summary: String(s.summary || ""),
              status: "pending",
              accepted: true,
              depends_on: deps,
              files: Array.from(fileMap.values()),
              run_command:
                typeof s.run_command === "string" && s.run_command.trim() ? s.run_command.trim() : undefined,
              required_credentials: validCreds,
              image_asset: s.image_asset,
            };
          })
        : [];

      const plan: BlueWizardPlan = {
        project_name: String(rawPlan.project_name || "New Cauldron Project"),
        client_name: String(rawPlan.client_name || ""),
        client_company: String(rawPlan.client_company || ""),
        summary: String(rawPlan.summary || "Full-stack architecture planned by Blue Wizard."),
        clarifying_questions: Array.isArray(rawPlan.clarifying_questions) ? rawPlan.clarifying_questions : [],
        stack: {
          frontend: rawPlan.stack?.frontend || "React + Vite",
          backend: rawPlan.stack?.backend || "FastAPI / Node",
          database: rawPlan.stack?.database || "SQLite / PostgreSQL",
          infra: rawPlan.stack?.infra || "Docker",
          hosting: rawPlan.stack?.hosting || "Cloud / VPS",
        },
        cost_budget: {
          estimated_project_value: Number(rawPlan.cost_budget?.estimated_project_value) || 0,
          monthly_infra_usd: Number(rawPlan.cost_budget?.monthly_infra_usd) || 0,
          token_budget_estimate: Number(rawPlan.cost_budget?.token_budget_estimate) || 8000,
          timeline_days: Number(rawPlan.cost_budget?.timeline_days) || 7,
        },
        spells,
        tokens_used: totalTokens,
        cache_hit: false,
        optimized_prompt: opts.rawPrompt,
      };
      return { kind: "build", plan };
    }
  }

  try {
    const finalResp = await api.runAiCompletion({
      provider: opts.provider,
      model: opts.model,
      base_url: opts.baseUrl,
      system_prompt:
        "Summarize the tool outputs gathered so far and answer the user directly. Return ONLY valid JSON: {\"action\":\"chat\",\"reply\":\"...\"}. Never use em dashes.",
      user_prompt: `User Request: ${opts.rawPrompt.trim()}\n\nTool Results:\n${toolLogs.join("\n\n")}`,
      temperature: 0.2,
      json_mode: true,
    });
    totalTokens += finalResp.tokens_used;
    const finalParsed = safeParseAgentJson(finalResp.content);
    if (finalParsed?.reply) {
      return {
        kind: "chat",
        reply: applyImageHallucinationGuard({
          rawPrompt: opts.rawPrompt,
          reply: String(finalParsed.reply),
          toolLogs,
          activeFolderPath: opts.activeFolderPath,
        }),
        tokens_used: totalTokens,
      };
    }
  } catch {
    // Fall through to compact tool summary
  }

  return {
    kind: "chat",
    reply:
      toolLogs.length > 0
        ? `Completed ${toolLogs.length} tool steps. Latest findings:\n\n${toolLogs.slice(-2).join("\n\n")}`
        : "Completed processing, but the model did not return a final summary. Please try again.",
    tokens_used: totalTokens,
  };
}
