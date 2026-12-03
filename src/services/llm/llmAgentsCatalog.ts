export interface LlmPatternTemplate {
  id: string;
  name: string;
  category: "langchain" | "langgraph" | "huggingface" | "mcp_evals" | "serving_routing";
  tags: string[];
  description: string;
  installCommand: string;
  files: { relative_path: string; content: string }[];
}

export type LlmProviderName =
  | "OpenAI"
  | "Anthropic"
  | "Google Gemini"
  | "NVIDIA"
  | "DeepSeek"
  | "xAI"
  | "Mistral"
  | "Cohere"
  | "Groq"
  | "Together"
  | "Perplexity"
  | "OpenRouter"
  | "Hugging Face / Local";

export interface AgentModelSpec {
  id: string;
  provider: LlmProviderName;
  modelId: string;
  contextWindow: string;
  bestFor: string;
  toolCalling: "Excellent" | "Very Good" | "Good";
  reasoning: "High" | "Medium";
  costTier: "Low" | "Medium" | "High" | "Free (Self-Hosted)";
  capabilities: ("coding" | "reasoning" | "fast" | "long_context" | "local" | "multimodal")[];
  notes: string;
}

export interface HuggingFaceModelPreset {
  id: string;
  repoId: string;
  task: "text-generation" | "feature-extraction" | "automatic-speech-recognition" | "text-classification";
  vramHint: string;
  license: string;
  summary: string;
}

export interface EcosystemToolSpec {
  id: string;
  name: string;
  category: "framework" | "inference" | "eval_guardrails";
  language: "Python" | "TypeScript" | "Python / TS" | "CLI / Server";
  packageName?: string;
  installCommand: string;
  bestFor: string;
  notes: string;
}

export type LlmUseCaseId =
  | "coding_agents"
  | "multi_agent"
  | "high_volume_routing"
  | "long_context_rag"
  | "private_local"
  | "voice_multimodal"
  | "fine_tuning";

export type LlmBudgetMode = "quality" | "balanced" | "low_cost" | "free_local";

export interface LlmStackRecommendation {
  primaryModel: string;
  fallbackModel: string;
  framework: string;
  servingGateway: string;
  evalGuardrails: string;
  rationale: string;
  suggestedTemplateId: string;
}

export const AGENT_MODELS_MATRIX: AgentModelSpec[] = [
  {
    id: "claude-fable-5-2",
    provider: "Anthropic",
    modelId: "claude-fable-5-2",
    contextWindow: "1M",
    bestFor: "Deep long-horizon reasoning, complex autonomous research & architecture",
    toolCalling: "Excellent",
    reasoning: "High",
    costTier: "High",
    capabilities: ["reasoning", "coding", "long_context"],
    notes: "Top Anthropic tier for demanding multi-hour agentic workflows.",
  },
  {
    id: "claude-opus-5-5",
    provider: "Anthropic",
    modelId: "claude-opus-5-5",
    contextWindow: "1M",
    bestFor: "Long-horizon agentic coding, LangGraph supervisors, multi-repo orchestration",
    toolCalling: "Excellent",
    reasoning: "High",
    costTier: "High",
    capabilities: ["coding", "reasoning", "long_context"],
    notes: "Flagship Anthropic agentic model with 1M context and structured tool use.",
  },
  {
    id: "claude-sonnet-5-5",
    provider: "Anthropic",
    modelId: "claude-sonnet-5-5",
    contextWindow: "1M",
    bestFor: "Balanced production agents, code generation, fast tool orchestration",
    toolCalling: "Excellent",
    reasoning: "High",
    costTier: "Medium",
    capabilities: ["coding", "reasoning", "long_context"],
    notes: "Primary balanced tier combining high intelligence with low latency.",
  },
  {
    id: "claude-haiku-5-5",
    provider: "Anthropic",
    modelId: "claude-haiku-5-5",
    contextWindow: "1M",
    bestFor: "High-throughput routing, intent classification, extraction workers",
    toolCalling: "Very Good",
    reasoning: "Medium",
    costTier: "Low",
    capabilities: ["fast", "long_context"],
    notes: "Fastest, lowest-cost Anthropic model for sub-second classification.",
  },
  {
    id: "gpt-6-2-astra",
    provider: "OpenAI",
    modelId: "gpt-6.2-astra",
    contextWindow: "1M",
    bestFor: "Heavy reasoning, architectural critique, demanding multi-step agents",
    toolCalling: "Excellent",
    reasoning: "High",
    costTier: "High",
    capabilities: ["reasoning", "coding", "long_context", "multimodal"],
    notes: "Flagship OpenAI reasoning model with native multimodal and strict schema support.",
  },
  {
    id: "gpt-6-2-sol",
    provider: "OpenAI",
    modelId: "gpt-6.2-sol",
    contextWindow: "1M",
    bestFor: "Everyday professional workflows, structured JSON outputs, scaling apps",
    toolCalling: "Excellent",
    reasoning: "High",
    costTier: "Medium",
    capabilities: ["coding", "reasoning", "long_context", "multimodal"],
    notes: "Balanced OpenAI workhorse for reliable tool-calling loops.",
  },
  {
    id: "gpt-6-1-terra",
    provider: "OpenAI",
    modelId: "gpt-6.1-terra",
    contextWindow: "1M",
    bestFor: "Visual reasoning, UI inspection, computer-use & browser agents",
    toolCalling: "Very Good",
    reasoning: "High",
    costTier: "Medium",
    capabilities: ["multimodal", "fast", "long_context"],
    notes: "Optimized for screenshot parsing, OCR, and computer-use loops.",
  },
  {
    id: "gpt-6-luna",
    provider: "OpenAI",
    modelId: "gpt-6-luna",
    contextWindow: "1M",
    bestFor: "Ultra-efficient lightweight tasks, high-volume classification & tagging",
    toolCalling: "Very Good",
    reasoning: "Medium",
    costTier: "Low",
    capabilities: ["fast", "long_context"],
    notes: "Budget-friendly OpenAI tier for high-QPS pipelines.",
  },
  {
    id: "gemini-4-carbon",
    provider: "Google Gemini",
    modelId: "gemini-4-carbon",
    contextWindow: "2M",
    bestFor: "Deep research, full-repo synthesis, advanced software engineering",
    toolCalling: "Excellent",
    reasoning: "High",
    costTier: "Medium",
    capabilities: ["reasoning", "coding", "long_context", "multimodal"],
    notes: "Top-tier Gemini reasoning model across massive codebases, video, and docs.",
  },
  {
    id: "gemini-4-argon",
    provider: "Google Gemini",
    modelId: "gemini-4-argon",
    contextWindow: "2M",
    bestFor: "Efficient frontier reasoning balancing speed with lower inference cost",
    toolCalling: "Excellent",
    reasoning: "High",
    costTier: "Low",
    capabilities: ["reasoning", "fast", "long_context"],
    notes: "Strong cost-to-intelligence ratio for production RAG & SQL generation.",
  },
  {
    id: "gemini-4-hydrogen",
    provider: "Google Gemini",
    modelId: "gemini-4-hydrogen",
    contextWindow: "1M",
    bestFor: "Everyday coding pipelines, CI/CD PR review, and agent execution",
    toolCalling: "Excellent",
    reasoning: "High",
    costTier: "Low",
    capabilities: ["coding", "fast", "long_context"],
    notes: "Tailored for fast developer workflows and automated test repair.",
  },
  {
    id: "gemini-3-5-flash-lite",
    provider: "Google Gemini",
    modelId: "gemini-3.5-flash-lite",
    contextWindow: "1M",
    bestFor: "High-throughput extraction, intent routing, low-cost worker loops",
    toolCalling: "Very Good",
    reasoning: "Medium",
    costTier: "Low",
    capabilities: ["fast", "long_context"],
    notes: "Ultra-low-latency tier ideal for lightweight routing and bulk classification.",
  },
  {
    id: "grok-4",
    provider: "xAI",
    modelId: "grok-4",
    contextWindow: "256k",
    bestFor: "Real-time reasoning, STEM analysis, tool-augmented search agents",
    toolCalling: "Excellent",
    reasoning: "High",
    costTier: "Medium",
    capabilities: ["reasoning", "coding"],
    notes: "Strong math/STEM reasoning with OpenAI-compatible SDK support.",
  },
  {
    id: "deepseek-r1",
    provider: "DeepSeek",
    modelId: "deepseek-reasoner",
    contextWindow: "128k",
    bestFor: "Deep chain-of-thought reasoning, math, algorithms & self-hosted distillations",
    toolCalling: "Good",
    reasoning: "High",
    costTier: "Low",
    capabilities: ["reasoning", "coding", "local"],
    notes: "Open weights available (DeepSeek-R1); very low API cost.",
  },
  {
    id: "deepseek-v3",
    provider: "DeepSeek",
    modelId: "deepseek-chat",
    contextWindow: "128k",
    bestFor: "Low-cost general coding, JSON extraction, and high-volume chat",
    toolCalling: "Very Good",
    reasoning: "High",
    costTier: "Low",
    capabilities: ["coding", "fast", "local"],
    notes: "Strong MoE open-weight model with OpenAI-compatible API.",
  },
  {
    id: "mistral-large-latest",
    provider: "Mistral",
    modelId: "mistral-large-latest",
    contextWindow: "128k",
    bestFor: "EU-compliant enterprise agents, multilingual RAG, function calling",
    toolCalling: "Excellent",
    reasoning: "High",
    costTier: "Medium",
    capabilities: ["coding", "reasoning"],
    notes: "Strong European multilingual support and strict JSON mode.",
  },
  {
    id: "codestral-latest",
    provider: "Mistral",
    modelId: "codestral-latest",
    contextWindow: "256k",
    bestFor: "Fill-in-the-middle IDE autocomplete, fast code diffs across 80+ languages",
    toolCalling: "Good",
    reasoning: "Medium",
    costTier: "Low",
    capabilities: ["coding", "fast"],
    notes: "Dedicated low-latency code completion & repository FIM model.",
  },
  {
    id: "command-a",
    provider: "Cohere",
    modelId: "command-a-03-2025",
    contextWindow: "256k",
    bestFor: "Enterprise RAG with inline citations, multilingual grounded QA",
    toolCalling: "Very Good",
    reasoning: "High",
    costTier: "Medium",
    capabilities: ["long_context"],
    notes: "Built-in grounded citation spans; pair with Cohere Rerank 3.5.",
  },
  {
    id: "nvidia-nemotron-super-49b",
    provider: "NVIDIA",
    modelId: "nvidia/llama-3.3-nemotron-super-49b-v1.5",
    contextWindow: "128k",
    bestFor: "High-accuracy reasoning, agentic tool calling, and enterprise NIM workflows",
    toolCalling: "Excellent",
    reasoning: "High",
    costTier: "Low",
    capabilities: ["coding", "reasoning"],
    notes: "NVIDIA NIM flagship Nemotron Super 49B (OpenAI-compatible at integrate.api.nvidia.com/v1).",
  },
  {
    id: "nvidia-nemotron-70b",
    provider: "NVIDIA",
    modelId: "nvidia/llama-3.1-nemotron-70b-instruct",
    contextWindow: "128k",
    bestFor: "Instruction following, RLHF-tuned reasoning, structured JSON outputs",
    toolCalling: "Very Good",
    reasoning: "High",
    costTier: "Low",
    capabilities: ["coding", "reasoning"],
    notes: "Available on NVIDIA NIM and OpenRouter.",
  },
  {
    id: "nvidia-nemotron-mini-4b",
    provider: "NVIDIA",
    modelId: "nvidia/nemotron-mini-4b-instruct",
    contextWindow: "4k",
    bestFor: "Ultra-fast edge routing, intent classification, lightweight on-device agents",
    toolCalling: "Good",
    reasoning: "Medium",
    costTier: "Free (Self-Hosted)",
    capabilities: ["fast", "local"],
    notes: "Compact 4B Nemotron model for low-latency NIM or local deployment.",
  },
  {
    id: "groq-llama-3.3-70b",
    provider: "Groq",
    modelId: "llama-3.3-70b-versatile",
    contextWindow: "128k",
    bestFor: "Sub-second LPU inference for real-time voice and interactive coding",
    toolCalling: "Very Good",
    reasoning: "High",
    costTier: "Low",
    capabilities: ["fast", "coding"],
    notes: "OpenAI-compatible at api.groq.com/openai/v1.",
  },
  {
    id: "perplexity-sonar-pro",
    provider: "Perplexity",
    modelId: "sonar-pro",
    contextWindow: "200k",
    bestFor: "Live web-grounded research with inline citations",
    toolCalling: "Good",
    reasoning: "High",
    costTier: "Medium",
    capabilities: ["long_context"],
    notes: "OpenAI-compatible search-grounded model at api.perplexity.ai.",
  },
  {
    id: "llama-4-maverick",
    provider: "Hugging Face / Local",
    modelId: "meta-llama/Llama-4-Maverick-17B-128E-Instruct",
    contextWindow: "1M",
    bestFor: "Private multimodal + text enterprise hosting via vLLM or SGLang",
    toolCalling: "Very Good",
    reasoning: "High",
    costTier: "Free (Self-Hosted)",
    capabilities: ["local", "multimodal", "long_context"],
    notes: "MoE architecture offering high throughput when self-hosted on H100/A100.",
  },
  {
    id: "qwen-2-5-coder-32b",
    provider: "Hugging Face / Local",
    modelId: "Qwen/Qwen2.5-Coder-32B-Instruct",
    contextWindow: "128k",
    bestFor: "Private on-prem code generation, vLLM / Ollama local tool calling",
    toolCalling: "Very Good",
    reasoning: "High",
    costTier: "Free (Self-Hosted)",
    capabilities: ["coding", "local"],
    notes: "Apache-2.0 open weights; deployable via vLLM with `--enable-auto-tool-choice`.",
  },
];

export const ECOSYSTEM_DIRECTORY: EcosystemToolSpec[] = [
  {
    id: "langgraph",
    name: "LangGraph",
    category: "framework",
    language: "Python / TS",
    packageName: "langgraph",
    installCommand: "pip install -U langgraph langchain-core",
    bestFor: "Stateful cyclic agent workflows, human-in-the-loop interrupts, persistence",
    notes: "Best when you need explicit state machines, retries, and checkpointing.",
  },
  {
    id: "langchain",
    name: "LangChain",
    category: "framework",
    language: "Python / TS",
    packageName: "langchain",
    installCommand: "pip install -U langchain langchain-openai langchain-anthropic",
    bestFor: "Provider-agnostic chat models (`init_chat_model`), LCEL chains, structured output",
    notes: "Standardized adapters across 50+ LLM, embedding, and vector store providers.",
  },
  {
    id: "pydantic-ai",
    name: "PydanticAI",
    category: "framework",
    language: "Python",
    installCommand: "pip install -U pydantic-ai",
    bestFor: "FastAPI-style dependency-injected, strictly typed Python agents",
    notes: "Zero magic abstractions; built by the Pydantic team with Logfire tracing.",
  },
  {
    id: "llamaindex",
    name: "LlamaIndex Workflows",
    category: "framework",
    language: "Python / TS",
    packageName: "llama-index",
    installCommand: "pip install -U llama-index",
    bestFor: "Document-heavy RAG, LlamaParse PDF ingestion, event-driven agent workflows",
    notes: "Unmatched connectors for Confluence, Notion, SharePoint, and hybrid retrieval.",
  },
  {
    id: "crewai",
    name: "CrewAI",
    category: "framework",
    language: "Python",
    installCommand: "pip install -U crewai crewai-tools",
    bestFor: "Role-based multi-agent crews (Researcher, Writer, Reviewer) with sequential/hierarchical flows",
    notes: "Fast to prototype multi-persona business automation teams.",
  },
  {
    id: "autogen-ag2",
    name: "AutoGen / AG2",
    category: "framework",
    language: "Python",
    installCommand: "pip install -U autogen-agentchat autogen-ext",
    bestFor: "Asynchronous multi-agent conversation topologies & sandboxed code execution",
    notes: "v0.4+ uses an event-driven actor runtime for distributed agents.",
  },
  {
    id: "vercel-ai-sdk",
    name: "Vercel AI SDK",
    category: "framework",
    language: "TypeScript",
    packageName: "ai",
    installCommand: "npm i ai @ai-sdk/openai @ai-sdk/anthropic @ai-sdk/google",
    bestFor: "Next.js / React streaming UIs, `streamText`, `generateObject`, client tool hooks",
    notes: "Top choice for TypeScript full-stack web apps.",
  },
  {
    id: "fastmcp",
    name: "FastMCP (Model Context Protocol)",
    category: "framework",
    language: "Python / TS",
    installCommand: "pip install -U mcp",
    bestFor: "Exposing local/enterprise tools, DBs, and resources to any MCP-compatible agent",
    notes: "Standard open protocol supported by Claude, Antigravity, Cursor, and LangGraph.",
  },
  {
    id: "vllm",
    name: "vLLM",
    category: "inference",
    language: "CLI / Server",
    installCommand: "pip install -U vllm && vllm serve Qwen/Qwen2.5-Coder-32B-Instruct",
    bestFor: "High-throughput GPU serving with PagedAttention & OpenAI-compatible API",
    notes: "Industry standard for self-hosting open-weight models in production.",
  },
  {
    id: "sglang",
    name: "SGLang",
    category: "inference",
    language: "CLI / Server",
    installCommand: "pip install -U sglang[all]",
    bestFor: "Ultra-fast RadixAttention prefix caching & constrained JSON decoding",
    notes: "Ideal for multi-turn agent loops that reuse long system prompts.",
  },
  {
    id: "ollama",
    name: "Ollama",
    category: "inference",
    language: "CLI / Server",
    installCommand: "ollama pull qwen2.5-coder:14b && ollama serve",
    bestFor: "One-command local GGUF inference on laptop CPU/GPU (Mac/Windows/Linux)",
    notes: "Automatically exposes `http://localhost:11434/v1` OpenAI-compatible endpoints.",
  },
  {
    id: "litellm",
    name: "LiteLLM Proxy",
    category: "inference",
    language: "Python",
    installCommand: "pip install -U litellm[proxy]",
    bestFor: "Unified OpenAI-format gateway with budgets, rate limits, fallbacks across 100+ providers",
    notes: "Essential when you want automatic failover (e.g. Anthropic -> OpenAI -> Gemini).",
  },
  {
    id: "langfuse",
    name: "Langfuse",
    category: "eval_guardrails",
    language: "Python / TS",
    installCommand: "pip install -U langfuse",
    bestFor: "Open-source LLM tracing, prompt versioning, cost tracking & dataset evals",
    notes: "Self-hostable via Docker Compose or cloud; integrates with LangChain/OpenAI.",
  },
  {
    id: "promptfoo",
    name: "Promptfoo",
    category: "eval_guardrails",
    language: "CLI / Server",
    installCommand: "npx promptfoo@latest init && npx promptfoo@latest eval",
    bestFor: "CI/CD prompt regression testing, model A/B matrix, and red-team security scans",
    notes: "Runs locally or in GitHub Actions to catch hallucinations before deploy.",
  },
  {
    id: "ragas",
    name: "Ragas",
    category: "eval_guardrails",
    language: "Python",
    installCommand: "pip install -U ragas",
    bestFor: "Automated RAG metrics: Faithfulness, Answer Relevancy, Context Precision/Recall",
    notes: "Quantifies retrieval quality without needing manual labels for every query.",
  },
  {
    id: "presidio-guardrails",
    name: "Microsoft Presidio + Guardrails AI",
    category: "eval_guardrails",
    language: "Python",
    installCommand: "pip install -U presidio-analyzer presidio-anonymizer guardrails-ai",
    bestFor: "PII redaction (PAN, Aadhaar, SSN, emails) & schema/toxicity output validation",
    notes: "Mandatory layer for healthcare, fintech, and enterprise compliance.",
  },
];

export function recommendLlmStack(
  useCase: LlmUseCaseId,
  budget: LlmBudgetMode
): LlmStackRecommendation {
  if (budget === "free_local" || useCase === "private_local") {
    return {
      primaryModel: "Qwen/Qwen2.5-Coder-32B-Instruct (or qwen2.5-coder:14b on Ollama)",
      fallbackModel: "meta-llama/Llama-4-Maverick-17B-128E-Instruct",
      framework: "LangGraph + FastMCP",
      servingGateway: "vLLM (GPU server) or Ollama (local workstation)",
      evalGuardrails: "Langfuse (self-hosted Docker) + Presidio PII Guard",
      rationale:
        "100% private on-prem execution with zero external API egress, Apache-2.0/open weights, and native OpenAI-compatible tool calling.",
      suggestedTemplateId: "litellm-fallback-router",
    };
  }

  switch (useCase) {
    case "coding_agents":
      return {
        primaryModel:
          budget === "low_cost"
            ? "gemini-4-hydrogen"
            : budget === "balanced"
              ? "claude-sonnet-5-5"
              : "claude-opus-5-5",
        fallbackModel: budget === "low_cost" ? "deepseek-chat" : "gpt-6.2-astra",
        framework: "LangGraph (StateGraph + ToolNode) + FastMCP",
        servingGateway: "LiteLLM Proxy (fallback + token cache)",
        evalGuardrails: "Promptfoo CI regression + Langfuse traces",
        rationale:
          "Frontier coding models excel at multi-file diffs, test repair, and deterministic tool schemas.",
        suggestedTemplateId: "langgraph-supervisor-hitl",
      };
    case "multi_agent":
      return {
        primaryModel: budget === "low_cost" ? "gpt-6-luna" : "claude-sonnet-5-5",
        fallbackModel: "gpt-6.2-sol",
        framework: "LangGraph Supervisor (or PydanticAI for typed workers)",
        servingGateway: "LiteLLM Proxy with per-team spend caps",
        evalGuardrails: "Langfuse + Human-in-the-Loop checkpoints",
        rationale:
          "Pair a strong planner/supervisor with a fast, low-cost router/worker tier and SQLite/Postgres checkpointing.",
        suggestedTemplateId: "langgraph-supervisor-hitl",
      };
    case "high_volume_routing":
      return {
        primaryModel: "gemini-3.5-flash-lite",
        fallbackModel: "claude-haiku-5-5",
        framework: "LangChain LCEL (`with_structured_output`) or PydanticAI",
        servingGateway: "LiteLLM / SGLang with prompt prefix caching",
        evalGuardrails: "Promptfoo JSON schema assertions",
        rationale:
          "Sub-second latency and lowest cost per million tokens for high-QPS classification, triage, and extraction.",
        suggestedTemplateId: "langchain-lcel-structured",
      };
    case "long_context_rag":
      return {
        primaryModel: budget === "low_cost" ? "gemini-4-argon" : "gemini-4-carbon",
        fallbackModel: "command-a-03-2025",
        framework: "LlamaIndex Workflows + Hybrid Retrieval (BM25 + Dense)",
        servingGateway: "BAAI/bge-m3 embeddings + Cohere Rerank",
        evalGuardrails: "Ragas (Faithfulness & Context Recall) + Langfuse",
        rationale:
          "2M context window handles entire repositories or legal/financial PDFs alongside hybrid vector + keyword retrieval.",
        suggestedTemplateId: "ragas-langfuse-eval",
      };
    case "voice_multimodal":
      return {
        primaryModel: budget === "low_cost" ? "gemini-4-hydrogen" : "gpt-6.1-terra",
        fallbackModel: "gemini-4-carbon",
        framework: "Vercel AI SDK / FastAPI WebSocket + Whisper",
        servingGateway: "openai/whisper-large-v3-turbo + LiteLLM",
        evalGuardrails: "Presidio PII scrubbing + Promptfoo multimodal tests",
        rationale:
          "Combines native vision/UI understanding with low-latency speech-to-text.",
        suggestedTemplateId: "pydantic-ai-typed-agent",
      };
    case "fine_tuning":
      return {
        primaryModel: "Qwen/Qwen2.5-Coder-7B-Instruct (QLoRA SFT)",
        fallbackModel: "meta-llama/Llama-3.3-70B-Instruct",
        framework: "Hugging Face Transformers + PEFT + TRL SFTTrainer",
        servingGateway: "vLLM LoRA adapter serving",
        evalGuardrails: "Promptfoo holdout benchmark before vs after fine-tune",
        rationale:
          "4-bit NF4 QLoRA fits on a single 16-24GB GPU and beats larger general models on narrow domain formats.",
        suggestedTemplateId: "huggingface-qlora-sft",
      };
  }
}

export const HUGGINGFACE_MODEL_PRESETS: HuggingFaceModelPreset[] = [
  {
    id: "llama-3-3-70b",
    repoId: "meta-llama/Llama-3.3-70B-Instruct",
    task: "text-generation",
    vramHint: "~40 GB (4-bit AWQ/BnB) or HF Inference API",
    license: "Llama 3.3 Community",
    summary: "Flagship open-weight instruct model with strong multilingual & tool use.",
  },
  {
    id: "qwen-2-5-coder-7b",
    repoId: "Qwen/Qwen2.5-Coder-7B-Instruct",
    task: "text-generation",
    vramHint: "~6 GB (4-bit QLoRA) / ~15 GB (FP16)",
    license: "Apache 2.0",
    summary: "Fast local coding model ideal for consumer GPUs (RTX 3060/4060+).",
  },
  {
    id: "bge-m3",
    repoId: "BAAI/bge-m3",
    task: "feature-extraction",
    vramHint: "~2.5 GB",
    license: "MIT",
    summary: "Dense + sparse + multi-vector multilingual embeddings (100+ languages, 8192 ctx).",
  },
  {
    id: "whisper-large-v3-turbo",
    repoId: "openai/whisper-large-v3-turbo",
    task: "automatic-speech-recognition",
    vramHint: "~3.5 GB",
    license: "MIT",
    summary: "8x faster high-accuracy speech-to-text for voice agents & meeting notes.",
  },
];

export const LLM_AGENTS_CATALOG: LlmPatternTemplate[] = [
  {
    id: "langchain-lcel-structured",
    name: "LangChain LCEL & Structured Output",
    category: "langchain",
    tags: ["LangChain", "Pydantic v2", "LCEL", "Tool Calling"],
    description:
      "Modern LCEL runnable pipeline using `init_chat_model`, Pydantic v2 `with_structured_output`, and `@tool` bindings.",
    installCommand: "pip install -U langchain langchain-openai langchain-anthropic pydantic",
    files: [
      {
        relative_path: "06_AI_Agents/langchain_structured_pipeline.py",
        content: `from typing import Literal
from pydantic import BaseModel, Field
from langchain.chat_models import init_chat_model
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.tools import tool

class TicketTriage(BaseModel):
    severity: Literal["low", "medium", "high", "critical"]
    category: Literal["billing", "bug", "feature", "infra"]
    summary: str = Field(description="One-sentence actionable summary")
    next_action: str

@tool
def lookup_order_status(order_id: str) -> str:
    """Look up live customer order status by ID."""
    return f"Order {order_id}: shipped via BlueDart, ETA tomorrow."

llm = init_chat_model("gpt-6.2-sol", model_provider="openai", temperature=0)
structured_llm = llm.with_structured_output(TicketTriage)

prompt = ChatPromptTemplate.from_messages([
    ("system", "Triage incoming support requests accurately."),
    ("human", "{ticket_text}"),
])

triage_chain = prompt | structured_llm

if __name__ == "__main__":
    result = triage_chain.invoke({"ticket_text": "Checkout webhook returned 500 on Razorpay INR payment!"})
    print(result.model_dump_json(indent=2))
`,
      },
    ],
  },
  {
    id: "langgraph-supervisor-hitl",
    name: "LangGraph Multi-Agent Supervisor + Checkpointer",
    category: "langgraph",
    tags: ["LangGraph", "StateGraph", "HITL", "MemorySaver", "Tools"],
    description:
      "Stateful cyclic agent graph with `MessagesState`, `ToolNode`, `tools_condition`, SQLite/Memory checkpointing, and human-in-the-loop interrupts.",
    installCommand: "pip install -U langgraph langchain-core langchain-anthropic",
    files: [
      {
        relative_path: "06_AI_Agents/langgraph_agent_workflow.py",
        content: `from typing import Annotated
from typing_extensions import TypedDict
from langchain_core.messages import BaseMessage
from langchain_core.tools import tool
from langchain.chat_models import init_chat_model
from langgraph.graph import StateGraph, START
from langgraph.graph.message import add_messages
from langgraph.prebuilt import ToolNode, tools_condition
from langgraph.checkpoint.memory import MemorySaver

class AgentState(TypedDict):
    messages: Annotated[list[BaseMessage], add_messages]

@tool
def query_project_metrics(metric: str) -> str:
    """Fetch operational metric (latency, errors, throughput)."""
    return f"{metric}: p95=142ms, error_rate=0.12%"

@tool
def approve_production_deploy(service: str) -> str:
    """Trigger production deployment after human approval."""
    return f"Triggered zero-downtime rollout for {service}."

tools = [query_project_metrics, approve_production_deploy]
llm = init_chat_model("claude-sonnet-5-5", model_provider="anthropic").bind_tools(tools)

def agent_node(state: AgentState) -> dict:
    return {"messages": [llm.invoke(state["messages"])]}

builder = StateGraph(AgentState)
builder.add_node("agent", agent_node)
builder.add_node("tools", ToolNode(tools))
builder.add_edge(START, "agent")
builder.add_conditional_edges("agent", tools_condition)
builder.add_edge("tools", "agent")

# Pause before executing sensitive tools for Human-in-the-Loop approval
graph = builder.compile(checkpointer=MemorySaver(), interrupt_before=["tools"])

if __name__ == "__main__":
    config = {"configurable": {"thread_id": "ops-session-1"}}
    out = graph.invoke({"messages": [("user", "Check latency and deploy api-gateway")]}, config)
    print("Paused before tools:", graph.get_state(config).next)
`,
      },
    ],
  },
  {
    id: "pydantic-ai-typed-agent",
    name: "PydanticAI Type-Safe Dependency-Injected Agent",
    category: "langchain",
    tags: ["PydanticAI", "Type-Safe", "FastAPI Ready", "Structured Output"],
    description:
      "Clean, strongly typed Python agent with runtime dependency injection (`Deps`), tool validation, and strict Pydantic result schemas.",
    installCommand: "pip install -U pydantic-ai",
    files: [
      {
        relative_path: "06_AI_Agents/pydantic_ai_agent.py",
        content: `from dataclasses import dataclass
from pydantic import BaseModel
from pydantic_ai import Agent, RunContext

@dataclass
class SupportDeps:
    customer_id: str
    plan_tier: str

class SupportReply(BaseModel):
    answer: str
    escalate: bool
    confidence: float

support_agent = Agent(
    "anthropic:claude-sonnet-5-5",
    deps_type=SupportDeps,
    output_type=SupportReply,
    system_prompt="You are a concise SaaS support engineer.",
)

@support_agent.tool
async def get_account_limits(ctx: RunContext[SupportDeps]) -> str:
    return f"Customer {ctx.deps.customer_id} is on {ctx.deps.plan_tier} plan (100k req/day)."

if __name__ == "__main__":
    res = support_agent.run_sync(
        "What is my current rate limit?",
        deps=SupportDeps(customer_id="cust_92", plan_tier="Pro"),
    )
    print(res.output.model_dump_json(indent=2))
`,
      },
    ],
  },
  {
    id: "litellm-fallback-router",
    name: "LiteLLM Multi-Provider Gateway + Automatic Fallbacks",
    category: "serving_routing",
    tags: ["LiteLLM", "Failover", "Cost Cap", "vLLM / Ollama"],
    description:
      "Production LLM router that balances requests across Anthropic, OpenAI, Gemini, and local Ollama/vLLM with automatic retries and fallbacks.",
    installCommand: "pip install -U litellm",
    files: [
      {
        relative_path: "06_AI_Agents/litellm_router.py",
        content: `from litellm import Router

router = Router(
    model_list=[
        {
            "model_name": "primary-coder",
            "litellm_params": {"model": "anthropic/claude-sonnet-5-5"},
        },
        {
            "model_name": "primary-coder",
            "litellm_params": {"model": "openai/gpt-6.2-sol"},
        },
        {
            "model_name": "fast-router",
            "litellm_params": {"model": "gemini/gemini-3.5-flash-lite"},
        },
        {
            "model_name": "local-fallback",
            "litellm_params": {
                "model": "ollama/qwen2.5-coder:14b",
                "api_base": "http://localhost:11434",
            },
        },
    ],
    fallbacks=[{"primary-coder": ["fast-router", "local-fallback"]}],
    num_retries=2,
)

if __name__ == "__main__":
    resp = router.completion(
        model="primary-coder",
        messages=[{"role": "user", "content": "Write a SQLite upsert query with RETURNING *."}],
    )
    print(resp.choices[0].message.content)
`,
      },
    ],
  },
  {
    id: "huggingface-qlora-sft",
    name: "Hugging Face QLoRA Fine-Tuning (PEFT + TRL SFTTrainer)",
    category: "huggingface",
    tags: ["HuggingFace", "PEFT", "TRL", "4-bit QLoRA", "BitsAndBytes"],
    description:
      "Production 4-bit NF4 QLoRA fine-tuning script with `BitsAndBytesConfig`, `LoraConfig`, and `SFTTrainer` for custom domain models.",
    installCommand: "pip install -U transformers datasets peft trl bitsandbytes accelerate huggingface_hub",
    files: [
      {
        relative_path: "06_AI_Agents/hf_qlora_finetune.py",
        content: `import torch
from datasets import load_dataset
from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
from peft import LoraConfig
from trl import SFTConfig, SFTTrainer

MODEL_ID = "Qwen/Qwen2.5-Coder-7B-Instruct"

bnb_config = BitsAndBytesConfig(
    load_in_4bit=True,
    bnb_4bit_quant_type="nf4",
    bnb_4bit_compute_dtype=torch.bfloat16,
    bnb_4bit_use_double_quant=True,
)

tokenizer = AutoTokenizer.from_pretrained(MODEL_ID)
if tokenizer.pad_token is None:
    tokenizer.pad_token = tokenizer.eos_token

model = AutoModelForCausalLM.from_pretrained(
    MODEL_ID,
    quantization_config=bnb_config,
    device_map="auto",
)

lora_config = LoraConfig(
    r=16,
    lora_alpha=32,
    lora_dropout=0.05,
    bias="none",
    task_type="CAUSAL_LM",
    target_modules=["q_proj", "k_proj", "v_proj", "o_proj"],
)

dataset = load_dataset("json", data_files="data/train_chat.jsonl", split="train")
sft_args = SFTConfig(
    output_dir="./checkpoints/qwen-coder-qlora",
    per_device_train_batch_size=2,
    gradient_accumulation_steps=4,
    learning_rate=2e-4,
    num_train_epochs=2,
    bf16=True,
    logging_steps=10,
)

trainer = SFTTrainer(
    model=model,
    args=sft_args,
    train_dataset=dataset,
    peft_config=lora_config,
    processing_class=tokenizer,
)
trainer.train()
trainer.save_model("./checkpoints/qwen-coder-qlora/final")
`,
      },
    ],
  },
  {
    id: "fastmcp-evals-starter",
    name: "Model Context Protocol (FastMCP) + Promptfoo Evals",
    category: "mcp_evals",
    tags: ["MCP", "FastMCP", "Promptfoo", "Evals"],
    description:
      "Expose internal tools & resources to Claude/Antigravity/LangGraph agents via FastMCP, plus automated Promptfoo regression evals.",
    installCommand: "pip install -U mcp && npx promptfoo@latest init",
    files: [
      {
        relative_path: "06_AI_Agents/mcp_server.py",
        content: `from mcp.server.fastmcp import FastMCP

mcp = FastMCP("cauldron-project-tools")

@mcp.tool()
def estimate_cloud_cost(requests_per_month: int, avg_kb: int = 12) -> dict:
    """Estimate monthly serverless + egress cost."""
    egress_gb = (requests_per_month * avg_kb) / (1024 * 1024)
    return {"requests": requests_per_month, "egress_gb": round(egress_gb, 2), "est_usd": round(egress_gb * 0.09, 2)}

@mcp.resource("architecture://standards")
def architecture_standards() -> str:
    return "1. Always validate inputs with Zod/Pydantic. 2. Enforce idempotency keys on payments."

if __name__ == "__main__":
    mcp.run()
`,
      },
      {
        relative_path: "06_AI_Agents/promptfooconfig.yaml",
        content: `description: "Agentic Regression Eval"
prompts:
  - "Classify this customer message as billing, bug, or feature and output JSON: {{message}}"
providers:
  - openai:gpt-6-luna
  - anthropic:messages:claude-haiku-5-5
tests:
  - vars:
      message: "My UPI payment succeeded but invoice says unpaid"
    assert:
      - type: is-json
      - type: contains
        value: "billing"
`,
      },
    ],
  },
  {
    id: "ragas-langfuse-eval",
    name: "Ragas RAG Evaluation + Langfuse Observability",
    category: "mcp_evals",
    tags: ["Ragas", "Langfuse", "RAG Evals", "Faithfulness"],
    description:
      "Score RAG answers for Faithfulness and Answer Relevancy while logging traces to Langfuse.",
    installCommand: "pip install -U ragas langfuse datasets",
    files: [
      {
        relative_path: "06_AI_Agents/ragas_eval.py",
        content: `from datasets import Dataset
from ragas import evaluate
from ragas.metrics import faithfulness, answer_relevancy

samples = Dataset.from_dict({
    "question": ["How does webhook idempotency work?"],
    "answer": ["Store the event_id in a unique DB column before processing."],
    "contexts": [["Webhooks should deduplicate using a unique event_id constraint."]],
})

score = evaluate(samples, metrics=[faithfulness, answer_relevancy])
print(score)
`,
      },
    ],
  },
];

export function generateHuggingFaceSnippet(preset: HuggingFaceModelPreset, mode: "inference_api" | "transformers_local"): string {
  if (mode === "inference_api") {
    return `import os
from huggingface_hub import InferenceClient

client = InferenceClient(model="${preset.repoId}", token=os.environ["HF_TOKEN"])
${
  preset.task === "text-generation"
    ? `resp = client.chat_completion(
    messages=[{"role": "user", "content": "Design an idempotent webhook handler in TypeScript."}],
    max_tokens=512,
    temperature=0.2,
)
print(resp.choices[0].message.content)`
    : preset.task === "feature-extraction"
      ? `embedding = client.feature_extraction("FastAPI + LangGraph production architecture")
print("Dimensions:", len(embedding))`
      : `result = client.automatic_speech_recognition("audio_sample.mp3")
print(result.text)`
}
`;
  }

  return `import torch
from transformers import pipeline

pipe = pipeline(
    "${preset.task}",
    model="${preset.repoId}",
    device_map="auto",
    torch_dtype=torch.bfloat16,
)
print(pipe("Summarize distributed locking with Redis vs Postgres advisory locks."))
`;
}
