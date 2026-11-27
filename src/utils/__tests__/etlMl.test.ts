import { describe, expect, it } from "vitest";
import {
  applyEtlPipeline,
  parseDelimitedText,
  parseJsonlOrJson,
  profileDataset,
  runMlBenchmark,
  SAMPLE_CHURN_CSV,
} from "@/services/ml/etlEngine";

describe("ETL Engine & ML Benchmark Test Bench", () => {
  it("parses CSV and profiles numeric, categorical, and datetime columns", () => {
    const ds = parseDelimitedText(SAMPLE_CHURN_CSV, "churn.csv");
    expect(ds.rows.length).toBe(16);
    expect(ds.headers).toContain("churned");

    const profile = profileDataset(ds);
    expect(profile.rowCount).toBe(16);
    const tenureCol = profile.columns.find((c) => c.name === "tenure_months");
    expect(tenureCol?.inferredType).toBe("numeric");
    expect(tenureCol?.min).toBe(1);
    const dateCol = profile.columns.find((c) => c.name === "signup_date");
    expect(dateCol?.inferredType).toBe("datetime");
  });

  it("applies ETL feature extraction steps (drop column, date parts, one-hot)", () => {
    const ds = parseDelimitedText(SAMPLE_CHURN_CSV);
    const transformed = applyEtlPipeline(ds, [
      { id: "1", type: "drop_columns", columns: ["customer_id"] },
      { id: "2", type: "extract_date_parts", column: "signup_date" },
      { id: "3", type: "one_hot_encode", column: "contract_type" },
    ]);

    expect(transformed.headers).not.toContain("customer_id");
    expect(transformed.headers).toContain("signup_date_year");
    expect(transformed.headers).toContain("signup_date_month");
    expect(transformed.headers).toContain("contract_type_Monthly");
  });

  it("parses JSONL datasets", () => {
    const ds = parseJsonlOrJson('{"a": 1, "b": "x"}\n{"a": 2, "b": "y"}', "test.jsonl");
    expect(ds.rows.length).toBe(2);
    expect(ds.headers).toEqual(["a", "b"]);
  });

  it("runs real classification benchmark on churn dataset", () => {
    const ds = applyEtlPipeline(parseDelimitedText(SAMPLE_CHURN_CSV), [
      { id: "1", type: "drop_columns", columns: ["customer_id", "signup_date"] },
    ]);
    const report = runMlBenchmark(ds, "classification", "churned", 0.75);
    expect(report.results.length).toBeGreaterThanOrEqual(4);
    expect(report.results[0].metrics.Accuracy).toBeGreaterThanOrEqual(0);
    expect(report.results[0].confusionMatrix?.labels.length).toBe(2);
  });
});
