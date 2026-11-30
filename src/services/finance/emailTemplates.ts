export interface PaymentEmailTemplateInput {
  clientName: string;
  projectOrDescription: string;
  amount: number;
  currency: string;
  paymentUrl: string;
  providerLabel: string;
  customNote?: string;
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildPaymentLinkEmailHtml(input: PaymentEmailTemplateInput): string {
  const client = esc(input.clientName || "there");
  const desc = esc(input.projectOrDescription || "Project Milestone");
  const url = esc(input.paymentUrl);
  const amt = `${esc(input.currency)} ${input.amount.toFixed(2)}`;
  const note = input.customNote?.trim()
    ? `<p style="font-size:13px;color:#475569;margin:14px 0 0;">${esc(input.customNote.trim())}</p>`
    : "";

  return `<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Inter','Segoe UI',sans-serif;color:#0f172a;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e4e4e7;border-radius:14px;overflow:hidden;">
    <div style="background:#09090b;padding:20px 28px;border-bottom:1px solid #27272a;">
      <div style="font-size:17px;font-weight:700;color:#ffffff;">Fernace Lab</div>
      <div style="font-size:12px;color:#2dd4bf;font-weight:600;margin-top:2px;">Cauldron Billing</div>
    </div>
    <div style="padding:28px;">
      <p style="font-size:14px;margin:0 0 12px;">Hi ${client},</p>
      <p style="font-size:14px;color:#3f3f46;line-height:1.5;margin:0 0 20px;">
        Please use the secure ${esc(input.providerLabel)} payment link below for <strong>${desc}</strong>.
      </p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px 20px;margin-bottom:22px;">
        <div style="font-size:11px;text-transform:uppercase;color:#64748b;letter-spacing:0.05em;">Amount Due</div>
        <div style="font-size:24px;font-weight:700;color:#0f172a;margin-top:4px;">${amt}</div>
      </div>
      <a href="${url}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 24px;border-radius:8px;">
        Pay Securely Now
      </a>
      ${note}
      <p style="font-size:11px;color:#71717a;margin:22px 0 0;word-break:break-all;">
        Direct link: <a href="${url}" style="color:#2563eb;">${url}</a>
      </p>
    </div>
    <div style="padding:14px 28px;background:#fafafa;border-top:1px solid #e4e4e7;font-size:11px;color:#71717a;">
      Sent via Cauldron · Fernace Lab
    </div>
  </div>
</body>
</html>`;
}
