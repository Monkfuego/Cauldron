import React, { useEffect, useState } from "react";
import { Copy, GitBranch, GitCommit, HelpCircle, Play, RefreshCw, Search } from "lucide-react";
import { api } from "@/services/api";
import { filterGitHelpbook } from "@/services/github/gitHelpbookCatalog";
import { useAppStore } from "@/stores/useAppStore";
import { Badge, Button, Input, Modal } from "@/components/ui/Primitives";

interface GitHelpbookModalProps {
  open: boolean;
  onClose: () => void;
  folderPath?: string;
}

export const GitHelpbookModal: React.FC<GitHelpbookModalProps> = ({
  open,
  onClose,
  folderPath,
}) => {
  const { addToast } = useAppStore();
  const [tab, setTab] = useState<"helpbook" | "tree">("helpbook");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("ALL");
  const [graphLines, setGraphLines] = useState<string[]>([]);
  const [branches, setBranches] = useState<string[]>([]);
  const [loadingTree, setLoadingTree] = useState(false);

  const loadGraph = async () => {
    if (!folderPath) {
      setGraphLines([]);
      setBranches([]);
      return;
    }
    setLoadingTree(true);
    try {
      const res = await api.getProjectGitGraph(folderPath);
      setGraphLines(res.graph_lines);
      setBranches(res.branches);
    } catch {
      setGraphLines([]);
    } finally {
      setLoadingTree(false);
    }
  };

  useEffect(() => {
    if (open) loadGraph();
  }, [open, folderPath]);

  const entries = filterGitHelpbook(query, category);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="GitHub History Tree & Command Helpbook"
      subtitle="Find the exact Git / gh command for any situation or inspect your commit graph"
      maxWidth="max-w-3xl"
    >
      <div className="space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setTab("helpbook")}
              className={`px-3 py-1 rounded-md font-medium cursor-pointer inline-flex items-center gap-1.5 ${
                tab === "helpbook"
                  ? "bg-[var(--accent)] text-[var(--primary)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              Command Helpbook
            </button>
            <button
              onClick={() => setTab("tree")}
              className={`px-3 py-1 rounded-md font-medium cursor-pointer inline-flex items-center gap-1.5 ${
                tab === "tree"
                  ? "bg-[var(--accent)] text-[var(--primary)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              Commit History Tree ({graphLines.length})
            </button>
          </div>
          {tab === "tree" && (
            <Button size="sm" variant="outline" onClick={loadGraph} disabled={loadingTree}>
              <RefreshCw className={`w-3 h-3 ${loadingTree ? "animate-spin" : ""}`} />
              Refresh Tree
            </Button>
          )}
        </div>

        {tab === "helpbook" ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <div className="relative flex-1 min-w-52">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  className="pl-8"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="What do you want to do? (e.g. undo commit, PR, stash, reflog)..."
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {["ALL", "Basics", "Branches & PRs", "Undo & Fix", "Stash & Sync", "GitHub CLI"].map((c) => (
                  <button
                    key={c}
                    onClick={() => setCategory(c)}
                    className={`px-2 py-1 rounded border text-[11px] cursor-pointer ${
                      category === c
                        ? "bg-[var(--primary)] text-white border-transparent"
                        : "bg-[var(--bg)] border-[var(--border)] text-[var(--text-muted)]"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {entries.map((e) => (
                <div key={e.id} className="p-3 rounded-lg bg-[var(--bg)] border border-[var(--border)] space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text)]">{e.situation}</span>
                    <Badge
                      variant={
                        e.safety === "Safe" ? "success" : e.safety === "Caution" ? "warning" : "danger"
                      }
                    >
                      {e.safety}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">{e.explanation}</p>
                  <div className="flex items-center justify-between gap-2 p-2 rounded bg-[var(--surface-solid)] border border-[var(--border)] font-mono text-[11px]">
                    <div className="space-y-0.5 overflow-x-auto">
                      {e.commands.map((cmd, idx) => (
                        <div key={idx}>{cmd}</div>
                      ))}
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        navigator.clipboard.writeText(e.commands.join(" && "));
                        addToast({ type: "success", title: "Copied command(s)" });
                      }}
                    >
                      <Copy className="w-3 h-3" />
                      Copy
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {!folderPath ? (
              <p className="text-[var(--text-muted)] py-6 text-center">
                Select a project with a local folder to view its Git history tree.
              </p>
            ) : graphLines.length === 0 ? (
              <div className="text-center py-6 space-y-2">
                <p className="text-[var(--text-muted)]">Not a Git repository yet or no commits found.</p>
                <Button
                  size="sm"
                  onClick={async () => {
                    await api.runGitAction(folderPath, "init");
                    await loadGraph();
                    addToast({ type: "success", title: "Initialized Git repository" });
                  }}
                >
                  <Play className="w-3 h-3" />
                  git init
                </Button>
              </div>
            ) : (
              <>
                {branches.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {branches.map((b) => (
                      <Badge key={b} variant={b.startsWith("*") ? "success" : "muted"}>
                        <GitCommit className="w-3 h-3 mr-1 inline" />
                        {b}
                      </Badge>
                    ))}
                  </div>
                )}
                <pre className="p-3 rounded-lg bg-[var(--bg)] border border-[var(--border)] font-mono text-[11px] max-h-72 overflow-auto leading-relaxed">
                  {graphLines.join("\n")}
                </pre>
              </>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};
