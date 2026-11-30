import { describe, expect, it } from "vitest";
import {
  analyzeArchitectureLocally,
  generateStarterCodeFromBoard,
  simulateWorkflowExecution,
  SYSTEM_DESIGN_TEMPLATES,
} from "@/services/architecture/workflowBoardEngine";

describe("System Design & n8n Workflow Board Engine", () => {
  it("validates all 6 built-in system design templates pass DAG simulation", () => {
    expect(SYSTEM_DESIGN_TEMPLATES.length).toBeGreaterThanOrEqual(6);
    for (const tpl of SYSTEM_DESIGN_TEMPLATES) {
      const sim = simulateWorkflowExecution(tpl.nodes, tpl.edges);
      expect(sim.passed).toBe(true);
      expect(sim.hasCycle).toBe(false);
      expect(sim.executionOrder.length).toBe(tpl.nodes.length);
    }
  });

  it("detects cycles in workflow graphs", () => {
    const tpl = SYSTEM_DESIGN_TEMPLATES[0];
    const cyclicEdges = [
      ...tpl.edges,
      { id: "cycle", source: tpl.nodes[tpl.nodes.length - 1].id, target: tpl.nodes[0].id },
    ];
    const sim = simulateWorkflowExecution(tpl.nodes, cyclicEdges);
    expect(sim.hasCycle).toBe(true);
    expect(sim.passed).toBe(false);
  });

  it("predicts bottleneck RPS, latency, and fault risks locally", () => {
    const saas = SYSTEM_DESIGN_TEMPLATES[0];
    const analysis = analyzeArchitectureLocally(saas.nodes, saas.edges, 5000);
    expect(analysis.predictedMaxRps).toBe(1200);
    expect(analysis.bottleneckNode).toBe("PostgreSQL Primary");
    expect(analysis.faultRisks.some((f) => f.includes("Bottleneck"))).toBe(true);
  });

  it("generates docker-compose and backend starter code from board nodes", () => {
    const saas = SYSTEM_DESIGN_TEMPLATES[0];
    const files = generateStarterCodeFromBoard(saas.name, saas.nodes, saas.edges);
    const paths = files.map((f) => f.relative_path);
    expect(paths).toContain("04_Development/docker-compose.yml");
    expect(paths).toContain("04_Development/Backend/workflow.ts");
    const compose = files.find((f) => f.relative_path.endsWith("docker-compose.yml"))?.content ?? "";
    expect(compose).toContain("postgres:");
    expect(compose).toContain("redis:");
  });
});
