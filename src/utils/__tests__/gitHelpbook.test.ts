import { describe, expect, it } from "vitest";
import { filterGitHelpbook, GIT_HELPBOOK_ENTRIES } from "@/services/github/gitHelpbookCatalog";

describe("gitHelpbookCatalog", () => {
  it("contains rich Git & GitHub CLI guidance entries", () => {
    expect(GIT_HELPBOOK_ENTRIES.length).toBeGreaterThanOrEqual(10);
  });

  it("filters situations by keyword and category", () => {
    const undo = filterGitHelpbook("undo");
    expect(undo.length).toBeGreaterThanOrEqual(2);
    const gh = filterGitHelpbook("pr", "GitHub CLI");
    expect(gh.some((e) => e.commands.some((c) => c.includes("gh pr create")))).toBe(true);
  });
});
