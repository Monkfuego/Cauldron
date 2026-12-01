import type { DynamicFormSchema, Project, ProjectDeliverable, Quotation } from "@/types";
import { formatCurrency, formatDate } from "@/utils/format";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function openPrintableDocument(title: string, bodyHtml: string): void {
  const win = window.open("", "_blank", "width=900,height=700");
  if (!win) {
    // Fallback: download as HTML if popup is blocked
    const blob = new Blob(
      [
        `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body>${bodyHtml}</body></html>`,
      ],
      { type: "text/html" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/\s+/g, "_")}.html`;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }

  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif; color: #0f172a; margin: 40px; line-height: 1.5; }
    .header { display: flex; justify-content: space-between; border-bottom: 2px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 24px; }
    .brand { font-size: 20px; font-weight: 700; color: #1e293b; }
    .muted { color: #64748b; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 13px; }
    th, td { border: 1px solid #e2e8f0; padding: 8px 10px; text-align: left; }
    th { background: #f8fafc; font-weight: 600; }
    .total { font-size: 18px; font-weight: 700; text-align: right; margin-top: 16px; }
    @media print { body { margin: 20px; } .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom:16px;">
    <button onclick="window.print()" style="padding:8px 14px;background:#2563eb;color:#fff;border:none;border-radius:6px;cursor:pointer;">Print / Save as PDF</button>
  </div>
  ${bodyHtml}
</body>
</html>`);
  win.document.close();
}

export function printQuotationOrInvoicePdf(opts: {
  kind: "QUOTATION" | "INVOICE";
  number: string;
  project: Project;
  amount: number;
  notes?: string;
  quotation?: Quotation;
}): void {
  const { kind, number, project, amount, notes } = opts;
  const html = `
    <div class="header">
      <div>
        <div class="brand">Cauldron — Monkfuego Studio</div>
        <div class="muted">${kind} #${escapeHtml(number)}</div>
      </div>
      <div style="text-align:right">
        <div><strong>Date:</strong> ${formatDate(new Date().toISOString())}</div>
        <div class="muted">Currency: ${escapeHtml(project.currency)}</div>
      </div>
    </div>
    <p><strong>Client:</strong> ${escapeHtml(project.client_name ?? "Client")}<br/>
    <strong>Project:</strong> ${escapeHtml(project.name)}</p>
    <table>
      <thead><tr><th>Description</th><th>Status</th><th>Amount</th></tr></thead>
      <tbody>
        <tr>
          <td>${escapeHtml(project.description || project.name)}</td>
          <td>${escapeHtml(project.status)}</td>
          <td>${escapeHtml(formatCurrency(amount, project.currency))}</td>
        </tr>
      </tbody>
    </table>
    <div class="total">Total: ${escapeHtml(formatCurrency(amount, project.currency))}</div>
    ${notes ? `<p class="muted" style="margin-top:24px;"><strong>Notes / Payment Instructions:</strong><br/>${escapeHtml(notes)}</p>` : ""}
  `;
  openPrintableDocument(`${kind}_${number}`, html);
}

export function printHandoverPackPdf(opts: {
  project: Project;
  deliverables: ProjectDeliverable[];
  completedTasks: number;
  totalTasks: number;
}): void {
  const { project, deliverables, completedTasks, totalTasks } = opts;
  const rows = deliverables
    .map(
      (d) =>
        `<tr><td>${escapeHtml(d.title)}</td><td>${d.is_completed ? "Completed" : "Pending"}</td><td>${escapeHtml(d.acceptance_criteria || "—")}</td></tr>`
    )
    .join("");

  const html = `
    <div class="header">
      <div>
        <div class="brand">Project Handover & Delivery Pack</div>
        <div class="muted">${escapeHtml(project.name)}</div>
      </div>
      <div style="text-align:right">
        <div><strong>Client:</strong> ${escapeHtml(project.client_name ?? "Client")}</div>
        <div class="muted">Status: ${escapeHtml(project.status)} (${completedTasks}/${totalTasks} tasks)</div>
      </div>
    </div>
    <h3>Project Summary</h3>
    <p>${escapeHtml(project.description || "No description")}</p>
    <h3>Deliverables Sign-Off</h3>
    <table>
      <thead><tr><th>Deliverable</th><th>Status</th><th>Acceptance Criteria</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="3">No deliverables recorded.</td></tr>'}</tbody>
    </table>
    ${project.notes ? `<h3>Technical & Handover Notes</h3><pre style="white-space:pre-wrap;font-family:inherit;background:#f8fafc;padding:12px;border:1px solid #e2e8f0;">${escapeHtml(project.notes)}</pre>` : ""}
  `;
  openPrintableDocument(`Handover_${project.name}`, html);
}

export function exportShareableIntakeHtml(
  formId: string,
  schema: DynamicFormSchema
): string {
  const fieldsHtml = schema.fields
    .map((f) => {
      const req = f.required ? "required" : "";
      const star = f.required ? ' <span style="color:#dc2626">*</span>' : "";
      let inputHtml = `<input type="${f.type === "number" ? "number" : f.type === "email" ? "email" : f.type === "url" ? "url" : f.type === "date" ? "date" : "text"}" name="${escapeHtml(f.key)}" placeholder="${escapeHtml(f.placeholder ?? "")}" ${req} />`;
      if (f.type === "textarea") {
        inputHtml = `<textarea name="${escapeHtml(f.key)}" rows="3" placeholder="${escapeHtml(f.placeholder ?? "")}" ${req}></textarea>`;
      } else if (f.type === "select" || f.type === "radio") {
        const opts = (f.options ?? [])
          .map((o) => `<option value="${escapeHtml(o)}">${escapeHtml(o)}</option>`)
          .join("");
        inputHtml = `<select name="${escapeHtml(f.key)}" ${req}><option value="">Select...</option>${opts}</select>`;
      } else if (f.type === "checkbox") {
        inputHtml = `<label style="display:flex;align-items:center;gap:8px;"><input type="checkbox" name="${escapeHtml(f.key)}" style="width:auto;" /> Yes / Confirmed</label>`;
      }
      return `<div class="field"><label>${escapeHtml(f.label)}${star}</label>${f.help_text ? `<div class="help">${escapeHtml(f.help_text)}</div>` : ""}${inputHtml}</div>`;
    })
    .join("\n");

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(schema.title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Inter", sans-serif; background: #f8fafc; color: #0f172a; padding: 32px; }
    .card { max-width: 680px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 28px; }
    h1 { font-size: 20px; margin: 0 0 6px; }
    p { color: #64748b; font-size: 13px; margin: 0 0 20px; }
    .field { margin-bottom: 16px; }
    label { display: block; font-size: 13px; font-weight: 600; margin-bottom: 4px; }
    .help { font-size: 11px; color: #64748b; margin-bottom: 4px; }
    input, textarea, select { width: 100%; box-sizing: border-box; padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px; }
    button { background: #2563eb; color: #fff; border: none; padding: 10px 16px; border-radius: 8px; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${escapeHtml(schema.title)}</h1>
    <p>${escapeHtml(schema.description)}</p>
    <form id="intakeForm">
      <div class="field"><label>Your Name *</label><input name="__submitted_by" required placeholder="Your full name" /></div>
      ${fieldsHtml}
      <button type="submit">Download Completed Response (.json)</button>
    </form>
  </div>
  <script>
    document.getElementById('intakeForm').addEventListener('submit', function(e) {
      e.preventDefault();
      var fd = new FormData(e.target);
      var responses = {};
      var submittedBy = fd.get('__submitted_by') || 'Client';
      fd.forEach(function(val, key) { if (key !== '__submitted_by') responses[key] = val; });
      var payload = { formId: ${JSON.stringify(formId)}, submittedBy: submittedBy, responses: responses, exportedAt: new Date().toISOString() };
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'client_intake_response.json';
      a.click();
    });
  </script>
</body>
</html>`;
}

export function parseClientIntakeResponseJson(jsonText: string): {
  submittedBy: string;
  responses: Record<string, unknown>;
} {
  const parsed = JSON.parse(jsonText) as {
    submittedBy?: string;
    responses?: Record<string, unknown>;
  };
  if (!parsed || typeof parsed.responses !== "object" || parsed.responses === null) {
    throw new Error("Invalid intake response JSON: missing 'responses' object.");
  }
  return {
    submittedBy: parsed.submittedBy || "Client",
    responses: parsed.responses,
  };
}
