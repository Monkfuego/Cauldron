export interface SeoGeoFile {
  relative_path: string;
  content: string;
}

export interface SeoGeoOptions {
  projectName: string;
  description: string;
  siteUrl?: string;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Generates traditional SEO + AI SEO (GEO / Answer Engine Optimization) files:
 * public/llms.txt, public/robots.txt, public/sitemap.xml, public/seo-schema.json,
 * and seo/meta-head-snippet.html.
 */
export function generateSeoGeoPack(opts: SeoGeoOptions): SeoGeoFile[] {
  const name = opts.projectName.trim() || "Cauldron Project";
  const desc =
    opts.description.trim() ||
    `${name} is a modern web platform engineered for reliability, fast performance, and seamless user workflows.`;
  const baseUrl = (opts.siteUrl?.trim() || "https://example.com").replace(/\/+$/, "");
  const today = new Date().toISOString().slice(0, 10);

  const llmsTxt = `# ${name}

> ${desc}

## Key Facts
- Product: ${name}
- Canonical URL: ${baseUrl}
- Documentation & Specs: ${baseUrl}/docs
- Sitemap: ${baseUrl}/sitemap.xml

## Core Capabilities
- Structured semantic pages with clear entity definitions and concise answers
- Fast static/SSR delivery with clean canonical URLs and schema.org metadata
- Verifiable FAQ and product specifications for search and AI answer engines
`;

  const robotsTxt = `User-agent: *
Allow: /

# Search Engines
User-agent: Googlebot
Allow: /

User-agent: Bingbot
Allow: /

# AI Search & Answer Engines (GEO)
User-agent: OAI-SearchBot
Allow: /

User-agent: GPTBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: Applebot-Extended
Allow: /

Sitemap: ${baseUrl}/sitemap.xml
`;

  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${escapeXml(baseUrl)}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${escapeXml(baseUrl)}/llms.txt</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
</urlset>
`;

  const schemaJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        name,
        url: baseUrl,
        description: desc,
      },
      {
        "@type": "SoftwareApplication",
        name,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        description: desc,
        url: baseUrl,
      },
      {
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: `What is ${name}?`,
            acceptedAnswer: {
              "@type": "Answer",
              text: desc,
            },
          },
          {
            "@type": "Question",
            name: `How do I get started with ${name}?`,
            acceptedAnswer: {
              "@type": "Answer",
              text: `Visit ${baseUrl} to explore features, documentation, and onboarding.`,
            },
          },
        ],
      },
    ],
  };

  const schemaStr = JSON.stringify(schemaJsonLd, null, 2);
  const headSnippet = `<!-- SEO & AI SEO (GEO) Head Tags for ${name} -->
<title>${name}</title>
<meta name="description" content="${desc.replace(/"/g, "&quot;")}" />
<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large" />
<link rel="canonical" href="${baseUrl}/" />
<meta property="og:type" content="website" />
<meta property="og:title" content="${name.replace(/"/g, "&quot;")}" />
<meta property="og:description" content="${desc.replace(/"/g, "&quot;")}" />
<meta property="og:url" content="${baseUrl}/" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${name.replace(/"/g, "&quot;")}" />
<meta name="twitter:description" content="${desc.replace(/"/g, "&quot;")}" />
<script type="application/ld+json">
${schemaStr}
</script>
`;

  return [
    { relative_path: "public/llms.txt", content: llmsTxt },
    { relative_path: "public/robots.txt", content: robotsTxt },
    { relative_path: "public/sitemap.xml", content: sitemapXml },
    { relative_path: "public/seo-schema.json", content: schemaStr },
    { relative_path: "seo/meta-head-snippet.html", content: headSnippet },
  ];
}
