import { describe, expect, it } from "vitest";
import { isFieldVisible, validateDynamicForm } from "@/features/forms/DynamicFormRenderer";
import { convertCurrency, formatCurrency, slugify } from "@/utils/format";
import type { DynamicFormSchema } from "@/types";

describe("DynamicFormRenderer logic", () => {
  const schema: DynamicFormSchema = {
    title: "Website Intake",
    description: "Test",
    fields: [
      { key: "business_name", label: "Business Name", type: "text", required: true },
      { key: "email", label: "Email", type: "email", required: true },
      { key: "has_domain", label: "Has Domain", type: "select", required: true, options: ["Yes", "No"] },
      {
        key: "domain_url",
        label: "Domain URL",
        type: "url",
        required: true,
        condition: { field_key: "has_domain", operator: "equals", value: "Yes" },
      },
    ],
  };

  it("hides conditional fields when condition is not met and skips their validation", () => {
    const values = {
      business_name: "MedCore Supplies",
      email: "ops@medcore.example",
      has_domain: "No",
    };
    expect(isFieldVisible(schema.fields[3], values)).toBe(false);
    const { errors } = validateDynamicForm(schema, values);
    expect(errors).toEqual({});
  });

  it("validates conditional fields when condition is met", () => {
    const values = {
      business_name: "MedCore Supplies",
      email: "ops@medcore.example",
      has_domain: "Yes",
      domain_url: "not-a-url",
    };
    expect(isFieldVisible(schema.fields[3], values)).toBe(true);
    const { errors } = validateDynamicForm(schema, values);
    expect(errors.domain_url).toBeDefined();
  });
});

describe("Format utilities", () => {
  it("formats INR currency without decimals", () => {
    const formatted = formatCurrency(150000, "INR");
    expect(formatted).toContain("1,50,000");
  });

  it("converts numeric values when currency changes instead of only swapping sign", () => {
    expect(convertCurrency(85000, "INR", "USD")).toBe(1000);
    expect(convertCurrency(1000, "USD", "INR")).toBe(85000);
    expect(convertCurrency(5000, "INR", "INR")).toBe(5000);
  });

  it("slugifies project names cleanly", () => {
    expect(slugify("MedCore Surgical Supplies!")).toBe("medcore-surgical-supplies");
  });
});
