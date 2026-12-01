import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Globe,
  Plug,
  Plus,
  RefreshCw,
  Shield,
  Terminal,
  Trash2,
  Wrench,
} from "lucide-react";
import {
  AGENT_BUILTIN_TOOLS,
  MCP_MARKET_PRESETS,
  getCachedMcpServers,
  loadMcpServers,
  probeMcpServer,
  saveMcpServers,
  subscribeMcpServers,
  type AgentBuiltinToolSpec,
  type McpMarketPreset,
  type McpServerConfig,
  type McpTransport,
} from "@/services/ai/mcpConnectorService";
import { useAppStore } from "@/stores/useAppStore";
import { Badge, Button, Card, Input, Select } from "@/components/ui/Primitives";

function parseEnvText(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) {
      out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
    }
  }
  return out;
}

function parseHeadersText(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const colon = trimmed.indexOf(":");
    if (colon > 0) {
      out[trimmed.slice(0, colon).trim()] = trimmed.slice(colon + 1).trim();
    }
  }
  return out;
}

export const AgentToolsAndMcpPanel: React.FC = () => {
  const { addToast } = useAppStore();

  // Built-in tool inspector state
  const [selectedTool, setSelectedTool] = useState<AgentBuiltinToolSpec>(AGENT_BUILTIN_TOOLS[0]);

  // External MCP servers state
  const [servers, setServers] = useState<McpServerConfig[]>(() => getCachedMcpServers());
  const [probingId, setProbingId] = useState<string | null>(null);
  const [expandedServerId, setExpandedServerId] = useState<string | null>(null);

  // Add MCP form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newTransport, setNewTransport] = useState<McpTransport>("stdio");
  const [newCommand, setNewCommand] = useState("npx");
  const [newArgs, setNewArgs] = useState("-y @modelcontextprotocol/server-filesystem .");
  const [newEnvText, setNewEnvText] = useState("");
  const [newUrl, setNewUrl] = useState("http://localhost:8000/mcp");
  const [newHeadersText, setNewHeadersText] = useState("");

  useEffect(() => {
    void loadMcpServers().then(setServers);
    return subscribeMcpServers(setServers);
  }, []);

  const applyPreset = (preset: McpMarketPreset) => {
    setShowAddForm(true);
    setNewName(preset.name);
    setNewTransport(preset.transport);
    if (preset.transport === "stdio") {
      setNewCommand(preset.command || "npx");
      setNewArgs((preset.args || []).join(" "));
      setNewEnvText((preset.envKeys || []).map((k) => `${k}=`).join("\n"));
    } else {
      setNewUrl(preset.url || "http://localhost:8000/mcp");
      setNewHeadersText(
        Object.entries(preset.headers || {})
          .map(([k, v]) => `${k}: ${v}`)
          .join("\n")
      );
    }
  };

  const handleSaveAndTestServer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      addToast({ type: "warning", title: "Enter an MCP server name" });
      return;
    }
    const id = newName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    const uniqueId = servers.some((s) => s.id === id) ? `${id}-${Date.now().toString().slice(-4)}` : id;

    const draft: McpServerConfig = {
      id: uniqueId,
      name: newName.trim(),
      transport: newTransport,
      enabled: true,
      command: newTransport === "stdio" ? newCommand.trim() : undefined,
      args:
        newTransport === "stdio"
          ? newArgs
              .trim()
              .split(/\s+/)
              .filter(Boolean)
          : undefined,
      env: newTransport === "stdio" ? parseEnvText(newEnvText) : undefined,
      url: newTransport === "http" ? newUrl.trim() : undefined,
      headers: newTransport === "http" ? parseHeadersText(newHeadersText) : undefined,
      status: "idle",
      tools: [],
    };

    const nextList = [...servers, draft];
    await saveMcpServers(nextList);
    setShowAddForm(false);
    setExpandedServerId(draft.id);

    setProbingId(draft.id);
    const probed = await probeMcpServer(draft);
    const updatedList = nextList.map((s) => (s.id === draft.id ? probed : s));
    await saveMcpServers(updatedList);
    setProbingId(null);

    if (probed.status === "connected") {
      addToast({
        type: "success",
        title: `Connected ${probed.name}`,
        description: `Discovered ${probed.tools?.length ?? 0} MCP tool(s).`,
      });
    } else {
      addToast({
        type: "warning",
        title: `${probed.name} saved (probe failed)`,
        description: probed.lastError || "Check command/URL or credentials and retry.",
      });
    }
  };

  const handleProbeExisting = async (server: McpServerConfig) => {
    setProbingId(server.id);
    const probed = await probeMcpServer(server);
    const updated = servers.map((s) => (s.id === server.id ? probed : s));
    await saveMcpServers(updated);
    setProbingId(null);
    setExpandedServerId(server.id);

    if (probed.status === "connected") {
      addToast({
        type: "success",
        title: `${probed.name} connected`,
        description: `${probed.tools?.length ?? 0} tool(s) ready for Blue Wizard.`,
      });
    } else {
      addToast({
        type: "error",
        title: `${probed.name} probe failed`,
        description: probed.lastError || "Could not connect to MCP server.",
      });
    }
  };

  const handleToggleServer = async (id: string) => {
    const updated = servers.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s));
    await saveMcpServers(updated);
  };

  const handleDeleteServer = async (id: string) => {
    const updated = servers.filter((s) => s.id !== id);
    await saveMcpServers(updated);
    addToast({ type: "info", title: "Removed MCP server" });
  };

  return (
    <div className="space-y-6">
      {/* 1. Built-in Agent Tools & Capabilities Inspector */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-2">
              <Wrench className="w-3.5 h-3.5 text-[var(--primary)]" />
              Blue Wizard Built-in Tools &amp; Capabilities ({AGENT_BUILTIN_TOOLS.length})
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Click any tool below to inspect its capabilities, parameters, security guardrails, and invocation schema.
            </p>
          </div>
          <Badge variant="success">Always Active in Agent Loop</Badge>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Clickable Tool List */}
          <div className="lg:col-span-5 space-y-1.5 max-h-[400px] overflow-y-auto pr-1">
            {AGENT_BUILTIN_TOOLS.map((tool) => {
              const active = selectedTool.id === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setSelectedTool(tool)}
                  className={`w-full text-left p-2.5 rounded border cursor-pointer transition-colors ${
                    active
                      ? "bg-[var(--accent)] border-[var(--primary)]"
                      : "bg-[var(--bg)] border-[var(--border)] hover:bg-[var(--surface-elevated)]/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[var(--text)]">{tool.name}</span>
                    <Badge variant={active ? "info" : "muted"}>{tool.category}</Badge>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-1 line-clamp-2">{tool.shortDesc}</div>
                </button>
              );
            })}
          </div>

          {/* Right: Elaborate Tool Inspector */}
          <div className="lg:col-span-7 p-4 rounded bg-[var(--bg)] border border-[var(--border)] space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
              <div>
                <div className="font-mono text-sm font-semibold text-[var(--primary)]">{selectedTool.name}</div>
                <div className="text-[11px] text-[var(--text-muted)]">{selectedTool.shortDesc}</div>
              </div>
              <Badge variant="info">{selectedTool.runtime}</Badge>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                What It Can Do
              </div>
              <ul className="space-y-1 list-disc pl-4 text-[11px] text-[var(--text)]">
                {selectedTool.capabilities.map((cap, i) => (
                  <li key={i}>{cap}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Parameters Schema
              </div>
              {selectedTool.parameters.length === 0 ? (
                <div className="text-[11px] text-[var(--text-muted)] italic">No parameters required.</div>
              ) : (
                <div className="space-y-1">
                  {selectedTool.parameters.map((p) => (
                    <div
                      key={p.name}
                      className="flex items-start justify-between gap-2 p-2 rounded bg-[var(--surface)] border border-[var(--border)]"
                    >
                      <div>
                        <span className="font-mono font-semibold text-[var(--primary)]">{p.name}</span>{" "}
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">({p.type})</span>
                        <div className="text-[11px] text-[var(--text-muted)]">{p.description}</div>
                      </div>
                      <Badge variant={p.required ? "warning" : "muted"}>
                        {p.required ? "required" : "optional"}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-2.5 rounded bg-[var(--surface)] border border-[var(--border)] space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
                <Shield className="w-3.5 h-3.5" />
                Security &amp; Guardrails
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">{selectedTool.guardrails}</div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Example Invocation
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(selectedTool.exampleCall);
                    addToast({ type: "success", title: "Copied example call" });
                  }}
                  className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  Copy
                </button>
              </div>
              <pre className="p-2 rounded bg-[var(--surface)] border border-[var(--border)] font-mono text-[10px] overflow-x-auto">
                {selectedTool.exampleCall}
              </pre>
            </div>
          </div>
        </div>
      </Card>

      {/* 2. Universal MCP Server Connector */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-2">
              <Plug className="w-3.5 h-3.5 text-[var(--primary)]" />
              Universal MCP Server Connector (Stdio &amp; Streamable HTTP)
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Connect Cauldron &amp; Blue Wizard to any external MCP server in the market (GitHub, Postgres, Playwright, Context7, Slack, Fetch, or custom FastMCP endpoints).
            </p>
          </div>
          <Button size="sm" onClick={() => setShowAddForm((v) => !v)}>
            <Plus className="w-3.5 h-3.5" />
            {showAddForm ? "Close Form" : "Add Custom MCP"}
          </Button>
        </div>

        {/* One-Click Market MCP Presets */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            Quick-Add Market MCP Presets (click to configure):
          </div>
          <div className="flex flex-wrap gap-1.5">
            {MCP_MARKET_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                title={preset.description}
                className="px-2.5 py-1 rounded text-[11px] bg-[var(--bg)] border border-[var(--border)] hover:border-[var(--primary)] text-[var(--text)] cursor-pointer flex items-center gap-1.5"
              >
                {preset.transport === "http" ? (
                  <Globe className="w-3 h-3 text-[var(--primary)]" />
                ) : (
                  <Terminal className="w-3 h-3 text-[var(--primary)]" />
                )}
                {preset.name}
              </button>
            ))}
          </div>
        </div>

        {/* Add / Configure MCP Form */}
        {showAddForm && (
          <form
            onSubmit={handleSaveAndTestServer}
            className="p-4 rounded bg-[var(--bg)] border border-[var(--primary)]/40 space-y-3 text-xs"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <div className="text-[11px] text-[var(--text-muted)] mb-1">Server Name</div>
                <Input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. GitHub MCP, Context7, Linear"
                />
              </div>
              <div>
                <div className="text-[11px] text-[var(--text-muted)] mb-1">Transport Type</div>
                <Select
                  value={newTransport}
                  onChange={(e) => setNewTransport(e.target.value as McpTransport)}
                >
                  <option value="stdio">Stdio Subprocess (npx / uvx / python / node)</option>
                  <option value="http">Streamable HTTP / SSE Endpoint</option>
                </Select>
              </div>
            </div>

            {newTransport === "stdio" ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <div className="text-[11px] text-[var(--text-muted)] mb-1">Command</div>
                    <Input
                      value={newCommand}
                      onChange={(e) => setNewCommand(e.target.value)}
                      placeholder="npx, uvx, python, docker"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <div className="text-[11px] text-[var(--text-muted)] mb-1">Arguments (space-separated)</div>
                    <Input
                      value={newArgs}
                      onChange={(e) => setNewArgs(e.target.value)}
                      placeholder="-y @modelcontextprotocol/server-github"
                    />
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[var(--text-muted)] mb-1">
                    Environment Variables (one KEY=VALUE per line)
                  </div>
                  <textarea
                    rows={2}
                    value={newEnvText}
                    onChange={(e) => setNewEnvText(e.target.value)}
                    placeholder="GITHUB_PERSONAL_ACCESS_TOKEN=ghp_..."
                    className="w-full px-3 py-2 rounded bg-[var(--surface)] border border-[var(--border)] text-xs font-mono"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <div className="text-[11px] text-[var(--text-muted)] mb-1">MCP Endpoint URL</div>
                  <Input
                    value={newUrl}
                    onChange={(e) => setNewUrl(e.target.value)}
                    placeholder="https://mcp.example.com/mcp or http://localhost:8000/mcp"
                  />
                </div>
                <div>
                  <div className="text-[11px] text-[var(--text-muted)] mb-1">
                    HTTP Headers (one Header: Value per line, optional)
                  </div>
                  <textarea
                    rows={2}
                    value={newHeadersText}
                    onChange={(e) => setNewHeadersText(e.target.value)}
                    placeholder="Authorization: Bearer ..."
                    className="w-full px-3 py-2 rounded bg-[var(--surface)] border border-[var(--border)] text-xs font-mono"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setShowAddForm(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Save &amp; Test Connection
              </Button>
            </div>
          </form>
        )}

        {/* Configured MCP Servers List */}
        {servers.length === 0 ? (
          <div className="p-4 rounded bg-[var(--bg)] border border-dashed border-[var(--border)] text-xs text-[var(--text-muted)] text-center">
            No external MCP servers connected yet. Click any market preset above or "Add Custom MCP" to connect.
          </div>
        ) : (
          <div className="space-y-2">
            {servers.map((srv) => {
              const isExpanded = expandedServerId === srv.id;
              const isProbing = probingId === srv.id;
              return (
                <div
                  key={srv.id}
                  className="rounded bg-[var(--bg)] border border-[var(--border)] overflow-hidden text-xs"
                >
                  <div className="p-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => setExpandedServerId(isExpanded ? null : srv.id)}
                        className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                      >
                        {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </button>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-[var(--text)]">{srv.name}</span>
                          <Badge variant="info">{srv.transport.toUpperCase()}</Badge>
                          <Badge
                            variant={
                              srv.status === "connected"
                                ? "success"
                                : srv.status === "error"
                                  ? "danger"
                                  : "muted"
                            }
                          >
                            {srv.status === "connected"
                              ? `Connected (${srv.tools?.length ?? 0} tools)`
                              : srv.status === "error"
                                ? "Error"
                                : "Not tested"}
                          </Badge>
                        </div>
                        <div className="font-mono text-[10px] text-[var(--text-muted)] truncate mt-0.5">
                          {srv.transport === "stdio"
                            ? `${srv.command} ${(srv.args || []).join(" ")}`
                            : srv.url}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={srv.enabled}
                          onChange={() => handleToggleServer(srv.id)}
                        />
                        Enabled
                      </label>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={isProbing}
                        onClick={() => handleProbeExisting(srv)}
                      >
                        <RefreshCw className={`w-3 h-3 ${isProbing ? "animate-spin" : ""}`} />
                        {isProbing ? "Probing..." : "Test & Sync Tools"}
                      </Button>
                      <button
                        type="button"
                        onClick={() => handleDeleteServer(srv.id)}
                        className="p-1.5 rounded text-[var(--text-muted)] hover:text-rose-400 cursor-pointer"
                        title="Remove MCP server"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-[var(--border)] p-3 bg-[var(--surface)] space-y-2">
                      {srv.lastError && (
                        <div className="p-2 rounded bg-rose-500/10 border border-rose-500/30 text-rose-300 text-[11px]">
                          {srv.lastError}
                        </div>
                      )}
                      <div className="text-[11px] font-medium text-[var(--text-muted)]">
                        Discovered Tools ({srv.tools?.length ?? 0})
                      </div>
                      {!srv.tools || srv.tools.length === 0 ? (
                        <div className="text-[11px] text-[var(--text-muted)]">
                          Click "Test &amp; Sync Tools" to run an MCP `initialize` + `tools/list` handshake.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {srv.tools.map((t) => (
                            <div
                              key={t.name}
                              className="p-2 rounded bg-[var(--bg)] border border-[var(--border)] space-y-0.5"
                            >
                              <div className="font-mono text-[11px] font-semibold text-[var(--primary)]">
                                {t.name}
                              </div>
                              <div className="text-[10px] text-[var(--text-muted)]">
                                {t.description || "No description provided by server."}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
};
