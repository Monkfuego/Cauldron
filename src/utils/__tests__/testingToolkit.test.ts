import { describe, expect, it } from "vitest";
import {
  evaluateAssertions,
  exportPostmanCollection,
  importPostmanCollection,
  interpolateEnvVars,
} from "@/services/testing/postmanHelper";

describe("Testing Lab & Postman Integration", () => {
  it("interpolates {{variables}} in URLs and headers", () => {
    const out = interpolateEnvVars("{{baseUrl}}/users/{{id}}", {
      baseUrl: "https://api.example.com",
      id: "42",
    });
    expect(out).toBe("https://api.example.com/users/42");
  });

  it("evaluates HTTP status, JSON key, and latency assertions", () => {
    const results = evaluateAssertions(
      [
        { id: "1", type: "status_equals", expected: "200" },
        { id: "2", type: "json_key_exists", expected: "user.name" },
        { id: "3", type: "latency_lt", expected: "500" },
      ],
      { status: 200, duration_ms: 120, body: '{"user":{"name":"Alice"}}' }
    );
    expect(results.every((r) => r.passed)).toBe(true);
  });

  it("imports and exports Postman Collection v2.1 JSON cleanly", () => {
    const samplePostman = JSON.stringify({
      info: { name: "Surgical API" },
      item: [
        {
          name: "Products",
          item: [
            {
              name: "List Products",
              request: {
                method: "GET",
                url: { raw: "{{baseUrl}}/products" },
                header: [{ key: "Accept", value: "application/json" }],
              },
            },
          ],
        },
      ],
    });
    const imported = importPostmanCollection(samplePostman);
    expect(imported.collectionName).toBe("Surgical API");
    expect(imported.requests).toHaveLength(1);
    expect(imported.requests[0].folder).toBe("Products");

    const exported = JSON.parse(exportPostmanCollection("Surgical API", imported.requests));
    expect(exported.info.schema).toContain("v2.1.0");
    expect(exported.item[0].name).toBe("List Products");
  });
});
