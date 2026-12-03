import { describe, expect, it } from "vitest";
import { buildFileTree, isModelUnavailableError, parseCodeStudioAiResponse } from "@/services/coding/codeStudioHelper";

describe("codeStudioHelper", () => {
  it("parses fenced JSON AI coding responses cleanly", () => {
    const raw = `\`\`\`json
{
  "plan_summary": "Created FastAPI health and order endpoints",
  "steps": ["Create app/main.py", "Add pytest suite"],
  "files": [
    {
      "relative_path": "/app/main.py",
      "action": "create",
      "content": "from fastapi import FastAPI\\napp = FastAPI()"
    }
  ],
  "run_command": "pytest"
}
\`\`\``;
    const res = parseCodeStudioAiResponse(raw);
    expect(res.plan_summary).toContain("FastAPI");
    expect(res.steps).toHaveLength(2);
    expect(res.files[0].relative_path).toBe("app/main.py");
    expect(res.run_command).toBe("pytest");
  });

  it("builds a hierarchical folder-first file tree from flat paths", () => {
    const tree = buildFileTree([
      "README.md",
      "src\\main.py",
      "src/agent.py",
      "tests/test_api.py",
      ".vscode/settings.json",
    ]);
    expect(tree.map((n) => `${n.isDir ? "D:" : "F:"}${n.name}`)).toEqual([
      "D:.vscode",
      "D:src",
      "D:tests",
      "F:README.md",
    ]);
    expect(tree[1].children.map((c) => c.name)).toEqual(["agent.py", "main.py"]);
  });

  it("handles conversational chat replies without robotic steps and detects 410 Gone model errors", () => {
    const chatRes = parseCodeStudioAiResponse('{"intent":"chat","reply":"Hey! Ready to help with MedSupply.","steps":["ignore"],"files":[]}');
    expect(chatRes.plan_summary).toBe("Hey! Ready to help with MedSupply.");
    expect(chatRes.steps).toEqual([]);
    expect(isModelUnavailableError('AI provider error (410 Gone): no longer available')).toBe(true);
  });
});
