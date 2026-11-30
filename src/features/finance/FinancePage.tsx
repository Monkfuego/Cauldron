import React, { useEffect, useState } from "react";
import {
  Copy,
  Download,
  ExternalLink,
  IndianRupee,
  KeyRound,
  Link2,
  Mail,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Send,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { api } from "@/services/api";
import { buildFernaceReceiptHtml } from "@/services/finance/receiptGenerator";
import { buildPaymentLinkEmailHtml } from "@/services/finance/emailTemplates";
import { useAppStore } from "@/stores/useAppStore";
import type { Expense, FinanceSummary, Payment, Project } from "@/types";
import { Badge, Button, Card, Input, Modal, Select, Textarea } from "@/components/ui/Primitives";
import { ServiceLogo } from "@/components/ui/ServiceLogos";
import { convertCurrency, formatCurrency, formatDate, todayIsoDate } from "@/utils/format";

export const FinancePage: React.FC = () => {
  const { refreshCounter, triggerRefresh, addToast } = useAppStore();
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);

  const [payModal, setPayModal] = useState(false);
  const [expModal, setExpModal] = useState(false);
  const [linkModal, setLinkModal] = useState(false);
  const [credModal, setCredModal] = useState(false);
  const [paymentLinks, setPaymentLinks] = useState<Awaited<ReturnType<typeof api.listPaymentLinks>>>([]);
  const [cashfreeReady, setCashfreeReady] = useState(false);
  const [razorpayReady, setRazorpayReady] = useState(false);
  const [stripeReady, setStripeReady] = useState(false);
  const [resendReady, setResendReady] = useState(false);
  const [credProvider, setCredProvider] = useState<"cashfree" | "razorpay" | "stripe" | "resend">("cashfree");
  const [credSecret, setCredSecret] = useState("");
  const [creatingLink, setCreatingLink] = useState(false);
  const [checkingLinkId, setCheckingLinkId] = useState<string | null>(null);
  const [linkForm, setLinkForm] = useState({
    projectId: "",
    provider: "cashfree" as "cashfree" | "razorpay" | "stripe",
    amount: "",
    currency: "INR",
    description: "",
    customerName: "",
    customerEmail: "",
  });
  const [receiptTarget, setReceiptTarget] = useState<Payment | null>(null);
  const [receiptTaxPct, setReceiptTaxPct] = useState("0");
  const [emailModal, setEmailModal] = useState<{
    to: string;
    subject: string;
    note: string;
    kind: "link" | "receipt";
    link?: Awaited<ReturnType<typeof api.listPaymentLinks>>[number];
    receiptHtml?: string;
  } | null>(null);
  const [sendingEmail, setSendingEmail] = useState(false);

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
      const [sum, pay, exp, proj, links, cfOk, rzpOk, strOk, rsOk] = await Promise.all([
        api.getFinanceSummary(),
        api.listPayments(),
        api.listExpenses(),
        api.listProjects(),
        api.listPaymentLinks().catch(() => []),
        api.checkBillingCredentials("cashfree").catch(() => false),
        api.checkBillingCredentials("razorpay").catch(() => false),
        api.checkBillingCredentials("stripe").catch(() => false),
        api.checkBillingCredentials("resend").catch(() => false),
      ]);
      setSummary(sum);
      setPayments(pay);
      setExpenses(exp);
      setProjects(proj);
      setPaymentLinks(links);
      setCashfreeReady(cfOk);
      setRazorpayReady(rzpOk);
      setStripeReady(strOk);
      setResendReady(rsOk);
      if (proj.length > 0 && !payForm.projectId) {
        setPayForm((f) => ({ ...f, projectId: proj[0].id }));
      }
      if (proj.length > 0 && !linkForm.projectId) {
        setLinkForm((f) => ({ ...f, projectId: proj[0].id }));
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
          <Button variant="outline" onClick={() => setCredModal(true)}>
            <KeyRound className="w-3.5 h-3.5" />
            Billing Keys
          </Button>
          <Button variant="secondary" onClick={() => setLinkModal(true)}>
            <Link2 className="w-3.5 h-3.5" />
            Create Payment Link
          </Button>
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

      {/* Shareable Payment Links & Live Status */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Shareable Client Payment Links ({paymentLinks.length})
            </h2>
            <Badge variant={cashfreeReady ? "success" : "muted"} className="gap-1">
              <ServiceLogo name="cashfree" className="w-3 h-3" />
              Cashfree: {cashfreeReady ? "Connected" : "Not Set"}
            </Badge>
            <Badge variant={razorpayReady ? "success" : "muted"} className="gap-1">
              <ServiceLogo name="razorpay" className="w-3 h-3" />
              Razorpay: {razorpayReady ? "Connected" : "Not Set"}
            </Badge>
            <Badge variant={stripeReady ? "success" : "muted"} className="gap-1">
              <ServiceLogo name="stripe" className="w-3 h-3" />
              Stripe: {stripeReady ? "Connected" : "Not Set"}
            </Badge>
            <Badge variant={resendReady ? "success" : "muted"} className="gap-1">
              <ServiceLogo name="resend" className="w-3 h-3" />
              Resend Email: {resendReady ? "Connected" : "Not Set"}
            </Badge>
          </div>
          <Button size="sm" variant="outline" onClick={() => setLinkModal(true)}>
            <Link2 className="w-3.5 h-3.5" />
            New Payment Link
          </Button>
        </div>
        {paymentLinks.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-4 text-center">
            No payment links generated yet. Configure Razorpay or Stripe keys to create & track live client payment links.
          </p>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {paymentLinks.map((lnk) => (
              <div
                key={lnk.id}
                className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium flex items-center gap-2">
                    <span>{lnk.description || lnk.project_name || "Client Payment"}</span>
                    <Badge variant={lnk.status === "paid" ? "success" : "warning"}>{lnk.status}</Badge>
                    <Badge variant="info">{lnk.provider}</Badge>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate">
                    {lnk.customer_name || "Client"} · {formatCurrency(lnk.amount, lnk.currency)} · {lnk.short_url}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setEmailModal({
                        to: lnk.customer_email || "",
                        subject: `Payment Link: ${lnk.description || lnk.project_name || "Fernace Lab"} (${formatCurrency(lnk.amount, lnk.currency)})`,
                        note: "",
                        kind: "link",
                        link: lnk,
                      })
                    }
                  >
                    <Mail className="w-3 h-3" />
                    Email
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      navigator.clipboard.writeText(lnk.short_url);
                      addToast({ type: "success", title: "Payment link copied" });
                    }}
                  >
                    <Copy className="w-3 h-3" />
                    Copy
                  </Button>
                  <a
                    href={lnk.short_url}
                    target="_blank"
                    rel="noreferrer"
                    className="p-1.5 rounded border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
                    title="Open Payment Link"
                  >
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={checkingLinkId === lnk.id}
                    onClick={async () => {
                      setCheckingLinkId(lnk.id);
                      try {
                        const updated = await api.checkPaymentLinkStatus(lnk.id);
                        addToast({
                          type: updated.status === "paid" ? "success" : "info",
                          title: `Status: ${updated.status}`,
                          description: updated.recorded_payment_id
                            ? "Payment auto-recorded into Finance ledger!"
                            : undefined,
                        });
                        triggerRefresh();
                      } catch (err) {
                        addToast({ type: "error", title: "Status check failed", description: String(err) });
                      } finally {
                        setCheckingLinkId(null);
                      }
                    }}
                  >
                    <RefreshCw className={`w-3 h-3 ${checkingLinkId === lnk.id ? "animate-spin" : ""}`} />
                    Check Status
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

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
                  <div className="flex items-center gap-2">
                    <Badge variant={p.payment_type === "Refund" ? "danger" : "success"}>
                      {p.payment_type === "Refund" ? "-" : "+"}
                      {formatCurrency(p.amount, p.currency)}
                    </Badge>
                    <Button size="sm" variant="outline" onClick={() => setReceiptTarget(p)}>
                      <Printer className="w-3 h-3" />
                      Receipt
                    </Button>
                  </div>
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
      {/* Billing Credentials Modal */}
      <Modal open={credModal} onClose={() => setCredModal(false)} title="Billing Provider Keys (OS Keyring)">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await api.setBillingCredentials(credProvider, credSecret);
            setCredSecret("");
            setCredModal(false);
            triggerRefresh();
            addToast({ type: "success", title: `Saved ${credProvider} credentials securely` });
          }}
          className="space-y-3 text-xs"
        >
          <p className="text-[var(--text-muted)]">
            Keys are stored in Windows Credential Manager (`keyring`), never in SQLite or frontend storage.
          </p>
          <Select
            value={credProvider}
            onChange={(e) =>
              setCredProvider(e.target.value as "cashfree" | "razorpay" | "stripe" | "resend")
            }
          >
            <option value="cashfree">Cashfree (UPI / INR — APP_ID:SECRET or sandbox:APP_ID:SECRET)</option>
            <option value="razorpay">Razorpay (INR + UPI/Cards — KEY_ID:KEY_SECRET)</option>
            <option value="stripe">Stripe (Global USD/EUR — sk_live_... or sk_test_...)</option>
            <option value="resend">Resend Email (FROM_EMAIL|re_xxx or re_xxx)</option>
          </Select>
          <Input
            type="password"
            value={credSecret}
            onChange={(e) => setCredSecret(e.target.value)}
            placeholder={
              credProvider === "cashfree"
                ? "CF12345:cfsk_ma_prod_... (or sandbox:TEST123:cfsk_...)"
                : credProvider === "razorpay"
                  ? "rzp_live_xxx:secret_xxx"
                  : credProvider === "stripe"
                    ? "sk_live_xxx"
                    : "billing@fernacelab.com|re_xxx (or just re_xxx)"
            }
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCredModal(false)}>Cancel</Button>
            <Button type="submit">Save Key</Button>
          </div>
        </form>
      </Modal>

      {/* Create Shareable Payment Link Modal */}
      <Modal open={linkModal} onClose={() => setLinkModal(false)} title="Create Shareable Payment Link">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setCreatingLink(true);
            try {
              const proj = projects.find((p) => p.id === linkForm.projectId);
              const res = await api.createPaymentLink({
                project_id: proj?.id ?? null,
                client_id: proj?.client_id ?? null,
                provider: linkForm.provider,
                amount: Number(linkForm.amount) || 0,
                currency: linkForm.currency,
                description: linkForm.description || `${proj?.name ?? "Fernace Lab"} Payment`,
                customer_name: linkForm.customerName,
                customer_email: linkForm.customerEmail,
              });
              navigator.clipboard.writeText(res.short_url);
              setLinkModal(false);
              setLinkForm((f) => ({ ...f, amount: "", description: "", customerName: "", customerEmail: "" }));
              triggerRefresh();
              addToast({
                type: "success",
                title: "Payment link created & copied!",
                description: res.short_url,
              });
            } catch (err) {
              addToast({ type: "error", title: "Failed to create link", description: String(err) });
            } finally {
              setCreatingLink(false);
            }
          }}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <Select
              value={linkForm.provider}
              onChange={(e) => {
                const nextProv = e.target.value as "cashfree" | "razorpay" | "stripe";
                const nextCur = nextProv === "stripe" ? "USD" : "INR";
                const curAmt = Number(linkForm.amount);
                const nextAmt =
                  !Number.isNaN(curAmt) && curAmt > 0 && linkForm.currency !== nextCur
                    ? String(convertCurrency(curAmt, linkForm.currency, nextCur))
                    : linkForm.amount;
                setLinkForm({
                  ...linkForm,
                  provider: nextProv,
                  currency: nextCur,
                  amount: nextAmt,
                });
              }}
            >
              <option value="cashfree">Cashfree (UPI / INR / Cards)</option>
              <option value="razorpay">Razorpay (UPI / INR / Global)</option>
              <option value="stripe">Stripe Checkout (USD / EUR)</option>
            </Select>
            <Select value={linkForm.projectId} onChange={(e) => setLinkForm({ ...linkForm, projectId: e.target.value })}>
              <option value="">No project linked</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              type="number"
              step="0.01"
              value={linkForm.amount}
              onChange={(e) => setLinkForm({ ...linkForm, amount: e.target.value })}
              placeholder="Amount (e.g. 25000)"
              required
            />
            <Select
              value={linkForm.currency}
              onChange={(e) => {
                const nextCur = e.target.value;
                const curAmt = Number(linkForm.amount);
                const nextAmt =
                  !Number.isNaN(curAmt) && curAmt > 0 && linkForm.currency !== nextCur
                    ? String(convertCurrency(curAmt, linkForm.currency, nextCur))
                    : linkForm.amount;
                setLinkForm({ ...linkForm, currency: nextCur, amount: nextAmt });
              }}
            >
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </Select>
          </div>
          <Input
            value={linkForm.description}
            onChange={(e) => setLinkForm({ ...linkForm, description: e.target.value })}
            placeholder="Description (e.g. Milestone 1 — Backend API)"
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              value={linkForm.customerName}
              onChange={(e) => setLinkForm({ ...linkForm, customerName: e.target.value })}
              placeholder="Client Name"
            />
            <Input
              type="email"
              value={linkForm.customerEmail}
              onChange={(e) => setLinkForm({ ...linkForm, customerEmail: e.target.value })}
              placeholder="Client Email"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setLinkModal(false)}>Cancel</Button>
            <Button type="submit" disabled={creatingLink}>
              {creatingLink ? "Creating..." : "Generate & Copy Link"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Fernace Lab Receipt Maker Modal */}
      <Modal
        open={Boolean(receiptTarget)}
        onClose={() => setReceiptTarget(null)}
        title="Fernace Lab — Payment Receipt Maker"
        maxWidth="max-w-2xl"
      >
        {receiptTarget && (() => {
          const html = buildFernaceReceiptHtml({
            receiptNumber: `FL-${receiptTarget.id.slice(0, 8).toUpperCase()}`,
            issueDate: receiptTarget.paid_at,
            clientName: receiptTarget.project_name ?? "Client",
            projectName: receiptTarget.project_name ?? "Software Services",
            paymentMethod: receiptTarget.payment_method,
            referenceNumber: receiptTarget.reference_number,
            currency: receiptTarget.currency,
            subtotal: receiptTarget.amount,
            taxPercent: Number(receiptTaxPct) || 0,
            notes: receiptTarget.notes,
          });
          return (
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-3">
                <label className="flex items-center gap-2">
                  <span>GST / Tax %:</span>
                  <Input
                    className="w-24"
                    type="number"
                    min="0"
                    max="50"
                    value={receiptTaxPct}
                    onChange={(e) => setReceiptTaxPct(e.target.value)}
                  />
                </label>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setEmailModal({
                        to: "",
                        subject: `Payment Receipt #FL-${receiptTarget.id.slice(0, 8).toUpperCase()} — Fernace Lab`,
                        note: "",
                        kind: "receipt",
                        receiptHtml: html,
                      })
                    }
                  >
                    <Mail className="w-3.5 h-3.5" />
                    Email Receipt
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const blob = new Blob([html], { type: "text/html" });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = `receipt-${receiptTarget.id.slice(0, 8)}.html`;
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download HTML
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      const w = window.open("", "_blank");
                      if (w) {
                        w.document.write(html);
                        w.document.close();
                        w.focus();
                        w.print();
                      }
                    }}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print / Save PDF
                  </Button>
                </div>
              </div>
              <iframe
                title="Receipt Preview"
                srcDoc={html}
                className="w-full h-96 rounded-lg border border-[var(--border)] bg-white"
              />
            </div>
          );
        })()}
      </Modal>
      {/* Branded Fernace Lab Email Template Sender Modal */}
      <Modal
        open={Boolean(emailModal)}
        onClose={() => setEmailModal(null)}
        title="Send Branded Fernace Lab Email"
        maxWidth="max-w-2xl"
      >
        {emailModal && (() => {
          const previewHtml =
            emailModal.kind === "link" && emailModal.link
              ? buildPaymentLinkEmailHtml({
                  clientName: emailModal.link.customer_name || "there",
                  projectOrDescription:
                    emailModal.link.description || emailModal.link.project_name || "Project Milestone",
                  amount: emailModal.link.amount,
                  currency: emailModal.link.currency,
                  paymentUrl: emailModal.link.short_url,
                  providerLabel: emailModal.link.provider.toUpperCase(),
                  customNote: emailModal.note,
                })
              : (emailModal.receiptHtml ?? "");

          const mailtoBody =
            emailModal.kind === "link" && emailModal.link
              ? `Hi ${emailModal.link.customer_name || "there"},\n\nPlease pay ${emailModal.link.currency} ${emailModal.link.amount.toFixed(2)} for ${emailModal.link.description || "your project"} via this secure link:\n${emailModal.link.short_url}\n\n${emailModal.note ? `${emailModal.note}\n\n` : ""}Thanks,\nFernace Lab · Cauldron`
              : "Please find your payment receipt attached.";

          return (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <Input
                  type="email"
                  value={emailModal.to}
                  onChange={(e) => setEmailModal({ ...emailModal, to: e.target.value })}
                  placeholder="client@company.com"
                />
                <Input
                  value={emailModal.subject}
                  onChange={(e) => setEmailModal({ ...emailModal, subject: e.target.value })}
                  placeholder="Email Subject"
                />
              </div>
              {emailModal.kind === "link" && (
                <Input
                  value={emailModal.note}
                  onChange={(e) => setEmailModal({ ...emailModal, note: e.target.value })}
                  placeholder="Optional custom note to client..."
                />
              )}
              <iframe
                title="Email Template Preview"
                srcDoc={previewHtml}
                className="w-full h-72 rounded-lg border border-[var(--border)] bg-white"
              />
              <div className="flex flex-wrap justify-between gap-2 pt-1">
                <a
                  href={`mailto:${encodeURIComponent(emailModal.to)}?subject=${encodeURIComponent(emailModal.subject)}&body=${encodeURIComponent(mailtoBody)}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--border)] hover:bg-[var(--surface-elevated)] text-xs"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open in Mail App
                </a>
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={() => setEmailModal(null)}>
                    Cancel
                  </Button>
                  <Button
                    disabled={sendingEmail || !emailModal.to.trim() || !resendReady}
                    onClick={async () => {
                      setSendingEmail(true);
                      try {
                        const id = await api.sendResendEmail(emailModal.to, emailModal.subject, previewHtml);
                        addToast({ type: "success", title: "Email sent via Resend!", description: `ID: ${id}` });
                        setEmailModal(null);
                      } catch (err) {
                        addToast({ type: "error", title: "Failed to send email", description: String(err) });
                      } finally {
                        setSendingEmail(false);
                      }
                    }}
                  >
                    <Send className="w-3.5 h-3.5" />
                    {sendingEmail ? "Sending..." : resendReady ? "Send via Resend" : "Add Resend Key First"}
                  </Button>
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
};
