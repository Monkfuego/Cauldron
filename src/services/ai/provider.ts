import { z } from "zod";
import { api } from "@/services/api";
import type { AppSettings } from "@/types";

export interface AiCallOptions {
  settings: AppSettings;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  jsonMode?: boolean;
}

export async function ensureAiConfigured(settings: AppSettings): Promise<void> {
  const hasKey = await api.checkAiApiKey(settings.ai_provider);
  if (!hasKey) {
    throw new Error(
      `No API key configured for provider "${settings.ai_provider}". Go to Settings -> AI Provider to add your key, or use manual / playbook-based creation.`
    );
  }
}

export async function callAiRaw(opts: AiCallOptions): Promise<{
  content: string;
  model: string;
  tokensUsed: number;
}> {
  await ensureAiConfigured(opts.settings);
  const res = await api.runAiCompletion({
    provider: opts.settings.ai_provider,
    model: opts.settings.ai_model,
    base_url: opts.settings.ai_base_url,
    system_prompt: opts.systemPrompt,
    user_prompt: opts.userPrompt,
    temperature: opts.temperature ?? 0.2,
    json_mode: opts.jsonMode ?? false,
  });
  return {
    content: res.content,
    model: res.model,
    tokensUsed: res.tokens_used,
  };
}

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export async function callAiStructured<T>(
  opts: AiCallOptions,
  schema: z.ZodType<T>
): Promise<{ data: T; tokensUsed: number }> {
  const res = await callAiRaw({ ...opts, jsonMode: true });
  const jsonText = extractJsonText(res.content);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    throw new Error(
      `AI returned invalid JSON: ${err instanceof Error ? err.message : String(err)}`
    );
  }
  const validated = schema.safeParse(parsed);
  if (!validated.success) {
    const issues = validated.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`AI output failed schema validation: ${issues}`);
  }
  return { data: validated.data, tokensUsed: res.tokensUsed };
}
