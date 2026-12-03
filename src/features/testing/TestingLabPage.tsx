import React, { useEffect, useMemo, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  FlaskConical,
  FolderOpen,
  Globe,
  Play,
  Plus,
  Send,
  ShieldCheck,
  Terminal,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import { api } from "@/services/api";
import {
  evaluateAssertions,
  exportPostmanCollection,
  importPostmanCollection,
  interpolateEnvVars,
  TEST_TYPES_CATALOG,
  type AssertionResult,
  type HttpAssertion,
  type HttpMethod,
  type HttpSavedRequest,
} from "@/services/testing/postmanHelper";
import { useAppStore } from "@/stores/useAppStore";
import type { Project } from "@/types";
import { Badge, Button, Card, Input, Select, Textarea } from "@/components/ui/Primitives";
import { downloadJson, newId } from "@/utils/format";

type TestingTab = "http" | "runner" | "matrix" | "postman";

const STORAGE_KEY_REQS = "rexx_http_collection_v1";
const STORAGE_KEY_ENV = "rexx_http_env_v1";

const DEFAULT_REQUESTS: HttpSavedRequest[] = [
  {
    id: "req_health",
    name: "Health Check GET",
    method: "GET",
    url: "{{baseUrl}}/api/health",
    headers: [{ key: "Accept", value: "application/json", enabled: true }],
    body: "",
    assertions: [
      { id: "a1", type: "status_equals", expected: "200" },
      { id: "a2", type: "latency_lt", expected: "2000" },
    ],
  },
];

export const TestingLabPage: React.FC = () => {
  const { addToast } = useAppStore();
  const [tab, setTab] = useState<TestingTab>("http");

  // HTTP Toolkit State
  const [collectionName, setCollectionName] = useState("Cauldron API Collection");
  const [requests, setRequests] = useState<HttpSavedRequest[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_REQS);
      return raw ? (JSON.parse(raw) as HttpSavedRequest[]) : DEFAULT_REQUESTS;
    } catch {
      return DEFAULT_REQUESTS;
    }
  });
  const [envText, setEnvText] = useState<string>(() => {
    return (
      localStorage.getItem(STORAGE_KEY_ENV) ||
      JSON.stringify({ baseUrl: "http://localhost:3000", token: "" }, null, 2)
    );
  });
  const [activeId, setActiveId] = useState<string>(requests[0]?.id ?? "");
  const activeReq = requests.find((r) => r.id === activeId) ?? requests[0] ?? null;

  const [sending, setSending] = useState(false);
  const [httpResp, setHttpResp] = useState<{
    status: number;
    status_text: string;
    duration_ms: number;
    size_bytes: number;
    headers: Record<string, string>;
    body: string;
  } | null>(null);
  const [assertionResults, setAssertionResults] = useState<AssertionResult[]>([]);
  const [respSubTab, setRespSubTab] = useState<"body" | "headers" | "tests">("body");

  // Test Runner State
  const [projects, setProjects] = useState<Project[]>([]);
  const storeProjectId = useAppStore((s) => s.selectedProjectId);
  const setStoreProjectId = useAppStore((s) => s.setSelectedProjectId);
  const selectedProjectId = storeProjectId ?? "";
  const setSelectedProjectId = (id: string) => setStoreProjectId(id || null);
  const [customTestFolder, setCustomTestFolder] = useState("");
  const [runnerBin, setRunnerBin] = useState("npm");
  const [runnerArgs, setRunnerArgs] = useState("test");
  const [runningTest, setRunningTest] = useState(false);
  const [testOutput, setTestOutput] = useState<{
    exit_code: number;
    success: boolean;
    stdout: string;
    stderr: string;
    duration_ms: number;
  } | null>(null);
  const [cliStatus, setCliStatus] = useState<Record<string, { installed: boolean; version: string }>>({});

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_REQS, JSON.stringify(requests));
  }, [requests]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_ENV, envText);
  }, [envText]);

  useEffect(() => {
    api
      .listProjects()
      .then((list) => {
        setProjects(list);
        const withFolder = list.find((p) => p.folder_path);
        if (withFolder) setSelectedProjectId(withFolder.id);
        else if (list.length > 0) setSelectedProjectId(list[0].id);
      })
      .catch(() => {});
    api.checkCloudCliStatus().then(setCliStatus).catch(() => {});
  }, []);

  const parsedEnv = useMemo<Record<string, string>>(() => {
    try {
      return JSON.parse(envText) as Record<string, string>;
    } catch {
      return {};
    }
  }, [envText]);

  const updateActive = (patch: Partial<HttpSavedRequest>) => {
    if (!activeReq) return;
    setRequests((prev) => prev.map((r) => (r.id === activeReq.id ? { ...r, ...patch } : r)));
  };

  const handleSendHttp = async () => {
    if (!activeReq) return;
    setSending(true);
    setHttpResp(null);
    setAssertionResults([]);
    try {
      const resolvedUrl = interpolateEnvVars(activeReq.url, parsedEnv);
      const resolvedHeaders: Record<string, string> = {};
      for (const h of activeReq.headers) {
        if (h.enabled && h.key.trim()) {
          resolvedHeaders[h.key.trim()] = interpolateEnvVars(h.value, parsedEnv);
        }
      }
      const resolvedBody = activeReq.body ? interpolateEnvVars(activeReq.body, parsedEnv) : null;
      const res = await api.executeHttpRequest({
        method: activeReq.method,
        url: resolvedUrl,
        headers: resolvedHeaders,
        body: resolvedBody,
        timeout_ms: 30000,
      });
      setHttpResp(res);
      setAssertionResults(evaluateAssertions(activeReq.assertions, res));
    } catch (err) {
      addToast({ type: "error", title: "HTTP request failed", description: String(err) });
    } finally {
      setSending(false);
    }
  };

  const handleImportPostman = async (file: File) => {
    try {
      const text = await file.text();
      const imported = importPostmanCollection(text);
      if (imported.requests.length === 0) {
        addToast({ type: "warning", title: "No requests found in Postman collection" });
        return;
      }
      setCollectionName(imported.collectionName);
      setRequests((prev) => [...imported.requests, ...prev]);
      setActiveId(imported.requests[0].id);
      setTab("http");
      addToast({
        type: "success",
        title: `Imported "${imported.collectionName}"`,
        description: `${imported.requests.length} requests added to HTTP Toolkit`,
      });
    } catch (err) {
      addToast({ type: "error", title: "Invalid Postman Collection JSON", description: String(err) });
    }
  };

  const handleExportPostman = () => {
    const json = exportPostmanCollection(collectionName, requests);
    downloadJson(`${collectionName.replace(/\s+/g, "_")}.postman_collection.json`, JSON.parse(json));
    addToast({ type: "success", title: "Exported Postman Collection v2.1 JSON" });
  };

  const selectedProject = projects.find((p) => p.id === selectedProjectId);
  const targetTestFolder = customTestFolder.trim() || selectedProject?.folder_path || "";

  const browseAnyTestFolder = async () => {
    try {
      const dir = await open({ directory: true, title: "Select Any Project Folder to Run Tests" });
      if (typeof dir === "string" && dir.trim()) {
        setCustomTestFolder(dir);
      }
    } catch (err) {
      addToast({ type: "error", title: "Folder picker failed", description: String(err) });
    }
  };

  const handleRunProjectTests = async () => {
    if (!targetTestFolder) {
      addToast({
        type: "warning",
        title: "No target folder selected",
        description: "Pick a project with a folder or click 'Browse Any Folder...' first.",
      });
      return;
    }
    setRunningTest(true);
    setTestOutput(null);
    try {
      const args = runnerArgs
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      const res = await api.runProjectTestCommand(targetTestFolder, runnerBin, args);
      setTestOutput(res);
      addToast({
        type: res.success ? "success" : "error",
        title: res.success ? "Test suite passed" : `Tests exited with code ${res.exit_code}`,
      });
    } catch (err) {
      addToast({ type: "error", title: "Failed to run tests", description: String(err) });
    } finally {
      setRunningTest(false);
    }
  };

  const formattedBody = useMemo(() => {
    if (!httpResp?.body) return "";
    try {
      return JSON.stringify(JSON.parse(httpResp.body), null, 2);
    } catch {
      return httpResp.body;
    }
  }, [httpResp]);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)] flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-[var(--primary)]" />
            Testing Lab & HTTP Toolkit
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Postman-compatible HTTP/API client (CORS-free via Rust), local Unit/Integration/E2E test runner, and QA matrix
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-medium bg-[var(--surface-elevated)] border border-[var(--border)] cursor-pointer hover:bg-[var(--border)]">
            <Upload className="w-3.5 h-3.5" />
            Import Postman v2.1
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleImportPostman(f);
              }}
            />
          </label>
          <Button size="sm" variant="outline" onClick={handleExportPostman}>
            <Download className="w-3.5 h-3.5" />
            Export Postman JSON
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[var(--border)] pb-1 overflow-x-auto">
        {[
          { id: "http", label: "1. HTTP / API Toolkit", icon: <Globe className="w-3.5 h-3.5" /> },
          { id: "runner", label: "2. Project Test Runner", icon: <Terminal className="w-3.5 h-3.5" /> },
          { id: "matrix", label: "3. All Test Types & QA Matrix", icon: <ShieldCheck className="w-3.5 h-3.5" /> },
          { id: "postman", label: "4. Postman & Newman Sync", icon: <ClipboardCheck className="w-3.5 h-3.5" /> },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as TestingTab)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
              tab === t.id
                ? "bg-[var(--accent)] text-[var(--primary)]"
                : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)]"
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: HTTP / API TOOLKIT */}
      {tab === "http" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Collection + Env */}
          <div className="lg:col-span-4 space-y-3">
            <Card className="p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold truncate">{collectionName}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const next: HttpSavedRequest = {
                      id: newId("req"),
                      name: "New Request",
                      method: "GET",
                      url: "{{baseUrl}}/",
                      headers: [{ key: "Content-Type", value: "application/json", enabled: true }],
                      body: "",
                      assertions: [{ id: newId("as"), type: "status_lt", expected: "400" }],
                    };
                    setRequests((prev) => [next, ...prev]);
                    setActiveId(next.id);
                  }}
                >
                  <Plus className="w-3 h-3" />
                  New
                </Button>
              </div>
              <div className="space-y-1.5 max-h-64 overflow-y-auto">
                {requests.map((r) => (
                  <div
                    key={r.id}
                    onClick={() => setActiveId(r.id)}
                    className={`flex items-center justify-between gap-2 p-2 rounded border text-xs cursor-pointer ${
                      activeReq?.id === r.id
                        ? "border-[var(--primary)] bg-[var(--accent)]/40"
                        : "border-[var(--border)] bg-[var(--bg)]"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Badge variant="info">{r.method}</Badge>
                      <span className="truncate font-medium">{r.name}</span>
                    </div>
                    {requests.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setRequests((prev) => prev.filter((x) => x.id !== r.id));
                        }}
                        className="text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-3.5 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Environment Variables (JSON)
              </div>
              <Textarea
                rows={5}
                className="font-mono text-[11px]"
                value={envText}
                onChange={(e) => setEnvText(e.target.value)}
              />
              <p className="text-[10px] text-[var(--text-muted)]">
                Use <code>{"{{baseUrl}}"}</code> or <code>{"{{token}}"}</code> in URL, Headers, or Body.
              </p>
            </Card>
          </div>

          {/* Right: Request Builder + Response */}
          {activeReq && (
            <div className="lg:col-span-8 space-y-3">
              <Card className="p-4 space-y-3">
                <div className="flex flex-wrap gap-2">
                  <Input
                    className="w-48 font-medium"
                    value={activeReq.name}
                    onChange={(e) => updateActive({ name: e.target.value })}
                    placeholder="Request name"
                  />
                  <Select
                    className="w-28 font-semibold"
                    value={activeReq.method}
                    onChange={(e) => updateActive({ method: e.target.value as HttpMethod })}
                  >
                    {(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"] as HttpMethod[]).map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </Select>
                  <Input
                    className="flex-1 min-w-52 font-mono"
                    value={activeReq.url}
                    onChange={(e) => updateActive({ url: e.target.value })}
                    placeholder="https://api.example.com/v1/items"
                  />
                  <Button onClick={handleSendHttp} loading={sending}>
                    <Send className="w-3.5 h-3.5" />
                    Send
                  </Button>
                </div>

                {/* Headers */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)]">
                    <span>Headers</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateActive({
                          headers: [...activeReq.headers, { key: "", value: "", enabled: true }],
                        })
                      }
                      className="text-[var(--primary)] hover:underline cursor-pointer"
                    >
                      + Add Header
                    </button>
                  </div>
                  {activeReq.headers.map((h, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={h.enabled}
                        onChange={(e) => {
                          const next = [...activeReq.headers];
                          next[idx] = { ...h, enabled: e.target.checked };
                          updateActive({ headers: next });
                        }}
                      />
                      <Input
                        placeholder="Header key"
                        value={h.key}
                        onChange={(e) => {
                          const next = [...activeReq.headers];
                          next[idx] = { ...h, key: e.target.value };
                          updateActive({ headers: next });
                        }}
                      />
                      <Input
                        placeholder="Value"
                        value={h.value}
                        onChange={(e) => {
                          const next = [...activeReq.headers];
                          next[idx] = { ...h, value: e.target.value };
                          updateActive({ headers: next });
                        }}
                      />
                    </div>
                  ))}
                </div>

                {/* Body */}
                {activeReq.method !== "GET" && activeReq.method !== "HEAD" && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-[var(--text-muted)]">Request Body (JSON / Raw)</div>
                    <Textarea
                      rows={4}
                      className="font-mono text-[11px]"
                      value={activeReq.body}
                      onChange={(e) => updateActive({ body: e.target.value })}
                      placeholder='{"key": "value"}'
                    />
                  </div>
                )}

                {/* Assertions */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-muted)]">
                    <span>Automated API Assertions ({activeReq.assertions.length})</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateActive({
                          assertions: [
                            ...activeReq.assertions,
                            { id: newId("as"), type: "status_equals", expected: "200" },
                          ],
                        })
                      }
                      className="text-[var(--primary)] hover:underline cursor-pointer"
                    >
                      + Add Assertion
                    </button>
                  </div>
                  <div className="space-y-1">
                    {activeReq.assertions.map((a, idx) => (
                      <div key={a.id} className="flex items-center gap-1.5">
                        <Select
                          className="w-44"
                          value={a.type}
                          onChange={(e) => {
                            const next = [...activeReq.assertions];
                            next[idx] = { ...a, type: e.target.value as HttpAssertion["type"] };
                            updateActive({ assertions: next });
                          }}
                        >
                          <option value="status_equals">Status Equals</option>
                          <option value="status_lt">Status Less Than</option>
                          <option value="body_contains">Body Contains</option>
                          <option value="json_key_exists">JSON Key Exists</option>
                          <option value="latency_lt">Latency &lt; (ms)</option>
                        </Select>
                        <Input
                          value={a.expected}
                          onChange={(e) => {
                            const next = [...activeReq.assertions];
                            next[idx] = { ...a, expected: e.target.value };
                            updateActive({ assertions: next });
                          }}
                          placeholder="Expected value"
                        />
                        <button
                          onClick={() =>
                            updateActive({
                              assertions: activeReq.assertions.filter((x) => x.id !== a.id),
                            })
                          }
                          className="p-1 text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </Card>

              {/* Response Viewer */}
              {httpResp && (
                <Card className="p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border)] text-xs">
                    <div className="flex items-center gap-2">
                      <Badge variant={httpResp.status < 400 ? "success" : "danger"}>
                        {httpResp.status} {httpResp.status_text}
                      </Badge>
                      <span className="text-[var(--text-muted)]">{httpResp.duration_ms} ms</span>
                      <span className="text-[var(--text-muted)]">{httpResp.size_bytes} bytes</span>
                    </div>
                    <div className="flex gap-1">
                      <Button size="sm" variant={respSubTab === "body" ? "primary" : "ghost"} onClick={() => setRespSubTab("body")}>
                        Body
                      </Button>
                      <Button size="sm" variant={respSubTab === "tests" ? "primary" : "ghost"} onClick={() => setRespSubTab("tests")}>
                        Tests ({assertionResults.filter((r) => r.passed).length}/{assertionResults.length})
                      </Button>
                      <Button size="sm" variant={respSubTab === "headers" ? "primary" : "ghost"} onClick={() => setRespSubTab("headers")}>
                        Headers ({Object.keys(httpResp.headers).length})
                      </Button>
                    </div>
                  </div>

                  {respSubTab === "body" && (
                    <pre className="p-3 rounded bg-[var(--bg)] border border-[var(--border)] font-mono text-[11px] max-h-80 overflow-auto whitespace-pre-wrap">
                      {formattedBody || "(Empty response body)"}
                    </pre>
                  )}

                  {respSubTab === "tests" && (
                    <div className="space-y-1.5">
                      {assertionResults.map((ar) => (
                        <div
                          key={ar.assertionId}
                          className="flex items-center justify-between p-2 rounded bg-[var(--bg)] border border-[var(--border)] text-xs"
                        >
                          <div className="flex items-center gap-2">
                            {ar.passed ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                            ) : (
                              <XCircle className="w-4 h-4 text-red-500" />
                            )}
                            <span>{ar.label}</span>
                          </div>
                          <span className="text-[11px] text-[var(--text-muted)]">Actual: {ar.actual}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {respSubTab === "headers" && (
                    <div className="space-y-1 text-[11px] font-mono max-h-64 overflow-y-auto">
                      {Object.entries(httpResp.headers).map(([k, v]) => (
                        <div key={k} className="flex gap-2 border-b border-[var(--border)] py-1">
                          <span className="font-semibold text-[var(--primary)] w-44 shrink-0 truncate">{k}:</span>
                          <span className="break-all">{v}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PROJECT TEST RUNNER & UNIT TESTING GUIDE */}
      {tab === "runner" && (
        <div className="space-y-4">
        <Card className="p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <div className="md:col-span-2 space-y-1">
              <label className="block text-xs font-medium">Target Folder (Project or Any Disk Folder)</label>
              <div className="flex gap-1.5">
                <Select
                  value={selectedProjectId}
                  onChange={(e) => {
                    setSelectedProjectId(e.target.value);
                    setCustomTestFolder("");
                  }}
                >
                  {projects.length === 0 && <option value="">No projects created yet</option>}
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} {p.folder_path ? `(${p.folder_path})` : "(No folder on disk)"}
                    </option>
                  ))}
                </Select>
                <Button size="sm" variant="secondary" type="button" onClick={browseAnyTestFolder} title="Browse any folder">
                  <FolderOpen className="w-3.5 h-3.5" />
                </Button>
              </div>
              {customTestFolder && (
                <div className="text-[10px] font-mono text-[#A78BFA] truncate">
                  Custom: {customTestFolder}
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Test Runner (Allowlisted)</label>
              <Select value={runnerBin} onChange={(e) => setRunnerBin(e.target.value)}>
                <option value="npm">npm (Vitest / Jest)</option>
                <option value="npx">npx (Playwright / Vitest)</option>
                <option value="pnpm">pnpm</option>
                <option value="pytest">pytest (Python)</option>
                <option value="cargo">cargo (Rust)</option>
                <option value="go">go (Go test)</option>
                <option value="newman">newman (Postman CLI)</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Arguments</label>
              <Input value={runnerArgs} onChange={(e) => setRunnerArgs(e.target.value)} placeholder="test" />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {[
                { label: "Vitest / npm test", bin: "npm", args: "test" },
                { label: "Pytest", bin: "pytest", args: "-v" },
                { label: "Cargo test", bin: "cargo", args: "test" },
                { label: "Go test", bin: "go", args: "test ./..." },
                { label: "Playwright E2E", bin: "npx", args: "playwright test" },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setRunnerBin(preset.bin);
                    setRunnerArgs(preset.args);
                  }}
                  className="px-2 py-1 rounded bg-[var(--bg)] border border-[var(--border)] hover:border-[var(--primary)] cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <Button onClick={handleRunProjectTests} loading={runningTest} disabled={!targetTestFolder}>
              <Play className="w-3.5 h-3.5" />
              Run Tests
            </Button>
          </div>

          {testOutput && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs">
                <Badge variant={testOutput.success ? "success" : "danger"}>
                  {testOutput.success ? "PASSED" : `FAILED (Exit ${testOutput.exit_code})`}
                </Badge>
                <span className="text-[var(--text-muted)]">{testOutput.duration_ms} ms</span>
              </div>
              <pre className="p-3 rounded bg-[var(--bg)] border border-[var(--border)] font-mono text-[11px] max-h-80 overflow-auto whitespace-pre-wrap">
                {testOutput.stdout}
                {testOutput.stderr ? `\n--- STDERR ---\n${testOutput.stderr}` : ""}
              </pre>
            </div>
          )}
        </Card>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            {
              name: "Vitest (TypeScript / React / Vite)",
              install: "npm i -D vitest @testing-library/react",
              run: "npx vitest run",
              file: "05_Testing/example.test.ts",
              code: `import { describe, it, expect } from 'vitest';\n\ndescribe('smoke test', () => {\n  it('adds numbers', () => {\n    expect(1 + 1).toBe(2);\n  });\n});\n`,
            },
            {
              name: "Pytest (Python / FastAPI / ML)",
              install: "pip install pytest httpx",
              run: "pytest -v",
              file: "05_Testing/test_smoke.py",
              code: `def test_smoke():\n    assert 1 + 1 == 2\n`,
            },
            {
              name: "Playwright (E2E Browser)",
              install: "npm init playwright@latest",
              run: "npx playwright test",
              file: "05_Testing/smoke.spec.ts",
              code: `import { test, expect } from '@playwright/test';\n\ntest('homepage loads', async ({ page }) => {\n  await page.goto('http://localhost:3000');\n  await expect(page).toHaveTitle(/.+/);\n});\n`,
            },
          ].map((tool) => (
            <Card key={tool.name} className="p-4 space-y-2 text-xs">
              <div className="font-semibold">{tool.name}</div>
              <div className="text-[11px] text-[var(--text-muted)]">
                <strong>Install:</strong> <code>{tool.install}</code>
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                <strong>Run:</strong> <code>{tool.run}</code>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={!selectedProject?.folder_path}
                onClick={async () => {
                  if (!selectedProject?.folder_path) return;
                  await api.writeProjectFilesBatch(
                    selectedProject.folder_path,
                    [{ relative_path: tool.file, content: tool.code }],
                    false
                  );
                  addToast({ type: "success", title: `Created ${tool.file}` });
                }}
              >
                Write Starter Test ({tool.file.split("/").pop()})
              </Button>
            </Card>
          ))}
        </div>
        </div>
      )}

      {/* TAB 3: ALL TEST TYPES & QA MATRIX */}
      {tab === "matrix" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {TEST_TYPES_CATALOG.map((spec) => (
            <Card key={spec.id} className="p-4 space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold">{spec.name}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{spec.scope}</div>
                </div>
                {selectedProjectId && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await api.createQaChecklist(selectedProjectId, `${spec.name} Checklist`, "QA", spec.checklistItems);
                      addToast({ type: "success", title: `Added ${spec.name} checklist to project` });
                    }}
                  >
                    + Add to Project
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {spec.tools.map((tool) => (
                  <Badge key={tool} variant="info">{tool}</Badge>
                ))}
              </div>
              <div><strong>When to run:</strong> {spec.whenToRun}</div>
              <div className="flex flex-wrap gap-1">
                {spec.keyMetrics.map((m) => (
                  <Badge key={m} variant="muted">{m}</Badge>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* TAB 4: POSTMAN & NEWMAN SYNC */}
      {tab === "postman" && (
        <Card className="p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold">Postman Collection v2.1 & Newman Integration</h2>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                Import and export standard Postman v2.1 collections directly, or run them headless with Newman CLI.
              </p>
            </div>
            <Badge variant={cliStatus.newman?.installed ? "success" : "muted"}>
              {cliStatus.newman?.installed ? `Newman Ready (${cliStatus.newman.version})` : "Newman CLI Not Installed"}
            </Badge>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3.5 rounded bg-[var(--bg)] border border-[var(--border)] space-y-1.5">
              <div className="font-semibold">Built-in Postman v2.1 Import/Export</div>
              <p className="text-[var(--text-muted)]">
                Export any collection from Postman Desktop/Web as <strong>Collection v2.1 JSON</strong> and click <strong>Import Postman v2.1</strong> above to test endpoints directly inside Cauldron without CORS issues.
              </p>
            </div>
            <div className="p-3.5 rounded bg-[var(--bg)] border border-[var(--border)] space-y-1.5">
              <div className="font-semibold">Automated CLI Runs (Newman)</div>
              <p className="text-[var(--text-muted)]">
                Install Newman globally with <code>npm install -g newman</code>, then run Postman collections in CI or from Tab 2 (<strong>Project Test Runner → newman</strong>).
              </p>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
};
