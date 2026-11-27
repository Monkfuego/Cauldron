import React, { useEffect, useState } from "react";
import { IndianRupee, Plus, Receipt, TrendingDown, TrendingUp } from "lucide-react";
import { api } from "@/services/api";
import { useAppStore } from "@/stores/useAppStore";
import type { Expense, FinanceSummary, Payment, Project } from "@/types";
import { Badge, Button, Card, Input, Modal, Select, Textarea } from "@/components/ui/Primitives";
import { formatCurrency, formatDate, todayIsoDate } from "@/utils/format";

export const FinancePage: React.FC = () => {
  const { refreshCounter, triggerRefresh, addToast } = useAppStore();
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);

  const [payModal, setPayModal] = useState(false);
  const [expModal, setExpModal] = useState(false);

  const [payForm, setPayForm] = useState({
    projectId: "",
    amount: "",
    paymentType: "Installment",
    paymentMethod: "Bank Transfer",
    referenceNumber: "",
    paidAt: todayIsoDate(),
    notes: "",
  });

  const [expForm, setExpForm] = useState({
    projectId: "",
    title: "",
    category: "Software",
    amount: "",
    incurredAt: todayIsoDate(),
    notes: "",
  });

  const load = async () => {
    try {
      const [sum, pay, exp, proj] = await Promise.all([
        api.getFinanceSummary(),
        api.listPayments(),
        api.listExpenses(),
        api.listProjects(),
      ]);
      setSummary(sum);
      setPayments(pay);
      setExpenses(exp);
      setProjects(proj);
      if (proj.length > 0 && !payForm.projectId) {
        setPayForm((f) => ({ ...f, projectId: proj[0].id }));
      }
    } catch (err) {
      addToast({ type: "error", title: "Failed to load finance data", description: String(err) });
    }
  };

  useEffect(() => {
    load();
  }, [refreshCounter]);

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const proj = projects.find((p) => p.id === payForm.projectId);
    if (!proj) return;
    await api.recordPayment({
      projectId: proj.id,
      invoiceId: null,
      clientId: proj.client_id,
      amount: Number(payForm.amount) || 0,
      currency: summary?.currency ?? "INR",
      paymentType: payForm.paymentType,
      paymentMethod: payForm.paymentMethod,
      referenceNumber: payForm.referenceNumber,
      paidAt: payForm.paidAt,
      notes: payForm.notes,
    });
    setPayModal(false);
    setPayForm((f) => ({ ...f, amount: "", referenceNumber: "", notes: "" }));
    triggerRefresh();
    addToast({ type: "success", title: "Payment recorded" });
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.recordExpense({
      projectId: expForm.projectId || null,
      title: expForm.title,
      category: expForm.category,
      amount: Number(expForm.amount) || 0,
      currency: summary?.currency ?? "INR",
      incurredAt: expForm.incurredAt,
      notes: expForm.notes,
    });
    setExpModal(false);
    setExpForm({ projectId: "", title: "", category: "Software", amount: "", incurredAt: todayIsoDate(), notes: "" });
    triggerRefresh();
    addToast({ type: "success", title: "Expense recorded" });
  };

  const cur = summary?.currency ?? "INR";
  const maxMonthAmt = Math.max(
    1,
    ...(summary?.monthly_revenue.map((m) => m.amount) ?? [0]),
    ...(summary?.monthly_expenses.map((m) => m.amount) ?? [0])
  );

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)]">Finance & Earnings</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Collected revenue is strictly calculated from actual recorded payments
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => setExpModal(true)}>
            <Plus className="w-3.5 h-3.5" />
            Record Expense
          </Button>
          <Button onClick={() => setPayModal(true)} disabled={projects.length === 0}>
            <Plus className="w-3.5 h-3.5" />
            Record Payment
          </Button>
        </div>
      </div>

      {/* Distinction KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: "Expected (Est.)", val: summary?.expected_revenue ?? 0, icon: <IndianRupee className="w-3.5 h-3.5 text-[var(--text-muted)]" /> },
          { label: "Contracted Value", val: summary?.contracted_revenue ?? 0, icon: <Receipt className="w-3.5 h-3.5 text-blue-500" /> },
          { label: "Invoiced", val: summary?.invoiced_revenue ?? 0, icon: <Receipt className="w-3.5 h-3.5 text-purple-500" /> },
          { label: "Collected Revenue", val: summary?.collected_revenue ?? 0, icon: <TrendingUp className="w-3.5 h-3.5 text-emerald-500" /> },
          { label: "Total Expenses", val: summary?.total_expenses ?? 0, icon: <TrendingDown className="w-3.5 h-3.5 text-rose-500" /> },
          { label: "Outstanding", val: summary?.outstanding_payments ?? 0, icon: <IndianRupee className="w-3.5 h-3.5 text-amber-500" /> },
        ].map((item) => (
          <Card key={item.label} className="p-3.5">
            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] mb-1.5">
              <span>{item.label}</span>
              {item.icon}
            </div>
            <div className="text-base font-semibold text-[var(--text)] tabular-nums">
              {formatCurrency(item.val, cur)}
            </div>
          </Card>
        ))}
      </div>

      {/* Charts + Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Monthly Collected Revenue vs Expenses
          </h2>
          {(!summary || (summary.monthly_revenue.length === 0 && summary.monthly_expenses.length === 0)) ? (
            <p className="text-xs text-[var(--text-muted)] py-8 text-center">
              Record payments or expenses to see monthly cashflow.
            </p>
          ) : (
            <div className="space-y-2.5">
              {Array.from(
                new Set([
                  ...summary.monthly_revenue.map((m) => m.month),
                  ...summary.monthly_expenses.map((m) => m.month),
                ])
              )
                .sort()
                .map((month) => {
                  const rev = summary.monthly_revenue.find((m) => m.month === month)?.amount ?? 0;
                  const exp = summary.monthly_expenses.find((m) => m.month === month)?.amount ?? 0;
                  return (
                    <div key={month} className="space-y-1 text-xs">
                      <div className="flex justify-between text-[11px]">
                        <span className="font-medium">{month}</span>
                        <span className="text-[var(--text-muted)]">
                          In: {formatCurrency(rev, cur)} · Out: {formatCurrency(exp, cur)}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className="h-2 rounded bg-[var(--surface-elevated)] overflow-hidden">
                          <div
                            className="h-full bg-emerald-500"
                            style={{ width: `${Math.round((rev / maxMonthAmt) * 100)}%` }}
                          />
                        </div>
                        <div className="h-2 rounded bg-[var(--surface-elevated)] overflow-hidden">
                          <div
                            className="h-full bg-rose-500"
                            style={{ width: `${Math.round((exp / maxMonthAmt) * 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </Card>

        <Card className="p-4 space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Contracted Value by Service Category
          </h2>
          {(!summary || summary.revenue_by_category.length === 0) ? (
            <p className="text-xs text-[var(--text-muted)] py-8 text-center">No categorized project revenue yet.</p>
          ) : (
            <div className="space-y-2">
              {summary.revenue_by_category.map((c) => (
                <div
                  key={c.category_name}
                  className="flex items-center justify-between p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] text-xs"
                >
                  <span>{c.category_name}</span>
                  <span className="font-semibold tabular-nums">{formatCurrency(c.amount, cur)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Recent Payments & Expenses */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-4 space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Recorded Payments ({payments.length})
          </h2>
          {payments.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-6 text-center">No payments recorded.</p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {payments.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] text-xs"
                >
                  <div>
                    <div className="font-medium">{p.project_name ?? "Project"}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {p.payment_type} · {p.payment_method} · {formatDate(p.paid_at)}
                    </div>
                  </div>
                  <Badge variant={p.payment_type === "Refund" ? "danger" : "success"}>
                    {p.payment_type === "Refund" ? "-" : "+"}
                    {formatCurrency(p.amount, p.currency)}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4 space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Expenses ({expenses.length})
          </h2>
          {expenses.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-6 text-center">No expenses recorded.</p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {expenses.map((ex) => (
                <div
                  key={ex.id}
                  className="flex items-center justify-between p-2.5 rounded bg-[var(--bg)] border border-[var(--border)] text-xs"
                >
                  <div>
                    <div className="font-medium">{ex.title}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {ex.category} · {formatDate(ex.incurred_at)}
                    </div>
                  </div>
                  <Badge variant="danger">-{formatCurrency(ex.amount, ex.currency)}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Record Payment Modal */}
      <Modal open={payModal} onClose={() => setPayModal(false)} title="Record Payment">
        <form onSubmit={handleAddPayment} className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">Project *</label>
            <Select value={payForm.projectId} onChange={(e) => setPayForm({ ...payForm, projectId: e.target.value })} required>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Amount ({cur}) *</label>
              <Input type="number" min="1" required value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Type</label>
              <Select value={payForm.paymentType} onChange={(e) => setPayForm({ ...payForm, paymentType: e.target.value })}>
                <option value="Advance">Advance</option>
                <option value="Installment">Installment</option>
                <option value="Final">Final</option>
                <option value="Refund">Refund</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Method</label>
              <Input value={payForm.paymentMethod} onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Date</label>
              <Input type="date" value={payForm.paidAt} onChange={(e) => setPayForm({ ...payForm, paidAt: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Reference / Transaction ID</label>
            <Input value={payForm.referenceNumber} onChange={(e) => setPayForm({ ...payForm, referenceNumber: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Notes</label>
            <Textarea rows={2} value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setPayModal(false)}>Cancel</Button>
            <Button type="submit">Save Payment</Button>
          </div>
        </form>
      </Modal>

      {/* Record Expense Modal */}
      <Modal open={expModal} onClose={() => setExpModal(false)} title="Record Expense">
        <form onSubmit={handleAddExpense} className="space-y-3">
          <div>
            <label className="block text-xs font-medium mb-1">Expense Title *</label>
            <Input value={expForm.title} onChange={(e) => setExpForm({ ...expForm, title: e.target.value })} required placeholder="e.g. Vercel Pro / Domain / API Credits" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Amount ({cur}) *</label>
              <Input type="number" min="1" required value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Category</label>
              <Select value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}>
                <option value="Software">Software</option>
                <option value="Hosting">Hosting</option>
                <option value="AI APIs">AI APIs</option>
                <option value="Contractor">Contractor</option>
                <option value="Other">Other</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Project (Optional)</label>
              <Select value={expForm.projectId} onChange={(e) => setExpForm({ ...expForm, projectId: e.target.value })}>
                <option value="">— General Overhead —</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Date</label>
              <Input type="date" value={expForm.incurredAt} onChange={(e) => setExpForm({ ...expForm, incurredAt: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setExpModal(false)}>Cancel</Button>
            <Button type="submit">Save Expense</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
