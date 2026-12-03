import React, { useEffect, useState } from "react";
import { FileCode2, Play, Plus, Server, Square, Trash2 } from "lucide-react";
import { api } from "@/services/api";
import { generateOpenApiSpec, type MockEndpointSpec } from "@/services/stacks/appStacksCatalog";
import { useAppStore } from "@/stores/useAppStore";
import type { Project } from "@/types";
import { Button, Card, Input, Select, Textarea } from "@/components/ui/Primitives";
import { downloadJson } from "@/utils/format";

export const OpenApiMockPage: React.FC = () => {
  const { addToast, selectedProjectId: storeProjectId, setSelectedProjectId: setStoreProjectId } = useAppStore();
  const [projects, setProjects] = useState<Project[]>([]);
  const selectedProjectId = storeProjectId ?? "";
  const setSelectedProjectId = (id: string) => setStoreProjectId(id || null);
  const [apiTitle, setApiTitle] = useState("Client Project API");
  const [mockPort, setMockPort] = useState("4010");
  const [mockRunningUrl, setMockRunningUrl] = useState<string | null>(null);
  const [endpoints, setEndpoints] = useState<MockEndpointSpec[]>([
    {
      method: "GET",
      path: "/api/health",
      status: 200,
      summary: "Health check",
      body: '{"ok": true, "service": "cauldron-mock"}',
    },
    {
      method: "GET",
      path: "/api/products",
      status: 200,
      summary: "List products",
      body: '[{"id": 1, "name": "Surgical Gloves", "price": 450}]',
    },
  ]);

  useEffect(() => {
    api
      .listProjects()
      .then((list) => {
        setProjects(list);
        if (!useAppStore.getState().selectedProjectId) {
          const withFolder = list.find((p) => p.folder_path);
          if (withFolder) setSelectedProjectId(withFolder.id);
          else if (list.length > 0) setSelectedProjectId(list[0].id);
        }
      })
      .catch(() => {});
    api
      .getMockServerStatus()
      .then((url) => {
        if (url) setMockRunningUrl(url);
      })
      .catch(() => {});
  }, []);

  const selectedProject = projects.find((p) => p.id === selectedProjectId);
  const openApiJson = generateOpenApiSpec(apiTitle, "1.0.0", endpoints);

  const writeOpenApiToProject = async () => {
    if (!selectedProject?.folder_path) return;
    const res = await api.writeProjectFilesBatch(
      selectedProject.folder_path,
      [{ relative_path: "08_Documentation/openapi.json", content: openApiJson }],
      false
    );
    addToast({
      type: "success",
      title: `Wrote ${res.created_files.length} file(s)`,
      description: selectedProject.folder_path,
    });
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)] flex items-center gap-2">
            <Server className="w-4 h-4 text-[var(--primary)]" />
            OpenAPI 3.1 & Local Mock Server
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Design REST contracts, run an instant local HTTP mock server, and export OpenAPI 3.1 specs
          </p>
        </div>

        <Select
          className="w-60"
          value={selectedProjectId}
          onChange={(e) => setSelectedProjectId(e.target.value)}
        >
          {projects.length === 0 && <option value="">No projects yet</option>}
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} {p.folder_path ? "📁" : "(No disk folder)"}
            </option>
          ))}
        </Select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
        <Card className="lg:col-span-7 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold text-sm">Local Mock API Server</div>
            <div className="flex items-center gap-2">
              <Input
                className="w-24"
                type="number"
                value={mockPort}
                onChange={(e) => setMockPort(e.target.value)}
              />
              {!mockRunningUrl ? (
                <Button
                  size="sm"
                  onClick={async () => {
                    const url = await api.startMockServer(Number(mockPort) || 4010, endpoints);
                    setMockRunningUrl(url);
                    addToast({ type: "success", title: "Mock API Server running", description: url });
                  }}
                >
                  <Play className="w-3.5 h-3.5" />
                  Start Mock Server
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="danger"
                  onClick={async () => {
                    await api.stopMockServer();
                    setMockRunningUrl(null);
                    addToast({ type: "info", title: "Mock server stopped" });
                  }}
                >
                  <Square className="w-3.5 h-3.5" />
                  Stop ({mockRunningUrl})
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-2 max-h-96 overflow-y-auto">
            {endpoints.map((ep, idx) => (
              <div key={idx} className="p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] space-y-1.5">
                <div className="flex gap-1.5">
                  <Select
                    className="w-24"
                    value={ep.method}
                    onChange={(e) => {
                      const next = [...endpoints];
                      next[idx] = { ...ep, method: e.target.value as MockEndpointSpec["method"] };
                      setEndpoints(next);
                    }}
                  >
                    {(["GET", "POST", "PUT", "PATCH", "DELETE"] as const).map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </Select>
                  <Input
                    className="flex-1 font-mono"
                    value={ep.path}
                    onChange={(e) => {
                      const next = [...endpoints];
                      next[idx] = { ...ep, path: e.target.value };
                      setEndpoints(next);
                    }}
                  />
                  <Input
                    className="w-20"
                    type="number"
                    value={ep.status}
                    onChange={(e) => {
                      const next = [...endpoints];
                      next[idx] = { ...ep, status: Number(e.target.value) || 200 };
                      setEndpoints(next);
                    }}
                  />
                  <button
                    onClick={() => setEndpoints((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <Textarea
                  rows={2}
                  className="font-mono text-[10px]"
                  value={ep.body}
                  onChange={(e) => {
                    const next = [...endpoints];
                    next[idx] = { ...ep, body: e.target.value };
                    setEndpoints(next);
                  }}
                />
              </div>
            ))}
          </div>

          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              setEndpoints((prev) => [
                ...prev,
                {
                  method: "GET",
                  path: "/api/items",
                  status: 200,
                  summary: "List items",
                  body: '{"items": []}',
                },
              ])
            }
          >
            <Plus className="w-3.5 h-3.5" />
            Add Mock Endpoint
          </Button>
        </Card>

        <Card className="lg:col-span-5 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-sm flex items-center gap-1.5">
              <FileCode2 className="w-4 h-4 text-[var(--primary)]" />
              OpenAPI 3.1 Spec
            </span>
            <div className="flex gap-1.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() => downloadJson("openapi.json", JSON.parse(openApiJson))}
              >
                Export
              </Button>
              <Button size="sm" disabled={!selectedProject?.folder_path} onClick={writeOpenApiToProject}>
                Write to Project
              </Button>
            </div>
          </div>
          <Input value={apiTitle} onChange={(e) => setApiTitle(e.target.value)} placeholder="API Title" />
          <pre className="p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] font-mono text-[10px] max-h-80 overflow-auto">
            {openApiJson}
          </pre>
        </Card>
      </div>
    </div>
  );
};
