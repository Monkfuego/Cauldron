import { describe, expect, it } from "vitest";
import { FAMOUS_COMPANY_ARCHITECTURES } from "@/services/architecture/companyArchitectures";
import { APP_SCAFFOLDER_TEMPLATES } from "@/services/coding/appScaffolderCatalog";
import { SYSTEM_DESIGN_TEMPLATES } from "@/services/architecture/workflowBoardEngine";

describe("companyArchitectures & appScaffolder", () => {
  it("provides 30 famous company system design architectures and 40 full end-to-end templates", () => {
    expect(FAMOUS_COMPANY_ARCHITECTURES.length).toBe(30);
    expect(SYSTEM_DESIGN_TEMPLATES.length).toBeGreaterThanOrEqual(40);
    for (const tpl of SYSTEM_DESIGN_TEMPLATES) {
      expect(tpl.nodes.length).toBeGreaterThanOrEqual(7);
      expect(tpl.edges.length).toBeGreaterThanOrEqual(6);
    }
  });

  it("provides complete runnable app scaffolder templates", () => {
    expect(APP_SCAFFOLDER_TEMPLATES.length).toBeGreaterThanOrEqual(4);
    const reactApp = APP_SCAFFOLDER_TEMPLATES.find((t) => t.id === "react-vite-app")!;
    expect(reactApp.files.some((f) => f.relative_path === "package.json")).toBe(true);
    expect(reactApp.files.some((f) => f.relative_path === "src/App.tsx")).toBe(true);
  });
});
