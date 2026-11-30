import { describe, expect, it } from "vitest";
import { DB_PROVIDERS_CATALOG } from "@/services/database/dbProvidersCatalog";

describe("Database Providers Catalog", () => {
  it("contains all 5 database categories with unique IDs and starter template files", () => {
    const ids = new Set(DB_PROVIDERS_CATALOG.map((p) => p.id));
    expect(ids.size).toBe(DB_PROVIDERS_CATALOG.length);

    const categories = new Set(DB_PROVIDERS_CATALOG.map((p) => p.category));
    expect(categories.has("Relational SQL")).toBe(true);
    expect(categories.has("NoSQL / Document")).toBe(true);
    expect(categories.has("In-Memory / Cache")).toBe(true);
    expect(categories.has("Analytical / OLAP")).toBe(true);
    expect(categories.has("Vector / AI")).toBe(true);

    for (const p of DB_PROVIDERS_CATALOG) {
      expect(p.templateFiles.length).toBeGreaterThanOrEqual(1);
      expect(p.setupSteps.length).toBeGreaterThanOrEqual(1);
    }
  });
});
