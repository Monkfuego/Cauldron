import React, { useEffect, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Briefcase,
  CalendarClock,
  ChevronRight,
  Clock,
  Code2,
  Compass,
  DollarSign,
  Euro,
  ExternalLink,
  FolderKanban,
  IndianRupee,
  Newspaper,
  Plus,
  PoundSterling,
  RefreshCw,
  Terminal as TerminalIcon,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { api } from "@/services/api";
import { useAppStore } from "@/stores/useAppStore";
import type { DashboardStats } from "@/types";
import { Badge, Button, Card } from "@/components/ui/Primitives";
import { ServiceLogo } from "@/components/ui/ServiceLogos";
import { formatCurrency, formatDate } from "@/utils/format";

const INTEGRATED_SERVICES = [
  { key: "github", label: "GitHub", route: "github_hub" as const },
  { key: "docker", label: "Docker", route: "infra_hub" as const },
  { key: "kubernetes", label: "Kubernetes", route: "infra_hub" as const },
  { key: "aws", label: "AWS", route: "infra_hub" as const },
  { key: "gcp", label: "Google Cloud", route: "infra_hub" as const },
  { key: "terraform", label: "Terraform", route: "cicd_iac" as const },
  { key: "claude", label: "Claude", route: "llm_agents" as const },
  { key: "openai", label: "OpenAI", route: "llm_agents" as const },
  { key: "gemini", label: "Gemini", route: "llm_agents" as const },
  { key: "huggingface", label: "Hugging Face", route: "llm_agents" as const },
  { key: "postgres", label: "PostgreSQL", route: "database_hub" as const },
  { key: "cashfree", label: "Cashfree", route: "finance" as const },
  { key: "vercel", label: "Vercel", route: "hosting_portfolio" as const },
];

export const DashboardPage: React.FC = () => {
  const { navigate, refreshCounter, addToast, setCommandPaletteOpen } = useAppStore();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [newsItems, setNewsItems] = useState<
    Awaited<ReturnType<typeof api.getLiveTechNews>>["items"]
  >([]);
  const [newsLoading, setNewsLoading] = useState(false);
  const [newsCategory, setNewsCategory] = useState<"All" | "AI & Tech" | "Investments" | "Engineering">("All");
  const [quotes, setQuotes] = useState<
    Awaited<ReturnType<typeof api.getLiveMarketQuotes>>["quotes"]
  >([]);
  const [quotesLoading, setQuotesLoading] = useState(false);

  const loadTechNews = (force = false) => {
    setNewsLoading(true);
    api
      .getLiveTechNews(force)
      .then((res) => setNewsItems(res.items))
      .catch(() => {})
      .finally(() => setNewsLoading(false));
  };

  const loadMarketQuotes = (force = false) => {
    setQuotesLoading(true);
    api
      .getLiveMarketQuotes(force)
      .then((res) => setQuotes(res.quotes))
      .catch(() => {})
      .finally(() => setQuotesLoading(false));
  };

  useEffect(() => {
    setLoading(true);
    api
      .getDashboardStats()
      .then(setStats)
      .catch((err) => {
        addToast({ type: "error", title: "Failed to load dashboard", description: String(err) });
      })
      .finally(() => setLoading(false));
  }, [refreshCounter, addToast]);

  useEffect(() => {
    loadTechNews(false);
    loadMarketQuotes(false);
  }, []);

  if (loading) {
    return (
      <div className="p-6 space-y-4">
        <div className="h-7 w-48 bg-[var(--surface-elevated)] rounded animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 bg-[var(--surface)] border border-[var(--border)] rounded-[6px] animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const kpis = stats
    ? [
        {
          label: "ACTIVE PROJECTS",
          value: String(stats.active_projects),
          sub: `${stats.total_projects} total`,
          icon: <Briefcase className="w-3.5 h-3.5 text-[#A78BFA]" />,
        },
        {
          label: "DUE TODAY",
          value: String(stats.tasks_due_today),
          sub: "Scheduled tasks",
          icon: <CalendarClock className="w-3.5 h-3.5 text-amber-400" />,
        },
        {
          label: "OVERDUE",
          value: String(stats.overdue_tasks),
          sub: stats.overdue_tasks > 0 ? "Needs attention" : "All on track",
          icon: (
            <AlertCircle
              className={`w-3.5 h-3.5 ${stats.overdue_tasks > 0 ? "text-red-400" : "text-emerald-400"}`}
            />
          ),
        },
        {
          label: "AWAITING CLIENT",
          value: String(stats.awaiting_client_projects),
          sub: "Proposal / Review",
          icon: <Clock className="w-3.5 h-3.5 text-[#2DD4BF]" />,
        },
        {
          label: "PENDING PAYMENTS",
          value: formatCurrency(stats.pending_payments_total, stats.default_currency),
          sub: "Contracted - collected",
          icon:
            stats.default_currency === "USD" ? (
              <DollarSign className="w-3.5 h-3.5 text-amber-400" />
            ) : stats.default_currency === "EUR" ? (
              <Euro className="w-3.5 h-3.5 text-amber-400" />
            ) : stats.default_currency === "GBP" ? (
              <PoundSterling className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <IndianRupee className="w-3.5 h-3.5 text-amber-400" />
            ),
        },
        {
          label: "COLLECTED (MO)",
          value: formatCurrency(stats.monthly_collected_revenue, stats.default_currency),
          sub: "Recorded payments",
          icon: <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />,
        },
        {
          label: "EXPENSES (MO)",
          value: formatCurrency(stats.monthly_expenses, stats.default_currency),
          sub: "This month",
          icon: <TrendingDown className="w-3.5 h-3.5 text-rose-400" />,
        },
        {
          label: "NET CASHFLOW",
          value: formatCurrency(
            stats.monthly_collected_revenue - stats.monthly_expenses,
            stats.default_currency
          ),
          sub: "Collected - expenses",
          icon: <Activity className="w-3.5 h-3.5 text-[#A78BFA]" />,
        },
      ]
    : [];

  return (
    <div className="min-h-full">
      {/* Command Header */}
      <section className="border-b border-[var(--border)] editorial-grid">
        <div className="max-w-7xl mx-auto px-6 py-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[4px] bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 text-[11px] font-mono uppercase tracking-wider text-[#C4B5FD]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2DD4BF]" />
              Cauldron Workspace · Local SQLite
            </div>

            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text)] leading-tight">
                Engineering &amp; Client Operations
              </h1>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-xl leading-relaxed">
                {stats
                  ? `${stats.active_projects} active project${stats.active_projects === 1 ? "" : "s"}, ${stats.tasks_due_today} task${stats.tasks_due_today === 1 ? "" : "s"} due today, and ${formatCurrency(stats.pending_payments_total, stats.default_currency)} in pending receivables.`
                  : "Manage projects, code scaffolding, GitHub PRs, containers, and client billing from one local-first workspace."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button variant="primary" size="md" onClick={() => navigate("code_studio")}>
                <Code2 className="w-3.5 h-3.5" />
                Open Code Studio
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
              <Button variant="secondary" size="md" onClick={() => navigate("projects")}>
                <Plus className="w-3.5 h-3.5" />
                New Project
              </Button>
              <Button variant="outline" size="md" onClick={() => navigate("terminal")}>
                <TerminalIcon className="w-3.5 h-3.5" />
                Terminal
              </Button>
              <button
                onClick={() => setCommandPaletteOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 h-8.5 rounded-[4px] border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-elevated)] text-[11px] font-mono text-[var(--text-muted)] cursor-pointer transition-colors"
                title="Open Command Palette"
              >
                <span>Ctrl+K</span>
              </button>
            </div>

            {/* Clickable Official Service Strip */}
            <div className="pt-2 space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-widest text-[var(--text-muted)]">
                Connected Services &amp; Tooling
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {INTEGRATED_SERVICES.map((s) => (
                  <button
                    key={s.key}
                    onClick={() => navigate(s.route)}
                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[4px] bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)]/60 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer transition-colors"
                  >
                    <ServiceLogo name={s.key} className="w-3.5 h-3.5" />
                    <span>{s.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Quick-Launch & Live Operations Card */}
          <div className="lg:col-span-5">
            <Card className="p-4 space-y-3 bg-[var(--surface)]">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
                <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--text)]">
                  Quick Launch
                </span>
                <span className="font-mono text-[10px] text-[var(--text-muted)]">
                  {stats ? `${stats.total_projects} projects · ${stats.overdue_tasks} overdue` : "Ready"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <button
                  onClick={() => navigate("architect")}
                  className="p-3 rounded-[4px] bg-[var(--surface-elevated)]/60 border border-[var(--border)] hover:border-[#8B5CF6] text-left cursor-pointer transition-colors"
                >
                  <div className="font-semibold text-[var(--text)] flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 text-[#A78BFA]" />
                    Project Architect
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    Scaffold specs &amp; folders
                  </div>
                </button>

                <button
                  onClick={() => navigate("github_hub")}
                  className="p-3 rounded-[4px] bg-[var(--surface-elevated)]/60 border border-[var(--border)] hover:border-[#8B5CF6] text-left cursor-pointer transition-colors"
                >
                  <div className="font-semibold text-[var(--text)] flex items-center gap-1.5">
                    <ServiceLogo name="github" className="w-3.5 h-3.5" />
                    GitHub &amp; PRs
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    History tree &amp; Helpbook
                  </div>
                </button>

                <button
                  onClick={() => navigate("finance")}
                  className="p-3 rounded-[4px] bg-[var(--surface-elevated)]/60 border border-[var(--border)] hover:border-[#2DD4BF] text-left cursor-pointer transition-colors"
                >
                  <div className="font-semibold text-[var(--text)] flex items-center gap-1.5">
                    <ServiceLogo name="cashfree" className="w-3.5 h-3.5" />
                    Cashfree Billing
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    Links, Email &amp; Receipts
                  </div>
                </button>

                <button
                  onClick={() => navigate("infra_hub")}
                  className="p-3 rounded-[4px] bg-[var(--surface-elevated)]/60 border border-[var(--border)] hover:border-[#2DD4BF] text-left cursor-pointer transition-colors"
                >
                  <div className="font-semibold text-[var(--text)] flex items-center gap-1.5">
                    <ServiceLogo name="docker" className="w-3.5 h-3.5" />
                    Infra &amp; Queues
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    Docker, K8s &amp; Cloud CLI
                  </div>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1 border-t border-[var(--border)] text-[11px]">
                <button
                  onClick={() => navigate("architecture_board")}
                  className="px-2.5 py-1.5 rounded-[4px] bg-[var(--surface-elevated)]/40 border border-[var(--border)] hover:border-[var(--primary)]/50 text-left cursor-pointer transition-colors"
                >
                  <div className="font-mono text-[10px] text-[var(--text-muted)]">BLUEPRINTS</div>
                  <div className="font-medium text-[var(--text)]">30+ Systems</div>
                </button>
                <button
                  onClick={() => navigate("clients")}
                  className="px-2.5 py-1.5 rounded-[4px] bg-[var(--surface-elevated)]/40 border border-[var(--border)] hover:border-[var(--primary)]/50 text-left cursor-pointer transition-colors"
                >
                  <div className="font-mono text-[10px] text-[var(--text-muted)]">AWAITING</div>
                  <div className="font-medium text-[var(--text)]">
                    {stats ? `${stats.awaiting_client_projects} clients` : "0 clients"}
                  </div>
                </button>
                <button
                  onClick={() => navigate("settings")}
                  className="px-2.5 py-1.5 rounded-[4px] bg-[var(--surface-elevated)]/40 border border-[var(--border)] hover:border-[var(--primary)]/50 text-left cursor-pointer transition-colors"
                >
                  <div className="font-mono text-[10px] text-[var(--text-muted)]">STORAGE</div>
                  <div className="font-medium text-[var(--text)]">SQLite Local</div>
                </button>
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* KPI & Operations Table */}
      <div className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {stats && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {kpis.map((k) => (
                <Card key={k.label} className="p-3.5">
                  <div className="flex items-center justify-between text-[10px] font-mono text-[var(--text-muted)] mb-1.5">
                    <span>{k.label}</span>
                    {k.icon}
                  </div>
                  <div className="text-lg font-semibold text-[var(--text)] tabular-nums">{k.value}</div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{k.sub}</div>
                </Card>
              ))}
            </div>

            {/* Live Market Watchlist + Tech & Investment Pulse (Above Deadlines) */}
            <div className="space-y-4">
              <Card className="p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-3.5 h-3.5 text-[#2DD4BF]" />
                    <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Live Tech &amp; Market Stocks
                    </h2>
                  </div>
                  <button
                    onClick={() => {
                      loadMarketQuotes(true);
                      loadTechNews(true);
                    }}
                    disabled={quotesLoading || newsLoading}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border border-[var(--border)] text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer disabled:opacity-50"
                    title="Live refresh stocks & news"
                  >
                    <RefreshCw className={`w-3 h-3 ${quotesLoading || newsLoading ? "animate-spin" : ""}`} />
                    Live Refresh
                  </button>
                </div>

                {quotesLoading && quotes.length === 0 ? (
                  <div className="py-3 text-xs text-[var(--text-muted)]">Fetching live market quotes...</div>
                ) : quotes.length === 0 ? (
                  <div className="py-3 text-xs text-[var(--text-muted)]">
                    Market quotes unavailable offline. Click Live Refresh to retry.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                    {quotes.map((q) => {
                      const up = q.change_percent >= 0;
                      return (
                        <div
                          key={q.symbol}
                          className="p-2 rounded-[4px] border border-[var(--border)] bg-[var(--surface-elevated)]/30 space-y-0.5"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-mono font-semibold text-[var(--text)] truncate">
                              {q.symbol}
                            </span>
                            <span
                              className={`text-[10px] font-mono font-medium tabular-nums ${
                                up ? "text-emerald-400" : "text-rose-400"
                              }`}
                            >
                              {up ? "+" : ""}
                              {q.change_percent.toFixed(2)}%
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-[var(--text)] tabular-nums">
                            {q.currency === "INR" ? "₹" : "$"}
                            {q.price.toLocaleString()}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)] truncate">{q.name}</div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>

              <Card className="p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
                  <div className="flex items-center gap-2">
                    <Newspaper className="w-3.5 h-3.5 text-[#A78BFA]" />
                    <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Live Tech &amp; Investment Pulse
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(["All", "AI & Tech", "Investments", "Engineering"] as const).map((cat) => (
                      <button
                        key={cat}
                        onClick={() => setNewsCategory(cat)}
                        className={`px-2 py-0.5 rounded-[4px] text-[11px] font-medium border cursor-pointer transition-colors ${
                          newsCategory === cat
                            ? "bg-[#8B5CF6]/15 text-[#C4B5FD] border-[#8B5CF6]/40"
                            : "bg-transparent text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text)]"
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                    <button
                      onClick={() => loadTechNews(true)}
                      disabled={newsLoading}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] border border-[var(--border)] text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer disabled:opacity-50"
                      title="Refresh live open tech feeds"
                    >
                      <RefreshCw className={`w-3 h-3 ${newsLoading ? "animate-spin" : ""}`} />
                      Refresh
                    </button>
                  </div>
                </div>

                {newsLoading && newsItems.length === 0 ? (
                  <div className="py-5 text-center text-xs text-[var(--text-muted)]">
                    Fetching live stories from Hacker News, Dev.to &amp; Lobste.rs...
                  </div>
                ) : newsItems.length === 0 ? (
                  <div className="py-5 text-center text-xs text-[var(--text-muted)]">
                    Unable to load live feeds right now. Click Refresh to retry.
                  </div>
                ) : (
                  (() => {
                    const filtered = newsItems
                      .filter((item) => newsCategory === "All" || item.category === newsCategory)
                      .slice(0, 10);
                    if (filtered.length === 0) {
                      return (
                        <div className="py-5 text-center text-xs text-[var(--text-muted)]">
                          No stories in <span className="text-[var(--text)] font-medium">{newsCategory}</span> right now. Switch to All or click Refresh.
                        </div>
                      );
                    }
                    return (
                  <div className="divide-y divide-[var(--border)] max-h-80 overflow-y-auto pr-1">
                    {filtered.map((item, idx) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            openUrl(item.url).catch(() => window.open(item.url, "_blank", "noopener,noreferrer"));
                          }}
                          className="w-full py-2 px-2 hover:bg-[var(--surface-elevated)]/50 rounded-[4px] text-left cursor-pointer transition-colors flex items-center justify-between gap-3 group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-mono text-[10px] text-[var(--text-muted)] w-5 shrink-0 tabular-nums">
                              {String(idx + 1).padStart(2, "0")}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-[var(--text)] group-hover:text-[#C4B5FD] truncate">
                                {item.title}
                              </div>
                              <div className="text-[10px] font-mono text-[var(--text-muted)] flex items-center gap-2 mt-0.5">
                                <span>{item.source}</span>
                                <span>·</span>
                                <span>{item.score} pts</span>
                                <span>·</span>
                                <span>{item.comments} comments</span>
                                {item.published_at && (
                                  <>
                                    <span>·</span>
                                    <span>{formatDate(item.published_at)}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <Badge
                              variant={
                                item.category === "Investments"
                                  ? "success"
                                  : item.category === "AI & Tech"
                                    ? "info"
                                    : "muted"
                              }
                            >
                              {item.category}
                            </Badge>
                            <ExternalLink className="w-3 h-3 text-[var(--text-muted)] group-hover:text-[var(--text)]" />
                          </div>
                        </button>
                      ))}
                  </div>
                    );
                  })()
                )}
              </Card>
            </div>

            {stats.total_projects === 0 ? (
              <Card className="p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-[6px] bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 flex items-center justify-center shrink-0">
                    <FolderKanban className="w-5 h-5 text-[#A78BFA]" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[var(--text)]">No projects in workspace yet</div>
                    <div className="text-xs text-[var(--text-muted)]">
                      Create a project or generate a full folder structure with Project Architect to track deadlines and billing.
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button variant="primary" size="sm" onClick={() => navigate("architect")}>
                    Launch Architect
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => navigate("projects")}>
                    Create Project
                  </Button>
                </div>
              </Card>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Upcoming Deadlines Table */}
                <Card className="lg:col-span-7 p-4 space-y-3">
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
                    <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Active Deadlines &amp; Deliverables
                    </h2>
                    <button
                      onClick={() => navigate("projects")}
                      className="text-xs text-[#A78BFA] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      View all <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>

                  {stats.upcoming_deadlines.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                      No active deadlines scheduled.
                    </p>
                  ) : (
                    <div className="divide-y divide-[var(--border)]">
                      {stats.upcoming_deadlines.map((p) => (
                        <div
                          key={p.id}
                          onClick={() => navigate("project_detail", { projectId: p.id })}
                          className="flex items-center justify-between py-2.5 px-2 hover:bg-[var(--surface-elevated)]/60 rounded-[4px] cursor-pointer transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-[var(--text)] truncate">{p.name}</div>
                            <div className="text-[11px] text-[var(--text-muted)] truncate">
                              {p.client_name ?? "Internal"} · Due {formatDate(p.deadline)}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <Badge variant={p.priority === "Urgent" ? "danger" : "info"}>{p.priority}</Badge>
                            <Badge variant="muted">{p.status}</Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                {/* Recent Activity */}
                <Card className="lg:col-span-5 p-4 space-y-3">
                  <h2 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border)] pb-2">
                    Recent Activity
                  </h2>
                  {stats.recent_activity.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)] py-6 text-center">No activity logged yet.</p>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                      {stats.recent_activity.map((act) => (
                        <div
                          key={act.id}
                          className="flex items-start gap-2.5 text-xs py-1.5 border-b border-[var(--border-subtle)] last:border-0"
                        >
                          <div className="w-1.5 h-1.5 rounded-full bg-[#8B5CF6] mt-1.5 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="text-[var(--text)] leading-snug">{act.summary}</div>
                            <div className="text-[10px] font-mono text-[var(--text-muted)] mt-0.5">
                              {act.entity_type} · {formatDate(act.created_at)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
