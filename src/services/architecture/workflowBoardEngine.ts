import { z } from "zod";
import { callAiStructured } from "@/services/ai/provider";
import { FAMOUS_COMPANY_ARCHITECTURES } from "@/services/architecture/companyArchitectures";
import type { AppSettings } from "@/types";

export type NodeCategory =
  | "Trigger / Edge"
  | "Compute / API"
  | "Database / Storage"
  | "Cache / Queue"
  | "AI / ML"
  | "Security / Ops";

export interface WorkflowNodeConfig {
  endpoint?: string;
  method?: string;
  retries?: number;
  timeoutMs?: number;
  samplePayload?: string;
}

export interface WorkflowNode {
  id: string;
  label: string;
  tech: string;
  category: NodeCategory;
  x: number;
  y: number;
  rpsCapacity: number;
  latencyMs: number;
  replicas: number;
  notes?: string;
  config?: WorkflowNodeConfig;
}

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
}

export interface NodePaletteItem {
  tech: string;
  label: string;
  category: NodeCategory;
  rpsCapacity: number;
  latencyMs: number;
  color: string;
}

export const NODE_PALETTE: NodePaletteItem[] = [
  // Trigger / Edge / Networking
  { tech: "HTTP / Webhook", label: "Webhook Trigger", category: "Trigger / Edge", rpsCapacity: 10000, latencyMs: 5, color: "#3b82f6" },
  { tech: "Cloudflare CDN", label: "CDN / WAF", category: "Trigger / Edge", rpsCapacity: 50000, latencyMs: 12, color: "#f97316" },
  { tech: "AWS CloudFront", label: "AWS CloudFront CDN", category: "Trigger / Edge", rpsCapacity: 50000, latencyMs: 10, color: "#f59e0b" },
  { tech: "Load Balancer", label: "Nginx / ALB", category: "Trigger / Edge", rpsCapacity: 25000, latencyMs: 4, color: "#0ea5e9" },
  { tech: "API Gateway (Kong/Envoy)", label: "API Gateway", category: "Trigger / Edge", rpsCapacity: 18000, latencyMs: 6, color: "#0284c7" },
  { tech: "WebSocket / SSE", label: "Realtime Gateway", category: "Trigger / Edge", rpsCapacity: 12000, latencyMs: 8, color: "#6366f1" },
  { tech: "Cron / Scheduler", label: "Scheduled Job", category: "Trigger / Edge", rpsCapacity: 1000, latencyMs: 5, color: "#6366f1" },

  // Compute / API / Containers / K8s / n8n Logic
  { tech: "Next.js (Vercel)", label: "Next.js Frontend/SSR", category: "Compute / API", rpsCapacity: 3500, latencyMs: 35, color: "#10b981" },
  { tech: "Node / Express / Fastify", label: "Node API Service", category: "Compute / API", rpsCapacity: 2500, latencyMs: 25, color: "#22c55e" },
  { tech: "Python FastAPI", label: "FastAPI / ML API", category: "Compute / API", rpsCapacity: 1800, latencyMs: 30, color: "#14b8a6" },
  { tech: "Go Fiber / Rust Axum", label: "High-Perf Microservice", category: "Compute / API", rpsCapacity: 12000, latencyMs: 8, color: "#059669" },
  { tech: "GCP Cloud Run", label: "Cloud Run Container", category: "Compute / API", rpsCapacity: 5000, latencyMs: 40, color: "#06b6d4" },
  { tech: "AWS Lambda", label: "AWS Lambda Function", category: "Compute / API", rpsCapacity: 10000, latencyMs: 35, color: "#f97316" },
  { tech: "AWS ECS / Fargate", label: "AWS ECS Container", category: "Compute / API", rpsCapacity: 6000, latencyMs: 30, color: "#ea580c" },
  { tech: "Docker Container", label: "Docker Service", category: "Compute / API", rpsCapacity: 4000, latencyMs: 15, color: "#0ea5e9" },
  { tech: "Kubernetes Deployment", label: "K8s Pod / Deployment", category: "Compute / API", rpsCapacity: 8000, latencyMs: 12, color: "#2563eb" },
  { tech: "Kubernetes HPA", label: "K8s Autoscaler (HPA)", category: "Compute / API", rpsCapacity: 20000, latencyMs: 5, color: "#1d4ed8" },
  { tech: "Transform / Filter", label: "ETL / Transform Node", category: "Compute / API", rpsCapacity: 4000, latencyMs: 15, color: "#8b5cf6" },
  { tech: "IF / Switch Router", label: "Conditional Branch", category: "Compute / API", rpsCapacity: 15000, latencyMs: 2, color: "#a855f7" },

  // Databases & Storage
  { tech: "PostgreSQL / Supabase", label: "PostgreSQL Primary", category: "Database / Storage", rpsCapacity: 1200, latencyMs: 18, color: "#2563eb" },
  { tech: "PostgreSQL Read Replica", label: "Postgres Read Replica", category: "Database / Storage", rpsCapacity: 4000, latencyMs: 14, color: "#3b82f6" },
  { tech: "Oracle Autonomous DB", label: "Oracle ADB (ATP/ADW)", category: "Database / Storage", rpsCapacity: 3000, latencyMs: 15, color: "#ef4444" },
  { tech: "MongoDB Atlas", label: "MongoDB Document DB", category: "Database / Storage", rpsCapacity: 2200, latencyMs: 16, color: "#16a34a" },
  { tech: "AWS DynamoDB", label: "AWS DynamoDB NoSQL", category: "Database / Storage", rpsCapacity: 10000, latencyMs: 6, color: "#d97706" },
  { tech: "DuckDB / BigQuery", label: "OLAP Warehouse", category: "Database / Storage", rpsCapacity: 600, latencyMs: 120, color: "#eab308" },
  { tech: "ClickHouse", label: "ClickHouse Realtime OLAP", category: "Database / Storage", rpsCapacity: 8000, latencyMs: 25, color: "#f59e0b" },
  { tech: "GCS / S3 / OCI Bucket", label: "Object Storage", category: "Database / Storage", rpsCapacity: 15000, latencyMs: 30, color: "#64748b" },

  // Cache & Message Queues
  { tech: "Redis / Upstash", label: "Redis Cache", category: "Cache / Queue", rpsCapacity: 25000, latencyMs: 2, color: "#dc2626" },
  { tech: "Apache Kafka", label: "Kafka Event Stream", category: "Cache / Queue", rpsCapacity: 50000, latencyMs: 8, color: "#d97706" },
  { tech: "RabbitMQ (AMQP)", label: "RabbitMQ Broker", category: "Cache / Queue", rpsCapacity: 15000, latencyMs: 6, color: "#ea580c" },
  { tech: "BullMQ / Redis Queue", label: "BullMQ Job Queue", category: "Cache / Queue", rpsCapacity: 18000, latencyMs: 5, color: "#b45309" },
  { tech: "GCP Pub/Sub / SQS", label: "Managed Cloud Queue", category: "Cache / Queue", rpsCapacity: 30000, latencyMs: 15, color: "#ca8a04" },
  { tech: "Dead-Letter Queue (DLQ)", label: "DLQ & Retry Handler", category: "Cache / Queue", rpsCapacity: 10000, latencyMs: 5, color: "#991b1b" },

  // AI / ML
  { tech: "Qdrant / pgvector", label: "Vector Database", category: "AI / ML", rpsCapacity: 1500, latencyMs: 25, color: "#a855f7" },
  { tech: "Embedding + Reranker", label: "Embeddings & Rerank", category: "AI / ML", rpsCapacity: 600, latencyMs: 90, color: "#c026d3" },
  { tech: "LLM (OpenAI / Gemini)", label: "LLM Inference", category: "AI / ML", rpsCapacity: 120, latencyMs: 850, color: "#ec4899" },
  { tech: "AWS Bedrock", label: "AWS Bedrock LLM", category: "AI / ML", rpsCapacity: 150, latencyMs: 700, color: "#f97316" },
  { tech: "Local vLLM / Ollama", label: "Self-Hosted LLM", category: "AI / ML", rpsCapacity: 80, latencyMs: 600, color: "#db2777" },
  { tech: "XGBoost / ONNX Model", label: "ML Scorer", category: "AI / ML", rpsCapacity: 2000, latencyMs: 20, color: "#06b6d4" },

  // Security & Observability
  { tech: "Auth / JWT / OAuth", label: "Auth & Rate Limit", category: "Security / Ops", rpsCapacity: 8000, latencyMs: 8, color: "#f43f5e" },
  { tech: "Prometheus + Grafana", label: "Metrics & Dashboards", category: "Security / Ops", rpsCapacity: 30000, latencyMs: 2, color: "#64748b" },
  { tech: "OpenTelemetry / Sentry", label: "Tracing & Error Logs", category: "Security / Ops", rpsCapacity: 30000, latencyMs: 2, color: "#475569" },
  { tech: "Email / Slack / Webhook", label: "Notification Sink", category: "Security / Ops", rpsCapacity: 5000, latencyMs: 40, color: "#0d9488" },
];

export interface SystemDesignTemplate {
  id: string;
  name: string;
  situation: string;
  tradeOffs: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

export const SYSTEM_DESIGN_TEMPLATES: SystemDesignTemplate[] = [
  {
    id: "tpl_modern_saas",
    name: "Modern SaaS / E-Commerce (Edge -> Auth -> API -> Cache -> DB -> Hooks)",
    situation: "Full end-to-end production SaaS/storefront (100 – 10,000 RPS) with WAF, Auth, SSR/API, Redis, Postgres, S3, and webhooks.",
    tradeOffs: "Simple to deploy and operate; add a read replica past ~2K write RPS.",
    nodes: [
      { id: "n1", label: "CDN / WAF", tech: "Cloudflare CDN", category: "Trigger / Edge", x: 40, y: 180, rpsCapacity: 50000, latencyMs: 12, replicas: 1 },
      { id: "n2", label: "Next.js (Vercel)", tech: "Next.js (Vercel)", category: "Compute / API", x: 270, y: 180, rpsCapacity: 3500, latencyMs: 35, replicas: 2 },
      { id: "n3", label: "Auth & Rate Limit", tech: "Auth / JWT / OAuth", category: "Security / Ops", x: 500, y: 60, rpsCapacity: 8000, latencyMs: 8, replicas: 1 },
      { id: "n4", label: "Redis Cache", tech: "Redis / Upstash", category: "Cache / Queue", x: 500, y: 180, rpsCapacity: 25000, latencyMs: 2, replicas: 1 },
      { id: "n5", label: "Asset Bucket", tech: "GCS / S3 / OCI Bucket", category: "Database / Storage", x: 500, y: 300, rpsCapacity: 15000, latencyMs: 25, replicas: 1 },
      { id: "n6", label: "PostgreSQL Primary", tech: "PostgreSQL / Supabase", category: "Database / Storage", x: 740, y: 120, rpsCapacity: 1200, latencyMs: 18, replicas: 1 },
      { id: "n7", label: "Email / Billing Hooks", tech: "Email / Slack / Webhook", category: "Security / Ops", x: 740, y: 250, rpsCapacity: 5000, latencyMs: 30, replicas: 1 },
      { id: "n8", label: "OTel & Error Logs", tech: "OpenTelemetry / Sentry", category: "Security / Ops", x: 970, y: 180, rpsCapacity: 30000, latencyMs: 2, replicas: 1 },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2", label: "HTTPS" },
      { id: "e2", source: "n2", target: "n3", label: "Verify JWT" },
      { id: "e3", source: "n2", target: "n4", label: "Cache Lookup" },
      { id: "e4", source: "n2", target: "n5", label: "Media/Uploads" },
      { id: "e5", source: "n4", target: "n6", label: "Cache Miss" },
      { id: "e6", source: "n3", target: "n6", label: "Session/RBAC" },
      { id: "e7", source: "n6", target: "n7", label: "Receipts/Hooks" },
      { id: "e8", source: "n6", target: "n8", label: "Traces" },
    ],
  },
  {
    id: "tpl_event_microservices",
    name: "High-Throughput Event-Driven Microservices (LB -> API -> Kafka -> Workers -> DB)",
    situation: "High-concurrency order processing, webhooks, and bursty traffic (5K – 25K RPS) with DLQ & observability.",
    tradeOffs: "Handles huge spikes gracefully; introduces eventual consistency and requires DLQ monitoring.",
    nodes: [
      { id: "n1", label: "Webhook / Client", tech: "HTTP / Webhook", category: "Trigger / Edge", x: 40, y: 180, rpsCapacity: 10000, latencyMs: 5, replicas: 1 },
      { id: "n2", label: "Load Balancer", tech: "Load Balancer", category: "Trigger / Edge", x: 260, y: 180, rpsCapacity: 25000, latencyMs: 4, replicas: 2 },
      { id: "n3", label: "Node API Gateway", tech: "Node / Express / Fastify", category: "Compute / API", x: 480, y: 180, rpsCapacity: 2500, latencyMs: 25, replicas: 3 },
      { id: "n4", label: "Idempotency Redis", tech: "Redis / Upstash", category: "Cache / Queue", x: 700, y: 70, rpsCapacity: 25000, latencyMs: 2, replicas: 2 },
      { id: "n5", label: "Kafka Event Bus", tech: "Apache Kafka", category: "Cache / Queue", x: 700, y: 240, rpsCapacity: 30000, latencyMs: 8, replicas: 2 },
      { id: "n6", label: "Worker Service", tech: "GCP Cloud Run", category: "Compute / API", x: 930, y: 120, rpsCapacity: 5000, latencyMs: 40, replicas: 3 },
      { id: "n7", label: "Dead-Letter Queue", tech: "Dead-Letter Queue (DLQ)", category: "Cache / Queue", x: 930, y: 290, rpsCapacity: 10000, latencyMs: 5, replicas: 1 },
      { id: "n8", label: "PostgreSQL Cluster", tech: "PostgreSQL / Supabase", category: "Database / Storage", x: 1160, y: 120, rpsCapacity: 2000, latencyMs: 16, replicas: 2 },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2", label: "Ingress" },
      { id: "e2", source: "n2", target: "n3", label: "Route" },
      { id: "e3", source: "n3", target: "n4", label: "Dedup Key" },
      { id: "e4", source: "n3", target: "n5", label: "Publish Event" },
      { id: "e5", source: "n5", target: "n6", label: "Consume" },
      { id: "e6", source: "n6", target: "n8", label: "Batch Write" },
      { id: "e7", source: "n6", target: "n7", label: "On Failure" },
    ],
  },
  {
    id: "tpl_rag_ai",
    name: "Production AI / Hybrid RAG Pipeline (SSE -> Guard -> Cache -> Vector -> Rerank -> LLM)",
    situation: "Enterprise knowledge assistants, document Q&A, and AI SaaS needing grounded answers, reranking, and eval logging.",
    tradeOffs: "LLM inference is the primary latency & cost bottleneck; Redis semantic cache cuts LLM spend.",
    nodes: [
      { id: "n1", label: "SSE Client App", tech: "WebSocket / SSE", category: "Trigger / Edge", x: 40, y: 180, rpsCapacity: 10000, latencyMs: 5, replicas: 1 },
      { id: "n2", label: "Auth & Token Limit", tech: "Auth / JWT / OAuth", category: "Security / Ops", x: 260, y: 180, rpsCapacity: 8000, latencyMs: 6, replicas: 2 },
      { id: "n3", label: "FastAPI Orchestrator", tech: "Python FastAPI", category: "Compute / API", x: 480, y: 180, rpsCapacity: 1800, latencyMs: 30, replicas: 2 },
      { id: "n4", label: "Semantic Cache", tech: "Redis / Upstash", category: "Cache / Queue", x: 700, y: 60, rpsCapacity: 25000, latencyMs: 2, replicas: 1 },
      { id: "n5", label: "Qdrant Vector DB", tech: "Qdrant / pgvector", category: "AI / ML", x: 700, y: 240, rpsCapacity: 1500, latencyMs: 25, replicas: 1 },
      { id: "n6", label: "Reranker Model", tech: "Embedding + Reranker", category: "AI / ML", x: 930, y: 240, rpsCapacity: 800, latencyMs: 45, replicas: 2 },
      { id: "n7", label: "LLM Inference", tech: "LLM (OpenAI / Gemini)", category: "AI / ML", x: 1160, y: 140, rpsCapacity: 120, latencyMs: 850, replicas: 1 },
      { id: "n8", label: "Chat & Eval Store", tech: "PostgreSQL / Supabase", category: "Database / Storage", x: 1380, y: 140, rpsCapacity: 2000, latencyMs: 14, replicas: 1 },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2", label: "Stream Req" },
      { id: "e2", source: "n2", target: "n3", label: "Authorized" },
      { id: "e3", source: "n3", target: "n4", label: "Check Cache" },
      { id: "e4", source: "n3", target: "n5", label: "Top-K Vector" },
      { id: "e5", source: "n5", target: "n6", label: "Cross-Encode" },
      { id: "e6", source: "n6", target: "n7", label: "Grounded Prompt" },
      { id: "e7", source: "n4", target: "n7", label: "On Miss" },
      { id: "e8", source: "n7", target: "n8", label: "Save History" },
    ],
  },
  {
    id: "tpl_ml_etl",
    name: "Data & ML ETL + Feature Store + Scoring Pipeline",
    situation: "Client analytics, churn/fraud scoring, medallion Bronze/Silver/Gold ETL, and real-time ONNX inference.",
    tradeOffs: "Separate real-time ONNX/XGBoost scoring path from heavy batch OLAP queries.",
    nodes: [
      { id: "n1", label: "Cron / API Ingest", tech: "Cron / Scheduler", category: "Trigger / Edge", x: 40, y: 180, rpsCapacity: 1000, latencyMs: 5, replicas: 1 },
      { id: "n2", label: "Kafka Ingest Bus", tech: "Apache Kafka", category: "Cache / Queue", x: 260, y: 180, rpsCapacity: 25000, latencyMs: 8, replicas: 2 },
      { id: "n3", label: "ETL & Feature Extract", tech: "Transform / Filter", category: "Compute / API", x: 480, y: 180, rpsCapacity: 4000, latencyMs: 15, replicas: 2 },
      { id: "n4", label: "Bronze Raw Bucket", tech: "GCS / S3 / OCI Bucket", category: "Database / Storage", x: 700, y: 60, rpsCapacity: 15000, latencyMs: 30, replicas: 1 },
      { id: "n5", label: "DuckDB / BigQuery", tech: "DuckDB / BigQuery", category: "Database / Storage", x: 700, y: 240, rpsCapacity: 600, latencyMs: 120, replicas: 1 },
      { id: "n6", label: "Redis Feature Store", tech: "Redis / Upstash", category: "Cache / Queue", x: 930, y: 120, rpsCapacity: 25000, latencyMs: 2, replicas: 1 },
      { id: "n7", label: "XGBoost / ONNX Scorer", tech: "XGBoost / ONNX Model", category: "AI / ML", x: 1160, y: 180, rpsCapacity: 2000, latencyMs: 20, replicas: 2 },
      { id: "n8", label: "Metrics & Drift Alerts", tech: "Prometheus + Grafana", category: "Security / Ops", x: 1380, y: 180, rpsCapacity: 20000, latencyMs: 2, replicas: 1 },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2", label: "Batch/Stream" },
      { id: "e2", source: "n2", target: "n3", label: "Transform" },
      { id: "e3", source: "n3", target: "n4", label: "Bronze Archive" },
      { id: "e4", source: "n3", target: "n5", label: "Gold Tables" },
      { id: "e5", source: "n5", target: "n6", label: "Materialize" },
      { id: "e6", source: "n6", target: "n7", label: "Online Features" },
      { id: "e7", source: "n7", target: "n8", label: "Drift Telemetry" },
    ],
  },
  {
    id: "tpl_n8n_automation",
    name: "n8n-Style Webhook, CRM Sync & Ops Automation Flow",
    situation: "Lead capture, payment webhooks, conditional routing, retries, and automated client notifications.",
    tradeOffs: "Fast to build; idempotency keys and DLQ prevent duplicate webhook processing.",
    nodes: [
      { id: "n1", label: "Payment / Form Hook", tech: "HTTP / Webhook", category: "Trigger / Edge", x: 40, y: 180, rpsCapacity: 10000, latencyMs: 5, replicas: 1 },
      { id: "n2", label: "Verify Signature", tech: "Auth / JWT / OAuth", category: "Security / Ops", x: 260, y: 180, rpsCapacity: 8000, latencyMs: 8, replicas: 1 },
      { id: "n3", label: "Transform & Enrich", tech: "Transform / Filter", category: "Compute / API", x: 480, y: 180, rpsCapacity: 4000, latencyMs: 15, replicas: 1 },
      { id: "n4", label: "IF / Switch Router", tech: "IF / Switch Router", category: "Compute / API", x: 700, y: 180, rpsCapacity: 15000, latencyMs: 2, replicas: 1 },
      { id: "n5", label: "Save to Postgres", tech: "PostgreSQL / Supabase", category: "Database / Storage", x: 930, y: 70, rpsCapacity: 1200, latencyMs: 18, replicas: 1 },
      { id: "n6", label: "BullMQ Retry Queue", tech: "BullMQ / Redis Queue", category: "Cache / Queue", x: 930, y: 260, rpsCapacity: 18000, latencyMs: 5, replicas: 1 },
      { id: "n7", label: "Email / Slack Sink", tech: "Email / Slack / Webhook", category: "Security / Ops", x: 1160, y: 120, rpsCapacity: 5000, latencyMs: 40, replicas: 1 },
      { id: "n8", label: "Dead-Letter Queue", tech: "Dead-Letter Queue (DLQ)", category: "Cache / Queue", x: 1160, y: 280, rpsCapacity: 10000, latencyMs: 5, replicas: 1 },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2", label: "HMAC Check" },
      { id: "e2", source: "n2", target: "n3", label: "Valid" },
      { id: "e3", source: "n3", target: "n4", label: "Normalized" },
      { id: "e4", source: "n4", target: "n5", label: "Persist Lead" },
      { id: "e5", source: "n4", target: "n6", label: "Async Jobs" },
      { id: "e6", source: "n6", target: "n7", label: "Notify Client" },
      { id: "e7", source: "n6", target: "n8", label: "Max Retries" },
    ],
  },
  {
    id: "tpl_oracle_enterprise",
    name: "Oracle OCI / GCP Enterprise 3-Tier (WAF -> LB -> K8s -> ADB -> Vault)",
    situation: "Regulated enterprise clients requiring VPC isolation, Autonomous DB / Cloud SQL, backups, and OTel audit logs.",
    tradeOffs: "High reliability and compliance; higher setup complexity and cloud IAM configuration.",
    nodes: [
      { id: "n1", label: "WAF & TLS Edge", tech: "Cloudflare CDN", category: "Trigger / Edge", x: 40, y: 180, rpsCapacity: 40000, latencyMs: 8, replicas: 2 },
      { id: "n2", label: "Load Balancer", tech: "Load Balancer", category: "Trigger / Edge", x: 260, y: 180, rpsCapacity: 25000, latencyMs: 4, replicas: 2 },
      { id: "n3", label: "Auth & RBAC Gateway", tech: "Auth / JWT / OAuth", category: "Security / Ops", x: 480, y: 80, rpsCapacity: 15000, latencyMs: 6, replicas: 2 },
      { id: "n4", label: "K8s API Deployment", tech: "Kubernetes Deployment", category: "Compute / API", x: 480, y: 240, rpsCapacity: 8000, latencyMs: 14, replicas: 3 },
      { id: "n5", label: "Oracle Autonomous DB", tech: "Oracle Autonomous DB", category: "Database / Storage", x: 720, y: 80, rpsCapacity: 3000, latencyMs: 15, replicas: 1 },
      { id: "n6", label: "Object Backups", tech: "GCS / S3 / OCI Bucket", category: "Database / Storage", x: 720, y: 240, rpsCapacity: 15000, latencyMs: 30, replicas: 1 },
      { id: "n7", label: "Audit & Telemetry", tech: "Prometheus + Grafana", category: "Security / Ops", x: 960, y: 160, rpsCapacity: 30000, latencyMs: 2, replicas: 2 },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2", label: "Clean Traffic" },
      { id: "e2", source: "n2", target: "n3", label: "Verify SSO" },
      { id: "e3", source: "n2", target: "n4", label: "Route API" },
      { id: "e4", source: "n4", target: "n5", label: "mTLS SQL" },
      { id: "e5", source: "n4", target: "n6", label: "Snapshots" },
      { id: "e6", source: "n4", target: "n7", label: "Audit Logs" },
    ],
  },
  {
    id: "tpl_multi_agent_langgraph",
    name: "Multi-Agent LangGraph + Tool Execution + Guardrails",
    situation: "Autonomous AI agent workflows with stateful memory, sandboxed tool calls, human-in-the-loop, and evals.",
    tradeOffs: "Multi-step reasoning increases latency; state checkpointing enables pause/resume & replay.",
    nodes: [
      { id: "n1", label: "SSE Agent Stream", tech: "WebSocket / SSE", category: "Trigger / Edge", x: 40, y: 180, rpsCapacity: 5000, latencyMs: 6, replicas: 2 },
      { id: "n2", label: "FastAPI LangGraph", tech: "Python FastAPI", category: "Compute / API", x: 260, y: 180, rpsCapacity: 2000, latencyMs: 25, replicas: 2 },
      { id: "n3", label: "Planner LLM", tech: "LLM (OpenAI / Gemini)", category: "AI / ML", x: 490, y: 80, rpsCapacity: 150, latencyMs: 600, replicas: 2 },
      { id: "n4", label: "Vector Memory", tech: "Qdrant / pgvector", category: "AI / ML", x: 490, y: 260, rpsCapacity: 2000, latencyMs: 20, replicas: 1 },
      { id: "n5", label: "Tool Worker Sandbox", tech: "Docker Container", category: "Compute / API", x: 730, y: 180, rpsCapacity: 1000, latencyMs: 45, replicas: 3 },
      { id: "n6", label: "Checkpoint Postgres", tech: "PostgreSQL / Supabase", category: "Database / Storage", x: 960, y: 80, rpsCapacity: 3000, latencyMs: 14, replicas: 1 },
      { id: "n7", label: "OTel & Eval Trace", tech: "OpenTelemetry / Sentry", category: "Security / Ops", x: 960, y: 260, rpsCapacity: 15000, latencyMs: 3, replicas: 1 },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2", label: "Goal Prompt" },
      { id: "e2", source: "n2", target: "n3", label: "Plan Step" },
      { id: "e3", source: "n2", target: "n4", label: "Recall Memory" },
      { id: "e4", source: "n3", target: "n5", label: "Tool Call" },
      { id: "e5", source: "n5", target: "n6", label: "Checkpoint" },
      { id: "e6", source: "n5", target: "n7", label: "Trace Span" },
    ],
  },
  {
    id: "tpl_gitops_canary",
    name: "GitOps CI/CD & Kubernetes Canary Deployment Flow",
    situation: "Automated build, security scan, canary pod rollout, Prometheus health gate, and instant rollback.",
    tradeOffs: "Requires metrics-driven readiness gates; eliminates broken Friday deploys.",
    nodes: [
      { id: "n1", label: "GitHub Push Hook", tech: "HTTP / Webhook", category: "Trigger / Edge", x: 40, y: 180, rpsCapacity: 2000, latencyMs: 5, replicas: 1 },
      { id: "n2", label: "CI Build & Test", tech: "Docker Container", category: "Compute / API", x: 260, y: 180, rpsCapacity: 1000, latencyMs: 60, replicas: 2 },
      { id: "n3", label: "Registry Bucket", tech: "GCS / S3 / OCI Bucket", category: "Database / Storage", x: 480, y: 80, rpsCapacity: 10000, latencyMs: 25, replicas: 1 },
      { id: "n4", label: "Ingress Load Balancer", tech: "Load Balancer", category: "Trigger / Edge", x: 480, y: 260, rpsCapacity: 25000, latencyMs: 4, replicas: 2 },
      { id: "n5", label: "K8s Canary Pods", tech: "Kubernetes Deployment", category: "Compute / API", x: 720, y: 180, rpsCapacity: 8000, latencyMs: 12, replicas: 3 },
      { id: "n6", label: "K8s HPA Autoscaler", tech: "Kubernetes HPA", category: "Compute / API", x: 950, y: 80, rpsCapacity: 20000, latencyMs: 5, replicas: 1 },
      { id: "n7", label: "Prometheus Gate", tech: "Prometheus + Grafana", category: "Security / Ops", x: 950, y: 260, rpsCapacity: 30000, latencyMs: 2, replicas: 1 },
      { id: "n8", label: "Slack / Pager Alerts", tech: "Email / Slack / Webhook", category: "Security / Ops", x: 1170, y: 260, rpsCapacity: 5000, latencyMs: 25, replicas: 1 },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2", label: "Trigger CI" },
      { id: "e2", source: "n2", target: "n3", label: "Push Image" },
      { id: "e3", source: "n3", target: "n5", label: "Pull Tag" },
      { id: "e4", source: "n4", target: "n5", label: "10% Canary" },
      { id: "e5", source: "n5", target: "n6", label: "CPU/RPS" },
      { id: "e6", source: "n5", target: "n7", label: "Error Rate" },
      { id: "e7", source: "n7", target: "n8", label: "Rollout Status" },
    ],
  },
  {
    id: "tpl_iot_telemetry",
    name: "Real-Time IoT / Telemetry Ingestion & Alerting Pipeline",
    situation: "High-frequency device/sensor ingestion (50K+ events/sec) into Kafka, ClickHouse TSDB, and anomaly alerting.",
    tradeOffs: "Columnar batch writes optimize storage 10x while keeping live alerting under 1 second.",
    nodes: [
      { id: "n1", label: "Device WebSocket", tech: "WebSocket / SSE", category: "Trigger / Edge", x: 40, y: 180, rpsCapacity: 50000, latencyMs: 4, replicas: 4 },
      { id: "n2", label: "Device Token Auth", tech: "Auth / JWT / OAuth", category: "Security / Ops", x: 260, y: 180, rpsCapacity: 40000, latencyMs: 4, replicas: 3 },
      { id: "n3", label: "Go Ingest Service", tech: "Go Fiber / Rust Axum", category: "Compute / API", x: 480, y: 180, rpsCapacity: 30000, latencyMs: 6, replicas: 4 },
      { id: "n4", label: "Kafka Event Bus", tech: "Apache Kafka", category: "Cache / Queue", x: 700, y: 180, rpsCapacity: 60000, latencyMs: 8, replicas: 3 },
      { id: "n5", label: "ClickHouse TSDB", tech: "ClickHouse", category: "Database / Storage", x: 940, y: 70, rpsCapacity: 25000, latencyMs: 15, replicas: 3 },
      { id: "n6", label: "Anomaly ML Scorer", tech: "XGBoost / ONNX Model", category: "AI / ML", x: 940, y: 270, rpsCapacity: 8000, latencyMs: 15, replicas: 2 },
      { id: "n7", label: "Alert Webhook Sink", tech: "Email / Slack / Webhook", category: "Security / Ops", x: 1170, y: 270, rpsCapacity: 5000, latencyMs: 25, replicas: 1 },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2", label: "mTLS / Token" },
      { id: "e2", source: "n2", target: "n3", label: "Telemetry" },
      { id: "e3", source: "n3", target: "n4", label: "Buffer" },
      { id: "e4", source: "n4", target: "n5", label: "Columnar Insert" },
      { id: "e5", source: "n4", target: "n6", label: "Stream Score" },
      { id: "e6", source: "n6", target: "n7", label: "Trigger Alert" },
    ],
  },
  {
    id: "tpl_multitenant_billing",
    name: "Multi-Tenant B2B SaaS + Metering & Billing Engine",
    situation: "Tenant-isolated APIs, usage metering in Redis/ClickHouse, idempotent Cashfree/Stripe billing, and receipts.",
    tradeOffs: "Strict tenant_id isolation prevents cross-tenant leaks; async metering keeps API latency low.",
    nodes: [
      { id: "n1", label: "Custom Domain CDN", tech: "Cloudflare CDN", category: "Trigger / Edge", x: 40, y: 180, rpsCapacity: 60000, latencyMs: 8, replicas: 2 },
      { id: "n2", label: "API Gateway + Tenant", tech: "API Gateway (Kong/Envoy)", category: "Trigger / Edge", x: 260, y: 180, rpsCapacity: 25000, latencyMs: 5, replicas: 3 },
      { id: "n3", label: "Core SaaS API", tech: "Node / Express / Fastify", category: "Compute / API", x: 480, y: 180, rpsCapacity: 6000, latencyMs: 20, replicas: 3 },
      { id: "n4", label: "Usage Rate Cache", tech: "Redis / Upstash", category: "Cache / Queue", x: 700, y: 60, rpsCapacity: 40000, latencyMs: 2, replicas: 2 },
      { id: "n5", label: "Tenant RLS Postgres", tech: "PostgreSQL / Supabase", category: "Database / Storage", x: 700, y: 260, rpsCapacity: 3000, latencyMs: 15, replicas: 2 },
      { id: "n6", label: "Billing Queue", tech: "RabbitMQ (AMQP)", category: "Cache / Queue", x: 940, y: 180, rpsCapacity: 15000, latencyMs: 6, replicas: 2 },
      { id: "n7", label: "Invoice & Receipt Sink", tech: "Email / Slack / Webhook", category: "Security / Ops", x: 1170, y: 180, rpsCapacity: 5000, latencyMs: 30, replicas: 1 },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2", label: "Tenant Host" },
      { id: "e2", source: "n2", target: "n3", label: "Scoped JWT" },
      { id: "e3", source: "n3", target: "n4", label: "Meter Quota" },
      { id: "e4", source: "n3", target: "n5", label: "RLS Query" },
      { id: "e5", source: "n5", target: "n6", label: "Bill Cycle" },
      { id: "e6", source: "n6", target: "n7", label: "Send Receipt" },
    ],
  },
  ...FAMOUS_COMPANY_ARCHITECTURES,
];

export interface SimulationStep {
  step: number;
  nodeId: string;
  label: string;
  tech: string;
  cumulativeLatencyMs: number;
  outputPreview: string;
}

export interface SimulationResult {
  passed: boolean;
  hasCycle: boolean;
  orphanNodeIds: string[];
  executionOrder: SimulationStep[];
  logs: string[];
}

export function simulateWorkflowExecution(
  nodes: WorkflowNode[],
  edges: WorkflowEdge[]
): SimulationResult {
  if (nodes.length === 0) {
    return { passed: false, hasCycle: false, orphanNodeIds: [], executionOrder: [], logs: ["Canvas is empty."] };
  }

  const adj = new Map<string, string[]>();
  const inDegree = new Map<string, number>();
  nodes.forEach((n) => {
    adj.set(n.id, []);
    inDegree.set(n.id, 0);
  });

  for (const e of edges) {
    if (adj.has(e.source) && inDegree.has(e.target)) {
      adj.get(e.source)!.push(e.target);
      inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1);
    }
  }

  const connectedIds = new Set<string>();
  edges.forEach((e) => {
    connectedIds.add(e.source);
    connectedIds.add(e.target);
  });
  const orphanNodeIds =
    nodes.length > 1 ? nodes.filter((n) => !connectedIds.has(n.id)).map((n) => n.id) : [];

  const queue: string[] = [];
  inDegree.forEach((deg, id) => {
    if (deg === 0) queue.push(id);
  });

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const executionOrder: SimulationResult["executionOrder"] = [];
  const logs: string[] = [];
  const cumLatency = new Map<string, number>();
  const nodePayloads = new Map<string, Record<string, unknown>>();

  while (queue.length > 0) {
    const currId = queue.shift()!;
    const node = nodeMap.get(currId);
    if (!node) continue;
    const totalLat = (cumLatency.get(currId) ?? 0) + node.latencyMs;

    let incoming: Record<string, unknown> = nodePayloads.get(currId) ?? { requestId: "sim_001" };
    if (node.config?.samplePayload) {
      try {
        incoming = { ...incoming, ...(JSON.parse(node.config.samplePayload) as Record<string, unknown>) };
      } catch {
        incoming = { ...incoming, rawInput: node.config.samplePayload };
      }
    }
    const outgoing: Record<string, unknown> = {
      ...incoming,
      [`_${node.label.replace(/\W+/g, "_").toLowerCase()}`]: {
        tech: node.tech,
        status: "ok",
        latencyMs: node.latencyMs,
      },
    };
    const outputPreview = JSON.stringify(outgoing);

    executionOrder.push({
      step: executionOrder.length + 1,
      nodeId: currId,
      label: node.label,
      tech: node.tech,
      cumulativeLatencyMs: totalLat,
      outputPreview,
    });
    logs.push(
      `[Step ${executionOrder.length}] ${node.label} (${node.tech}) -> ${node.latencyMs}ms | out: ${outputPreview.slice(0, 110)}`
    );

    for (const nextId of adj.get(currId) ?? []) {
      cumLatency.set(nextId, Math.max(cumLatency.get(nextId) ?? 0, totalLat));
      nodePayloads.set(nextId, { ...(nodePayloads.get(nextId) ?? {}), ...outgoing });
      const nextDeg = (inDegree.get(nextId) ?? 1) - 1;
      inDegree.set(nextId, nextDeg);
      if (nextDeg === 0) queue.push(nextId);
    }
  }

  const hasCycle = executionOrder.length < nodes.length;
  if (hasCycle) {
    logs.push("ERROR: Cycle detected in workflow graph! Break circular edges before deployment.");
  }
  if (orphanNodeIds.length > 0) {
    logs.push(`WARNING: ${orphanNodeIds.length} disconnected node(s) detected.`);
  }

  return {
    passed: !hasCycle && orphanNodeIds.length === 0,
    hasCycle,
    orphanNodeIds,
    executionOrder,
    logs,
  };
}

export interface ArchitectureAnalysis {
  score: number;
  grade: "S" | "A" | "B" | "C" | "D";
  predictedMaxRps: number;
  estimatedP95LatencyMs: number;
  bottleneckNode: string;
  faultRisks: string[];
  strengths: string[];
  recommendations: string[];
  source: "local" | "ai";
}

export function analyzeArchitectureLocally(
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
  targetRps = 1000
): ArchitectureAnalysis {
  if (nodes.length === 0) {
    return {
      score: 0,
      grade: "D",
      predictedMaxRps: 0,
      estimatedP95LatencyMs: 0,
      bottleneckNode: "None",
      faultRisks: ["No nodes on canvas."],
      strengths: [],
      recommendations: ["Load a template or drag nodes onto the canvas."],
      source: "local",
    };
  }

  const sim = simulateWorkflowExecution(nodes, edges);
  const capacities = nodes.map((n) => ({
    label: n.label,
    effectiveRps: n.rpsCapacity * Math.max(1, n.replicas),
  }));
  capacities.sort((a, b) => a.effectiveRps - b.effectiveRps);

  const bottleneck = capacities[0];
  const predictedMaxRps = bottleneck.effectiveRps;
  const maxCumLat = Math.max(0, ...sim.executionOrder.map((s) => s.cumulativeLatencyMs));
  const estimatedP95LatencyMs = Math.round(maxCumLat * 1.45);

  const hasCache = nodes.some((n) => n.category === "Cache / Queue");
  const hasEdge = nodes.some((n) => n.category === "Trigger / Edge");
  const hasAuth = nodes.some((n) => n.tech.includes("Auth"));
  const hasMonitoring = nodes.some((n) => n.tech.includes("Monitoring"));
  const hasLlm = nodes.some((n) => n.tech.includes("LLM"));
  const singleReplicaDbs = nodes.filter((n) => n.category === "Database / Storage" && n.replicas <= 1);

  let score = 82;
  const faultRisks: string[] = [];
  const strengths: string[] = [];
  const recommendations: string[] = [];

  if (sim.hasCycle) {
    score -= 30;
    faultRisks.push("Cyclic dependency in graph causes infinite loops or deadlocks.");
  }
  if (sim.orphanNodeIds.length > 0) {
    score -= 10;
    faultRisks.push(`${sim.orphanNodeIds.length} disconnected node(s) are unreachable.`);
  }
  if (predictedMaxRps < targetRps) {
    score -= 18;
    faultRisks.push(
      `Bottleneck at "${bottleneck.label}" (~${predictedMaxRps} RPS) is below target ${targetRps} RPS.`
    );
    recommendations.push(`Scale replicas or add caching in front of "${bottleneck.label}".`);
  } else {
    strengths.push(`Estimated capacity (${predictedMaxRps.toLocaleString()} RPS) meets target ${targetRps} RPS.`);
  }

  if (hasCache) {
    score += 6;
    strengths.push("Caching / queuing layer absorbs read spikes and decouples writes.");
  } else if (nodes.some((n) => n.category === "Database / Storage")) {
    score -= 8;
    faultRisks.push("Direct DB hits without Redis cache or message queue risk connection exhaustion under spikes.");
    recommendations.push("Add a Redis Cache or Message Queue before your primary database.");
  }

  if (hasLlm && !hasCache) {
    score -= 8;
    faultRisks.push("Synchronous LLM calls without semantic caching will cause high P95 latency (>1s) and high API cost.");
  }

  if (singleReplicaDbs.length > 0) {
    faultRisks.push(
      `Single Point of Failure (SPOF): ${singleReplicaDbs.map((d) => d.label).join(", ")} has replicas=1.`
    );
  }
  if (hasEdge) strengths.push("Edge / Load Balancer protects origin services.");
  if (!hasAuth) recommendations.push("Add an Auth & Rate Limit node to protect APIs from abuse.");
  if (!hasMonitoring) recommendations.push("Add Telemetry & Alerts for P95 latency and error-rate visibility.");

  score = Math.max(10, Math.min(99, score));
  const grade = score >= 92 ? "S" : score >= 82 ? "A" : score >= 70 ? "B" : score >= 55 ? "C" : "D";

  return {
    score,
    grade,
    predictedMaxRps,
    estimatedP95LatencyMs,
    bottleneckNode: bottleneck.label,
    faultRisks,
    strengths,
    recommendations,
    source: "local",
  };
}

const AiArchReviewSchema = z.object({
  score: z.number().min(0).max(100),
  grade: z.enum(["S", "A", "B", "C", "D"]),
  predictedMaxRps: z.number().min(0),
  estimatedP95LatencyMs: z.number().min(0),
  bottleneckNode: z.string(),
  faultRisks: z.array(z.string()),
  strengths: z.array(z.string()),
  recommendations: z.array(z.string()),
});

export async function reviewArchitectureWithAi(
  settings: AppSettings,
  boardName: string,
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
  targetRps: number
): Promise<ArchitectureAnalysis> {
  const res = await callAiStructured(
    {
      settings,
      systemPrompt:
        "You are a principal distributed systems architect. Rate this system design / workflow graph (0-100), assign grade (S/A/B/C/D), predict realistic max throughput (RPS) and P95 latency (ms), identify the bottleneck node, single points of failure / fault scenarios under traffic spikes, strengths, and concrete improvements. Return JSON matching { score, grade, predictedMaxRps, estimatedP95LatencyMs, bottleneckNode, faultRisks: string[], strengths: string[], recommendations: string[] }.",
      userPrompt: JSON.stringify({ boardName, targetRps, nodes, edges }, null, 2),
      temperature: 0.2,
    },
    AiArchReviewSchema
  );

  return {
    ...res.data,
    source: "ai",
  };
}

export function generateStarterCodeFromBoard(
  boardName: string,
  nodes: WorkflowNode[],
  edges: WorkflowEdge[]
): { relative_path: string; content: string }[] {
  const hasPostgres = nodes.some((n) => n.tech.includes("PostgreSQL"));
  const hasMongo = nodes.some((n) => n.tech.includes("MongoDB"));
  const hasRedis = nodes.some((n) => n.tech.includes("Redis") || n.tech.includes("BullMQ"));
  const hasQdrant = nodes.some((n) => n.tech.includes("Qdrant"));
  const hasRabbit = nodes.some((n) => n.tech.includes("RabbitMQ"));
  const hasKafka = nodes.some((n) => n.tech.includes("Kafka"));
  const hasK8s = nodes.some((n) => n.tech.includes("Kubernetes"));
  const hasPython = nodes.some((n) => n.tech.includes("FastAPI") || n.tech.includes("XGBoost"));

  const services: string[] = [];
  const envVars: string[] = ["PORT=8000", "NODE_ENV=development"];

  if (hasPostgres) {
    services.push(
      `  postgres:\n    image: postgres:16-alpine\n    environment:\n      POSTGRES_PASSWORD: postgres\n      POSTGRES_DB: app\n    ports:\n      - "5432:5432"`
    );
    envVars.push("DATABASE_URL=postgresql://postgres:postgres@localhost:5432/app");
  }
  if (hasMongo) {
    services.push(`  mongodb:\n    image: mongo:7\n    ports:\n      - "27017:27017"`);
    envVars.push("MONGODB_URI=mongodb://localhost:27017/app");
  }
  if (hasRedis) {
    services.push(`  redis:\n    image: redis:7-alpine\n    ports:\n      - "6379:6379"`);
    envVars.push("REDIS_URL=redis://localhost:6379");
  }
  if (hasQdrant) {
    services.push(`  qdrant:\n    image: qdrant/qdrant:latest\n    ports:\n      - "6333:6333"`);
    envVars.push("QDRANT_URL=http://localhost:6333");
  }
  if (hasRabbit) {
    services.push(
      `  rabbitmq:\n    image: rabbitmq:3-management-alpine\n    ports:\n      - "5672:5672"\n      - "15672:15672"`
    );
    envVars.push("RABBITMQ_URL=amqp://guest:guest@localhost:5672");
  }
  if (hasKafka) {
    services.push(
      `  kafka:\n    image: apache/kafka:3.7.0\n    ports:\n      - "9092:9092"`
    );
    envVars.push("KAFKA_BROKERS=localhost:9092");
  }

  const files: { relative_path: string; content: string }[] = [
    {
      relative_path: "04_Development/architecture.manifest.json",
      content: JSON.stringify({ boardName, generatedAt: new Date().toISOString(), nodes, edges }, null, 2),
    },
    {
      relative_path: "04_Development/.env.example",
      content: envVars.join("\n") + "\n",
    },
  ];

  if (hasK8s) {
    files.push({
      relative_path: "04_Development/k8s/deployment.yaml",
      content: `apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: app-deployment\nspec:\n  replicas: 2\n  selector:\n    matchLabels:\n      app: rexx-app\n  template:\n    metadata:\n      labels:\n        app: rexx-app\n    spec:\n      containers:\n        - name: app\n          image: your-registry/app:latest\n          ports:\n            - containerPort: 8000\n          resources:\n            requests:\n              cpu: "100m"\n              memory: "128Mi"\n            limits:\n              cpu: "500m"\n              memory: "512Mi"\n`,
    });
  }

  if (services.length > 0) {
    files.push({
      relative_path: "04_Development/docker-compose.yml",
      content: `services:\n${services.join("\n")}\n`,
    });
  }

  if (hasPython) {
    const routes = nodes
      .filter((n) => n.category === "Compute / API" || n.category === "AI / ML")
      .map(
        (n) =>
          `@app.get("/${n.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}")\ndef ${n.label.toLowerCase().replace(/[^a-z0-9]+/g, "_")}():\n    return {"node": "${n.label}", "tech": "${n.tech}", "status": "ready"}\n`
      )
      .join("\n");
    files.push({
      relative_path: "04_Development/Backend/main.py",
      content: `from fastapi import FastAPI\n\napp = FastAPI(title="${boardName}")\n\n@app.get("/health")\ndef health():\n    return {"ok": True}\n\n${routes}`,
    });
  } else {
    const handlers = nodes
      .filter((n) => n.category === "Compute / API" || n.category === "Trigger / Edge")
      .map(
        (n) =>
          `// Node: ${n.label} (${n.tech})\nexport async function handle_${n.label.toLowerCase().replace(/[^a-z0-9]+/g, "_")}(input: unknown) {\n  return { node: "${n.label}", tech: "${n.tech}", received: input };\n}\n`
      )
      .join("\n");
    files.push({
      relative_path: "04_Development/Backend/workflow.ts",
      content: `// Auto-generated starter pipeline from Cauldron Workflow Board: ${boardName}\n\n${handlers}`,
    });
  }

  return files;
}
