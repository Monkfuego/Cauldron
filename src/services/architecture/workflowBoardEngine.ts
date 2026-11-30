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
    name: "Modern SaaS / E-Commerce (Vercel + API + Cache + Postgres)",
    situation: "Best for client web portals, SaaS MVPs, and e-commerce stores (100 – 5,000 RPS) needing fast SSR, auth, and caching.",
    tradeOffs: "Simple to deploy and operate; Postgres becomes the vertical scaling bottleneck past ~2K write RPS without read replicas.",
    nodes: [
      { id: "n1", label: "CDN / WAF", tech: "Cloudflare CDN", category: "Trigger / Edge", x: 40, y: 140, rpsCapacity: 50000, latencyMs: 12, replicas: 1 },
      { id: "n2", label: "Next.js (Vercel)", tech: "Next.js (Vercel)", category: "Compute / API", x: 260, y: 140, rpsCapacity: 3500, latencyMs: 35, replicas: 2 },
      { id: "n3", label: "Auth & Rate Limit", tech: "Auth / JWT / OAuth", category: "Security / Ops", x: 480, y: 60, rpsCapacity: 8000, latencyMs: 8, replicas: 1 },
      { id: "n4", label: "Redis Cache", tech: "Redis / Upstash", category: "Cache / Queue", x: 480, y: 220, rpsCapacity: 25000, latencyMs: 2, replicas: 1 },
      { id: "n5", label: "PostgreSQL Primary", tech: "PostgreSQL / Supabase", category: "Database / Storage", x: 720, y: 140, rpsCapacity: 1200, latencyMs: 18, replicas: 1 },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2", label: "HTTPS" },
      { id: "e2", source: "n2", target: "n3", label: "Verify JWT" },
      { id: "e3", source: "n2", target: "n4", label: "Cache Lookup" },
      { id: "e4", source: "n4", target: "n5", label: "Cache Miss" },
      { id: "e5", source: "n3", target: "n5", label: "Session/RBAC" },
    ],
  },
  {
    id: "tpl_event_microservices",
    name: "High-Throughput Event-Driven Microservices (LB + Queue + Workers)",
    situation: "Best for high-concurrency order processing, webhooks, and bursty traffic (5K – 25K RPS) where async decoupling prevents DB overload.",
    tradeOffs: "Handles huge spikes gracefully; introduces eventual consistency and requires dead-letter queue monitoring.",
    nodes: [
      { id: "n1", label: "Webhook / Client", tech: "HTTP / Webhook", category: "Trigger / Edge", x: 40, y: 140, rpsCapacity: 10000, latencyMs: 5, replicas: 1 },
      { id: "n2", label: "Load Balancer", tech: "Load Balancer", category: "Trigger / Edge", x: 250, y: 140, rpsCapacity: 25000, latencyMs: 4, replicas: 2 },
      { id: "n3", label: "Node API Gateway", tech: "Node / Express / Fastify", category: "Compute / API", x: 460, y: 140, rpsCapacity: 2500, latencyMs: 25, replicas: 3 },
      { id: "n4", label: "Kafka Queue", tech: "Kafka / BullMQ", category: "Cache / Queue", x: 670, y: 140, rpsCapacity: 20000, latencyMs: 8, replicas: 2 },
      { id: "n5", label: "Worker Service", tech: "GCP Cloud Run", category: "Compute / API", x: 880, y: 70, rpsCapacity: 5000, latencyMs: 40, replicas: 3 },
      { id: "n6", label: "PostgreSQL Cluster", tech: "PostgreSQL / Supabase", category: "Database / Storage", x: 880, y: 230, rpsCapacity: 1200, latencyMs: 18, replicas: 2 },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2" },
      { id: "e2", source: "n2", target: "n3" },
      { id: "e3", source: "n3", target: "n4", label: "Publish Event" },
      { id: "e4", source: "n4", target: "n5", label: "Consume" },
      { id: "e5", source: "n5", target: "n6", label: "Batch Write" },
    ],
  },
  {
    id: "tpl_rag_ai",
    name: "Production AI / Hybrid RAG Pipeline",
    situation: "Best for enterprise knowledge assistants, document Q&A, and AI SaaS products needing grounded answers and semantic caching.",
    tradeOffs: "LLM inference is the primary latency & cost bottleneck; Redis semantic cache dramatically reduces LLM calls.",
    nodes: [
      { id: "n1", label: "Client App", tech: "HTTP / Webhook", category: "Trigger / Edge", x: 40, y: 140, rpsCapacity: 10000, latencyMs: 5, replicas: 1 },
      { id: "n2", label: "FastAPI Orchestrator", tech: "Python FastAPI", category: "Compute / API", x: 260, y: 140, rpsCapacity: 1800, latencyMs: 30, replicas: 2 },
      { id: "n3", label: "Redis Semantic Cache", tech: "Redis / Upstash", category: "Cache / Queue", x: 490, y: 50, rpsCapacity: 25000, latencyMs: 2, replicas: 1 },
      { id: "n4", label: "Qdrant Vector DB", tech: "Qdrant / pgvector", category: "AI / ML", x: 490, y: 220, rpsCapacity: 1500, latencyMs: 25, replicas: 1 },
      { id: "n5", label: "LLM Inference", tech: "LLM (OpenAI / Gemini)", category: "AI / ML", x: 740, y: 140, rpsCapacity: 120, latencyMs: 850, replicas: 1 },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2" },
      { id: "e2", source: "n2", target: "n3", label: "Check Cache" },
      { id: "e3", source: "n2", target: "n4", label: "Top-K Retrieval" },
      { id: "e4", source: "n4", target: "n5", label: "Grounded Prompt" },
      { id: "e5", source: "n3", target: "n5", label: "On Miss" },
    ],
  },
  {
    id: "tpl_ml_etl",
    name: "Data & ML ETL + Inference Pipeline",
    situation: "Best for client analytics, churn/fraud scoring, and scheduled CSV/API ingestion into an OLAP warehouse and ML scorer.",
    tradeOffs: "Batch OLAP queries are high-latency; separate the real-time ONNX/XGBoost scoring path from heavy analytical queries.",
    nodes: [
      { id: "n1", label: "Cron / CSV Ingest", tech: "Cron / Scheduler", category: "Trigger / Edge", x: 40, y: 140, rpsCapacity: 1000, latencyMs: 5, replicas: 1 },
      { id: "n2", label: "ETL & Feature Extract", tech: "Transform / Filter", category: "Compute / API", x: 260, y: 140, rpsCapacity: 4000, latencyMs: 15, replicas: 2 },
      { id: "n3", label: "Object Storage (Bronze)", tech: "GCS / S3 / OCI Bucket", category: "Database / Storage", x: 490, y: 60, rpsCapacity: 15000, latencyMs: 30, replicas: 1 },
      { id: "n4", label: "DuckDB / BigQuery", tech: "DuckDB / BigQuery", category: "Database / Storage", x: 490, y: 220, rpsCapacity: 600, latencyMs: 120, replicas: 1 },
      { id: "n5", label: "XGBoost / ONNX Scorer", tech: "XGBoost / ONNX Model", category: "AI / ML", x: 730, y: 140, rpsCapacity: 2000, latencyMs: 20, replicas: 2 },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2" },
      { id: "e2", source: "n2", target: "n3", label: "Raw Archive" },
      { id: "e3", source: "n2", target: "n4", label: "Gold Tables" },
      { id: "e4", source: "n4", target: "n5", label: "Features" },
    ],
  },
  {
    id: "tpl_n8n_automation",
    name: "n8n-Style Webhook & Ops Automation Flow",
    situation: "Best for lead capture, CRM sync, payment webhooks, and automated client notifications.",
    tradeOffs: "Fast to build; always add idempotency keys and a retry queue so duplicate webhooks don't double-process.",
    nodes: [
      { id: "n1", label: "Stripe / Form Webhook", tech: "HTTP / Webhook", category: "Trigger / Edge", x: 40, y: 140, rpsCapacity: 10000, latencyMs: 5, replicas: 1 },
      { id: "n2", label: "Verify Signature", tech: "Auth / JWT / OAuth", category: "Security / Ops", x: 260, y: 140, rpsCapacity: 8000, latencyMs: 8, replicas: 1 },
      { id: "n3", label: "Transform Payload", tech: "Transform / Filter", category: "Compute / API", x: 480, y: 140, rpsCapacity: 4000, latencyMs: 15, replicas: 1 },
      { id: "n4", label: "Retry Queue", tech: "Kafka / BullMQ", category: "Cache / Queue", x: 700, y: 60, rpsCapacity: 20000, latencyMs: 8, replicas: 1 },
      { id: "n5", label: "Save to Postgres", tech: "PostgreSQL / Supabase", category: "Database / Storage", x: 700, y: 220, rpsCapacity: 1200, latencyMs: 18, replicas: 1 },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2" },
      { id: "e2", source: "n2", target: "n3" },
      { id: "e3", source: "n3", target: "n4" },
      { id: "e4", source: "n3", target: "n5" },
    ],
  },
  {
    id: "tpl_oracle_enterprise",
    name: "Oracle OCI / GCP Enterprise 3-Tier",
    situation: "Best for regulated enterprise clients requiring strict VPC isolation, Autonomous DB / Cloud SQL, and object backups.",
    tradeOffs: "High reliability and compliance; higher setup complexity and cloud IAM configuration.",
    nodes: [
      { id: "n1", label: "Load Balancer", tech: "Load Balancer", category: "Trigger / Edge", x: 40, y: 140, rpsCapacity: 25000, latencyMs: 4, replicas: 2 },
      { id: "n2", label: "API Tier", tech: "GCP Cloud Run", category: "Compute / API", x: 270, y: 140, rpsCapacity: 5000, latencyMs: 40, replicas: 2 },
      { id: "n3", label: "Oracle Autonomous DB", tech: "Oracle Autonomous DB", category: "Database / Storage", x: 520, y: 80, rpsCapacity: 3000, latencyMs: 15, replicas: 1 },
      { id: "n4", label: "Object Storage Backups", tech: "GCS / S3 / OCI Bucket", category: "Database / Storage", x: 520, y: 210, rpsCapacity: 15000, latencyMs: 30, replicas: 1 },
      { id: "n5", label: "Telemetry & Alerts", tech: "Monitoring / Alerts", category: "Security / Ops", x: 760, y: 140, rpsCapacity: 30000, latencyMs: 2, replicas: 1 },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2" },
      { id: "e2", source: "n2", target: "n3" },
      { id: "e3", source: "n2", target: "n4" },
      { id: "e4", source: "n2", target: "n5" },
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
      content: `// Auto-generated starter pipeline from Rexx OS Workflow Board: ${boardName}\n\n${handlers}`,
    });
  }

  return files;
}
