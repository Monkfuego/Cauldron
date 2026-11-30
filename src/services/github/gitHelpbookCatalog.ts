export interface GitHelpbookEntry {
  id: string;
  situation: string;
  category: "Basics" | "Branches & PRs" | "Undo & Fix" | "Stash & Sync" | "GitHub CLI";
  commands: string[];
  explanation: string;
  safety: "Safe" | "Caution" | "Destructive";
}

export const GIT_HELPBOOK_ENTRIES: GitHelpbookEntry[] = [
  {
    id: "init-push-new",
    situation: "Push a brand-new local project folder to GitHub",
    category: "Basics",
    commands: [
      "git init",
      "git add -A",
      'git commit -m "chore: initial commit"',
      "gh repo create --source=. --private --push",
    ],
    explanation: "Initializes Git, stages all files, creates your first commit, and creates + pushes a private GitHub repo via gh CLI.",
    safety: "Safe",
  },
  {
    id: "save-commit-push",
    situation: "Stage all changes, commit, and push to current branch",
    category: "Basics",
    commands: ["git add -A", 'git commit -m "feat: update module"', "git push"],
    explanation: "Stages modified/new files, records a commit snapshot, and pushes to the tracked remote branch.",
    safety: "Safe",
  },
  {
    id: "new-feature-branch",
    situation: "Create a new feature branch and push it to GitHub",
    category: "Branches & PRs",
    commands: ["git checkout -b feat/my-feature", "git push -u origin feat/my-feature"],
    explanation: "Creates a clean branch off your current HEAD and sets upstream tracking on origin.",
    safety: "Safe",
  },
  {
    id: "create-pr-cli",
    situation: "Open a Pull Request on GitHub straight from terminal",
    category: "GitHub CLI",
    commands: ["gh pr create --fill", "gh pr view --web"],
    explanation: "Automatically fills PR title/body from your commit messages and opens it in your browser.",
    safety: "Safe",
  },
  {
    id: "undo-last-commit-keep",
    situation: "Undo last commit but keep all my code changes",
    category: "Undo & Fix",
    commands: ["git reset --soft HEAD~1"],
    explanation: "Moves the branch pointer back 1 commit while keeping every edited file staged in your working tree.",
    safety: "Safe",
  },
  {
    id: "revert-public-commit",
    situation: "Safely undo a commit that was already pushed to GitHub",
    category: "Undo & Fix",
    commands: ["git revert <commit_hash>", "git push"],
    explanation: "Creates a new inverse commit without rewriting shared history—safe for team branches.",
    safety: "Safe",
  },
  {
    id: "stash-switch-branch",
    situation: "Save unfinished changes temporarily to switch branches",
    category: "Stash & Sync",
    commands: ['git stash push -m "wip"', "git checkout main", "git stash pop"],
    explanation: "Shelves uncommitted work cleanly, lets you switch branches, and restores your changes later.",
    safety: "Safe",
  },
  {
    id: "sync-pull-rebase",
    situation: "Update my branch with latest remote commits cleanly",
    category: "Stash & Sync",
    commands: ["git pull --rebase origin main"],
    explanation: "Replays your local commits on top of the latest remote main without noisy merge commits.",
    safety: "Caution",
  },
  {
    id: "recover-reflog",
    situation: "Recover a lost commit or accidentally deleted branch",
    category: "Undo & Fix",
    commands: ["git reflog -n 15", "git checkout -b recovered <commit_hash>"],
    explanation: "Git reflog remembers every local HEAD movement for ~90 days so you can rescue lost work.",
    safety: "Safe",
  },
  {
    id: "discard-local-changes",
    situation: "Discard all uncommitted local edits (reset clean)",
    category: "Undo & Fix",
    commands: ["git restore .", "git clean -fd"],
    explanation: "Permanently deletes uncommitted edits and untracked files. Cannot be undone.",
    safety: "Destructive",
  },
  {
    id: "gh-auth-check",
    situation: "Log in to GitHub CLI or check active account",
    category: "GitHub CLI",
    commands: ["gh auth status", "gh auth login"],
    explanation: "Verifies which GitHub account is authenticated or starts interactive OAuth login.",
    safety: "Safe",
  },
  {
    id: "gh-actions-watch",
    situation: "Check & watch GitHub Actions CI/CD workflow runs",
    category: "GitHub CLI",
    commands: ["gh run list --limit 10", "gh run watch"],
    explanation: "Lists recent GitHub Actions runs and streams live progress in your terminal.",
    safety: "Safe",
  },
];

export function filterGitHelpbook(query: string, category = "ALL"): GitHelpbookEntry[] {
  const q = query.trim().toLowerCase();
  return GIT_HELPBOOK_ENTRIES.filter((item) => {
    if (category !== "ALL" && item.category !== category) return false;
    if (!q) return true;
    return (
      item.situation.toLowerCase().includes(q) ||
      item.explanation.toLowerCase().includes(q) ||
      item.commands.some((c) => c.toLowerCase().includes(q))
    );
  });
}
