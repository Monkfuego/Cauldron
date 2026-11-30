import { describe, expect, it } from "vitest";
import {
  APP_STACKS_CATALOG,
  generateOpenApiSpec,
  serializeEnvVarsToDotEnv,
} from "@/services/stacks/appStacksCatalog";

describe("App Stack Studio, OpenAPI & .env Vault", () => {
  it("contains Mobile/Desktop, Auth/Payments, and CI/CD/Terraform templates", () => {
    const groups = new Set(APP_STACKS_CATALOG.map((s) => s.group));
    expect(groups.has("mobile_desktop")).toBe(true);
    expect(groups.has("auth_billing")).toBe(true);
    expect(groups.has("cicd_iac")).toBe(true);
    expect(APP_STACKS_CATALOG.some((s) => s.id === "pay_razorpay_inr")).toBe(true);
  });

  it("generates valid OpenAPI 3.1 JSON spec", () => {
    const raw = generateOpenApiSpec("Test API", "1.0.0", [
      { method: "GET", path: "/api/health", status: 200, summary: "Health", body: '{"ok":true}' },
    ]);
    const parsed = JSON.parse(raw);
    expect(parsed.openapi).toBe("3.1.0");
    expect(parsed.paths["/api/health"].get.responses["200"].content["application/json"].example.ok).toBe(true);
  });

  it("serializes .env variables cleanly", () => {
    const out = serializeEnvVarsToDotEnv([
      { var_key: "PORT", var_value: "8000" },
      { var_key: "JWT_SECRET", var_value: "abc" },
    ]);
    expect(out).toBe("PORT=8000\nJWT_SECRET=abc\n");
  });
});
