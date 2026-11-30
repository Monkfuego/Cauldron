import { dbExecute, dbQuery } from "@/services/tauriBridge";
import { logActivity } from "@/services/repos/settingsRepo";
import type {
  Client,
  ClientStatus,
  Expense,
  FinanceSummary,
  Invoice,
  Payment,
  Quotation,
} from "@/types";
import { convertCurrency, newId, todayIsoDate } from "@/utils/format";

export async function listClients(): Promise<Client[]> {
  return dbQuery<Client>("SELECT * FROM clients ORDER BY updated_at DESC, name ASC");
}

export async function saveClient(input: {
  id?: string;
  name: string;
  company?: string;
  email?: string;
  phone?: string;
  website?: string;
  notes?: string;
  status?: ClientStatus;
  lead_source?: string;
}): Promise<string> {
  const id = input.id ?? newId("cli");
  await dbExecute(
    `INSERT INTO clients (id, name, company, email, phone, website, notes, status, lead_source)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name, company = excluded.company, email = excluded.email,
       phone = excluded.phone, website = excluded.website, notes = excluded.notes,
       status = excluded.status, lead_source = excluded.lead_source, updated_at = datetime('now')`,
    [
      id,
      input.name,
      input.company ?? "",
      input.email ?? "",
      input.phone ?? "",
      input.website ?? "",
      input.notes ?? "",
      input.status ?? "Lead",
      input.lead_source ?? "",
    ]
  );
  await logActivity({
    clientId: id,
    entityType: "client",
    entityId: id,
    action: input.id ? "updated" : "created",
    summary: `${input.id ? "Updated" : "Added"} client '${input.name}'`,
  });
  return id;
}

export async function deleteClient(clientId: string): Promise<void> {
  await dbExecute("DELETE FROM clients WHERE id = ?", [clientId]);
}

export async function listQuotations(projectId?: string): Promise<Quotation[]> {
  const sql = projectId
    ? "SELECT * FROM quotations WHERE project_id = ? ORDER BY created_at DESC"
    : "SELECT * FROM quotations ORDER BY created_at DESC";
  return dbQuery<Quotation>(sql, projectId ? [projectId] : []);
}

export async function createQuotation(input: {
  project_id: string;
  client_id?: string | null;
  title: string;
  amount: number;
  currency?: string;
  status?: Quotation["status"];
  valid_until?: string | null;
  notes?: string;
}): Promise<string> {
  const id = newId("qt");
  const quoteNumber = `QT-${Date.now().toString().slice(-6)}`;
  await dbExecute(
    `INSERT INTO quotations (id, project_id, client_id, quote_number, title, amount, currency, status, valid_until, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.project_id,
      input.client_id ?? null,
      quoteNumber,
      input.title,
      input.amount,
      input.currency ?? "INR",
      input.status ?? "Draft",
      input.valid_until ?? null,
      input.notes ?? "",
    ]
  );
  await logActivity({
    projectId: input.project_id,
    clientId: input.client_id ?? null,
    entityType: "quotation",
    entityId: id,
    action: "created",
    summary: `Created quotation ${quoteNumber} for ${input.amount} ${input.currency ?? "INR"}`,
  });
  return id;
}

export async function updateQuotationStatus(
  id: string,
  status: Quotation["status"]
): Promise<void> {
  await dbExecute("UPDATE quotations SET status = ? WHERE id = ?", [status, id]);
}

export async function listInvoices(projectId?: string): Promise<Invoice[]> {
  const sql = projectId
    ? "SELECT * FROM invoices WHERE project_id = ? ORDER BY created_at DESC"
    : "SELECT * FROM invoices ORDER BY created_at DESC";
  return dbQuery<Invoice>(sql, projectId ? [projectId] : []);
}

export async function createInvoice(input: {
  project_id: string;
  client_id?: string | null;
  title: string;
  amount: number;
  currency?: string;
  status?: Invoice["status"];
  due_date?: string | null;
  notes?: string;
}): Promise<string> {
  const id = newId("inv");
  const invoiceNumber = `INV-${Date.now().toString().slice(-6)}`;
  await dbExecute(
    `INSERT INTO invoices (id, project_id, client_id, invoice_number, title, amount, currency, status, issue_date, due_date, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.project_id,
      input.client_id ?? null,
      invoiceNumber,
      input.title,
      input.amount,
      input.currency ?? "INR",
      input.status ?? "Sent",
      todayIsoDate(),
      input.due_date ?? null,
      input.notes ?? "",
    ]
  );
  await logActivity({
    projectId: input.project_id,
    clientId: input.client_id ?? null,
    entityType: "invoice",
    entityId: id,
    action: "created",
    summary: `Created invoice ${invoiceNumber} for ${input.amount} ${input.currency ?? "INR"}`,
  });
  return id;
}

export async function listPayments(projectId?: string): Promise<Payment[]> {
  const sql = projectId
    ? `SELECT pay.*, p.name as project_name FROM payments pay
       LEFT JOIN projects p ON p.id = pay.project_id
       WHERE pay.project_id = ? ORDER BY pay.paid_at DESC`
    : `SELECT pay.*, p.name as project_name FROM payments pay
       LEFT JOIN projects p ON p.id = pay.project_id
       ORDER BY pay.paid_at DESC`;
  return dbQuery<Payment>(sql, projectId ? [projectId] : []);
}

export async function recordPayment(input: {
  project_id: string;
  invoice_id?: string | null;
  client_id?: string | null;
  amount: number;
  currency?: string;
  payment_type: Payment["payment_type"];
  payment_method?: string;
  reference_number?: string;
  paid_at?: string;
  notes?: string;
}): Promise<string> {
  const id = newId("pay");
  await dbExecute(
    `INSERT INTO payments (id, project_id, invoice_id, client_id, amount, currency, payment_type, payment_method, reference_number, paid_at, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.project_id,
      input.invoice_id ?? null,
      input.client_id ?? null,
      input.amount,
      input.currency ?? "INR",
      input.payment_type,
      input.payment_method ?? "Bank Transfer",
      input.reference_number ?? "",
      input.paid_at ?? todayIsoDate(),
      input.notes ?? "",
    ]
  );

  if (input.invoice_id) {
    await dbExecute("UPDATE invoices SET status = 'Paid' WHERE id = ?", [input.invoice_id]);
  }

  await logActivity({
    projectId: input.project_id,
    clientId: input.client_id ?? null,
    entityType: "payment",
    entityId: id,
    action: "recorded",
    summary: `Recorded ${input.payment_type} payment of ${input.amount} ${input.currency ?? "INR"}`,
  });
  return id;
}

export async function listExpenses(projectId?: string): Promise<Expense[]> {
  const sql = projectId
    ? "SELECT * FROM expenses WHERE project_id = ? ORDER BY incurred_at DESC"
    : "SELECT * FROM expenses ORDER BY incurred_at DESC";
  return dbQuery<Expense>(sql, projectId ? [projectId] : []);
}

export async function recordExpense(input: {
  project_id?: string | null;
  title: string;
  category: string;
  amount: number;
  currency?: string;
  incurred_at?: string;
  notes?: string;
}): Promise<string> {
  const id = newId("exp");
  await dbExecute(
    `INSERT INTO expenses (id, project_id, title, category, amount, currency, incurred_at, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.project_id ?? null,
      input.title,
      input.category,
      input.amount,
      input.currency ?? "INR",
      input.incurred_at ?? todayIsoDate(),
      input.notes ?? "",
    ]
  );
  await logActivity({
    projectId: input.project_id ?? null,
    entityType: "expense",
    entityId: id,
    action: "recorded",
    summary: `Logged expense '${input.title}' (${input.amount} ${input.currency ?? "INR"})`,
  });
  return id;
}

export async function getFinanceSummary(): Promise<FinanceSummary> {
  const [curr] = await dbQuery<{ value: string }>(
    "SELECT value FROM app_settings WHERE key = 'default_currency'"
  );
  const targetCurrency = curr?.value || "INR";
  const sumRows = (rows: { currency: string; total: number }[]) =>
    rows.reduce((acc, r) => acc + convertCurrency(Number(r.total ?? 0), r.currency, targetCurrency), 0);

  const expRevRows = await dbQuery<{ currency: string; total: number }>(
    "SELECT COALESCE(currency, 'INR') as currency, COALESCE(SUM(estimated_budget), 0) as total FROM projects WHERE status != 'Cancelled' GROUP BY currency"
  );
  const contractedRows = await dbQuery<{ currency: string; total: number }>(
    "SELECT COALESCE(currency, 'INR') as currency, COALESCE(SUM(agreed_value), 0) as total FROM projects WHERE status NOT IN ('Cancelled','Lead') GROUP BY currency"
  );
  const invoicedRows = await dbQuery<{ currency: string; total: number }>(
    "SELECT COALESCE(currency, 'INR') as currency, COALESCE(SUM(amount), 0) as total FROM invoices WHERE status != 'Cancelled' GROUP BY currency"
  );
  // Collected revenue is strictly calculated from actual recorded payments (minus refunds)
  const collectedRows = await dbQuery<{ currency: string; total: number }>(
    "SELECT COALESCE(currency, 'INR') as currency, COALESCE(SUM(CASE WHEN payment_type = 'Refund' THEN -amount ELSE amount END), 0) as total FROM payments GROUP BY currency"
  );
  const expenseRows = await dbQuery<{ currency: string; total: number }>(
    "SELECT COALESCE(currency, 'INR') as currency, COALESCE(SUM(amount), 0) as total FROM expenses GROUP BY currency"
  );

  const rawMonthlyRev = await dbQuery<{ month: string; currency: string; amount: number }>(
    `SELECT strftime('%Y-%m', paid_at) as month,
            COALESCE(currency, 'INR') as currency,
            COALESCE(SUM(CASE WHEN payment_type = 'Refund' THEN -amount ELSE amount END), 0) as amount
     FROM payments
     GROUP BY month, currency ORDER BY month ASC`
  );
  const monthlyRevMap = new Map<string, number>();
  for (const r of rawMonthlyRev) {
    monthlyRevMap.set(r.month, (monthlyRevMap.get(r.month) ?? 0) + convertCurrency(Number(r.amount), r.currency, targetCurrency));
  }
  const monthly_revenue = Array.from(monthlyRevMap.entries())
    .slice(-12)
    .map(([month, amount]) => ({ month, amount }));

  const rawMonthlyExp = await dbQuery<{ month: string; currency: string; amount: number }>(
    `SELECT strftime('%Y-%m', incurred_at) as month, COALESCE(currency, 'INR') as currency, COALESCE(SUM(amount), 0) as amount
     FROM expenses
     GROUP BY month, currency ORDER BY month ASC`
  );
  const monthlyExpMap = new Map<string, number>();
  for (const r of rawMonthlyExp) {
    monthlyExpMap.set(r.month, (monthlyExpMap.get(r.month) ?? 0) + convertCurrency(Number(r.amount), r.currency, targetCurrency));
  }
  const monthly_expenses = Array.from(monthlyExpMap.entries())
    .slice(-12)
    .map(([month, amount]) => ({ month, amount }));

  const rawCat = await dbQuery<{ category_name: string; currency: string; amount: number }>(
    `SELECT sc.name as category_name, COALESCE(p.currency, 'INR') as currency, COALESCE(SUM(p.agreed_value), 0) as amount
     FROM project_categories pc
     JOIN service_categories sc ON sc.id = pc.category_id
     JOIN projects p ON p.id = pc.project_id
     WHERE p.status NOT IN ('Cancelled','Lead')
     GROUP BY sc.id, p.currency`
  );
  const catMap = new Map<string, number>();
  for (const r of rawCat) {
    catMap.set(r.category_name, (catMap.get(r.category_name) ?? 0) + convertCurrency(Number(r.amount), r.currency, targetCurrency));
  }
  const revenue_by_category = Array.from(catMap.entries())
    .map(([category_name, amount]) => ({ category_name, amount }))
    .sort((a, b) => b.amount - a.amount);

  const clientProjects = await dbQuery<{ client_name: string; currency: string; agreed_value: number }>(
    `SELECT c.name as client_name, COALESCE(p.currency, 'INR') as currency, COALESCE(SUM(p.agreed_value), 0) as agreed_value
     FROM clients c
     JOIN projects p ON p.client_id = c.id AND p.status != 'Cancelled'
     GROUP BY c.id, p.currency`
  );
  const clientPayments = await dbQuery<{ client_name: string; currency: string; collected_amount: number }>(
    `SELECT c.name as client_name, COALESCE(pay.currency, 'INR') as currency,
            COALESCE(SUM(CASE WHEN pay.payment_type = 'Refund' THEN -pay.amount ELSE pay.amount END), 0) as collected_amount
     FROM clients c
     JOIN payments pay ON pay.client_id = c.id
     GROUP BY c.id, pay.currency`
  );
  const clientAgg = new Map<string, { agreed_value: number; collected_amount: number }>();
  for (const r of clientProjects) {
    const entry = clientAgg.get(r.client_name) ?? { agreed_value: 0, collected_amount: 0 };
    entry.agreed_value += convertCurrency(Number(r.agreed_value), r.currency, targetCurrency);
    clientAgg.set(r.client_name, entry);
  }
  for (const r of clientPayments) {
    const entry = clientAgg.get(r.client_name) ?? { agreed_value: 0, collected_amount: 0 };
    entry.collected_amount += convertCurrency(Number(r.collected_amount), r.currency, targetCurrency);
    clientAgg.set(r.client_name, entry);
  }
  const revenue_by_client = Array.from(clientAgg.entries())
    .map(([client_name, vals]) => ({ client_name, ...vals }))
    .filter((x) => x.agreed_value > 0 || x.collected_amount > 0)
    .sort((a, b) => b.collected_amount - a.collected_amount);

  const contractedVal = sumRows(contractedRows);
  const collectedVal = sumRows(collectedRows);
  const totalExpVal = sumRows(expenseRows);

  return {
    expected_revenue: sumRows(expRevRows),
    contracted_revenue: contractedVal,
    invoiced_revenue: sumRows(invoicedRows),
    collected_revenue: collectedVal,
    total_expenses: totalExpVal,
    net_profit: collectedVal - totalExpVal,
    outstanding_payments: Math.max(0, contractedVal - collectedVal),
    currency: targetCurrency,
    monthly_revenue,
    monthly_expenses,
    revenue_by_category,
    revenue_by_client,
  };
}
