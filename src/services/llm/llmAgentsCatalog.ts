export interface LlmPatternTemplate {
  id: string;
  name: string;
  category: "langchain" | "langgraph" | "huggingface" | "mcp_evals";
  tags: string[];
  description: string;
  installCommand: string;
  files: { relative_path: string; content: string }[];
}

export interface AgentModelSpec {
  id: string;
  provider: "OpenAI" | "Anthropic" | "Google Gemini" | "Hugging Face / Local" | "DeepSeek";
  modelId: string;
  contextWindow: string;
  bestFor: string;
  toolCalling: "Excellent" | "Very Good" | "Good";
  reasoning: "High" | "Medium";
  costTier: "Low" | "Medium" | "High" | "Free (Self-Hosted)";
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

export const AGENT_MODELS_MATRIX: AgentModelSpec[] = [
  {
    id: "claude-3-7-sonnet",
    provider: "Anthropic",
    modelId: "claude-3-7-sonnet-latest",
    contextWindow: "200k",
    bestFor: "Complex multi-step coding agents, LangGraph supervisors, tool orchestration",
    toolCalling: "Excellent",
    reasoning: "High",
    costTier: "Medium",
    notes: "Supports extended thinking + reliable JSON/tool schemas.",
  },
  {
    id: "gpt-4o",
    provider: "OpenAI",
    modelId: "gpt-4o",
    contextWindow: "128k",
    bestFor: "Structured outputs (`with_structured_output`), multimodal RAG, real-time routing",
    toolCalling: "Excellent",
    reasoning: "High",
    costTier: "Medium",
    notes: "Strict JSON Schema mode guarantees Pydantic v2 conformance.",
  },
  {
    id: "o3-mini",
    provider: "OpenAI",
    modelId: "o3-mini",
    contextWindow: "200k",
    bestFor: "Planning nodes, SQL/math verification, architectural critique",
    toolCalling: "Very Good",
    reasoning: "High",
    costTier: "Medium",
    notes: "Use `reasoning_effort='medium'` for balanced latency in graphs.",
  },
  {
    id: "gemini-2-5-flash",
    provider: "Google Gemini",
    modelId: "gemini-2.5-flash",
    contextWindow: "1M",
    bestFor: "High-throughput extraction, long-document/repo ingestion, low-cost workers",
    toolCalling: "Very Good",
    reasoning: "High",
    costTier: "Low",
    notes: "1M token window ideal for ingesting full PDFs or codebases without aggressive chunking.",
  },
  {
    id: "gemini-2-5-pro",
    provider: "Google Gemini",
    modelId: "gemini-2.5-pro",
    contextWindow: "2M",
    bestFor: "Deep synthesis over huge logs, video/audio/PDF multimodal agents",
    toolCalling: "Excellent",
    reasoning: "High",
    costTier: "Medium",
    notes: "Top choice when grounding across thousands of pages or large SQL schemas.",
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
    notes: "Apache-2.0 open weights; deployable via vLLM with `--enable-auto-tool-choice`.",
  },
  {
    id: "deepseek-r1-distill",
    provider: "DeepSeek",
    modelId: "deepseek-ai/DeepSeek-R1-Distill-Qwen-32B",
    contextWindow: "128k",
    bestFor: "Self-hosted chain-of-thought reasoning & step-by-step verification",
    toolCalling: "Good",
    reasoning: "High",
    costTier: "Free (Self-Hosted)",
    notes: "Pair with a fast tool-calling router (GPT-4o-mini / Gemini Flash) for best results.",
  },
];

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
    name: "LangChain v0.3+ LCEL & Structured Output",
    category: "langchain",
    tags: ["LangChain 0.3", "Pydantic v2", "LCEL", "Tool Calling"],
    description:
      "Modern LCEL runnable pipeline using `init_chat_model`, Pydantic v2 `with_structured_output`, and `@tool` bindings (no deprecated LLMChain).",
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

llm = init_chat_model("gpt-4o-mini", model_provider="openai", temperature=0)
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
    name: "LangGraph v0.2+ Multi-Agent Supervisor + Checkpointer",
    category: "langgraph",
    tags: ["LangGraph", "StateGraph", "HITL", "MemorySaver", "Tools"],
    description:
      "Stateful cyclic agent graph with `MessagesState`, `ToolNode`, `tools_condition`, SQLite/Memory checkpointing, and human-in-the-loop interrupts.",
    installCommand: "pip install -U langgraph langchain-core langchain-openai",
    files: [
      {
        relative_path: "06_AI_Agents/langgraph_agent_workflow.py",
        content: `from typing import Annotated, Literal
from typing_extensions import TypedDict
from langchain_core.messages import BaseMessage
from langchain_core.tools import tool
from langchain.chat_models import init_chat_model
from langgraph.graph import StateGraph, START, END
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
llm = init_chat_model("claude-3-7-sonnet-latest", model_provider="anthropic").bind_tools(tools)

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

mcp = FastMCP("rexx-project-tools")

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
  - openai:gpt-4o-mini
  - anthropic:messages:claude-3-5-haiku-latest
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
    torch_dtype=torch.bfloat16,
    device_map="auto",
)
print("Loaded ${preset.repoId} (${preset.vramHint})")
`;
}
