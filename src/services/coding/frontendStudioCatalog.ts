export type DevicePresetId = "responsive" | "desktop" | "laptop" | "tablet" | "phone";

export interface DevicePreset {
  id: DevicePresetId;
  label: string;
  width: number | null;
  height: number | null;
  aspectLabel: string;
}

export const DEVICE_PRESETS: DevicePreset[] = [
  { id: "desktop", label: "Desktop", width: 1440, height: 900, aspectLabel: "16:10" },
  { id: "laptop", label: "Laptop", width: 1280, height: 800, aspectLabel: "16:10" },
  { id: "tablet", label: "Tablet", width: 768, height: 1024, aspectLabel: "3:4" },
  { id: "phone", label: "Phone", width: 390, height: 844, aspectLabel: "9:19.5" },
  { id: "responsive", label: "Fluid", width: null, height: null, aspectLabel: "100%" },
];

export interface FrontendDesignPattern {
  id: string;
  title: string;
  tag: string;
  description: string;
  prompt: string;
}

export const FRONTEND_DESIGN_PATTERNS: FrontendDesignPattern[] = [
  {
    id: "getlayers_motion",
    title: "Motion & Parallax Studio",
    tag: "Parallax + SVG",
    description:
      "Multi-layer scroll parallax, kinetic SVG hero illustration, IntersectionObserver staggered cards, and backend health connector.",
    prompt:
      "Build a state-of-the-art landing & app experience with multi-layer scroll parallax, animated SVG vector illustrations, smooth IntersectionObserver reveal choreography, interactive hover tilt cards, and a live backend API status connector.",
  },
  {
    id: "bento_saas",
    title: "Bento Grid SaaS",
    tag: "Bento + Motion",
    description:
      "Asymmetric bento grid, animated gradient highlights, interactive pricing/usage switcher, and smooth anchor scrolling.",
    prompt:
      "Create a sleek Bento Grid SaaS frontend with staggered card entrances, interactive tabs, live metrics counters, responsive mobile drawer, and clean API fetch hooks wired to the project backend.",
  },
  {
    id: "commerce_showcase",
    title: "Interactive Product Showcase",
    tag: "Catalog + Cart",
    description:
      "Editorial product hero, live category/search filtering, animated drawer cart/quote builder, and responsive tablet/phone layout.",
    prompt:
      "Design a responsive product catalog and quote builder with crisp editorial typography, smooth drawer transitions, category filters, and backend JSON/API integration.",
  },
  {
    id: "telemetry_app",
    title: "Connected Full-Stack App",
    tag: "API + Charts",
    description:
      "Frontend workspace wired directly to local FastAPI/Express or OpenAPI Mock endpoints with live forms and state updates.",
    prompt:
      "Build a full-stack frontend view connected to our backend routes in this project, complete with animated loading states, live CRUD table/cards, form validation, and error recovery.",
  },
];

export interface StudioConnector {
  id: string;
  name: string;
  kind: "Filesystem" | "Backend" | "MCP / Tools" | "Design System";
  summary: string;
}

export const LOCAL_STUDIO_CONNECTORS: StudioConnector[] = [
  {
    id: "fs_workspace",
    name: "Project Files & Manifests",
    kind: "Filesystem",
    summary: "Reads package.json, requirements.txt, routes, and existing components so edits never conflict.",
  },
  {
    id: "backend_routes",
    name: "Backend & OpenAPI Mock",
    kind: "Backend",
    summary: "Discovers FastAPI, Express, or localhost:4010 mock endpoints to wire real fetch calls.",
  },
  {
    id: "motion_kit",
    name: "Motion & Parallax Engine",
    kind: "Design System",
    summary: "Applies CSS scroll reveals, SVG vector motion, parallax depth layers, and responsive breakpoints.",
  },
  {
    id: "mcp_context",
    name: "Local MCP / Tool Bridge",
    kind: "MCP / Tools",
    summary: "Uses local SQLite metadata, terminal verification, and selected DOM element context.",
  },
];

export const DEFAULT_PREVIEW_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Cauldron Frontend Studio</title>
  <style>
    :root {
      --bg: #09090d;
      --surface: #12121a;
      --border: #252536;
      --text: #f4f4f6;
      --muted: #9ca3af;
      --violet: #8b5cf6;
      --teal: #2dd4bf;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html { scroll-behavior: smooth; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif;
      background: var(--bg);
      color: var(--text);
      overflow-x: hidden;
      line-height: 1.6;
    }
    .nav {
      position: sticky; top: 0; z-index: 20;
      display: flex; align-items: center; justify-content: space-between;
      padding: 14px 28px;
      background: rgba(9, 9, 13, 0.78);
      backdrop-filter: blur(14px);
      border-bottom: 1px solid var(--border);
    }
    .logo { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 15px; }
    .logo-dot {
      width: 10px; height: 10px; border-radius: 50%;
      background: linear-gradient(135deg, var(--violet), var(--teal));
      box-shadow: 0 0 14px var(--teal);
    }
    .nav-links { display: flex; gap: 20px; font-size: 13px; color: var(--muted); }
    .nav-links a { color: inherit; text-decoration: none; }
    .nav-links a:hover { color: var(--text); }
    .cta {
      padding: 8px 16px; border-radius: 999px; border: 0; cursor: pointer;
      background: linear-gradient(135deg, var(--violet), #6366f1);
      color: #fff; font-weight: 600; font-size: 12px;
    }
    .hero {
      position: relative;
      max-width: 1100px; margin: 0 auto; padding: 64px 24px 48px;
      display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
      gap: 36px; align-items: center;
    }
    .badge {
      display: inline-flex; align-items: center; gap: 8px;
      padding: 5px 12px; border-radius: 999px;
      background: rgba(45, 212, 191, 0.12);
      border: 1px solid rgba(45, 212, 191, 0.3);
      color: var(--teal); font-size: 12px; font-weight: 600; margin-bottom: 16px;
    }
    h1 {
      font-size: clamp(2rem, 4.5vw, 3.3rem);
      line-height: 1.1; letter-spacing: -0.03em; margin-bottom: 16px;
      background: linear-gradient(135deg, #ffffff 0%, #c4b5fd 55%, #5eead4 100%);
      -webkit-background-clip: text; -webkit-text-fill-color: transparent;
    }
    .hero p { color: var(--muted); font-size: 15px; margin-bottom: 24px; max-width: 480px; }
    .btn-row { display: flex; flex-wrap: wrap; gap: 12px; }
    .btn-ghost {
      padding: 10px 18px; border-radius: 10px;
      border: 1px solid var(--border); background: var(--surface);
      color: var(--text); font-size: 13px; font-weight: 600; cursor: pointer;
    }
    .stage {
      position: relative; height: 320px; border-radius: 20px;
      background: radial-gradient(circle at 30% 25%, rgba(139,92,246,0.22), transparent 55%),
                  radial-gradient(circle at 75% 75%, rgba(45,212,191,0.18), transparent 55%),
                  var(--surface);
      border: 1px solid var(--border);
      overflow: hidden;
      display: grid; place-items: center;
    }
    .parallax-layer { transition: transform 0.12s ease-out; will-change: transform; }
    .orbit { animation: spin 18s linear infinite; transform-origin: 150px 150px; }
    .float-card { animation: bob 4.5s ease-in-out infinite alternate; }
    @keyframes spin { to { transform: rotate(360deg); } }
    @keyframes bob { from { transform: translateY(-6px); } to { transform: translateY(8px); } }
    .section { max-width: 1100px; margin: 0 auto; padding: 36px 24px 72px; }
    .grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px;
    }
    .card {
      background: var(--surface); border: 1px solid var(--border); border-radius: 16px; padding: 20px;
      opacity: 0; transform: translateY(22px);
      transition: opacity 0.55s ease, transform 0.55s ease, border-color 0.2s ease;
    }
    .card.visible { opacity: 1; transform: translateY(0); }
    .card:hover { border-color: var(--violet); transform: translateY(-4px); }
    .card h3 { font-size: 15px; margin-bottom: 6px; }
    .card p { font-size: 13px; color: var(--muted); }
  </style>
</head>
<body>
  <nav class="nav">
    <div class="logo"><span class="logo-dot"></span><span>Studio Preview</span></div>
    <div class="nav-links">
      <a href="#features">Motion</a>
      <a href="#features">Connectors</a>
      <a href="#features">Responsive</a>
    </div>
    <button class="cta" onclick="document.getElementById('features').scrollIntoView()">Explore Layers</button>
  </nav>

  <section class="hero">
    <div class="parallax-layer" data-speed="0.06">
      <div class="badge">Motion + Parallax + Local AI</div>
      <h1>Design interactive frontends at studio speed.</h1>
      <p>Use the AI Agent on the left or click Select in the toolbar to inspect and restyle any element live across phone, tablet, laptop, and desktop viewports.</p>
      <div class="btn-row">
        <button class="cta" style="padding:10px 20px;font-size:13px;">Prompt Agent to Customize</button>
        <button class="btn-ghost" onclick="document.getElementById('features').scrollIntoView()">View Scroll Layers</button>
      </div>
    </div>
    <div class="stage parallax-layer" data-speed="-0.08">
      <svg width="300" height="300" viewBox="0 0 300 300" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="150" cy="150" r="108" stroke="#252536" stroke-width="1.5" stroke-dasharray="6 6" class="orbit"/>
        <circle cx="150" cy="150" r="72" stroke="#8B5CF6" stroke-opacity="0.45" stroke-width="1.5"/>
        <g class="float-card">
          <rect x="78" y="98" width="144" height="104" rx="16" fill="#181824" stroke="#8B5CF6" stroke-opacity="0.6"/>
          <rect x="96" y="118" width="64" height="10" rx="5" fill="#2DD4BF"/>
          <rect x="96" y="138" width="108" height="8" rx="4" fill="#3F3F56"/>
          <rect x="96" y="154" width="84" height="8" rx="4" fill="#3F3F56"/>
          <rect x="96" y="174" width="48" height="14" rx="7" fill="#8B5CF6"/>
        </g>
      </svg>
    </div>
  </section>

  <section id="features" class="section">
    <div class="grid">
      <div class="card"><h3>Parallax Depth</h3><p>Scroll-linked vertical layers that react smoothly across desktop, tablet, and mobile screens.</p></div>
      <div class="card"><h3>SVG Vector Motion</h3><p>Hardware-accelerated SVG illustrations, orbital paths, and micro-interactions with zero paid SDKs.</p></div>
      <div class="card"><h3>Backend Connected</h3><p>Aware of your project files, FastAPI/Express endpoints, and local OpenAPI mock routes.</p></div>
      <div class="card"><h3>Pop-Out &amp; Resize</h3><p>Test Phone, Tablet, Laptop, and Desktop aspect ratios or pop out into a standalone window.</p></div>
    </div>
  </section>

  <script>
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry, idx) => {
        if (entry.isIntersecting) {
          setTimeout(() => entry.target.classList.add('visible'), idx * 80);
        }
      });
    }, { threshold: 0.15 });
    document.querySelectorAll('.card').forEach((el) => observer.observe(el));

    window.addEventListener('scroll', () => {
      const y = window.scrollY;
      document.querySelectorAll('.parallax-layer').forEach((el) => {
        const speed = parseFloat(el.dataset.speed || '0');
        el.style.transform = 'translateY(' + (y * speed) + 'px)';
      });
    }, { passive: true });
  </script>
</body>
</html>`;

/**
 * Injects a lightweight DOM Element Inspector bridge when Select Mode is enabled
 * so clicking any element in the preview reports its selector & label back to Cauldron.
 */
export function buildLivePreviewHtml(rawHtml: string, selectMode: boolean): string {
  let base = rawHtml.trim() ? rawHtml : DEFAULT_PREVIEW_HTML;

  // Inject Tailwind Play CDN + base reset if the generated HTML uses utility classes without bundling CSS
  const needsTailwind =
    base !== DEFAULT_PREVIEW_HTML &&
    /\bclass=["'][^"']*(flex|grid|bg-|text-|px-|py-|rounded|shadow|gap-)/.test(base) &&
    !base.includes("cdn.tailwindcss.com");
  if (needsTailwind) {
    const twTag = `<script src="https://cdn.tailwindcss.com"></script>\n<style>*,*::before,*::after{box-sizing:border-box}body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,sans-serif;}</style>`;
    if (base.includes("</head>")) {
      base = base.replace("</head>", `${twTag}\n</head>`);
    } else {
      base = `${twTag}\n${base}`;
    }
  }

  if (!selectMode) return base;

  const inspectorScript = `
<script>
(function() {
  var lastEl = null;
  document.addEventListener('mouseover', function(e) {
    if (lastEl) lastEl.style.outline = lastEl.__cauldronPrevOutline || '';
    var t = e.target;
    if (!t || t === document.body || t === document.documentElement) return;
    t.__cauldronPrevOutline = t.style.outline;
    t.style.outline = '2px dashed #2dd4bf';
    lastEl = t;
  }, true);
  document.addEventListener('click', function(e) {
    e.preventDefault();
    e.stopPropagation();
    var t = e.target;
    if (!t) return;
    var tag = t.tagName.toLowerCase();
    var id = t.id ? '#' + t.id : '';
    var cls = typeof t.className === 'string' && t.className.trim()
      ? '.' + t.className.trim().split(/\\s+/).slice(0, 2).join('.')
      : '';
    var text = (t.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 80);
    window.parent.postMessage({
      type: 'cauldron:select-element',
      selector: tag + id + cls,
      tag: tag,
      text: text
    }, '*');
  }, true);
})();
</script>`;

  if (base.includes("</body>")) {
    return base.replace("</body>", `${inspectorScript}\n</body>`);
  }
  return `${base}\n${inspectorScript}`;
}

/**
 * Bundles a multi-file React/TypeScript/CSS workspace in-browser using Babel Standalone
 * and an ES module import map so real multi-file React apps render in Live Sandbox
 * even before a local Vite dev server is started.
 */
export function buildMultiFileReactPreviewHtml(
  sourceFiles: Record<string, string>,
  selectMode: boolean,
): string {
  const normalized: Record<string, string> = {};
  for (const [k, v] of Object.entries(sourceFiles)) {
    normalized[k.replace(/\\/g, "/").replace(/^\/+/, "")] = v;
  }

  const cssBlocks = Object.entries(normalized)
    .filter(([p]) => p.endsWith(".css"))
    .map(([, content]) =>
      content
        .replace(/@tailwind\s+[^;]+;/g, "")
        .replace(/@import\s+["']tailwindcss[^"']*["'];?/g, ""),
    )
    .join("\n");

  const codeEntries: Record<string, string> = {};
  for (const [p, content] of Object.entries(normalized)) {
    if (/\.(tsx|ts|jsx|js)$/i.test(p) && !p.endsWith(".d.ts")) {
      codeEntries[p] = content;
    }
  }

  const entryFile =
    [
      "src/main.tsx",
      "src/main.jsx",
      "src/index.tsx",
      "app/page.tsx",
      "src/app/page.tsx",
      "src/App.tsx",
      "src/App.jsx",
      "App.tsx",
    ].find((cand) => cand in codeEntries) ?? Object.keys(codeEntries)[0];

  if (!entryFile) {
    return buildLivePreviewHtml(normalized["index.html"] || DEFAULT_PREVIEW_HTML, selectMode);
  }

  const serializedFiles = JSON.stringify(codeEntries).replace(/<\//g, "<\\/");
  const rawIndexTitle =
    normalized["index.html"]?.match(/<title>([^<]+)<\/title>/i)?.[1] || "Cauldron Live App";

  // Lightweight virtual shims for React Native & Next.js imports so multi-file RN/Next previews render live in-browser
  const virtualShimSetup = `
    var rnShimCode = [
      'import React from "react";',
      'export var View = function(p){ return React.createElement("div", Object.assign({}, p, { style: Object.assign({ display: "flex", flexDirection: "column" }, p.style || {}) }), p.children); };',
      'export var SafeAreaView = View;',
      'export var ScrollView = function(p){ return React.createElement("div", Object.assign({}, p, { style: Object.assign({ overflowY: "auto" }, p.style || {}) }), p.children); };',
      'export var Text = function(p){ return React.createElement("span", p, p.children); };',
      'export var TextInput = function(p){ return React.createElement("input", Object.assign({}, p, { onChange: function(e){ p.onChangeText && p.onChangeText(e.target.value); p.onChange && p.onChange(e); } })); };',
      'export var TouchableOpacity = function(p){ return React.createElement("button", Object.assign({ type: "button", onClick: p.onPress }, p, { style: Object.assign({ cursor: "pointer", background: "transparent", border: "none", textAlign: "left" }, p.style || {}) }), p.children); };',
      'export var Pressable = TouchableOpacity;',
      'export var Image = function(p){ return React.createElement("img", Object.assign({}, p, { src: p.source && p.source.uri ? p.source.uri : p.src })); };',
      'export var FlatList = function(p){ return React.createElement("div", { style: p.style }, (p.data || []).map(function(item, index){ return React.createElement("div", { key: p.keyExtractor ? p.keyExtractor(item, index) : index }, p.renderItem({ item: item, index: index })); })); };',
      'export var StyleSheet = { create: function(s){ return s; } };'
    ].join("\\n");
    var rnShimUrl = URL.createObjectURL(new Blob([rnShimCode], { type: "application/javascript" }));
    var nextLinkCode = 'import React from "react"; export default function Link(p){ return React.createElement("a", Object.assign({ href: p.href || "#" }, p), p.children); }';
    var nextLinkUrl = URL.createObjectURL(new Blob([nextLinkCode], { type: "application/javascript" }));
  `;

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${rawIndexTitle.replace(/[<>&"]/g, "")}</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
  <script type="importmap">
  {
    "imports": {
      "react": "https://esm.sh/react@19.0.0",
      "react-dom": "https://esm.sh/react-dom@19.0.0",
      "react-dom/client": "https://esm.sh/react-dom@19.0.0/client",
      "react/jsx-runtime": "https://esm.sh/react@19.0.0/jsx-runtime",
      "lucide-react": "https://esm.sh/lucide-react@0.475.0?external=react"
    }
  }
  </script>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif; }
    ${cssBlocks}
  </style>
</head>
<body class="bg-slate-950 text-slate-100 antialiased">
  <div id="root">
    <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:13px;">
      Compiling multi-file preview...
    </div>
  </div>
  <script>
    (function() {
      var FILES = ${serializedFiles};
      var ENTRY = ${JSON.stringify(entryFile)};
      var blobCache = {};
      var blobToFile = {};
      ${virtualShimSetup}

      function mapStack(raw) {
        var out = String(raw || '');
        var urls = Object.keys(blobToFile);
        for (var i = 0; i < urls.length; i++) {
          out = out.split(urls[i]).join(blobToFile[urls[i]]);
        }
        return out;
      }

      function showErr(title, detail) {
        var mapped = mapStack(detail);
        try {
          window.parent.postMessage({ type: 'cauldron:preview-error', title: String(title), detail: mapped }, '*');
        } catch (_) {}
        var root = document.getElementById('root');
        if (!root) return;
        root.innerHTML = '<div style="padding:20px;margin:20px;border-radius:12px;border:1px solid #ef4444;background:#1f1218;color:#fecaca;font-family:monospace;font-size:12px;white-space:pre-wrap;">'
          + '<strong>' + String(title) + '</strong>\\n\\n' + mapped + '</div>';
      }
      window.__cauldronShowErr = showErr;

      window.addEventListener('error', function(e) {
        var detail = (e.error && e.error.stack) ? e.error.stack : ((e.filename ? (e.filename + ':' + e.lineno + ':' + e.colno + '\\n') : '') + (e.message || String(e.error || e)));
        showErr('Runtime Error', detail);
      });
      window.addEventListener('unhandledrejection', function(e) {
        showErr('Unhandled Promise Rejection', e.reason && e.reason.stack ? e.reason.stack : String(e.reason));
      });

      function resolvePath(fromFile, spec) {
        if (spec.startsWith('@/')) spec = 'src/' + spec.slice(2);
        else if (spec.startsWith('./') || spec.startsWith('../')) {
          var parts = fromFile.split('/');
          parts.pop();
          var segs = spec.split('/');
          for (var i = 0; i < segs.length; i++) {
            if (segs[i] === '.' || segs[i] === '') continue;
            if (segs[i] === '..') parts.pop();
            else parts.push(segs[i]);
          }
          spec = parts.join('/');
        } else {
          return null;
        }
        var candidates = [spec, spec + '.tsx', spec + '.ts', spec + '.jsx', spec + '.js', spec + '/index.tsx', spec + '/index.ts', spec + '/index.js'];
        for (var j = 0; j < candidates.length; j++) {
          if (FILES[candidates[j]] !== undefined) return candidates[j];
        }
        return null;
      }

      function compileFile(filePath, visiting) {
        if (blobCache[filePath]) return blobCache[filePath];
        if (visiting[filePath]) return '';
        visiting[filePath] = true;

        var src = FILES[filePath] || '';
        // Strip CSS side-effect imports and Next.js directives
        src = src.replace(/^\\s*["']use client["'];?\\s*$/gm, '');
        src = src.replace(/^\\s*import\\s+["'][^"']+\\.css["'];?\\s*$/gm, '');
        // Rewrite local relative, @/, react-native, and next/link imports to compiled blob URLs
        // Rewrite unknown bare npm package specifiers (e.g. canvas-confetti, clsx, recharts) to esm.sh
        var importMapPkgs = {
          'react': true,
          'react-dom': true,
          'react-dom/client': true,
          'react/jsx-runtime': true,
          'lucide-react': true
        };
        src = src.replace(/(from\\s+|import\\s+)(["'])([^"']+)(["'])/g, function(full, prefix, q1, spec, q2) {
          if (spec === 'react-native') return prefix + q1 + rnShimUrl + q2;
          if (spec === 'next/link') return prefix + q1 + nextLinkUrl + q2;
          var target = resolvePath(filePath, spec);
          if (!target) {
            var isBare = spec && !spec.startsWith('.') && !spec.startsWith('/') && !spec.startsWith('http://') && !spec.startsWith('https://') && !spec.startsWith('blob:') && !spec.startsWith('data:');
            if (isBare && !importMapPkgs[spec]) {
              return prefix + q1 + 'https://esm.sh/' + spec + '?external=react,react-dom' + q2;
            }
            return full;
          }
          var url = compileFile(target, visiting);
          return prefix + q1 + url + q2;
        });

        var tsTypeExports = [];
        src.replace(/^\\s*export\\s+(?:declare\\s+)?(?:type|interface)\\s+([A-Za-z_$][A-Za-z0-9_$]*)/gm, function(full, name) {
          if (tsTypeExports.indexOf(name) === -1) tsTypeExports.push(name);
          return full;
        });

        var transformed = window.Babel.transform(src, {
          filename: filePath,
          presets: [
            ['react', { runtime: 'automatic' }],
            'typescript'
          ]
        }).code;

        // Emit runtime undefined stubs for stripped TS type/interface exports so barrel re-exports (export { Foo } from './types') and non-type imports never throw ESM SyntaxError
        for (var tIdx = 0; tIdx < tsTypeExports.length; tIdx++) {
          var tName = tsTypeExports[tIdx];
          var hasRuntimeExport = new RegExp('\\\\bexport\\\\s+(?:const|let|var|function|class)\\\\s+' + tName + '\\\\b|\\\\bexport\\\\s*\\\\{[^}]*\\\\b' + tName + '\\\\b').test(transformed);
          if (!hasRuntimeExport) {
            transformed += '\\nexport var ' + tName + ' = undefined;';
          }
        }

        // Auto-provide a default export if a component/module only used named exports (e.g. export function Navbar)
        if (!/\\bexport\\s+default\\b/.test(transformed)) {
          var stem = (filePath.split('/').pop() || '').replace(/\\.[^.]+$/, '');
          var stemRe = stem ? new RegExp('\\\\bexport\\\\s+(?:function|const|let|var|class)\\\\s+(' + stem.replace(/[^A-Za-z0-9_$]/g, '') + ')\\\\b') : null;
          var mStem = stemRe ? transformed.match(stemRe) : null;
          var mPascal = transformed.match(/\\bexport\\s+(?:function|const|let|var|class)\\s+([A-Z][A-Za-z0-9_$]*)\\b/);
          var defName = (mStem && mStem[1]) || (mPascal && mPascal[1]);
          if (defName) {
            transformed += '\\nexport default ' + defName + ';';
          }
        }

        var blobUrl = URL.createObjectURL(new Blob([transformed], { type: 'application/javascript' }));
        blobCache[filePath] = blobUrl;
        blobToFile[blobUrl] = filePath;
        return blobUrl;
      }

      try {
        var entryUrl = compileFile(ENTRY, {});
        if (ENTRY.endsWith('App.tsx') || ENTRY.endsWith('App.jsx') || ENTRY.endsWith('page.tsx')) {
          var wrapper = 'import React from "react"; import { createRoot } from "react-dom/client"; import * as EntryMod from "' + entryUrl + '"; var AppComp = EntryMod.default || EntryMod.App || Object.values(EntryMod).find(function(v){ return typeof v === "function"; }); if (!AppComp) { throw new Error("Entry module does not export a React component."); } class CauldronBoundary extends React.Component { constructor(p){ super(p); this.state = { err: null }; } static getDerivedStateFromError(err){ return { err: err }; } componentDidCatch(err, info){ if (window.__cauldronShowErr) { window.__cauldronShowErr("Runtime Error", (err && err.stack ? err.stack : String(err)) + (info && info.componentStack ? "\\nComponent Stack:" + info.componentStack : "")); } } render(){ if (this.state.err) return null; return React.createElement(AppComp); } } createRoot(document.getElementById("root")).render(React.createElement(CauldronBoundary)); setTimeout(function(){ if (!document.getElementById("root")?.textContent?.includes("Runtime Error")) { try { window.parent.postMessage({ type: "cauldron:preview-ready" }, "*"); } catch(e){} } }, 80);';
          var bootUrl = URL.createObjectURL(new Blob([wrapper], { type: 'application/javascript' }));
          import(bootUrl).catch(function(err) { showErr('Mount Error', err && err.stack ? err.stack : String(err)); });
        } else {
          import(entryUrl).then(function() { try { window.parent.postMessage({ type: 'cauldron:preview-ready' }, '*'); } catch(e){} }).catch(function(err) { showErr('Module Load Error', err && err.stack ? err.stack : String(err)); });
        }
      } catch (err) {
        showErr('Compile Error', err && err.stack ? err.stack : String(err));
      }
    })();
  </script>
</body>
</html>`;

  return buildLivePreviewHtml(html, selectMode);
}

/**
 * Wraps standalone pop-out HTML in an authentic phone or tablet device bezel
 * when popping out from Mobile/Tablet mode, or returns full-bleed web HTML for Desktop/Laptop.
 */
export function wrapPreviewInDeviceFrame(
  innerHtml: string,
  deviceId: DevicePresetId,
  rotated: boolean,
): string {
  if (deviceId !== "phone" && deviceId !== "tablet") {
    return innerHtml;
  }
  const w = deviceId === "phone" ? (rotated ? 844 : 390) : rotated ? 1024 : 768;
  const h = deviceId === "phone" ? (rotated ? 390 : 844) : rotated ? 768 : 1024;
  const radius = deviceId === "phone" ? 44 : 26;
  const escapedDoc = innerHtml.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Cauldron ${deviceId === "phone" ? "Phone" : "Tablet"} Preview</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      width: 100%;
      height: 100%;
      background: radial-gradient(circle at top, #181826, #07070b 75%);
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    .bezel {
      position: relative;
      width: ${w + 24}px;
      height: ${h + 24}px;
      max-width: calc(100vw - 24px);
      max-height: calc(100vh - 24px);
      padding: 12px;
      border-radius: ${radius + 10}px;
      background: linear-gradient(145deg, #272736, #111119);
      border: 2px solid #35354a;
      box-shadow: 0 30px 80px rgba(0, 0, 0, 0.75), inset 0 1px 1px rgba(255, 255, 255, 0.14);
      display: flex;
      flex-direction: column;
    }
    .notch {
      position: absolute;
      top: 18px;
      left: 50%;
      transform: translateX(-50%);
      width: ${deviceId === "phone" ? "104px" : "10px"};
      height: ${deviceId === "phone" ? "22px" : "10px"};
      border-radius: 999px;
      background: #09090d;
      border: 1px solid #232332;
      z-index: 10;
      pointer-events: none;
    }
    iframe {
      width: 100%;
      height: 100%;
      border: 0;
      border-radius: ${radius}px;
      background: #ffffff;
      overflow: hidden;
    }
  </style>
</head>
<body>
  <div class="bezel">
    <div class="notch"></div>
    <iframe srcdoc="${escapedDoc}" sandbox="allow-scripts allow-forms allow-modals"></iframe>
  </div>
</body>
</html>`;
}
