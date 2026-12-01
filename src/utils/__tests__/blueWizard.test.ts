import { describe, expect, it } from "vitest";
import {
  evaluateCommandGuardrail,
  generateSvgIllustrationAsset,
  isSimpleGreetingOrChitChat,
  optimizeWizardQuery,
} from "@/services/ai/blueWizardEngine";

describe("blueWizardEngine", () => {
  it("routes greetings to chat and real build prompts to build", () => {
    expect(isSimpleGreetingOrChitChat("hi")).toBe(true);
    expect(isSimpleGreetingOrChitChat("hello!")).toBe(true);
    expect(isSimpleGreetingOrChitChat("Build a FastAPI SaaS portal")).toBe(false);
  });
  it("optimizes queries and detects full-stack domain tags", () => {
    const res = optimizeWizardQuery(
      "Build a React   dashboard with FastAPI backend, Docker, and pytest suite",
      ["package.json", "src/main.py"],
      "thinking",
    );
    expect(res.detectedTags).toContain("frontend");
    expect(res.detectedTags).toContain("backend");
    expect(res.detectedTags).toContain("containers");
    expect(res.detectedTags).toContain("testing");
    expect(res.optimized).toContain("[Mode:thinking|");
  });

  it("enforces sandbox command guardrails", () => {
    expect(evaluateCommandGuardrail("pytest -q").level).toBe("safe");
    expect(evaluateCommandGuardrail("docker compose up -d").level).toBe("elevated");
    expect(evaluateCommandGuardrail("rm -rf /").level).toBe("blocked");
  });

  it("generates valid SVG illustration assets", () => {
    const svg = generateSvgIllustrationAsset("MedSupply Hero", "#38bdf8");
    expect(svg).toContain("<svg");
    expect(svg).toContain("MedSupply Hero");
  });
});
