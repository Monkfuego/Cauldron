import { describe, expect, it } from "vitest";
import {
  AGENT_MODELS_MATRIX,
  HUGGINGFACE_MODEL_PRESETS,
  LLM_AGENTS_CATALOG,
  generateHuggingFaceSnippet,
} from "@/services/llm/llmAgentsCatalog";

describe("llmAgentsCatalog", () => {
  it("covers LangChain, LangGraph, HuggingFace, and MCP/Evals templates", () => {
    const categories = new Set(LLM_AGENTS_CATALOG.map((item) => item.category));
    expect(categories.has("langchain")).toBe(true);
    expect(categories.has("langgraph")).toBe(true);
    expect(categories.has("huggingface")).toBe(true);
    expect(categories.has("mcp_evals")).toBe(true);
  });

  it("includes multi-provider agentic model specs with tool-calling ratings", () => {
    const providers = new Set(AGENT_MODELS_MATRIX.map((m) => m.provider));
    expect(providers.has("Anthropic")).toBe(true);
    expect(providers.has("OpenAI")).toBe(true);
    expect(providers.has("Google Gemini")).toBe(true);
    expect(providers.has("Hugging Face / Local")).toBe(true);
  });

  it("generates valid Hugging Face InferenceClient and Transformers local snippets", () => {
    const coder = HUGGINGFACE_MODEL_PRESETS.find((p) => p.id === "qwen-2-5-coder-7b")!;
    const apiCode = generateHuggingFaceSnippet(coder, "inference_api");
    const localCode = generateHuggingFaceSnippet(coder, "transformers_local");
    expect(apiCode).toContain("InferenceClient");
    expect(apiCode).toContain(coder.repoId);
    expect(localCode).toContain("pipeline(");
    expect(localCode).toContain(coder.repoId);
  });
});
