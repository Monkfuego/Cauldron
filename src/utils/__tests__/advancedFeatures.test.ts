import { describe, expect, it } from "vitest";
import { parseDelimitedText, SAMPLE_CHURN_CSV } from "@/services/ml/etlEngine";
import { runSqlOnDataset } from "@/utils/sqlCsvEngine";
import { exportShareableIntakeHtml, parseClientIntakeResponseJson } from "@/utils/pdfAndPortalExport";

describe("SQL CSV Engine & Shareable Client Intake", () => {
  it("runs SELECT, WHERE, GROUP BY, and aggregates on CSV datasets", () => {
    const ds = parseDelimitedText(SAMPLE_CHURN_CSV);
    const res = runSqlOnDataset(
      ds,
      "SELECT contract_type, COUNT(*) AS total, AVG(monthly_charges) AS avg_charge FROM dataset GROUP BY contract_type ORDER BY total DESC"
    );
    expect(res.columns).toEqual(["contract_type", "total", "avg_charge"]);
    expect(res.rows.length).toBe(3);
    expect(res.rows[0][0]).toBe("Monthly");
    expect(Number(res.rows[0][1])).toBe(8);
  });

  it("filters rows with WHERE and LIMIT", () => {
    const ds = parseDelimitedText(SAMPLE_CHURN_CSV);
    const res = runSqlOnDataset(
      ds,
      "SELECT customer_id, tenure_months FROM dataset WHERE churned = 'Yes' AND tenure_months >= 3 LIMIT 3"
    );
    expect(res.rows.length).toBe(3);
  });

  it("generates standalone shareable HTML intake form and parses client JSON response", () => {
    const html = exportShareableIntakeHtml("form_1", {
      title: "Website Intake",
      description: "Tell us about your business",
      fields: [{ key: "business", label: "Business Name", type: "text", required: true }],
    });
    expect(html).toContain("Website Intake");
    expect(html).toContain("Download Completed Response (.json)");

    const parsed = parseClientIntakeResponseJson(
      JSON.stringify({ submittedBy: "Rohan", responses: { business: "MedCore" } })
    );
    expect(parsed.submittedBy).toBe("Rohan");
    expect(parsed.responses.business).toBe("MedCore");
  });
});
