import { describe, expect, it } from "vitest";
import {
  buildLivePreviewHtml,
  DEFAULT_PREVIEW_HTML,
  DEVICE_PRESETS,
  FRONTEND_DESIGN_PATTERNS,
} from "@/services/coding/frontendStudioCatalog";

describe("frontendStudioCatalog", () => {
  it("provides phone, tablet, laptop, desktop, and fluid aspect ratio presets", () => {
    expect(DEVICE_PRESETS.map((d) => d.id)).toEqual([
      "desktop",
      "laptop",
      "tablet",
      "phone",
      "responsive",
    ]);
    const phone = DEVICE_PRESETS.find((d) => d.id === "phone");
    expect(phone?.width).toBe(390);
    expect(phone?.height).toBe(844);
  });

  it("injects element selector bridge only when selectMode is enabled", () => {
    const plain = buildLivePreviewHtml(DEFAULT_PREVIEW_HTML, false);
    expect(plain).not.toContain("cauldron:select-element");

    const selectable = buildLivePreviewHtml(DEFAULT_PREVIEW_HTML, true);
    expect(selectable).toContain("cauldron:select-element");
    expect(FRONTEND_DESIGN_PATTERNS.length).toBeGreaterThanOrEqual(4);
  });
});
