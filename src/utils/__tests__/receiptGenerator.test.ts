import { describe, expect, it } from "vitest";
import { buildFernaceReceiptHtml, calculateReceiptTotals } from "@/services/finance/receiptGenerator";
import { buildPaymentLinkEmailHtml } from "@/services/finance/emailTemplates";

describe("receiptGenerator", () => {
  it("computes subtotal, GST/tax, and total accurately", () => {
    const t = calculateReceiptTotals(10000, 18);
    expect(t.taxAmount).toBe(1800);
    expect(t.total).toBe(11800);
  });

  it("renders a branded Fernace Lab HTML payment receipt", () => {
    const html = buildFernaceReceiptHtml({
      receiptNumber: "FL-2026-001",
      issueDate: "2026-11-30",
      clientName: "Acme Corp",
      projectName: "SaaS MVP",
      paymentMethod: "Razorpay Link",
      referenceNumber: "plink_123",
      currency: "INR",
      subtotal: 25000,
      taxPercent: 18,
    });
    expect(html).toContain("Fernace Lab");
    expect(html).toContain("FL-2026-001");
    expect(html).toContain("INR 29500.00");
  });

  it("renders a branded Fernace Lab payment link email template", () => {
    const emailHtml = buildPaymentLinkEmailHtml({
      clientName: "Rohan",
      projectOrDescription: "Milestone 1 API",
      amount: 15000,
      currency: "INR",
      paymentUrl: "https://payments.cashfree.com/links/abc",
      providerLabel: "Cashfree",
    });
    expect(emailHtml).toContain("Fernace Lab");
    expect(emailHtml).toContain("Pay Securely Now");
    expect(emailHtml).toContain("https://payments.cashfree.com/links/abc");
  });
});
