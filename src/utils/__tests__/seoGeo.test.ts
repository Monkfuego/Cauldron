import { describe, expect, it } from "vitest";
import { generateSeoGeoPack } from "@/services/hosting/seoGeoGenerator";

describe("seoGeoGenerator", () => {
  it("generates llms.txt, AI-ready robots.txt, sitemap.xml, and FAQPage JSON-LD", () => {
    const files = generateSeoGeoPack({
      projectName: "Furnace Co",
      description: "Industrial thermal heating and furnace engineering platform.",
      siteUrl: "https://furnace.example.com/",
    });
    const map = Object.fromEntries(files.map((f) => [f.relative_path, f.content]));

    expect(map["public/llms.txt"]).toContain("# Furnace Co");
    expect(map["public/llms.txt"]).toContain("https://furnace.example.com");
    expect(map["public/robots.txt"]).toContain("OAI-SearchBot");
    expect(map["public/robots.txt"]).toContain("PerplexityBot");
    expect(map["public/robots.txt"]).toContain("ClaudeBot");
    expect(map["public/sitemap.xml"]).toContain("<loc>https://furnace.example.com/</loc>");
    const schema = JSON.parse(map["public/seo-schema.json"]);
    expect(schema["@graph"].some((n: { "@type": string }) => n["@type"] === "FAQPage")).toBe(true);
    expect(map["seo/meta-head-snippet.html"]).toContain('application/ld+json');
  });
});
