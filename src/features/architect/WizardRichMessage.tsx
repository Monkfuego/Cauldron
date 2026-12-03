import React, { useEffect, useId, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  Play,
  RefreshCw,
  Sparkles,
  Terminal,
  Trash2,
} from "lucide-react";
import { api } from "@/services/api";
import { highlightCodeTokens } from "@/services/coding/syntaxHighlight";
import { buildLivePreviewHtml, buildMultiFileReactPreviewHtml } from "@/services/coding/frontendStudioCatalog";
import { useAppStore } from "@/stores/useAppStore";
import {
  deleteImageJob,
  ensureImageJobsHydrated,
  getImageJob,
  retryImageJob,
  saveJobImageToProject,
  subscribeImageJobs,
  type ImageWorkerJob,
} from "@/services/ai/imageWorkerQueue";

interface WizardRichMessageProps {
  text: string;
  workspaceFolder?: string | null;
}

interface SandboxRunState {
  running: boolean;
  success?: boolean;
  exitCode?: number;
  stdout?: string;
  stderr?: string;
  htmlPreview?: string;
}

function mapRunnableRuntime(lang: string): "python" | "node" | "powershell" | "html" | null {
  const l = lang.trim().toLowerCase();
  if (l === "python" || l === "py") return "python";
  if (l === "js" || l === "javascript" || l === "node" || l === "mjs") return "node";
  if (l === "powershell" || l === "ps1" || l === "pwsh" || l === "sh" || l === "bash") return "powershell";
  if (l === "html" || l === "svg" || l === "preview") return "html";
  return null;
}

const MermaidBlock: React.FC<{ code: string }> = ({ code }) => {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [svg, setSvg] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [showSource, setShowSource] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const mod = await import("mermaid");
        const mermaid = mod.default;
        mermaid.initialize({
          startOnLoad: false,
          theme: "dark",
          securityLevel: "loose",
          themeVariables: {
            primaryColor: "#1e293b",
            primaryTextColor: "#f8fafc",
            primaryBorderColor: "#38bdf8",
            lineColor: "#64748b",
            secondaryColor: "#0f172a",
            tertiaryColor: "#1e1b4b",
          },
        });
        const { svg: rendered } = await mermaid.render(`mmd_${uid}_${Date.now()}`, code.trim());
        if (!cancelled) {
          setSvg(rendered);
          setError("");
        }
      } catch (err) {
        if (!cancelled) setError(String(err));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code, uid]);

  return (
    <div className="border border-[var(--border)] bg-[var(--surface)] overflow-hidden my-2">
      <div className="px-3 py-1.5 border-b border-[var(--border)] flex items-center justify-between text-[10px] font-mono text-[var(--text-muted)] bg-[var(--bg)]/40">
        <span>Interactive Diagram (Mermaid)</span>
        <button
          type="button"
          onClick={() => setShowSource((v) => !v)}
          className="inline-flex items-center gap-1 hover:text-[var(--text)] cursor-pointer"
        >
          <Code2 className="w-3 h-3" />
          {showSource ? "Diagram" : "Source"}
        </button>
      </div>
      {showSource || error ? (
        <pre className="p-3 font-mono text-[11px] leading-5 overflow-x-auto text-[var(--text)]">
          {code}
        </pre>
      ) : svg ? (
        <div
          className="p-4 overflow-x-auto flex justify-center bg-[#090d16]"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        <div className="p-4 text-[11px] text-[var(--text-muted)] flex items-center gap-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          Rendering diagram...
        </div>
      )}
    </div>
  );
};

function renderInlineFormatting(line: string): React.ReactNode {
  const navigate = useAppStore.getState().navigate;
  // Matches markdown links [label](url), inline **bold**, `code`, or bare cauldron://route
  const parts = line.split(/(\[[^\]]+\]\([^)]+\)|cauldron:\/\/[a-z0-9_/-]+|\*\*[^*]+\*\*|`[^`]+`)/gi);
  return parts.map((p, i) => {
    const linkMatch = p.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      const [, label, href] = linkMatch;
      if (href.startsWith("cauldron://")) {
        const route = href.replace("cauldron://", "").split("/")[0] as Parameters<typeof navigate>[0];
        return (
          <button
            key={i}
            type="button"
            onClick={() => navigate(route)}
            className="inline-flex items-center gap-1 px-2 py-0.5 mx-0.5 border border-[var(--primary)]/50 bg-[var(--primary)]/10 text-[var(--primary)] hover:bg-[var(--primary)]/20 text-[11px] font-medium cursor-pointer align-middle"
          >
            <span>{label}</span>
            <ArrowUpRight className="w-3 h-3" />
          </button>
        );
      }
      return (
        <a
          key={i}
          href={href}
          target="_blank"
          rel="noreferrer"
          className="text-[#38BDF8] hover:underline inline-flex items-center gap-0.5"
        >
          {label}
          <ExternalLink className="w-2.5 h-2.5 inline" />
        </a>
      );
    }

    if (p.startsWith("cauldron://")) {
      const route = p.replace("cauldron://", "").split("/")[0] as Parameters<typeof navigate>[0];
      return (
        <button
          key={i}
          type="button"
          onClick={() => navigate(route)}
          className="inline-flex items-center gap-1 px-2 py-0.5 mx-0.5 border border-[var(--primary)]/50 bg-[var(--primary)]/10 text-[var(--primary)] hover:bg-[var(--primary)]/20 text-[11px] font-medium cursor-pointer align-middle"
        >
          <span>Open {route.replace(/_/g, " ")}</span>
          <ArrowUpRight className="w-3 h-3" />
        </button>
      );
    }

    if (p.startsWith("**") && p.endsWith("**") && p.length > 4) {
      return (
        <strong key={i} className="font-semibold text-[var(--text)]">
          {p.slice(2, -2)}
        </strong>
      );
    }
    if (p.startsWith("`") && p.endsWith("`") && p.length > 2) {
      return (
        <code
          key={i}
          className="px-1 py-0.5 bg-[var(--surface)] border border-[var(--border)] font-mono text-[11px] text-[#38BDF8]"
        >
          {p.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{p}</React.Fragment>;
  });
}

const CHART_PALETTE = ["#38BDF8", "#A855F7", "#2DD4BF", "#F59E0B", "#F43F5E", "#818CF8"];

function renderChartBlock(rawJson: string): React.ReactNode | null {
  try {
    const parsed = JSON.parse(rawJson) as {
      type?: "bar" | "column" | "line" | "area" | "pie" | "donut" | "radar" | "kpi";
      title?: string;
      subtitle?: string;
      labels?: string[];
      values?: number[];
      unit?: string;
      deltas?: string[];
    };
    if (!Array.isArray(parsed.labels) || !Array.isArray(parsed.values) || parsed.values.length === 0) {
      return null;
    }
    const labels = parsed.labels;
    const vals = parsed.values.map((v) => Number(v) || 0);
    const maxVal = Math.max(...vals.map((v) => Math.abs(v)), 1);
    const unit = parsed.unit ? ` ${parsed.unit}` : "";
    const kind = (parsed.type || "bar").toLowerCase();

    if (kind === "kpi") {
      return (
        <div className="my-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-2.5">
          {parsed.title && (
            <div>
              <div className="text-xs font-semibold text-[var(--text)]">{parsed.title}</div>
              {parsed.subtitle && <div className="text-[10px] text-[var(--text-muted)]">{parsed.subtitle}</div>}
            </div>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {labels.map((label, idx) => {
              const color = CHART_PALETTE[idx % CHART_PALETTE.length];
              const delta = parsed.deltas?.[idx];
              return (
                <div
                  key={idx}
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-2.5 space-y-1"
                  style={{ borderTop: `2px solid ${color}` }}
                >
                  <div className="text-[10px] text-[var(--text-muted)] truncate">{label}</div>
                  <div className="text-sm font-bold font-mono text-[var(--text)]">
                    {(vals[idx] ?? 0).toLocaleString()}
                    <span className="text-[10px] font-normal text-[var(--text-muted)]">{unit}</span>
                  </div>
                  {delta && <div className="text-[10px] font-mono" style={{ color }}>{delta}</div>}
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    if (kind === "pie" || kind === "donut") {
      const total = Math.max(
        vals.reduce((acc, v) => acc + Math.max(0, v), 0),
        1,
      );
      const radius = 44;
      const circumference = 2 * Math.PI * radius;
      let cumulative = 0;

      return (
        <div className="my-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-3">
          {parsed.title && <div className="text-xs font-semibold text-[var(--text)]">{parsed.title}</div>}
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <svg viewBox="0 0 120 120" className="w-32 h-32 shrink-0">
              <circle cx="60" cy="60" r={radius} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="16" />
              {vals.map((v, idx) => {
                const positive = Math.max(0, v);
                const frac = positive / total;
                const dash = frac * circumference;
                const offset = -cumulative * circumference;
                cumulative += frac;
                return (
                  <circle
                    key={idx}
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke={CHART_PALETTE[idx % CHART_PALETTE.length]}
                    strokeWidth="16"
                    strokeDasharray={`${dash} ${circumference}`}
                    strokeDashoffset={offset}
                    transform="rotate(-90 60 60)"
                  />
                );
              })}
              <text x="60" y="58" textAnchor="middle" className="fill-current text-[11px] font-bold font-mono text-[var(--text)]">
                {total.toLocaleString()}
              </text>
              <text x="60" y="71" textAnchor="middle" className="fill-current text-[8px] text-[var(--text-muted)]">
                {parsed.unit || "Total"}
              </text>
            </svg>
            <div className="flex-1 w-full space-y-1.5">
              {labels.map((label, idx) => {
                const v = Math.max(0, vals[idx] ?? 0);
                const pct = ((v / total) * 100).toFixed(1);
                return (
                  <div key={idx} className="flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length] }}
                      />
                      <span className="truncate text-[var(--text)]">{label}</span>
                    </div>
                    <span className="font-mono text-[var(--text-muted)] shrink-0">
                      {v.toLocaleString()}
                      {unit} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      );
    }

    if (kind === "radar" && vals.length >= 3) {
      const n = vals.length;
      const cx = 110;
      const cy = 95;
      const r = 64;
      const pointAt = (idx: number, ratio: number) => {
        const angle = (Math.PI * 2 * idx) / n - Math.PI / 2;
        return [cx + Math.cos(angle) * r * ratio, cy + Math.sin(angle) * r * ratio];
      };
      const polyPts = vals
        .map((v, idx) => pointAt(idx, Math.max(0.08, Math.abs(v) / maxVal)).join(","))
        .join(" ");

      return (
        <div className="my-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-2">
          {parsed.title && <div className="text-xs font-semibold text-[var(--text)]">{parsed.title}</div>}
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <svg viewBox="0 0 220 190" className="w-56 h-44 shrink-0">
              {[0.25, 0.5, 0.75, 1].map((ring) => (
                <polygon
                  key={ring}
                  fill="none"
                  stroke="rgba(148,163,184,0.18)"
                  strokeWidth="1"
                  points={labels.map((_, idx) => pointAt(idx, ring).join(",")).join(" ")}
                />
              ))}
              {labels.map((_, idx) => {
                const [px, py] = pointAt(idx, 1);
                return (
                  <line
                    key={idx}
                    x1={cx}
                    y1={cy}
                    x2={px}
                    y2={py}
                    stroke="rgba(148,163,184,0.2)"
                    strokeWidth="1"
                  />
                );
              })}
              <polygon fill="rgba(56,189,248,0.22)" stroke="#38BDF8" strokeWidth="2" points={polyPts} />
              {vals.map((v, idx) => {
                const [px, py] = pointAt(idx, Math.max(0.08, Math.abs(v) / maxVal));
                return <circle key={idx} cx={px} cy={py} r="3.5" fill="#A855F7" />;
              })}
              {labels.map((label, idx) => {
                const [lx, ly] = pointAt(idx, 1.18);
                return (
                  <text
                    key={idx}
                    x={lx}
                    y={ly}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="fill-current text-[8px] text-[var(--text-muted)]"
                  >
                    {label.slice(0, 12)}
                  </text>
                );
              })}
            </svg>
            <div className="flex-1 w-full space-y-1">
              {labels.map((label, idx) => (
                <div key={idx} className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--text-muted)] truncate">{label}</span>
                  <span className="font-mono text-[var(--text)]">
                    {(vals[idx] ?? 0).toLocaleString()}
                    {unit}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (kind === "column") {
      return (
        <div className="my-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-2.5">
          {parsed.title && <div className="text-xs font-semibold text-[var(--text)]">{parsed.title}</div>}
          <div className="h-40 flex items-end gap-2 pt-5 pb-1 px-2 rounded-lg bg-[var(--bg)] border border-[var(--border)]/60">
            {labels.map((label, idx) => {
              const v = vals[idx] ?? 0;
              const pct = Math.max(8, Math.min(100, (Math.abs(v) / maxVal) * 100));
              const color = CHART_PALETTE[idx % CHART_PALETTE.length];
              return (
                <div key={idx} className="flex-1 min-w-0 h-full flex flex-col items-center justify-end gap-1">
                  <span className="text-[9px] font-mono text-[var(--text-muted)] truncate max-w-full">
                    {v.toLocaleString()}
                    {parsed.unit || ""}
                  </span>
                  <div
                    className="w-full max-w-[38px] rounded-t-md transition-all"
                    style={{
                      height: `${pct}%`,
                      background: `linear-gradient(180deg, ${color} 0%, ${color}55 100%)`,
                    }}
                  />
                  <span className="text-[10px] text-[var(--text-muted)] truncate max-w-full" title={label}>
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    if ((kind === "line" || kind === "area") && vals.length >= 2) {
      const w = 440;
      const h = 150;
      const padX = 18;
      const padY = 18;
      const coords = vals.map((v, idx) => {
        const x = padX + (idx / Math.max(vals.length - 1, 1)) * (w - padX * 2);
        const y = h - padY - (Math.max(0, v) / maxVal) * (h - padY * 2);
        return { x, y, v };
      });
      const linePts = coords.map((c) => `${c.x},${c.y}`).join(" ");
      const areaPts = `${padX},${h - padY} ${linePts} ${w - padX},${h - padY}`;
      return (
        <div className="my-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-2">
          {parsed.title && <div className="text-xs font-semibold text-[var(--text)]">{parsed.title}</div>}
          <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-36 rounded-lg bg-[var(--bg)] border border-[var(--border)]/50">
            <defs>
              <linearGradient id="wizardAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            {[0.25, 0.5, 0.75].map((g) => (
              <line
                key={g}
                x1={padX}
                y1={padY + g * (h - padY * 2)}
                x2={w - padX}
                y2={padY + g * (h - padY * 2)}
                stroke="rgba(148,163,184,0.14)"
                strokeDasharray="3 3"
              />
            ))}
            <polygon fill="url(#wizardAreaGrad)" points={areaPts} />
            <polyline fill="none" stroke="#38BDF8" strokeWidth="2.5" points={linePts} />
            {coords.map((c, idx) => (
              <circle key={idx} cx={c.x} cy={c.y} r="3.5" fill="#A855F7" stroke="#090d16" strokeWidth="1.2" />
            ))}
          </svg>
          <div className="flex flex-wrap justify-between gap-2 text-[10px] font-mono text-[var(--text-muted)]">
            {labels.map((l, idx) => (
              <span key={idx}>
                {l}: {vals[idx].toLocaleString()}
                {unit}
              </span>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div className="my-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-2.5">
        {parsed.title && <div className="text-xs font-semibold text-[var(--text)]">{parsed.title}</div>}
        <div className="space-y-2">
          {labels.map((label, idx) => {
            const val = vals[idx] ?? 0;
            const pct = Math.max(3, Math.min(100, (Math.abs(val) / maxVal) * 100));
            const color = CHART_PALETTE[idx % CHART_PALETTE.length];
            return (
              <div key={idx} className="space-y-1 text-[11px]">
                <div className="flex items-center justify-between text-[var(--text-muted)]">
                  <span className="truncate">{label}</span>
                  <span className="font-mono text-[var(--text)]">
                    {val.toLocaleString()}
                    {unit}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[var(--bg)] border border-[var(--border)]/60 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${pct}%`,
                      background: `linear-gradient(90deg, ${color}, ${color}BB)`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  } catch {
    return null;
  }
}

function SafeExternalImage({ url, alt }: { url: string; alt: string }) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="border border-[var(--border)] bg-[var(--surface)] p-2 space-y-1.5 my-2 max-w-lg rounded-lg">
      {!failed ? (
        <img
          src={url}
          alt={alt || "Generated or stock asset"}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full max-h-64 object-cover border border-[var(--border)] rounded"
        />
      ) : (
        <div className="px-3 py-4 rounded border border-dashed border-[var(--border)] bg-[var(--bg)] text-[11px] text-[var(--text-muted)] flex items-center justify-between gap-2">
          <span className="truncate">Image host blocked preview ({alt || "External image"})</span>
          <a href={url} target="_blank" rel="noreferrer" className="text-[#38BDF8] hover:underline shrink-0">
            Open in Browser
          </a>
        </div>
      )}
      <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] px-1 gap-2">
        <span className="truncate">{alt || url}</span>
        <a href={url} target="_blank" rel="noreferrer" className="text-[#38BDF8] hover:underline shrink-0">
          Open
        </a>
      </div>
    </div>
  );
}

function renderMarkdownSegment(segment: string): React.ReactNode {
  const lines = segment.split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Standalone image markdown: ![alt](url)
    const imgMatch = line.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch) {
      const [, alt, url] = imgMatch;
      blocks.push(<SafeExternalImage key={`img_${i}`} url={url} alt={alt} />);
      i++;
      continue;
    }

    // Markdown table detection
    if (
      line.trim().startsWith("|") &&
      i + 1 < lines.length &&
      /^\s*\|[\s:-]+\|/.test(lines[i + 1])
    ) {
      const parseCells = (row: string) =>
        row
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());

      const headers = parseCells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(parseCells(lines[i]));
        i++;
      }

      blocks.push(
        <div key={`tbl_${i}`} className="overflow-x-auto border border-[var(--border)] bg-[var(--surface)] my-2">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--bg)]/60 text-[var(--text-muted)]">
                {headers.map((h, hi) => (
                  <th key={hi} className="px-3 py-2 font-semibold">
                    {renderInlineFormatting(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className="border-b border-[var(--border)]/40 last:border-b-0">
                  {headers.map((_, ci) => (
                    <td key={ci} className="px-3 py-1.5 text-[var(--text)]">
                      {renderInlineFormatting(r[ci] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Headings
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      blocks.push(
        <div
          key={`h_${i}`}
          className={`font-semibold text-[var(--text)] pt-1 ${
            level === 1 ? "text-sm" : level === 2 ? "text-[13px]" : "text-xs"
          }`}
        >
          {renderInlineFormatting(headingMatch[2])}
        </div>
      );
      i++;
      continue;
    }

    // Bullet lists
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ""));
        i++;
      }
      blocks.push(
        <ul key={`ul_${i}`} className="list-disc pl-5 space-y-1">
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineFormatting(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // Hot Preview card if message mentions a live localhost URL
    const localhostMatch = line.match(/https?:\/\/(localhost|127\.0\.0\.1):\d+[^\s)]*/i);
    if (localhostMatch) {
      const previewUrl = localhostMatch[0];
      blocks.push(
        <div key={`hot_${i}`} className="space-y-2 my-1">
          <p className="whitespace-pre-wrap">{renderInlineFormatting(line)}</p>
          <HotUrlPreview url={previewUrl} />
        </div>
      );
      i++;
      continue;
    }

    if (line.trim() === "") {
      i++;
      continue;
    }

    blocks.push(
      <p key={`p_${i}`} className="whitespace-pre-wrap">
        {renderInlineFormatting(line)}
      </p>
    );
    i++;
  }

  return <div className="space-y-1.5">{blocks}</div>;
}

const HotUrlPreview: React.FC<{ url: string }> = ({ url }) => {
  const [open, setOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  return (
    <div className="border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      <div className="px-3 py-1.5 flex items-center justify-between text-[11px] font-mono bg-[var(--bg)]/50">
        <span className="text-[#2DD4BF] truncate">Hot Preview: {url}</span>
        <div className="flex items-center gap-2 shrink-0">
          {open && (
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
              title="Reload preview"
            >
              <RefreshCw className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="text-[var(--primary)] hover:underline cursor-pointer"
          >
            {open ? "Hide Preview" : "Open Hot Preview"}
          </button>
        </div>
      </div>
      {open && (
        <iframe
          key={reloadKey}
          title={`Hot Preview ${url}`}
          src={url}
          className="w-full h-64 bg-white border-t border-[var(--border)]"
        />
      )}
    </div>
  );
};

interface ImageJobPayload {
  id: string;
  prompt: string;
  filename?: string;
  saveToProject?: boolean;
  workspaceFolder?: string | null;
}

function ImageJobCard({
  rawJson,
  workspaceFolder,
}: {
  rawJson: string;
  workspaceFolder?: string | null;
}) {
  let meta: ImageJobPayload | null = null;
  try {
    meta = JSON.parse(rawJson) as ImageJobPayload;
  } catch {
    meta = null;
  }

  const jobId = meta?.id ?? "";
  const [job, setJob] = useState<ImageWorkerJob | undefined>(() =>
    jobId ? getImageJob(jobId) : undefined,
  );
  const [saving, setSaving] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  useEffect(() => {
    if (!jobId) return;
    void ensureImageJobsHydrated().then(() => setJob(getImageJob(jobId)));
    setJob(getImageJob(jobId));
    return subscribeImageJobs(() => {
      setJob(getImageJob(jobId));
    });
  }, [jobId]);

  if (!meta || !jobId) {
    return null;
  }

  const promptText = job?.prompt ?? meta.prompt ?? "Generated image";
  const status = job?.status ?? "error";
  const targetWorkspace = workspaceFolder ?? job?.workspaceFolder ?? meta.workspaceFolder ?? null;

  const handleSaveToProject = async () => {
    if (!targetWorkspace || !job?.dataUrl) return;
    setSaving(true);
    try {
      await saveJobImageToProject(job.id, targetWorkspace, job.filename || meta.filename);
    } catch (err) {
      useAppStore.getState().addToast({
        type: "error",
        title: "Failed saving image",
        description: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = () => {
    if (!job?.dataUrl) return;
    const link = document.createElement("a");
    link.href = job.dataUrl;
    const baseName = (job.filename || meta.filename || "generated_image.png").split("/").pop() || "generated_image.png";
    link.download = baseName;
    link.click();
  };

  return (
    <div className="my-3 w-full max-w-lg overflow-hidden rounded-2xl bg-[var(--surface)] shadow-md">
      {status === "queued" || status === "running" ? (
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--surface-elevated)]">
          <div
            className="absolute inset-0 animate-pulse"
            style={{
              background:
                "radial-gradient(circle at 30% 30%, rgba(168, 85, 247, 0.24), transparent 55%), radial-gradient(circle at 75% 65%, rgba(56, 189, 248, 0.22), transparent 55%)",
              filter: "blur(18px)",
              transform: "scale(1.12)",
            }}
          />
          <div className="relative z-10 flex h-full flex-col items-center justify-center gap-3 px-6 text-center backdrop-blur-md">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--surface)]/80 shadow-inner">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--primary)]" />
            </div>
            <div className="space-y-1.5 flex flex-col items-center">
              <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-[var(--text)]">
                <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" />
                <span>{status === "queued" ? "Queued in image worker..." : "Generating image in background..."}</span>
              </div>
              <p className="line-clamp-2 max-w-[340px] text-[11px] text-[var(--text-muted)] text-center">
                {promptText}
              </p>
              <p className="text-[10px] text-[var(--text-muted)] opacity-80">
                You can keep chatting. You will get a notification when it finishes.
              </p>
            </div>
          </div>
        </div>
      ) : status === "done" && job?.dataUrl ? (
        <div className="space-y-2.5 p-3">
          <div className="overflow-hidden rounded-xl bg-[var(--bg)] flex items-center justify-center">
            <img
              src={job.dataUrl}
              alt={promptText}
              className="max-h-[420px] w-full object-contain"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <ImageIcon className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
              <span className="truncate font-mono text-[10px] text-[var(--text)]">
                {job.modelUsed || "AI Image"}
              </span>
              {job.savedInProject && job.relativePath ? (
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-700 dark:text-emerald-300">
                  Saved: {job.relativePath}
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-1.5">
              {targetWorkspace && !job.savedInProject ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveToProject()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[11px] text-[var(--text)] hover:border-[var(--primary)] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <FolderPlus className="h-3 w-3" />}
                  <span>Save to Project</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[11px] text-[var(--text)] hover:border-sky-500/60 cursor-pointer"
              >
                <Download className="h-3 w-3" />
                <span>Download</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(promptText);
                  setCopiedPrompt(true);
                  window.setTimeout(() => setCopiedPrompt(false), 1500);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                title="Copy prompt"
              >
                {copiedPrompt ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
              </button>
              <button
                type="button"
                onClick={() => deleteImageJob(job.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[11px] text-[var(--text-muted)] hover:border-rose-500/50 hover:text-rose-500 cursor-pointer"
                title="Delete stored image"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 p-3.5">
          <div className="flex min-w-0 items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <div className="min-w-0 space-y-0.5">
              <div className="text-xs font-medium text-[var(--text)]">Image generation did not complete</div>
              <p className="truncate text-[11px] text-[var(--text-muted)]">
                {job?.error || "Image job is no longer in memory."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              retryImageJob(jobId, {
                prompt: meta.prompt,
                filename: meta.filename,
                saveToProject: meta.saveToProject,
                workspaceFolder: targetWorkspace,
              })
            }
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text)] hover:border-[var(--primary)] cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Retry</span>
          </button>
        </div>
      )}
    </div>
  );
}

function isInteractiveArtifactBlock(lang: string, code: string): "html" | "react" | null {
  const low = lang.toLowerCase();
  if (low === "html" || low === "htm" || low === "svg" || low === "playground" || low === "game") {
    return "html";
  }
  if (
    (low === "tsx" || low === "jsx" || low === "react") &&
    /export\s+default\s+|function\s+[A-Z]\w*|const\s+[A-Z]\w*\s*=/.test(code)
  ) {
    return "react";
  }
  return null;
}

function InteractiveArtifactCard({
  kind,
  lang,
  code,
}: {
  kind: "html" | "react";
  lang: string;
  code: string;
}) {
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const [reloadKey, setReloadKey] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const srcDoc = useMemo(() => {
    if (kind === "react") {
      return buildMultiFileReactPreviewHtml({ "src/App.tsx": code }, false);
    }
    return buildLivePreviewHtml(code, false);
  }, [kind, code]);

  return (
    <div className="my-2.5 overflow-hidden rounded-xl bg-[var(--surface)] shadow-sm">
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[var(--surface-elevated)]/70 text-[11px]">
        <div className="flex items-center gap-1.5">
          <span className="font-medium text-[var(--text)]">
            {kind === "react" ? "Interactive React Sandbox" : "Interactive Preview"}
          </span>
          <span className="text-[10px] font-mono text-[var(--text-muted)]">({lang || kind})</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTab("preview")}
            className={`px-2 py-0.5 rounded-md text-[10px] font-medium cursor-pointer transition-colors ${
              tab === "preview"
                ? "bg-[var(--primary)]/15 text-[var(--text)]"
                : "text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            Preview
          </button>
          <button
            type="button"
            onClick={() => setTab("code")}
            className={`px-2 py-0.5 rounded-md text-[10px] font-medium cursor-pointer transition-colors ${
              tab === "code"
                ? "bg-[var(--primary)]/15 text-[var(--text)]"
                : "text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            Code
          </button>
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="px-1.5 py-0.5 rounded-md text-[10px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            title="Restart sandbox"
          >
            Restart
          </button>
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="px-1.5 py-0.5 rounded-md text-[10px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            title="Toggle height"
          >
            {expanded ? "Compact" : "Expand"}
          </button>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(code);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>
      </div>

      {tab === "preview" ? (
        <iframe
          key={reloadKey}
          srcDoc={srcDoc}
          sandbox="allow-scripts allow-forms"
          title="Inline Interactive Chat Sandbox"
          className={`w-full border-0 bg-white ${expanded ? "h-[540px]" : "h-[380px]"}`}
        />
      ) : (
        <pre className="p-3 overflow-x-auto text-[11px] font-mono text-[var(--text)] leading-relaxed max-h-[380px]">
          {code}
        </pre>
      )}
    </div>
  );
}

export const WizardRichMessage: React.FC<WizardRichMessageProps> = ({
  text,
  workspaceFolder,
}) => {
  const { addToast } = useAppStore();
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [runs, setRuns] = useState<Record<number, SandboxRunState>>({});

  const runCodeBlock = async (idx: number, lang: string, code: string) => {
    const rt = mapRunnableRuntime(lang);
    if (!rt) return;
    if (rt === "html") {
      const isSvg = lang.trim().toLowerCase() === "svg" || code.trim().startsWith("<svg");
      const wrapped = isSvg
        ? `<!doctype html><html><body style="margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#090d16;"><div style="max-width:94%;max-height:94%;display:flex;align-items:center;justify-content:center;">${code}</div></body></html>`
        : code;
      setRuns((prev) => ({
        ...prev,
        [idx]: { running: false, success: true, htmlPreview: wrapped },
      }));
      return;
    }
    setRuns((prev) => ({ ...prev, [idx]: { running: true } }));
    try {
      const res = await api.runAgentSandbox(rt, code, workspaceFolder || null);
      setRuns((prev) => ({
        ...prev,
        [idx]: {
          running: false,
          success: res.success,
          exitCode: res.exit_code,
          stdout: res.stdout,
          stderr: res.stderr,
        },
      }));
    } catch (err) {
      setRuns((prev) => ({
        ...prev,
        [idx]: {
          running: false,
          success: false,
          exitCode: -1,
          stderr: String(err),
        },
      }));
    }
  };

  const parts = text.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-2.5 text-xs sm:text-[13px] text-[var(--text)] leading-relaxed">
      {parts.map((part, idx) => {
        if (part.startsWith("```") && part.endsWith("```")) {
          const inner = part.slice(3, -3);
          const nl = inner.indexOf("\n");
          const lang = nl > 0 ? inner.slice(0, nl).trim() : "code";
          const code = nl > 0 ? inner.slice(nl + 1) : inner;

          if (lang.toLowerCase() === "image-job") {
            return <ImageJobCard key={idx} rawJson={code} workspaceFolder={workspaceFolder} />;
          }

          if (lang.toLowerCase() === "mermaid") {
            return <MermaidBlock key={idx} code={code} />;
          }

          if (lang.toLowerCase() === "chart") {
            const chartNode = renderChartBlock(code);
            if (chartNode) return <React.Fragment key={idx}>{chartNode}</React.Fragment>;
          }

          const interactiveKind = isInteractiveArtifactBlock(lang, code);
          if (interactiveKind) {
            return <InteractiveArtifactCard key={idx} kind={interactiveKind} lang={lang} code={code} />;
          }

          const runnable = mapRunnableRuntime(lang);
          const runState = runs[idx];

          return (
            <div key={idx} className="border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
              <div className="px-3 py-1.5 border-b border-[var(--border)] flex items-center justify-between text-[10px] font-mono text-[var(--text-muted)] bg-[var(--bg)]/40">
                <span>{lang || "code"}</span>
                <div className="flex items-center gap-2">
                  {runnable && (
                    <button
                      type="button"
                      disabled={runState?.running}
                      onClick={() => runCodeBlock(idx, lang, code)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 border border-[var(--primary)]/50 text-[var(--primary)] hover:bg-[var(--primary)]/10 cursor-pointer"
                    >
                      {runState?.running ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : runnable === "html" ? (
                        <Eye className="w-3 h-3" />
                      ) : (
                        <Play className="w-3 h-3" />
                      )}
                      <span>
                        {runState?.running ? "Running..." : runnable === "html" ? "Hot Preview" : "Run in Sandbox"}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(code);
                      setCopiedIdx(idx);
                      setTimeout(() => setCopiedIdx(null), 1500);
                      addToast({ type: "success", title: "Copied code" });
                    }}
                    className="inline-flex items-center gap-1 hover:text-[var(--text)] cursor-pointer"
                  >
                    {copiedIdx === idx ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedIdx === idx ? "Copied" : "Copy"}</span>
                  </button>
                </div>
              </div>
              <pre className="p-3 font-mono text-[11px] leading-5 overflow-x-auto">
                {highlightCodeTokens(code)}
              </pre>
              {runState && !runState.running && (
                <div className="border-t border-[var(--border)] bg-[var(--bg)] p-2.5 space-y-1.5">
                  {runState.htmlPreview !== undefined ? (
                    <iframe
                      title={`Sandbox preview ${idx}`}
                      sandbox=""
                      srcDoc={runState.htmlPreview}
                      className="w-full h-64 bg-white border border-[var(--border)]"
                    />
                  ) : (
                    <>
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className="flex items-center gap-1 text-[var(--text-muted)]">
                          <Terminal className="w-3 h-3" />
                          Sandbox Output
                        </span>
                        <span className={runState.success ? "text-emerald-400" : "text-rose-400"}>
                          exit {runState.exitCode}
                        </span>
                      </div>
                      {runState.stdout && (
                        <pre className="text-[11px] font-mono text-[var(--text)] whitespace-pre-wrap max-h-48 overflow-auto">
                          {runState.stdout}
                        </pre>
                      )}
                      {runState.stderr && (
                        <pre className="text-[11px] font-mono text-rose-400 whitespace-pre-wrap max-h-40 overflow-auto">
                          {runState.stderr}
                        </pre>
                      )}
                      {!runState.stdout && !runState.stderr && (
                        <div className="text-[11px] font-mono text-[var(--text-muted)]">(no output)</div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          );
        }
        return <React.Fragment key={idx}>{renderMarkdownSegment(part)}</React.Fragment>;
      })}
    </div>
  );
};
