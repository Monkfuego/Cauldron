export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";

export interface HttpAssertion {
  id: string;
  type: "status_equals" | "status_lt" | "body_contains" | "json_key_exists" | "latency_lt";
  expected: string;
}

export interface HttpSavedRequest {
  id: string;
  name: string;
  folder?: string;
  method: HttpMethod;
  url: string;
  headers: { key: string; value: string; enabled: boolean }[];
  body: string;
  assertions: HttpAssertion[];
}

export interface AssertionResult {
  assertionId: string;
  label: string;
  passed: boolean;
  actual: string;
}

export function interpolateEnvVars(input: string, env: Record<string, string>): string {
  return input.replace(/\{\{([a-zA-Z0-9_.-]+)\}\}/g, (match, key) => {
    return key in env ? env[key] : match;
  });
}

export function evaluateAssertions(
  assertions: HttpAssertion[],
  resp: { status: number; duration_ms: number; body: string }
): AssertionResult[] {
  return assertions.map((a) => {
    if (a.type === "status_equals") {
      const target = Number(a.expected);
      return {
        assertionId: a.id,
        label: `Status == ${a.expected}`,
        passed: resp.status === target,
        actual: String(resp.status),
      };
    }
    if (a.type === "status_lt") {
      const target = Number(a.expected);
      return {
        assertionId: a.id,
        label: `Status < ${a.expected}`,
        passed: resp.status < target,
        actual: String(resp.status),
      };
    }
    if (a.type === "latency_lt") {
      const target = Number(a.expected);
      return {
        assertionId: a.id,
        label: `Latency < ${a.expected} ms`,
        passed: resp.duration_ms < target,
        actual: `${resp.duration_ms} ms`,
      };
    }
    if (a.type === "body_contains") {
      return {
        assertionId: a.id,
        label: `Body contains "${a.expected}"`,
        passed: resp.body.includes(a.expected),
        actual: resp.body.includes(a.expected) ? "Found" : "Not found",
      };
    }
    // json_key_exists (supports dot notation e.g. data.user.id)
    try {
      const parsed = JSON.parse(resp.body) as Record<string, unknown>;
      const parts = a.expected.split(".");
      let curr: unknown = parsed;
      let exists = true;
      for (const p of parts) {
        if (curr && typeof curr === "object" && p in (curr as Record<string, unknown>)) {
          curr = (curr as Record<string, unknown>)[p];
        } else {
          exists = false;
          break;
        }
      }
      return {
        assertionId: a.id,
        label: `JSON key "${a.expected}" exists`,
        passed: exists,
        actual: exists ? "Present" : "Missing",
      };
    } catch {
      return {
        assertionId: a.id,
        label: `JSON key "${a.expected}" exists`,
        passed: false,
        actual: "Response is not valid JSON",
      };
    }
  });
}

interface PostmanItem {
  name?: string;
  item?: PostmanItem[];
  request?: {
    method?: string;
    header?: { key?: string; value?: string; disabled?: boolean }[];
    url?: string | { raw?: string };
    body?: { mode?: string; raw?: string };
    auth?: {
      type?: string;
      bearer?: { key?: string; value?: string }[];
    };
  };
}

export function importPostmanCollection(jsonText: string): {
  collectionName: string;
  requests: HttpSavedRequest[];
} {
  const parsed = JSON.parse(jsonText) as {
    info?: { name?: string };
    item?: PostmanItem[];
  };
  const collectionName = parsed.info?.name || "Imported Postman Collection";
  const requests: HttpSavedRequest[] = [];

  const walk = (items: PostmanItem[], folderPrefix = "") => {
    for (const item of items) {
      if (Array.isArray(item.item)) {
        walk(item.item, folderPrefix ? `${folderPrefix}/${item.name ?? "Folder"}` : (item.name ?? "Folder"));
        continue;
      }
      if (!item.request) continue;
      const rawUrl =
        typeof item.request.url === "string"
          ? item.request.url
          : item.request.url?.raw ?? "";
      const method = (item.request.method?.toUpperCase() || "GET") as HttpMethod;
      const headers = (item.request.header ?? []).map((h) => ({
        key: h.key ?? "",
        value: h.value ?? "",
        enabled: !h.disabled,
      }));
      if (item.request.auth?.type === "bearer") {
        const token = item.request.auth.bearer?.find((b) => b.key === "token")?.value ?? "{{token}}";
        headers.push({ key: "Authorization", value: `Bearer ${token}`, enabled: true });
      }
      requests.push({
        id: `pm_${crypto.randomUUID().slice(0, 8)}`,
        name: item.name || `${method} ${rawUrl}`,
        folder: folderPrefix || undefined,
        method,
        url: rawUrl,
        headers,
        body: item.request.body?.raw ?? "",
        assertions: [{ id: `as_${crypto.randomUUID().slice(0, 6)}`, type: "status_lt", expected: "400" }],
      });
    }
  };

  if (Array.isArray(parsed.item)) {
    walk(parsed.item);
  }
  return { collectionName, requests };
}

export function exportPostmanCollection(
  collectionName: string,
  requests: HttpSavedRequest[]
): string {
  const payload = {
    info: {
      _postman_id: crypto.randomUUID(),
      name: collectionName,
      schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    item: requests.map((r) => ({
      name: r.name,
      request: {
        method: r.method,
        header: r.headers
          .filter((h) => h.key.trim().length > 0)
          .map((h) => ({ key: h.key, value: h.value, disabled: !h.enabled })),
        url: { raw: r.url },
        ...(r.body.trim()
          ? {
              body: {
                mode: "raw",
                raw: r.body,
                options: { raw: { language: "json" } },
              },
            }
          : {}),
      },
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export interface TestTypeSpec {
  id: string;
  name: string;
  scope: string;
  tools: string[];
  whenToRun: string;
  keyMetrics: string[];
  checklistItems: { title: string; description: string; expected_result: string }[];
}

export const TEST_TYPES_CATALOG: TestTypeSpec[] = [
  {
    id: "unit",
    name: "Unit Testing",
    scope: "Isolated functions, reducers, schemas, validators, and business logic",
    tools: ["Vitest", "Jest", "Pytest", "cargo test"],
    whenToRun: "On every save / pre-commit / CI push",
    keyMetrics: ["Pass Rate (100%)", "Line/Branch Coverage (>=80%)", "Execution < 5s"],
    checklistItems: [
      { title: "Core business logic unit tests pass", description: "Verify edge cases, nulls, and boundary values", expected_result: "100% unit tests green" },
      { title: "Schema & validation tests pass", description: "Verify Zod/Pydantic/Serde rejects malformed input", expected_result: "Invalid payloads rejected cleanly" },
    ],
  },
  {
    id: "api_integration",
    name: "API & Integration Testing",
    scope: "HTTP endpoints, database queries, auth middleware, and external webhooks",
    tools: ["Cauldron HTTP Toolkit", "Postman / Newman", "Supertest", "httpx + Pytest"],
    whenToRun: "After backend/DB changes and before staging deploy",
    keyMetrics: ["Status Code Contracts", "Response Schema Match", "P95 Latency"],
    checklistItems: [
      { title: "Auth & RBAC endpoints enforce 401/403", description: "Test unauthenticated and unauthorized roles", expected_result: "Protected routes reject invalid tokens" },
      { title: "CRUD + DB persistence verified", description: "Create, read, update, delete round-trip against SQLite/Postgres", expected_result: "Data persists across restarts" },
    ],
  },
  {
    id: "e2e",
    name: "End-to-End (E2E) UI Testing",
    scope: "Full user journeys in a real browser/webview (signup, checkout, forms)",
    tools: ["Playwright", "Cypress", "WebdriverIO"],
    whenToRun: "Before client demo / production release",
    keyMetrics: ["Critical Path Pass Rate", "Zero Console/Network 500s"],
    checklistItems: [
      { title: "Critical user flows pass in Playwright", description: "Test login, form submission, and checkout/primary flow", expected_result: "All E2E specs pass across desktop & mobile" },
    ],
  },
  {
    id: "load_perf",
    name: "Performance & Load Testing",
    scope: "Throughput, concurrency, memory leaks, and Lighthouse/Web Vitals",
    tools: ["k6", "Locust", "Artillery", "Lighthouse"],
    whenToRun: "Before high-traffic launches or SLA sign-off",
    keyMetrics: ["P95 / P99 Latency", "Requests/sec", "Error Rate (<0.1%)", "LCP < 2.5s"],
    checklistItems: [
      { title: "Load test meets P95 latency SLA", description: "Simulate expected peak concurrent users with k6/Locust", expected_result: "Error rate < 0.5% under peak load" },
    ],
  },
  {
    id: "security",
    name: "Security & OWASP Validation",
    scope: "SQLi, XSS, CORS, secret exposure, rate limiting, and path traversal",
    tools: ["OWASP ZAP", "npm audit", "cargo audit", "pip-audit"],
    whenToRun: "Before every client handover",
    keyMetrics: ["Zero Critical/High CVEs", "Zero Leaked Secrets"],
    checklistItems: [
      { title: "Dependency vulnerability scan clean", description: "Run npm audit / cargo audit / pip-audit", expected_result: "No unmitigated critical/high CVEs" },
      { title: "Secrets & API keys excluded from repo/frontend", description: "Verify .env and credentials are not in bundle or git", expected_result: "Zero secrets exposed" },
    ],
  },
];
