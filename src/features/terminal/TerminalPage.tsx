import React, { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  ExternalLink,
  FolderOpen,
  Play,
  Terminal as TerminalIcon,
  Trash2,
} from "lucide-react";
import { api } from "@/services/api";
import { useAppStore } from "@/stores/useAppStore";
import type { Project } from "@/types";
import { Badge, Button, Card, Input, Select } from "@/components/ui/Primitives";

type ShellKind = "powershell" | "cmd" | "gitbash";

interface TerminalEntry {
  id: string;
  shell: ShellKind;
  cwd: string;
  command: string;
  exitCode: number;
  success: boolean;
  stdout: string;
  stderr: string;
  durationMs: number;
}

export const TerminalPage: React.FC = () => {
  const { settings, addToast } = useAppStore();
  const [shell, setShell] = useState<ShellKind>("powershell");
  const [cwd, setCwd] = useState(settings.workspace_root || "");
  const [projects, setProjects] = useState<Project[]>([]);
  const [command, setCommand] = useState("");
  const [running, setRunning] = useState(false);
  const [entries, setEntries] = useState<TerminalEntry[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState(-1);

  useEffect(() => {
    api
      .listProjects()
      .then((list) => {
        setProjects(list);
        if (!cwd) {
          const withFolder = list.find((p) => p.folder_path);
          if (withFolder) setCwd(withFolder.folder_path);
        }
      })
      .catch(() => {});
  }, []);

  const executeCommand = async (cmdOverride?: string) => {
    const raw = (cmdOverride ?? command).trim();
    if (!raw || running) return;
    setRunning(true);
    try {
      const res = await api.runUserTerminalCommand(shell, cwd, raw);
      setEntries((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          shell,
          cwd: cwd || "(default)",
          command: raw,
          exitCode: res.exit_code,
          success: res.success,
          stdout: res.stdout,
          stderr: res.stderr,
          durationMs: res.duration_ms,
        },
      ]);
      setHistory((prev) => [raw, ...prev.filter((x) => x !== raw)].slice(0, 50));
      setHistIdx(-1);
      if (!cmdOverride) setCommand("");
    } catch (err) {
      addToast({ type: "error", title: "Terminal error", description: String(err) });
    } finally {
      setRunning(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowUp" && history.length > 0) {
      e.preventDefault();
      const nextIdx = Math.min(history.length - 1, histIdx + 1);
      setHistIdx(nextIdx);
      setCommand(history[nextIdx]);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (histIdx <= 0) {
        setHistIdx(-1);
        setCommand("");
      } else {
        const nextIdx = histIdx - 1;
        setHistIdx(nextIdx);
        setCommand(history[nextIdx]);
      }
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)] flex items-center gap-2">
            <TerminalIcon className="w-4 h-4 text-[var(--primary)]" />
            Integrated Terminal (PowerShell · CMD · Git Bash)
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Run commands directly inside any project workspace, or pop out an interactive window for login/config prompts
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              api.launchExternalTerminal(shell, cwd).catch((err) =>
                addToast({ type: "error", title: "Could not open window", description: String(err) })
              )
            }
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Pop Out Interactive {shell === "powershell" ? "PowerShell" : shell === "cmd" ? "CMD" : "Git Bash"}
          </Button>
          {entries.length > 0 && (
            <Button size="sm" variant="ghost" onClick={() => setEntries([])}>
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </Button>
          )}
        </div>
      </div>

      {/* Controls */}
      <Card className="p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-2">
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">Shell</label>
            <Select value={shell} onChange={(e) => setShell(e.target.value as ShellKind)}>
              <option value="powershell">PowerShell</option>
              <option value="cmd">CMD</option>
              <option value="gitbash">Git Bash</option>
            </Select>
          </div>
          <div className="md:col-span-4">
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">Jump to Project Folder</label>
            <Select
              value={projects.find((p) => p.folder_path === cwd)?.id ?? ""}
              onChange={(e) => {
                const p = projects.find((x) => x.id === e.target.value);
                if (p?.folder_path) setCwd(p.folder_path);
              }}
            >
              <option value="">— Custom Directory —</option>
              {projects
                .filter((p) => p.folder_path)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </Select>
          </div>
          <div className="md:col-span-6">
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1">Working Directory</label>
            <div className="flex gap-1.5">
              <Input
                value={cwd}
                onChange={(e) => setCwd(e.target.value)}
                placeholder="e.g. D:\Freelance\Projects\MyApp"
                className="font-mono"
              />
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  const sel = await open({ directory: true, multiple: false });
                  if (typeof sel === "string") setCwd(sel);
                }}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Browse
              </Button>
            </div>
          </div>
        </div>

        {/* Quick Commands */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-[var(--text-muted)] mr-1">Quick run:</span>
          {[
            "git status",
            "node -v; npm -v",
            "python --version",
            "gcloud --version",
            "oci --version",
            "vercel --version",
          ].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => executeCommand(preset)}
              className="px-2 py-0.5 rounded bg-[var(--bg)] border border-[var(--border)] hover:border-[var(--primary)] font-mono cursor-pointer"
            >
              {preset}
            </button>
          ))}
        </div>

        {/* Command Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            executeCommand();
          }}
          className="flex gap-2"
        >
          <Input
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={`Enter ${shell} command (Up/Down for history)...`}
            className="font-mono"
          />
          <Button type="submit" loading={running} disabled={!command.trim()}>
            <Play className="w-3.5 h-3.5" />
            Run
          </Button>
        </form>
      </Card>

      {/* Output Console */}
      <Card className="p-4 bg-[#090b0f] text-slate-200 border-[var(--border)] min-h-[340px] max-h-[55vh] overflow-y-auto font-mono text-xs space-y-4">
        {entries.length === 0 ? (
          <div className="text-slate-500 py-12 text-center">
            Terminal ready ({shell}). Type a command above or click a quick-run chip.
          </div>
        ) : (
          entries.map((entry) => (
            <div key={entry.id} className="space-y-1 border-b border-slate-800 pb-3 last:border-0">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div>
                  <span className="text-blue-400">[{entry.shell}]</span>{" "}
                  <span className="text-slate-400">{entry.cwd}</span>{" "}
                  <span className="text-emerald-400">$ {entry.command}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={entry.success ? "success" : "danger"}>
                    exit {entry.exitCode}
                  </Badge>
                  <span className="text-slate-500">{entry.durationMs}ms</span>
                </div>
              </div>
              {entry.stdout && <pre className="whitespace-pre-wrap text-slate-200">{entry.stdout}</pre>}
              {entry.stderr && <pre className="whitespace-pre-wrap text-rose-400">{entry.stderr}</pre>}
            </div>
          ))
        )}
      </Card>
    </div>
  );
};
