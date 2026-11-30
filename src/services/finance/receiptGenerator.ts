export interface ReceiptInput {
  receiptNumber: string;
  issueDate: string;
  clientName: string;
  clientEmail?: string;
  projectName: string;
  paymentMethod: string;
  referenceNumber?: string;
  currency: string;
  subtotal: number;
  taxPercent?: number;
  notes?: string;
  issuerName?: string;
}

export function calculateReceiptTotals(subtotal: number, taxPercent = 0) {
  const safeSubtotal = Math.max(0, subtotal);
  const safeTaxPct = Math.max(0, taxPercent);
  const taxAmount = Number(((safeSubtotal * safeTaxPct) / 100).toFixed(2));
  const total = Number((safeSubtotal + taxAmount).toFixed(2));
  return { subtotal: safeSubtotal, taxPercent: safeTaxPct, taxAmount, total };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildFernaceReceiptHtml(input: ReceiptInput): string {
  const { subtotal, taxPercent, taxAmount, total } = calculateReceiptTotals(
    input.subtotal,
    input.taxPercent ?? 0
  );
  const issuer = input.issuerName || "Fernace Lab · Cauldron";
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Receipt ${escapeHtml(input.receiptNumber)} — ${escapeHtml(issuer)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 32px; }
    .sheet { max-width: 720px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 36px; box-shadow: 0 8px 30px rgba(15,23,42,0.06); }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #e2e8f0; padding-bottom: 20px; margin-bottom: 24px; }
    .brand { font-size: 20px; font-weight: 700; color: #0f172a; }
    .sub { font-size: 12px; color: #0d9488; font-weight: 600; margin-top: 2px; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; background: #dcfce7; color: #166534; font-size: 11px; font-weight: 700; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px; font-size: 13px; }
    .label { font-size: 11px; text-transform: uppercase; color: #64748b; letter-spacing: 0.04em; margin-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 24px; font-size: 13px; }
    th { text-align: left; font-size: 11px; text-transform: uppercase; color: #64748b; border-bottom: 1px solid #e2e8f0; padding: 10px 8px; }
    td { padding: 12px 8px; border-bottom: 1px solid #f1f5f9; }
    .right { text-align: right; }
    .totals { max-width: 280px; margin-left: auto; font-size: 13px; }
    .totals-row { display: flex; justify-content: space-between; padding: 6px 0; }
    .totals-final { font-size: 16px; font-weight: 700; border-top: 2px solid #0f172a; padding-top: 10px; margin-top: 6px; }
    .footer { margin-top: 28px; padding-top: 16px; border-top: 1px dashed #cbd5e1; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
    @media print { body { background: #fff; padding: 0; } .sheet { border: none; box-shadow: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <div class="brand">${escapeHtml(issuer)}</div>
        <div class="sub">Official Payment Receipt</div>
      </div>
      <div style="text-align:right">
        <span class="badge">PAID</span>
        <div style="font-size:12px; margin-top:8px; font-weight:600;">#${escapeHtml(input.receiptNumber)}</div>
        <div style="font-size:12px; color:#64748b;">Date: ${escapeHtml(input.issueDate)}</div>
      </div>
    </div>
    <div class="grid">
      <div>
        <div class="label">Billed To</div>
        <div style="font-weight:600;">${escapeHtml(input.clientName || "Client")}</div>
        ${input.clientEmail ? `<div style="color:#475569;">${escapeHtml(input.clientEmail)}</div>` : ""}
      </div>
      <div>
        <div class="label">Payment Details</div>
        <div>Method: <strong>${escapeHtml(input.paymentMethod)}</strong></div>
        ${input.referenceNumber ? `<div>Ref: <code>${escapeHtml(input.referenceNumber)}</code></div>` : ""}
      </div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Project / Deliverable</th>
          <th class="right">Amount (${escapeHtml(input.currency)})</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>${escapeHtml(input.projectName)}</td>
          <td class="right">${subtotal.toFixed(2)}</td>
        </tr>
      </tbody>
    </table>
    <div class="totals">
      <div class="totals-row"><span>Subtotal</span><span>${escapeHtml(input.currency)} ${subtotal.toFixed(2)}</span></div>
      ${
        taxPercent > 0
          ? `<div class="totals-row"><span>Tax / GST (${taxPercent}%)</span><span>${escapeHtml(input.currency)} ${taxAmount.toFixed(2)}</span></div>`
          : ""
      }
      <div class="totals-row totals-final"><span>Total Paid</span><span>${escapeHtml(input.currency)} ${total.toFixed(2)}</span></div>
    </div>
    ${input.notes ? `<p style="font-size:12px; color:#475569; margin-top:20px;">Notes: ${escapeHtml(input.notes)}</p>` : ""}
    <div class="footer">
      <span>Generated by Cauldron · Fernace Lab</span>
      <span>Thank you for your business!</span>
    </div>
  </div>
</body>
</html>`;
}
