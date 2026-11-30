import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Briefcase,
  CalendarClock,
  Clock,
  IndianRupee,
  Plus,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { api } from "@/services/api";
import { useAppStore } from "@/stores/useAppStore";
import type { DashboardStats } from "@/types";
import { Badge, Button, Card, EmptyState } from "@/components/ui/Primitives";
import { formatCurrency, formatDate } from "@/utils/format";

export const DashboardPage: React.FC = () => {
  const { navigate, refreshCounter, addToast } = useAppStore();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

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

  if (loading) {
    return (
      <div className="p-6 space-y-4">
        <div className="h-7 w-48 bg-[var(--surface-elevated)] rounded animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 bg-[var(--surface)] border border-[var(--border)] rounded-lg animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!stats || stats.total_projects === 0) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)]">Welcome to Cauldron</h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Your personal AI-powered freelance operating system. Everything shown here is driven by real database records.
          </p>
        </div>

        <EmptyState
          icon={<Sparkles className="w-5 h-5 text-[var(--primary)]" />}
          title="No client projects yet"
          description="Paste a client's natural-language request into the AI Project Architect to extract requirements, generate a blueprint, build an intake form, and scaffold your project workspace."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <Button onClick={() => navigate("architect")}>
                <Sparkles className="w-3.5 h-3.5" />
                Launch AI Project Architect
              </Button>
              <Button variant="secondary" onClick={() => navigate("projects")}>
                <Plus className="w-3.5 h-3.5" />
                Create Manual Project
              </Button>
              <Button variant="outline" onClick={() => navigate("settings")}>
                Configure Workspace & AI
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  const kpis = [
    {
      label: "Active Projects",
      value: String(stats.active_projects),
      sub: `${stats.total_projects} total`,
      icon: <Briefcase className="w-4 h-4 text-blue-500" />,
    },
    {
      label: "Tasks Due Today",
      value: String(stats.tasks_due_today),
      sub: "Scheduled for today",
      icon: <CalendarClock className="w-4 h-4 text-amber-500" />,
    },
    {
      label: "Overdue Tasks",
      value: String(stats.overdue_tasks),
      sub: stats.overdue_tasks > 0 ? "Needs attention" : "All on track",
      icon: <AlertCircle className={`w-4 h-4 ${stats.overdue_tasks > 0 ? "text-red-500" : "text-emerald-500"}`} />,
    },
    {
      label: "Awaiting Client",
      value: String(stats.awaiting_client_projects),
      sub: "Proposal / Review / On Hold",
      icon: <Clock className="w-4 h-4 text-purple-500" />,
    },
    {
      label: "Pending Payments",
      value: formatCurrency(stats.pending_payments_total, stats.default_currency),
      sub: "Contracted minus collected",
      icon: <IndianRupee className="w-4 h-4 text-amber-500" />,
    },
    {
      label: "Monthly Collected",
      value: formatCurrency(stats.monthly_collected_revenue, stats.default_currency),
      sub: "Actual recorded payments",
      icon: <TrendingUp className="w-4 h-4 text-emerald-500" />,
    },
    {
      label: "Monthly Expenses",
      value: formatCurrency(stats.monthly_expenses, stats.default_currency),
      sub: "Recorded this month",
      icon: <TrendingDown className="w-4 h-4 text-rose-500" />,
    },
    {
      label: "Monthly Net",
      value: formatCurrency(
        stats.monthly_collected_revenue - stats.monthly_expenses,
        stats.default_currency
      ),
      sub: "Collected minus expenses",
      icon: <Activity className="w-4 h-4 text-blue-500" />,
    },
  ];

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)]">Control Center</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Live operational overview across projects, tasks, and cashflow
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => navigate("projects")}>
            All Projects
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
          <Button onClick={() => navigate("architect")}>
            <Sparkles className="w-3.5 h-3.5" />
            New AI Project
          </Button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {kpis.map((k) => (
          <Card key={k.label} className="p-3.5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-medium text-[var(--text-muted)]">{k.label}</span>
              {k.icon}
            </div>
            <div className="text-lg font-semibold text-[var(--text)] tabular-nums">{k.value}</div>
            <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{k.sub}</div>
          </Card>
        ))}
      </div>

      {/* Status Breakdown + Deadlines + Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Upcoming Deadlines */}
        <Card className="p-4 lg:col-span-1">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Upcoming Deadlines
            </h2>
          </div>
          {stats.upcoming_deadlines.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-6 text-center">
              No upcoming project deadlines set.
            </p>
          ) : (
            <div className="space-y-2">
              {stats.upcoming_deadlines.map((p) => (
                <button
                  key={p.id}
                  onClick={() => navigate("project_detail", { projectId: p.id })}
                  className="w-full text-left p-2.5 rounded-md bg-[var(--bg)] border border-[var(--border)] hover:border-[var(--primary)] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--text)] truncate">{p.name}</span>
                    <Badge variant="info">{p.status}</Badge>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] mt-1">
                    <span>Due {formatDate(p.deadline)}</span>
                    <span>{p.progress_percent}% done</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>

        {/* Project Status Overview */}
        <Card className="p-4 lg:col-span-1">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-3">
            Project Status Overview
          </h2>
          <div className="space-y-2">
            {stats.status_breakdown.map((row) => (
              <div
                key={row.status}
                className="flex items-center justify-between px-3 py-2 rounded-md bg-[var(--bg)] border border-[var(--border)] text-xs"
              >
                <span className="text-[var(--text)]">{row.status}</span>
                <span className="font-semibold tabular-nums text-[var(--text)]">{row.count}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Recent Activity */}
        <Card className="p-4 lg:col-span-1">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-3">
            Recent Activity
          </h2>
          {stats.recent_activity.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-6 text-center">No activity logged yet.</p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {stats.recent_activity.map((act) => (
                <div key={act.id} className="text-xs border-l-2 border-[var(--border-strong)] pl-2.5 py-0.5">
                  <div className="text-[var(--text)]">{act.summary}</div>
                  <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                    {act.entity_type} · {formatDate(act.created_at)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
