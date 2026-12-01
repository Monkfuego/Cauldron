import React, { useEffect, useState } from "react";
import { FolderPlus, KeyRound, Plus, Trash2 } from "lucide-react";
import { api } from "@/services/api";
import { serializeEnvVarsToDotEnv } from "@/services/stacks/appStacksCatalog";
import { useAppStore } from "@/stores/useAppStore";
import type { Project } from "@/types";
import { Button, Card, Input, Select } from "@/components/ui/Primitives";

export const EnvVaultPage: React.FC = () => {
  const { addToast, selectedProjectId: storeProjectId, setSelectedProjectId: setStoreProjectId } = useAppStore();
  const [projects, setProjects] = useState<Project[]>([]);
  const selectedProjectId = storeProjectId ?? "";
  const setSelectedProjectId = (id: string) => setStoreProjectId(id || null);
  const [envFilter, setEnvFilter] = useState<"dev" | "staging" | "prod">("dev");
  const [envVars, setEnvVars] = useState<
    { id: string; environment: "dev" | "staging" | "prod"; var_key: string; var_value: string; is_secret: boolean }[]
  >([]);
  const [newKey, setNewKey] = useState("");
  const [newVal, setNewVal] = useState("");
  const [newSecret, setNewSecret] = useState(true);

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
  }, []);

  const loadEnvVars = () => {
    if (!selectedProjectId) return;
    api.listProjectEnvVars(selectedProjectId).then(setEnvVars).catch(() => setEnvVars([]));
  };

  useEffect(() => {
    loadEnvVars();
  }, [selectedProjectId]);

  const selectedProject = projects.find((p) => p.id === selectedProjectId);
  const filteredEnv = envVars.filter((v) => v.environment === envFilter);

  const exportEnvFile = async () => {
    if (!selectedProject?.folder_path) return;
    const targetName = envFilter === "dev" ? ".env.local" : `.env.${envFilter}`;
    const res = await api.writeProjectFilesBatch(
      selectedProject.folder_path,
      [{ relative_path: targetName, content: serializeEnvVarsToDotEnv(filteredEnv) }],
      false
    );
    addToast({
      type: "success",
      title: `Exported ${targetName} (${res.created_files.length} created)`,
      description: selectedProject.folder_path,
    });
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)] flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[var(--primary)]" />
            Per-Project .env & Secrets Vault
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Store dev, staging, and prod environment secrets in local SQLite and export directly to your project folder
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

      <Card className="p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-sm">Environment:</span>
            {(["dev", "staging", "prod"] as const).map((env) => (
              <button
                key={env}
                onClick={() => setEnvFilter(env)}
                className={`px-3 py-1 rounded text-xs font-medium cursor-pointer border ${
                  envFilter === env
                    ? "bg-[var(--primary)] text-white border-transparent"
                    : "bg-[var(--bg)] border-[var(--border)] text-[var(--text-muted)]"
                }`}
              >
                {env.toUpperCase()}
              </button>
            ))}
          </div>
          <Button
            size="sm"
            disabled={!selectedProject?.folder_path || filteredEnv.length === 0}
            onClick={exportEnvFile}
          >
            <FolderPlus className="w-3.5 h-3.5" />
            Export {envFilter === "dev" ? ".env.local" : `.env.${envFilter}`} to Project Folder
          </Button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!selectedProjectId || !newKey.trim()) return;
            await api.saveProjectEnvVar({
              projectId: selectedProjectId,
              environment: envFilter,
              varKey: newKey.trim(),
              varValue: newVal,
              isSecret: newSecret,
            });
            setNewKey("");
            setNewVal("");
            loadEnvVars();
            addToast({ type: "success", title: "Saved environment variable" });
          }}
          className="flex flex-wrap gap-2 items-center"
        >
          <Input
            className="w-56 font-mono"
            value={newKey}
            onChange={(e) => setNewKey(e.target.value)}
            placeholder="DATABASE_URL"
            required
          />
          <Input
            className="flex-1 min-w-52 font-mono"
            type={newSecret ? "password" : "text"}
            value={newVal}
            onChange={(e) => setNewVal(e.target.value)}
            placeholder="Value..."
          />
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={newSecret}
              onChange={(e) => setNewSecret(e.target.checked)}
            />
            Mask
          </label>
          <Button type="submit" size="sm" disabled={!selectedProjectId}>
            <Plus className="w-3.5 h-3.5" />
            Add Variable
          </Button>
        </form>

        <div className="space-y-1.5">
          {filteredEnv.length === 0 ? (
            <p className="text-[var(--text-muted)] py-6 text-center">
              No variables saved for {envFilter}.
            </p>
          ) : (
            filteredEnv.map((v) => (
              <div
                key={v.id}
                className="flex items-center justify-between p-2.5 rounded bg-[var(--bg)] border border-[var(--border)]"
              >
                <div className="font-mono">
                  <span className="font-semibold text-[var(--primary)]">{v.var_key}</span>
                  <span className="text-[var(--text-muted)]"> = </span>
                  <span>{v.is_secret ? "••••••••••••" : v.var_value}</span>
                </div>
                <button
                  onClick={async () => {
                    await api.deleteProjectEnvVar(v.id);
                    loadEnvVars();
                  }}
                  className="text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
};
