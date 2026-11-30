import React, { useEffect, useState } from "react";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  GitCommit,
  GitPullRequest,
  HelpCircle,
  Plus,
  RefreshCw,
  Search,
} from "lucide-react";
import { api } from "@/services/api";
import { filterGitHelpbook } from "@/services/github/gitHelpbookCatalog";
import { useAppStore } from "@/stores/useAppStore";
import type { Project } from "@/types";
import { Badge, Button, Card, Input, Select } from "@/components/ui/Primitives";
import { ServiceLogo } from "@/components/ui/ServiceLogos";

export const GitHubHubPage: React.FC = () => {
  const { addToast, selectedProjectId: globalProjectId, setSelectedProjectId: setGlobalProjectId } =
    useAppStore();
  const [projects, setProjects] = useState<Project[]>([]);
  const [status, setStatus] = useState<Awaited<ReturnType<typeof api.getProjectGitStatus>> | null>(null);
  const [graph, setGraph] = useState<Awaited<ReturnType<typeof api.getProjectGitGraph>> | null>(null);
  const [loading, setLoading] = useState(false);

  // Actions state
  const [commitMsg, setCommitMsg] = useState("");
  const [newBranch, setNewBranch] = useState("");
  const [actionOutput, setActionOutput] = useState<string | null>(null);

  // Helpbook state
  const [helpQuery, setHelpQuery] = useState("");
  const [helpCategory, setHelpCategory] = useState("ALL");

  const selectedProjectId = globalProjectId ?? projects[0]?.id ?? "";
  const selectedProject = projects.find((p) => p.id === selectedProjectId);

  useEffect(() => {
    api
      .listProjects()
      .then((list) => {
        setProjects(list);
        if (!globalProjectId && list.length > 0) {
          const withFolder = list.find((p) => p.folder_path);
          setGlobalProjectId((withFolder ?? list[0]).id);
        }
      })
      .catch(() => {});
  }, []);

  const refreshGit = async () => {
    if (!selectedProject?.folder_path) {
      setStatus(null);
      setGraph(null);
      return;
    }
    setLoading(true);
    try {
      const [st, gr] = await Promise.all([
        api.getProjectGitStatus(selectedProject.folder_path),
        api.getProjectGitGraph(selectedProject.folder_path),
      ]);
      setStatus(st);
      setGraph(gr);
    } catch {
      setStatus(null);
      setGraph(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshGit();
  }, [selectedProject?.folder_path]);

  const runAction = async (
    action: Parameters<typeof api.runGitAction>[1],
    arg?: string,
    successTitle?: string
  ) => {
    if (!selectedProject?.folder_path) return;
    try {
      const res = await api.runGitAction(selectedProject.folder_path, action, arg);
      setActionOutput(`$ ${res.command_label}\n${(res.stdout || res.stderr || "Done").trim()}`);
      addToast({
        type: res.success ? "success" : "error",
        title: res.success ? (successTitle ?? res.command_label) : "Git command returned non-zero exit",
      });
      await refreshGit();
    } catch (err) {
      addToast({ type: "error", title: "Git action failed", description: String(err) });
    }
  };

  const helpEntries = filterGitHelpbook(helpQuery, helpCategory);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)] flex items-center gap-2">
            <ServiceLogo name="github" className="w-5 h-5" />
            GitHub, History Tree &amp; Pull Requests
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Visual commit/branch graph, Pull Requests (`gh`), 1-click Git operations, and searchable GitHub Helpbook
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select
            className="w-60"
            value={selectedProjectId}
            onChange={(e) => setGlobalProjectId(e.target.value)}
          >
            {projects.length === 0 && <option value="">No projects yet</option>}
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} {p.folder_path ? "📁" : "(No folder)"}
              </option>
            ))}
          </Select>
          <Button size="sm" variant="outline" onClick={refreshGit} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Quick Actions Bar */}
      <Card className="p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge variant={status?.is_repo ? "success" : "muted"}>
              {status?.is_repo ? `Branch: ${status.branch || "HEAD"}` : "Not a Git Repo"}
            </Badge>
            <Badge variant="info">Modified: {status?.dirty_files.length ?? 0}</Badge>
            <Badge variant="muted">Stashes: {graph?.stashes.length ?? 0}</Badge>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {!status?.is_repo && selectedProject?.folder_path && (
              <Button size="sm" onClick={() => runAction("init", undefined, "Git initialized")}>
                git init
              </Button>
            )}
            <Button size="sm" variant="secondary" disabled={!status?.is_repo} onClick={() => runAction("stage_all")}>
              <Check className="w-3 h-3" />
              Stage All
            </Button>
            <Button size="sm" variant="outline" disabled={!status?.is_repo} onClick={() => runAction("pull")}>
              <ArrowDown className="w-3 h-3" />
              Pull
            </Button>
            <Button size="sm" variant="outline" disabled={!status?.is_repo} onClick={() => runAction("push")}>
              <ArrowUp className="w-3 h-3" />
              Push
            </Button>
            <Button size="sm" variant="outline" disabled={!status?.is_repo} onClick={() => runAction("stash")}>
              <Archive className="w-3 h-3" />
              Stash
            </Button>
            <Button size="sm" variant="outline" disabled={!status?.is_repo} onClick={() => runAction("gh_pr_create")}>
              <GitPullRequest className="w-3 h-3" />
              Create PR (gh)
            </Button>
            <Button size="sm" variant="outline" disabled={!status?.is_repo} onClick={() => runAction("gh_repo_view")}>
              <ExternalLink className="w-3 h-3" />
              Open on GitHub
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!commitMsg.trim()) return;
              runAction("commit", commitMsg.trim(), "Committed changes");
              setCommitMsg("");
            }}
            className="flex gap-1.5"
          >
            <Input
              value={commitMsg}
              onChange={(e) => setCommitMsg(e.target.value)}
              placeholder="Commit message (e.g. feat: add Cashfree links)"
            />
            <Button size="sm" type="submit" disabled={!status?.is_repo || !commitMsg.trim()}>
              Commit
            </Button>
          </form>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newBranch.trim()) return;
              runAction("create_branch", newBranch.trim(), `Switched to ${newBranch.trim()}`);
              setNewBranch("");
            }}
            className="flex gap-1.5"
          >
            <Input
              value={newBranch}
              onChange={(e) => setNewBranch(e.target.value)}
              placeholder="New branch (e.g. feat/new-ui)"
            />
            <Button size="sm" variant="secondary" type="submit" disabled={!status?.is_repo || !newBranch.trim()}>
              <Plus className="w-3 h-3" />
              Branch
            </Button>
          </form>
        </div>

        {actionOutput && (
          <pre className="p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] font-mono text-[10px] max-h-32 overflow-auto">
            {actionOutput}
          </pre>
        )}
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Visual History Tree + PRs */}
        <div className="lg:col-span-7 space-y-4">
          <Card className="p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm flex items-center gap-1.5">
                <GitCommit className="w-4 h-4 text-[var(--primary)]" />
                Commit & Branch History Tree
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">
                git log --all --graph --decorate --oneline
              </span>
            </div>
            {graph?.branches && graph.branches.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {graph.branches.map((b) => (
                  <Badge key={b} variant={b.startsWith("*") ? "success" : "muted"}>
                    {b}
                  </Badge>
                ))}
              </div>
            )}
            <pre className="p-3 rounded-lg bg-[var(--bg)] border border-[var(--border)] font-mono text-[11px] max-h-80 overflow-auto leading-relaxed">
              {graph?.graph_lines?.length
                ? graph.graph_lines.join("\n")
                : "No commit history yet for this project."}
            </pre>
          </Card>

          <Card className="p-4 space-y-3 text-xs">
            <div className="font-semibold text-sm flex items-center gap-1.5">
              <GitPullRequest className="w-4 h-4 text-[var(--primary)]" />
              Open Pull Requests ({graph?.pull_requests.length ?? 0})
            </div>
            {!graph?.pull_requests?.length ? (
              <p className="text-[var(--text-muted)] py-3">
                No open PRs found (or `gh` CLI is not authenticated for this repo).
              </p>
            ) : (
              <div className="space-y-2">
                {graph.pull_requests.map((pr) => (
                  <a
                    key={pr.number}
                    href={pr.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] hover:border-[var(--primary)]"
                  >
                    <div>
                      <div className="font-medium">
                        #{pr.number} · {pr.title}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {pr.headRefName} · {pr.state}
                      </div>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                  </a>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* GitHub Helpbook Suggester */}
        <Card className="lg:col-span-5 p-4 space-y-3 text-xs">
          <div className="font-semibold text-sm flex items-center gap-1.5">
            <HelpCircle className="w-4 h-4 text-[var(--primary)]" />
            GitHub Helpbook Suggester
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              className="pl-8"
              value={helpQuery}
              onChange={(e) => setHelpQuery(e.target.value)}
              placeholder="Search what you need (undo, PR, stash, reflog)..."
            />
          </div>
          <div className="flex flex-wrap gap-1">
            {["ALL", "Basics", "Branches & PRs", "Undo & Fix", "Stash & Sync", "GitHub CLI"].map((c) => (
              <button
                key={c}
                onClick={() => setHelpCategory(c)}
                className={`px-2 py-1 rounded border text-[10px] cursor-pointer ${
                  helpCategory === c
                    ? "bg-[var(--primary)] text-white border-transparent"
                    : "bg-[var(--bg)] border-[var(--border)] text-[var(--text-muted)]"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
            {helpEntries.map((item) => (
              <div key={item.id} className="p-2.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{item.situation}</span>
                  <Badge
                    variant={
                      item.safety === "Safe" ? "success" : item.safety === "Caution" ? "warning" : "danger"
                    }
                  >
                    {item.safety}
                  </Badge>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">{item.explanation}</p>
                <div className="flex items-center justify-between gap-2 p-2 rounded bg-[var(--surface-solid)] border border-[var(--border)] font-mono text-[10px]">
                  <div className="space-y-0.5 overflow-x-auto">
                    {item.commands.map((c, idx) => (
                      <div key={idx}>{c}</div>
                    ))}
                  </div>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(item.commands.join(" && "));
                      addToast({ type: "success", title: "Copied Git command" });
                    }}
                    className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};
