import { api } from "@/services/api";
import { enqueueImageJob } from "@/services/ai/imageWorkerQueue";
import type { CodeStudioPlanResponse } from "@/services/coding/codeStudioHelper";

export type FrontendAgentMode = "planning" | "fast";
export type FrontendTargetFramework = "react_ts" | "nextjs" | "flutter" | "react_native";

export interface FrontendAgentTrace {
  id: string;
  timestamp: string;
  kind: "tool_call" | "tool_result" | "info" | "error";
  message: string;
  detail?: string;
}

export interface FrontendAgentResult {
  plan: CodeStudioPlanResponse;
  tokensUsed: number;
  stepsExecuted: number;
}

function safeParseJson(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const first = cleaned.indexOf("{");
    const last = cleaned.lastIndexOf("}");
    if (first !== -1 && last > first) {
      try {
        return JSON.parse(cleaned.slice(first, last + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isUsefulWorkspaceFile(relPath: string): boolean {
  const p = relPath.replace(/\\/g, "/");
  return !(
    p.startsWith(".git/") ||
    p.includes("/.git/") ||
    p.startsWith("node_modules/") ||
    p.includes("/node_modules/") ||
    p.startsWith(".cauldron_sandbox/") ||
    p.startsWith("dist/") ||
    p.startsWith("target/")
  );
}

async function executeFrontendTool(
  tool: string,
  args: Record<string, unknown>,
  ctx: {
    folderPath: string;
    previewHtml: string;
    selectedElement?: { selector: string; tag: string; text: string } | null;
    onPreviewHtml?: (html: string) => void;
    onWorkspaceUpdated?: () => Promise<void>;
  },
): Promise<string> {
  const folder = ctx.folderPath.trim();

  switch (tool) {
    case "list_project_files": {
      if (!folder) return "No project folder selected. Working in standalone preview sandbox.";
      const files = await api.listProjectFiles(folder);
      const clean = files
        .filter((f) => f.exists && !f.is_dir && isUsefulWorkspaceFile(f.relative_path))
        .map((f) => f.relative_path)
        .slice(0, 120);
      return JSON.stringify(clean);
    }

    case "read_project_file": {
      if (!folder) return "No project folder selected.";
      const rel = String(args.relative_path ?? "").trim();
      if (!rel) return "Missing relative_path.";
      const txt = await api.readProjectFile(folder, rel);
      return txt.slice(0, 6000);
    }

    case "rag_search": {
      if (!folder) return "No project folder selected.";
      const query = String(args.query ?? "").trim();
      const topK = Math.min(Math.max(Number(args.top_k ?? 6), 1), 12);
      if (!query) return "Missing query.";
      const tokens = query
        .toLowerCase()
        .split(/[^a-z0-9_./-]+/)
        .filter((t) => t.length >= 2);
      const files = await api.listProjectFiles(folder);
      const candidates = files
        .filter(
          (f) =>
            !f.is_dir &&
            f.exists &&
            isUsefulWorkspaceFile(f.relative_path) &&
            /\.(ts|tsx|js|jsx|py|html|css|json|sql|md|toml|yaml|yml)$/i.test(f.relative_path),
        )
        .slice(0, 80);

      const hits: { file: string; lines: string; score: number; snippet: string }[] = [];
      for (const f of candidates) {
        try {
          const content = await api.readProjectFile(folder, f.relative_path);
          const lines = content.split("\n");
          for (let start = 0; start < lines.length; start += 25) {
            const slice = lines.slice(start, start + 35);
            const chunk = slice.join("\n");
            const lower = chunk.toLowerCase();
            let score = 0;
            for (const tok of tokens) {
              if (lower.includes(tok)) score += 2;
              if (f.relative_path.toLowerCase().includes(tok)) score += 1;
            }
            if (score > 0) {
              hits.push({
                file: f.relative_path,
                lines: `L${start + 1}-L${start + slice.length}`,
                score,
                snippet: chunk.slice(0, 700),
              });
            }
          }
        } catch {
          // Skip unreadable files
        }
      }
      hits.sort((a, b) => b.score - a.score);
      const top = hits.slice(0, topK);
      return top.length > 0 ? JSON.stringify(top) : `No matches for "${query}".`;
    }

    case "write_project_files": {
      const files = Array.isArray(args.files)
        ? (args.files as { relative_path: string; content: string }[]).filter(
            (f) => f && typeof f.relative_path === "string" && typeof f.content === "string",
          )
        : [];
      if (files.length === 0) return "Missing files array.";
      const htmlCandidate = files.find((f) => f.relative_path.toLowerCase().endsWith(".html"));
      if (htmlCandidate && ctx.onPreviewHtml) {
        ctx.onPreviewHtml(htmlCandidate.content);
      }
      if (!folder) {
        return JSON.stringify({
          written: files.map((f) => f.relative_path),
          note: "Updated live sandbox preview (no project folder selected).",
        });
      }
      const overwrite = args.overwrite !== false;
      const res = await api.writeProjectFilesBatch(folder, files, overwrite);
      if (ctx.onWorkspaceUpdated) {
        await ctx.onWorkspaceUpdated();
      }
      return JSON.stringify(res);
    }

    case "run_workspace_command": {
      if (!folder) return "No project folder selected.";
      const command = String(args.command ?? "").trim();
      if (!command) return "Missing command.";
      const res = await api.runUserTerminalCommand("powershell", folder, command);
      return JSON.stringify({
        exit_code: res.exit_code,
        duration_ms: res.duration_ms,
        stdout: res.stdout.slice(0, 3500),
        stderr: res.stderr.slice(0, 2000),
      });
    }

    case "run_sandbox_script": {
      const runtime = String(args.runtime ?? "node").toLowerCase();
      const rt = runtime === "python" || runtime === "py" ? "python" : runtime === "powershell" || runtime === "ps1" ? "powershell" : "node";
      const code = String(args.code ?? "");
      if (!code.trim()) return "Missing code.";
      const res = await api.runAgentSandbox(rt, code, folder || null);
      return JSON.stringify({
        success: res.success,
        exit_code: res.exit_code,
        stdout: res.stdout.slice(0, 3500),
        stderr: res.stderr.slice(0, 2000),
      });
    }

    case "web_search": {
      const q = String(args.query ?? "").trim();
      if (!q) return "Missing query.";
      const hits = await api.webSearchLive(q);
      return JSON.stringify(hits.slice(0, 6));
    }

    case "fetch_url": {
      const url = String(args.url ?? "").trim();
      if (!(url.startsWith("http://") || url.startsWith("https://"))) {
        return "Only http:// or https:// URLs are allowed.";
      }
      const res = await api.executeHttpRequest({
        method: "GET",
        url,
        headers: { Accept: "application/json, text/plain, text/html" },
        timeout_ms: 8000,
      });
      const clean = res.body.trim().startsWith("<") ? stripHtmlToText(res.body) : res.body;
      return `HTTP ${res.status}:\n${clean.slice(0, 4000)}`;
    }

    case "search_stock_images": {
      const q = String(args.query ?? "").trim();
      if (!q) return "Missing query.";
      const res = await api.executeHttpRequest({
        method: "GET",
        url: `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrnamespace=6&gsrlimit=6&prop=imageinfo&iiprop=url|mime|size&format=json`,
        headers: { Accept: "application/json" },
        timeout_ms: 8000,
      });
      const json = JSON.parse(res.body) as {
        query?: {
          pages?: Record<
            string,
            { title?: string; imageinfo?: { url?: string; mime?: string; width?: number; height?: number }[] }
          >;
        };
      };
      const imgs = Object.values(json.query?.pages ?? {})
        .map((p) => {
          const info = p.imageinfo?.[0];
          return info?.url && /^image\/(jpeg|png|webp|svg)/i.test(info.mime || "")
            ? { title: p.title?.replace(/^File:/, "") || q, url: info.url }
            : null;
        })
        .filter(Boolean)
        .slice(0, 5);
      return JSON.stringify(imgs);
    }

    case "generate_image_asset": {
      const prompt = String(args.prompt ?? "Frontend UI Visual").trim();
      const saveToProject = args.save_to_project !== false && Boolean(folder);
      const rawFilename = String(args.filename ?? "public/assets/generated_ui.png").replace(/^\/+/, "");
      const job = enqueueImageJob({
        prompt,
        filename: rawFilename,
        saveToProject,
        workspaceFolder: folder || null,
      });
      return JSON.stringify({
        status: job.status,
        job_id: job.id,
        relative_path: job.filename,
        usage_in_html: saveToProject ? `/${job.filename.replace(/^public\//, "")}` : undefined,
      });
    }

    case "inspect_live_preview": {
      return JSON.stringify({
        selected_element: ctx.selectedElement ?? null,
        preview_html_excerpt: ctx.previewHtml.slice(0, 2600),
      });
    }

    case "fetch_figma_design": {
      const url = String(args.figma_url ?? args.url ?? "").trim();
      const token = String(args.figma_token ?? "").trim();
      const keyMatch = url.match(/figma\.com\/(?:file|design|proto)\/([a-zA-Z0-9]+)/i);
      if (!keyMatch) return "Invalid Figma URL. Expected https://www.figma.com/design/<fileKey>/...";
      const fileKey = keyMatch[1];
      const nodeMatch = url.match(/node-id=([^&]+)/i);
      const nodeId = nodeMatch ? decodeURIComponent(nodeMatch[1]).replace("-", ":") : "";
      if (!token) {
        return JSON.stringify({
          file_key: fileKey,
          node_id: nodeId || null,
          note: "No Figma Personal Access Token provided. Attach a screenshot/export or add a Figma PAT in the + Figma menu for live node/token extraction.",
        });
      }
      const endpoint = nodeId
        ? `https://api.figma.com/v1/files/${fileKey}/nodes?ids=${encodeURIComponent(nodeId)}&depth=4`
        : `https://api.figma.com/v1/files/${fileKey}?depth=3`;
      const res = await api.executeHttpRequest({
        method: "GET",
        url: endpoint,
        headers: { "X-Figma-Token": token, Accept: "application/json" },
        timeout_ms: 10000,
      });
      return `Figma HTTP ${res.status}:\n${res.body.slice(0, 4800)}`;
    }

    default:
      return `Unknown tool '${tool}'.`;
  }
}

export interface FrontendModelCandidate {
  id: string;
  label: string;
  provider: string;
  model: string;
  baseUrl: string;
}

export async function runFrontendStudioAgentTurn(opts: {
  provider: string;
  model: string;
  baseUrl: string;
  fallbackModels?: FrontendModelCandidate[];
  userPrompt: string;
  mode: FrontendAgentMode;
  targetFramework?: FrontendTargetFramework;
  maxSteps: number;
  projectName?: string;
  folderPath: string;
  previewHtml: string;
  selectedElement?: { selector: string; tag: string; text: string } | null;
  contextSnippets?: string;
  recentHistory?: string;
  images?: { mime_type: string; data_base64: string }[];
  shouldAbort?: () => boolean;
  onTrace?: (trace: FrontendAgentTrace) => void;
  onModelFallback?: (model: FrontendModelCandidate, reason: string) => void;
  onPreviewHtml?: (html: string) => void;
  onWorkspaceUpdated?: () => Promise<void>;
}): Promise<FrontendAgentResult> {
  const pushTrace = (kind: FrontendAgentTrace["kind"], message: string, detail?: string) => {
    opts.onTrace?.({
      id: `ft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toLocaleTimeString(),
      kind,
      message,
      detail,
    });
  };

  const fw = opts.targetFramework ?? "react_ts";
  const frameworkGuide =
    fw === "nextjs"
      ? `TARGET FRAMEWORK: Next.js (App Router + TypeScript + Tailwind CSS).
   - Organize files cleanly: src/types/*.ts, src/lib/api.ts, src/components/*.tsx (mark interactive components with "use client"), src/app/layout.tsx, src/app/page.tsx, src/app/globals.css, package.json.`
      : fw === "flutter"
        ? `TARGET FRAMEWORK: Flutter (Dart Material 3 / Cupertino).
   - Organize files cleanly: pubspec.yaml, lib/main.dart, lib/models/*.dart, lib/services/api_client.dart, lib/screens/*.dart, lib/widgets/*.dart.
   - ALSO include a lightweight preview mirror in preview/index.html or src/App.tsx ONLY if needed for quick web preview, while keeping lib/*.dart as the primary production code.`
        : fw === "react_native"
          ? `TARGET FRAMEWORK: React Native (Expo + TypeScript).
   - Organize files cleanly: App.tsx, src/types/*.ts, src/services/api.ts, src/screens/*.tsx, src/components/*.tsx, app.json, package.json using View, Text, SafeAreaView, ScrollView, TouchableOpacity, TextInput, FlatList, StyleSheet.`
          : `TARGET FRAMEWORK: React 19 + TypeScript + Tailwind CSS (Vite).
   - Organize files cleanly: src/types/*.ts, src/lib/api.ts, src/components/*.tsx, src/App.tsx, src/main.tsx, src/index.css, index.html, package.json.`;

  const systemPrompt = `You are the Cauldron Frontend Studio Architect (an autonomous multi-file UI engineer with live workspace, sandbox, build, Figma, and vision tools).
Mode: ${opts.mode === "planning" ? "Inspect workspace -> Design multi-file architecture -> Write files -> Verify build/preview" : "Fast direct multi-file frontend edit"}.
${frameworkGuide}
NEVER claim you lack project files or routes without calling list_project_files / rag_search / read_project_file first!

Available Tools:
- list_project_files(): list clean workspace files (filters out .git, node_modules, .cauldron_sandbox).
- read_project_file(relative_path): read any file in the project (backend routes, schemas, package.json, components).
- rag_search(query, top_k): search across the project codebase for endpoints, routes, types, or UI components.
- write_project_files(files, overwrite): write/update multiple project files directly to disk (and update live HTML preview).
- run_workspace_command(command): run build/typecheck/test commands (e.g., "npm run build", "npx tsc --noEmit", "flutter analyze", "pytest") in the project folder.
- run_sandbox_script(runtime, code): execute your own Node.js, Python, or PowerShell script in an isolated sandbox to test API contracts, generate assets/data, or verify logic.
- web_search(query) & fetch_url(url): look up live docs, icons, or APIs.
- search_stock_images(query) & generate_image_asset(prompt, filename, save_to_project): fetch stock images or generate AI raster visuals.
- fetch_figma_design(figma_url, figma_token?): inspect Figma design files/frames/tokens when a Figma URL is provided.
- inspect_live_preview(): inspect the current sandbox HTML and user-selected DOM element.

Rules:
1. If a project folder is active, ALWAYS inspect existing files/routes with list_project_files / rag_search / read_project_file before writing code so your frontend connects cleanly to real backend endpoints.
2. NEVER dump a naive single-file index.html toy page. Always build a complete multi-file application following the TARGET FRAMEWORK structure above.
3. VISUAL CRAFT & VISION: If inspiration screenshots, screen-recording frames, or Figma specs are attached, match their layout hierarchy, palette, spacing, motion, and typography faithfully. Include skeleton loading states, empty states, optimistic CRUD, and responsive mobile/tablet/desktop layouts. Never use em dashes in copy.
4. UNIT TESTS & AUTOMATED VERIFICATION: Include at least one unit/component test file (e.g., src/__tests__/App.test.tsx for React/Next/RN, or test/widget_test.dart for Flutter) covering core UI/state behavior. After writing files, verify with run_workspace_command (e.g., "npx tsc --noEmit" or "npm test" or "flutter analyze") and fix any errors before returning "action": "final".

At each step, return ONLY valid JSON in ONE of two shapes:
1. Call a tool:
   { "action": "tool_call", "tool": "list_project_files", "args": {}, "thought": "discover routes and frontend stack" }
2. Finish with the final frontend deliverable:
   {
     "action": "final",
     "plan_summary": "concise summary of what was inspected, built, and verified",
     "steps": ["step 1", "step 2"],
     "files": [
       { "relative_path": "src/types/portal.ts", "action": "create", "content": "..." },
       { "relative_path": "src/lib/api.ts", "action": "create", "content": "..." },
       { "relative_path": "src/components/PortalTable.tsx", "action": "create", "content": "..." },
       { "relative_path": "src/App.tsx", "action": "modify", "content": "..." }
     ],
     "run_command": "optional dev/build command"
   }`;

  const scratchpad: string[] = [];
  let totalTokens = 0;
  let stepsExecuted = 0;
  const maxLoop = Math.max(2, Math.min(24, opts.maxSteps));
  const writtenFilesMap = new Map<string, { relative_path: string; action: "create" | "modify"; content: string }>();

  const modelChain: FrontendModelCandidate[] = [
    {
      id: "primary",
      label: opts.model,
      provider: opts.provider,
      model: opts.model,
      baseUrl: opts.baseUrl,
    },
    ...(opts.fallbackModels ?? []).filter(
      (m) => !(m.provider === opts.provider && m.model === opts.model),
    ),
  ];
  let modelIdx = 0;
  let lastToolSignature = "";
  let verifiedClean = false;
  let autoVerifyAttempts = 0;

  const isFallbackWorthyError = (errText: string) =>
    /429|410|404|403|400|502|503|too many requests|rate.?limit|quota|not found|not supported|gone|unavailable/i.test(
      errText,
    );

  for (let step = 0; step < maxLoop; step++) {
    if (opts.shouldAbort?.()) {
      throw new Error("Cancelled by user");
    }
    stepsExecuted = step + 1;

    const userPromptPayload = `Project: ${opts.projectName || "Standalone Studio"}
Workspace Folder: ${opts.folderPath || "(none - standalone preview)"}
${opts.selectedElement ? `Selected DOM Element: <${opts.selectedElement.tag}> (${opts.selectedElement.selector}) "${opts.selectedElement.text}"\n` : ""}${opts.contextSnippets ? `Attached Files:\n${opts.contextSnippets}\n` : ""}${opts.recentHistory ? `Recent Conversation:\n${opts.recentHistory}\n` : ""}User Request:
${opts.userPrompt}

${scratchpad.length > 0 ? `Tool Observations So Far:\n${scratchpad.join("\n\n")}\n\nNext JSON step (call a NEW tool or return "action": "final"):` : `Start by inspecting the workspace/routes if needed, or return JSON:`}`;

    let aiResp: Awaited<ReturnType<typeof api.runAiCompletion>> | null = null;
    let lastErr: unknown = null;
    while (modelIdx < modelChain.length) {
      const candidate = modelChain[modelIdx];
      try {
        aiResp = await api.runAiCompletion({
          provider: candidate.provider,
          model: candidate.model,
          base_url: candidate.baseUrl,
          system_prompt: systemPrompt,
          user_prompt: userPromptPayload,
          temperature: 0.2,
          json_mode: true,
          images: step === 0 && opts.images && opts.images.length > 0 ? opts.images : undefined,
        });
        break;
      } catch (err) {
        lastErr = err;
        const msg = String(err);
        if (isFallbackWorthyError(msg) && modelIdx + 1 < modelChain.length) {
          const nextCandidate = modelChain[modelIdx + 1];
          pushTrace("info", `Model ${candidate.label} hit limit/error; falling back to ${nextCandidate.label}`, msg.slice(0, 160));
          opts.onModelFallback?.(nextCandidate, msg);
          modelIdx += 1;
          continue;
        }
        throw err;
      }
    }
    if (!aiResp) {
      throw lastErr instanceof Error ? lastErr : new Error(String(lastErr || "All AI models failed"));
    }
    totalTokens += aiResp.tokens_used;

    if (opts.shouldAbort?.()) {
      throw new Error("Cancelled by user");
    }

    const parsed = safeParseJson(aiResp.content);
    if (!parsed) {
      return {
        plan: {
          plan_summary: aiResp.content.trim(),
          steps: [],
          files: Array.from(writtenFilesMap.values()),
        },
        tokensUsed: totalTokens,
        stepsExecuted,
      };
    }

    if (parsed.action === "tool_call" && typeof parsed.tool === "string") {
      const toolName = parsed.tool;
      const toolArgs = (parsed.args && typeof parsed.args === "object" ? parsed.args : {}) as Record<string, unknown>;
      const sig = `${toolName}:${JSON.stringify(toolArgs)}`;
      if (sig === lastToolSignature) {
        pushTrace("info", `Skipped duplicate ${toolName} call`);
        scratchpad.push(`[Step ${step + 1} | ${toolName} SKIPPED]\nYou already ran ${toolName} with these exact arguments. Use the previous result and proceed to write_project_files or action: "final".`);
        continue;
      }
      lastToolSignature = sig;
      pushTrace("tool_call", `${toolName}${parsed.thought ? `: ${String(parsed.thought)}` : ""}`, JSON.stringify(toolArgs));
      try {
        const result = await executeFrontendTool(toolName, toolArgs, {
          folderPath: opts.folderPath,
          previewHtml: opts.previewHtml,
          selectedElement: opts.selectedElement,
          onPreviewHtml: opts.onPreviewHtml,
          onWorkspaceUpdated: opts.onWorkspaceUpdated,
        });
        if (toolName === "write_project_files" && Array.isArray(toolArgs.files)) {
          verifiedClean = false;
          for (const f of toolArgs.files as { relative_path?: string; action?: string; content?: string }[]) {
            if (f?.relative_path && typeof f.content === "string") {
              writtenFilesMap.set(f.relative_path, {
                relative_path: f.relative_path,
                action: f.action === "modify" ? "modify" : "create",
                content: f.content,
              });
            }
          }
        }
        if (toolName === "run_workspace_command") {
          try {
            const cmdParsed = JSON.parse(result) as { exit_code?: number };
            if (cmdParsed.exit_code === 0) {
              verifiedClean = true;
            }
          } catch {
            // Ignore parse error
          }
        }
        pushTrace("tool_result", `${toolName} completed`, result.slice(0, 260));
        scratchpad.push(`[Step ${step + 1} | ${toolName}]\nArgs: ${JSON.stringify(toolArgs)}\nResult:\n${result.slice(0, 4200)}`);
      } catch (err) {
        const msg = String(err);
        pushTrace("error", `${toolName} failed`, msg);
        scratchpad.push(`[Step ${step + 1} | ${toolName} ERROR]\n${msg}`);
      }
      continue;
    }

    const rawFiles = Array.isArray(parsed.files) ? parsed.files : [];
    const normalizedFiles = rawFiles
      .filter((f): f is { relative_path: string; action?: string; content: string } =>
        Boolean(f && typeof f === "object" && typeof (f as { relative_path?: unknown }).relative_path === "string" && typeof (f as { content?: unknown }).content === "string"),
      )
      .map((f) => ({
        relative_path: f.relative_path,
        action: (f.action === "modify" ? "modify" : "create") as "create" | "modify",
        content: f.content,
      }));

    for (const nf of normalizedFiles) {
      writtenFilesMap.set(nf.relative_path, nf);
    }

    // Automated faultproof post-write verification & self-debug loop
    const finalFiles = Array.from(writtenFilesMap.values());
    if (
      opts.folderPath.trim() &&
      finalFiles.length > 0 &&
      !verifiedClean &&
      autoVerifyAttempts < 2 &&
      step < maxLoop - 1
    ) {
      autoVerifyAttempts += 1;
      try {
        await api.writeProjectFilesBatch(
          opts.folderPath.trim(),
          finalFiles.map((f) => ({ relative_path: f.relative_path, content: f.content })),
          true,
        );
        await opts.onWorkspaceUpdated?.();
        const verifyCmd =
          fw === "flutter"
            ? "flutter analyze"
            : "if (Test-Path tsconfig.json) { npx tsc --noEmit }";
        pushTrace("tool_call", `Auto-verify: ${verifyCmd}`);
        const check = await api.runUserTerminalCommand("powershell", opts.folderPath.trim(), verifyCmd);
        if (check.exit_code !== 0) {
          const errOut = `${check.stdout}\n${check.stderr}`.trim().slice(0, 3200);
          pushTrace("error", "Auto-verify found issues; self-debugging...", errOut.slice(0, 220));
          scratchpad.push(
            `[AUTO-VERIFY FAILED (exit ${check.exit_code})]\nCommand: ${verifyCmd}\nOutput:\n${errOut}\n\nFix all reported errors and return updated files via write_project_files or action: "final".`,
          );
          continue;
        }
        verifiedClean = true;
        pushTrace("tool_result", "Auto-verify passed with 0 errors");
      } catch (verifyErr) {
        pushTrace("info", "Auto-verify skipped", String(verifyErr).slice(0, 120));
      }
    }

    return {
      plan: {
        plan_summary: String(parsed.plan_summary ?? parsed.summary ?? "Frontend update completed."),
        steps: Array.isArray(parsed.steps) ? parsed.steps.map(String) : [],
        files: finalFiles,
        run_command: typeof parsed.run_command === "string" ? parsed.run_command : undefined,
      },
      tokensUsed: totalTokens,
      stepsExecuted,
    };
  }

  return {
    plan: {
      plan_summary: `Reached loop limit (${maxLoop} steps). Review the tool observations or increase the loop budget.`,
      steps: [],
      files: Array.from(writtenFilesMap.values()),
    },
    tokensUsed: totalTokens,
    stepsExecuted,
  };
}
