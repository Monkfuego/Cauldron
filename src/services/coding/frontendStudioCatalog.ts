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
