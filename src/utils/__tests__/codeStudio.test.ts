import { describe, expect, it } from "vitest";
import { parseCodeStudioAiResponse } from "@/services/coding/codeStudioHelper";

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
});
