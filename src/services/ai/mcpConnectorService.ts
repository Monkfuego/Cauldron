import { api } from "@/services/api";

const MCP_STORAGE_KEY = "mcp_servers_config_v1";

export interface AgentToolParameter {
  name: string;
  type: string;
  required: boolean;
  description: string;
}

export interface AgentBuiltinToolSpec {
  id: string;
  name: string;
  category: "Internet & Live Data" | "Workspace & Code" | "Database & Infra" | "Automation & Memory";
  runtime: "Rust Tauri Command" | "Frontend Agent Loop" | "Background Worker";
  shortDesc: string;
  capabilities: string[];
  parameters: AgentToolParameter[];
  guardrails: string;
  exampleCall: string;
}

export const AGENT_BUILTIN_TOOLS: AgentBuiltinToolSpec[] = [
  {
    id: "web_search",
    name: "web_search",
    category: "Internet & Live Data",
    runtime: "Rust Tauri Command",
    shortDesc: "Live internet search via DuckDuckGo Instant Answer and Wikipedia APIs.",
    capabilities: [
      "Queries the live web in real time without relying on stale model weights.",
      "Retrieves recent SDK releases, framework changelogs, error resolutions, and current events.",
      "Returns structured titles, canonical URLs, and clean text snippets for grounding.",
    ],
    parameters: [
      { name: "query", type: "string", required: true, description: "Search query string." },
    ],
    guardrails: "Read-only HTTPS GET requests with a 10s timeout and custom user-agent; no cookies or auth headers sent.",
    exampleCall: `{ "tool": "web_search", "args": { "query": "LangGraph latest Python release notes" } }`,
  },
  {
    id: "fetch_url",
    name: "fetch_url",
    category: "Internet & Live Data",
    runtime: "Rust Tauri Command",
    shortDesc: "Fetches live web pages, package registries (npm/PyPI), GitHub raw files, and API docs.",
    capabilities: [
      "Executes live HTTP GET requests through the Rust reqwest client (bypasses browser CORS limits).",
      "Automatically strips HTML/script/style tags into clean readable text.",
      "Reads JSON directly from npm, PyPI, OpenAPI specs, and public REST endpoints.",
    ],
    parameters: [
      { name: "url", type: "string", required: true, description: "Full http:// or https:// URL to fetch." },
    ],
    guardrails: "12s request timeout and output truncated cleanly to protect context window.",
    exampleCall: `{ "tool": "fetch_url", "args": { "url": "https://pypi.org/pypi/langgraph/json" } }`,
  },
  {
    id: "get_live_datetime",
    name: "get_live_datetime",
    category: "Internet & Live Data",
    runtime: "Frontend Agent Loop",
    shortDesc: "Reads exact local date, time, IANA timezone, and UTC ISO timestamp.",
    capabilities: [
      "Eliminates temporal hallucinations by injecting current local and UTC timestamps.",
      "Provides IANA timezone context for scheduling, deadlines, and log correlation.",
    ],
    parameters: [],
    guardrails: "Local clock read only; zero external network calls.",
    exampleCall: `{ "tool": "get_live_datetime", "args": {} }`,
  },
  {
    id: "get_app_context",
    name: "get_app_context",
    category: "Automation & Memory",
    runtime: "Frontend Agent Loop",
    shortDesc: "Reads live Cauldron app state, active project metadata, dashboard metrics, and synced catalogs.",
    capabilities: [
      "Inspects active project name, status, and initialized workspace folder path.",
      "Reads live active project counts, tasks due today, and configured default currency.",
      "Surfaces the 3-day synced LLM, Hugging Face, and PyPI/npm package version snapshot.",
    ],
    parameters: [],
    guardrails: "Read-only summary of local Zustand/SQLite state; never exposes stored API keys or secrets.",
    exampleCall: `{ "tool": "get_app_context", "args": {} }`,
  },
  {
    id: "list_project_files",
    name: "list_project_files",
    category: "Workspace & Code",
    runtime: "Rust Tauri Command",
    shortDesc: "Recursively lists files and folders in the active project workspace.",
    capabilities: [
      "Maps directory structure across frontend, backend, Docker, and test folders.",
      "Helps the agent orient itself before proposing edits or running builds.",
    ],
    parameters: [
      { name: "folder_path", type: "string", required: false, description: "Optional workspace path override." },
    ],
    guardrails: "Scoped to the project workspace; canonicalized path traversal protection in Rust.",
    exampleCall: `{ "tool": "list_project_files", "args": {} }`,
  },
  {
    id: "read_project_file",
    name: "read_project_file",
    category: "Workspace & Code",
    runtime: "Rust Tauri Command",
    shortDesc: "Reads source code, config files, and docs inside the project workspace.",
    capabilities: [
      "Reads package.json, Cargo.toml, Python modules, SQL migrations, and Dockerfiles.",
      "Enables context-aware debugging and code generation instead of blind templates.",
    ],
    parameters: [
      { name: "relative_path", type: "string", required: true, description: "Relative file path inside workspace." },
    ],
    guardrails: "Automatically blocks/redacts `.env`, `.pem`, `.key`, and secret credential files.",
    exampleCall: `{ "tool": "read_project_file", "args": { "relative_path": "package.json" } }`,
  },
  {
    id: "run_readonly_sql",
    name: "run_readonly_sql",
    category: "Database & Infra",
    runtime: "Rust Tauri Command",
    shortDesc: "Executes read-only SQLite queries against Cauldron's local database.",
    capabilities: [
      "Inspects projects, tasks, playbooks, clients, invoices, and QA checklists directly.",
      "Supports SELECT, PRAGMA, WITH, and EXPLAIN statements for instant analytics.",
    ],
    parameters: [
      { name: "sql", type: "string", required: true, description: "Read-only SQL statement." },
    ],
    guardrails: "Strictly rejects INSERT, UPDATE, DELETE, DROP, ALTER, and ATTACH statements.",
    exampleCall: `{ "tool": "run_readonly_sql", "args": { "sql": "SELECT id, name, status FROM projects LIMIT 10" } }`,
  },
  {
    id: "call_mcp_tool",
    name: "call_mcp_tool",
    category: "Automation & Memory",
    runtime: "Rust Tauri Command",
    shortDesc: "Invokes any tool exposed by user-connected external MCP servers (Stdio or HTTP).",
    capabilities: [
      "Bridges Blue Wizard to GitHub, Postgres, Playwright, Slack, Notion, Context7, or custom FastMCP servers.",
      "Executes JSON-RPC 2.0 `tools/call` across both local Stdio subprocesses and remote HTTP MCP endpoints.",
    ],
    parameters: [
      { name: "server_id", type: "string", required: true, description: "Configured MCP server ID or name." },
      { name: "tool_name", type: "string", required: true, description: "Exact MCP tool name to invoke." },
      { name: "arguments", type: "object", required: false, description: "JSON arguments matching tool inputSchema." },
    ],
    guardrails: "Only calls enabled MCP servers explicitly configured by the user in Settings.",
    exampleCall: `{ "tool": "call_mcp_tool", "args": { "server_id": "context7", "tool_name": "resolve-library-id", "arguments": { "libraryName": "langgraph" } } }`,
  },
  {
    id: "spell_command_runner",
    name: "Spell Execution & Shell Gate",
    category: "Database & Infra",
    runtime: "Rust Tauri Command",
    shortDesc: "Runs scaffolded file writes, test suites, Docker builds, and deployments Spell by Spell.",
    capabilities: [
      "Writes generated files in batches without overwriting unless confirmed.",
      "Runs `npm test`, `pytest`, `cargo test`, `docker compose`, and deployment commands.",
      "Supports one-by-one Spell approval or Queue execution with live status in the TopBar.",
    ],
    parameters: [
      { name: "command", type: "string", required: true, description: "Shell command attached to a Spell." },
    ],
    guardrails: "Elevated/mutating commands require explicit Human-in-the-Loop approval (`Approve & Run`).",
    exampleCall: `Spell 3 -> Approve & Run: "pytest -q"`,
  },
  {
    id: "catalog_3day_sync",
    name: "3-Day Background Catalog Sync",
    category: "Automation & Memory",
    runtime: "Background Worker",
    shortDesc: "Automatically refreshes LLM, Hugging Face, PyPI, npm, and Ollama registries every 72 hours.",
    capabilities: [
      "Keeps model IDs, context windows, pricing tiers, and package versions fresh automatically.",
      "Feeds live data into Blue Wizard, LLM & Agents Hub, and Code Studio.",
    ],
    parameters: [],
    guardrails: "Non-blocking background HTTP GETs cached locally in SQLite and localStorage.",
    exampleCall: `Auto-runs on boot if >= 3 days since last sync`,
  },
  {
    id: "run_sandbox_script",
    name: "run_sandbox_script",
    category: "Workspace & Code",
    runtime: "Rust Tauri Command",
    shortDesc: "Executes agent-written Python, Node.js, or PowerShell scripts in an isolated scratch sandbox with internet access.",
    capabilities: [
      "Lets Blue Wizard write its own verification, scraping, data-processing, or test scripts on the fly.",
      "Runs inside `.cauldron_sandbox` (or system temp) with a 25s timeout and captures stdout/stderr so the agent can improvise and loop on errors.",
    ],
    parameters: [
      { name: "runtime", type: "string", required: true, description: "python, node, or powershell." },
      { name: "code", type: "string", required: true, description: "Full script source code to execute." },
    ],
    guardrails: "Isolated scratch directory with 25s hard execution timeout.",
    exampleCall: `{ "tool": "run_sandbox_script", "args": { "runtime": "python", "code": "import urllib.request; print(urllib.request.urlopen('https://pypi.org/pypi/fastapi/json').status)" } }`,
  },
  {
    id: "rag_search",
    name: "rag_search",
    category: "Workspace & Code",
    runtime: "Frontend Agent Loop",
    shortDesc: "High-precision chunked RAG retrieval across the active project codebase.",
    capabilities: [
      "Chunks project files into overlapping line-numbered windows and scores them by term frequency and file-path symbol relevance.",
      "Returns exact `file:Lstart-Lend` snippets so the agent grounds answers in real code without blowing up context.",
    ],
    parameters: [
      { name: "query", type: "string", required: true, description: "Search query or symbol names." },
      { name: "top_k", type: "number", required: false, description: "Number of top chunks to return (default 5)." },
    ],
    guardrails: "Skips node_modules, .git, target, dist, .venv, and binary files automatically.",
    exampleCall: `{ "tool": "rag_search", "args": { "query": "webhook idempotency razorpay", "top_k": 5 } }`,
  },
];

export type McpTransport = "stdio" | "http";

export interface McpToolSchema {
  name: string;
  description: string;
  input_schema?: unknown;
}

export interface McpServerConfig {
  id: string;
  name: string;
  transport: McpTransport;
  enabled: boolean;
  // Stdio transport
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  // HTTP / Streamable HTTP transport
  url?: string;
  headers?: Record<string, string>;
  // Runtime status
  status?: "idle" | "connected" | "error";
  serverVersion?: string;
  lastError?: string | null;
  lastCheckedAt?: string | null;
  tools?: McpToolSchema[];
}

export interface McpMarketPreset {
  id: string;
  name: string;
  transport: McpTransport;
  description: string;
  command?: string;
  args?: string[];
  envKeys?: string[];
  url?: string;
  headers?: Record<string, string>;
}

export const MCP_MARKET_PRESETS: McpMarketPreset[] = [
  {
    id: "aws_agent_toolkit",
    name: "AWS Agent Toolkit MCP (Primary Cloud)",
    transport: "stdio",
    description:
      "Official AWS Agent Toolkit MCP for building, deploying, and inspecting AWS resources (ECS, Lambda, S3, RDS, CloudFormation). Default region: ap-southeast-2.",
    command: "npx",
    args: ["-y", "@aws/agent-toolkit-mcp"],
  },
  {
    id: "github",
    name: "GitHub MCP",
    transport: "stdio",
    description: "Issues, PRs, repo search, code scanning & branch operations.",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-github"],
    envKeys: ["GITHUB_PERSONAL_ACCESS_TOKEN"],
  },
  {
    id: "filesystem",
    name: "Filesystem MCP",
    transport: "stdio",
    description: "Sandboxed file read/write/search across allowed directories.",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-filesystem", "."],
  },
  {
    id: "postgres",
    name: "PostgreSQL MCP",
    transport: "stdio",
    description: "Inspect schemas and query PostgreSQL databases.",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-postgres", "postgresql://localhost:5432/postgres"],
  },
  {
    id: "playwright",
    name: "Playwright Browser MCP",
    transport: "stdio",
    description: "Automate live headless/headed Chromium pages, screenshots & DOM.",
    command: "npx",
    args: ["-y", "@playwright/mcp@latest"],
  },
  {
    id: "fetch",
    name: "Fetch Web MCP",
    transport: "stdio",
    description: "Fetch any URL and convert web pages cleanly to Markdown.",
    command: "uvx",
    args: ["mcp-server-fetch"],
  },
  {
    id: "context7",
    name: "Context7 Docs MCP",
    transport: "stdio",
    description: "Pull up-to-date library docs & code examples for any framework.",
    command: "npx",
    args: ["-y", "@upstash/context7-mcp"],
  },
  {
    id: "brave-search",
    name: "Brave Search MCP",
    transport: "stdio",
    description: "Web & local search powered by Brave Search API.",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-brave-search"],
    envKeys: ["BRAVE_API_KEY"],
  },
  {
    id: "sequential-thinking",
    name: "Sequential Thinking MCP",
    transport: "stdio",
    description: "Structured multi-step reasoning scratchpad for complex problems.",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-sequential-thinking"],
  },
  {
    id: "memory",
    name: "Memory Knowledge Graph MCP",
    transport: "stdio",
    description: "Persistent entity/relation knowledge graph across sessions.",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-memory"],
  },
  {
    id: "slack",
    name: "Slack MCP",
    transport: "stdio",
    description: "Read channels, post updates, and search Slack workspace threads.",
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-slack"],
    envKeys: ["SLACK_BOT_TOKEN", "SLACK_TEAM_ID"],
  },
  {
    id: "remote-http",
    name: "Remote HTTP / FastMCP",
    transport: "http",
    description: "Connect to any Streamable HTTP MCP endpoint (FastMCP, Cloudflare, Linear, Notion).",
    url: "http://localhost:8000/mcp",
    headers: { Authorization: "Bearer YOUR_TOKEN" },
  },
];

const listeners = new Set<(servers: McpServerConfig[]) => void>();
let memoryServers: McpServerConfig[] | null = null;

function notify(servers: McpServerConfig[]) {
  for (const fn of listeners) {
    try {
      fn(servers);
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function subscribeMcpServers(fn: (servers: McpServerConfig[]) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function getCachedMcpServers(): McpServerConfig[] {
  if (memoryServers) return memoryServers;
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(MCP_STORAGE_KEY) : null;
    if (raw) {
      const parsed = JSON.parse(raw) as McpServerConfig[];
      if (Array.isArray(parsed)) {
        memoryServers = parsed;
        return parsed;
      }
    }
  } catch {
    // Ignore storage error
  }
  return [];
}

export async function loadMcpServers(): Promise<McpServerConfig[]> {
  try {
    const settings = await api.getAppSettings();
    if (settings[MCP_STORAGE_KEY]) {
      const parsed = JSON.parse(settings[MCP_STORAGE_KEY]) as McpServerConfig[];
      if (Array.isArray(parsed)) {
        memoryServers = parsed;
        try {
          localStorage.setItem(MCP_STORAGE_KEY, JSON.stringify(parsed));
        } catch {
          // Ignore
        }
        notify(parsed);
        return parsed;
      }
    }
  } catch {
    // Fallback to localStorage
  }
  return getCachedMcpServers();
}

export async function saveMcpServers(servers: McpServerConfig[]): Promise<void> {
  memoryServers = servers;
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(MCP_STORAGE_KEY, JSON.stringify(servers));
    }
  } catch {
    // Ignore
  }
  notify(servers);
  try {
    await api.updateAppSettings({
      [MCP_STORAGE_KEY]: JSON.stringify(servers),
    });
  } catch {
    // Ignore if outside Tauri
  }
}

async function httpJsonRpc(
  url: string,
  headers: Record<string, string>,
  method: string,
  params: Record<string, unknown>,
  id: number
): Promise<Record<string, unknown>> {
  const res = await api.executeHttpRequest({
    method: "POST",
    url,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    timeout_ms: 12000,
  });
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`HTTP ${res.status}: ${res.body.slice(0, 180)}`);
  }
  // Support either plain JSON or SSE `data: {...}` payload
  const trimmed = res.body.trim();
  if (trimmed.startsWith("data:")) {
    const dataLine = trimmed
      .split("\n")
      .find((l) => l.startsWith("data:") && l.includes("{"));
    if (dataLine) {
      return JSON.parse(dataLine.slice(5).trim()) as Record<string, unknown>;
    }
  }
  return JSON.parse(trimmed) as Record<string, unknown>;
}

export async function probeMcpServer(server: McpServerConfig): Promise<McpServerConfig> {
  const now = new Date().toISOString();
  try {
    if (server.transport === "stdio") {
      const res = await api.probeMcpStdio(
        server.command || "",
        server.args || [],
        server.env || {}
      );
      return {
        ...server,
        status: res.ok ? "connected" : "error",
        serverVersion: res.server_version || undefined,
        tools: res.tools.map((t) => ({
          name: t.name,
          description: t.description,
          input_schema: t.input_schema,
        })),
        lastError: res.error,
        lastCheckedAt: now,
      };
    }

    // HTTP / Streamable HTTP MCP
    if (!server.url?.trim()) {
      throw new Error("MCP server URL is required for HTTP transport.");
    }
    const initResp = await httpJsonRpc(
      server.url.trim(),
      server.headers || {},
      "initialize",
      {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "Cauldron", version: "0.1.0" },
      },
      1
    );
    const toolsResp = await httpJsonRpc(
      server.url.trim(),
      server.headers || {},
      "tools/list",
      {},
      2
    );
    const result = (toolsResp.result as { tools?: McpToolSchema[] } | undefined) ?? {};
    const initResult = (initResp.result as { serverInfo?: { version?: string } } | undefined) ?? {};
    return {
      ...server,
      status: "connected",
      serverVersion: initResult.serverInfo?.version,
      tools: Array.isArray(result.tools) ? result.tools : [],
      lastError: null,
      lastCheckedAt: now,
    };
  } catch (err) {
    return {
      ...server,
      status: "error",
      lastError: err instanceof Error ? err.message : String(err),
      lastCheckedAt: now,
    };
  }
}

export async function callExternalMcpTool(
  serverIdOrName: string,
  toolName: string,
  args: Record<string, unknown> = {}
): Promise<string> {
  const servers = getCachedMcpServers();
  const target = servers.find(
    (s) =>
      s.enabled &&
      (s.id === serverIdOrName || s.name.toLowerCase() === serverIdOrName.toLowerCase())
  );
  if (!target) {
    throw new Error(`No enabled MCP server found matching "${serverIdOrName}".`);
  }
  if (target.transport === "stdio") {
    return api.callMcpStdioTool(
      target.command || "",
      target.args || [],
      target.env || {},
      toolName,
      args
    );
  }
  if (!target.url?.trim()) {
    throw new Error(`MCP server "${target.name}" has no URL configured.`);
  }
  const resp = await httpJsonRpc(
    target.url.trim(),
    target.headers || {},
    "tools/call",
    { name: toolName, arguments: args },
    2
  );
  if (resp.error) {
    throw new Error(`MCP tool error: ${JSON.stringify(resp.error)}`);
  }
  return JSON.stringify(resp.result ?? resp, null, 2);
}

export function getConnectedMcpContextForAgent(): string {
  const enabled = getCachedMcpServers().filter((s) => s.enabled);
  if (enabled.length === 0) {
    return "External MCP Servers: none configured (user can add any Stdio/HTTP MCP in Settings).";
  }
  const summary = enabled
    .map((s) => {
      const toolNames = (s.tools ?? []).map((t) => t.name).slice(0, 12).join(", ");
      return `${s.name} [id=${s.id}, ${s.transport}, status=${s.status ?? "idle"}]${toolNames ? ` tools=(${toolNames})` : ""}`;
    })
    .join(" | ");
  return `External MCP Servers: ${summary}`;
}
