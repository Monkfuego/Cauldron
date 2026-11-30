import type { NodeCategory, WorkflowEdge, WorkflowNode } from "@/services/architecture/workflowBoardEngine";

export interface FamousArchitectureSpec {
  id: string;
  name: string;
  situation: string;
  tradeOffs: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

interface StageSpec {
  label: string;
  tech: string;
  category: NodeCategory;
  rpsCapacity: number;
  latencyMs: number;
  replicas?: number;
}

interface CompanyBlueprintInput {
  id: string;
  name: string;
  situation: string;
  tradeOffs: string;
  stages: StageSpec[];
  /** 0-based [sourceIndex, targetIndex, optionalEdgeLabel] */
  links: [number, number, string?][];
}

/**
 * Builds a clean left-to-right DAG layout from topological depth so edges
 * never wrap backwards and sibling branches stack cleanly without overlap.
 */
function buildDagArch(input: CompanyBlueprintInput): FamousArchitectureSpec {
  const n = input.stages.length;
  const depth = new Array<number>(n).fill(0);

  // Relax longest path from roots for clean left-to-right columns
  for (let pass = 0; pass < n; pass++) {
    for (const [s, t] of input.links) {
      if (s >= 0 && s < n && t >= 0 && t < n && depth[t] <= depth[s]) {
        depth[t] = depth[s] + 1;
      }
    }
  }

  // Group stage indices by column depth
  const columns = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const col = depth[i];
    const list = columns.get(col) ?? [];
    list.push(i);
    columns.set(col, list);
  }

  const coords = new Array<{ x: number; y: number }>(n);
  const centerY = 165;
  const rowGap = 110;
  const colGap = 235;

  for (const [col, indices] of columns.entries()) {
    const totalHeight = (indices.length - 1) * rowGap;
    const startY = Math.max(40, centerY - totalHeight / 2);
    indices.forEach((stageIdx, rowIdx) => {
      coords[stageIdx] = {
        x: 40 + col * colGap,
        y: Math.round(startY + rowIdx * rowGap),
      };
    });
  }

  const nodes: WorkflowNode[] = input.stages.map((s, idx) => ({
    id: `n${idx + 1}`,
    label: s.label,
    tech: s.tech,
    category: s.category,
    x: coords[idx].x,
    y: coords[idx].y,
    rpsCapacity: s.rpsCapacity,
    latencyMs: s.latencyMs,
    replicas: s.replicas ?? 2,
  }));

  const edges: WorkflowEdge[] = input.links.map(([s, t, label], idx) => ({
    id: `e${idx + 1}`,
    source: `n${s + 1}`,
    target: `n${t + 1}`,
    ...(label ? { label } : {}),
  }));

  return {
    id: input.id,
    name: input.name,
    situation: input.situation,
    tradeOffs: input.tradeOffs,
    nodes,
    edges,
  };
}

export const FAMOUS_COMPANY_ARCHITECTURES: FamousArchitectureSpec[] = [
  buildDagArch({
    id: "co_netflix",
    name: "Netflix — Adaptive Video Streaming & Open Connect CDN",
    situation: "Global high-bandwidth video playback (250M+ subscribers) with resilient microservices & edge ISP caching.",
    tradeOffs: "High storage cost for multi-bitrate encodes; eventual consistency on watch history.",
    stages: [
      { label: "Open Connect CDN", tech: "Cloudflare CDN", category: "Trigger / Edge", rpsCapacity: 100000, latencyMs: 8, replicas: 4 },
      { label: "Zuul API Gateway", tech: "API Gateway (Kong/Envoy)", category: "Trigger / Edge", rpsCapacity: 30000, latencyMs: 6, replicas: 4 },
      { label: "Playback Microservice", tech: "Go Fiber / Rust Axum", category: "Compute / API", rpsCapacity: 15000, latencyMs: 12, replicas: 4 },
      { label: "EVCache (Redis)", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 40000, latencyMs: 2, replicas: 3 },
      { label: "Kafka Telemetry", tech: "Apache Kafka", category: "Cache / Queue", rpsCapacity: 50000, latencyMs: 8, replicas: 3 },
      { label: "Cassandra / Dynamo", tech: "AWS DynamoDB", category: "Database / Storage", rpsCapacity: 20000, latencyMs: 6, replicas: 3 },
    ],
    links: [
      [0, 1, "Manifest/Auth"],
      [1, 2, "Route"],
      [2, 3, "Session Cache"],
      [2, 4, "Play Events"],
      [2, 5, "Watch History"],
    ],
  }),
  buildDagArch({
    id: "co_uber",
    name: "Uber — Real-Time Geo-Dispatch & H3 Spatial Matching",
    situation: "Low-latency driver/rider location updates, surge pricing, and real-time trip matching.",
    tradeOffs: "Sharding by city/H3 cell prevents hot spots but complicates cross-border trips.",
    stages: [
      { label: "Mobile WebSocket", tech: "WebSocket / SSE", category: "Trigger / Edge", rpsCapacity: 40000, latencyMs: 5, replicas: 4 },
      { label: "Geo-Dispatch Service", tech: "Go Fiber / Rust Axum", category: "Compute / API", rpsCapacity: 20000, latencyMs: 10, replicas: 4 },
      { label: "Redis Geo Index", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 50000, latencyMs: 2, replicas: 3 },
      { label: "Kafka Trip Stream", tech: "Apache Kafka", category: "Cache / Queue", rpsCapacity: 50000, latencyMs: 8, replicas: 3 },
      { label: "Trip Ledger DB", tech: "PostgreSQL / Supabase", category: "Database / Storage", rpsCapacity: 5000, latencyMs: 14, replicas: 3 },
    ],
    links: [
      [0, 1, "GPS Ping"],
      [1, 2, "H3 Nearby"],
      [1, 3, "Trip Events"],
      [3, 4, "Persist Trip"],
    ],
  }),
  buildDagArch({
    id: "co_youtube",
    name: "YouTube — Async Video Transcoding DAG & Edge Delivery",
    situation: "500+ hours of video uploaded/minute; split into chunks, transcoded in parallel, served globally.",
    tradeOffs: "Upload-to-HD availability delay; massive object storage & CDN egress optimization needed.",
    stages: [
      { label: "Upload Gateway", tech: "Load Balancer", category: "Trigger / Edge", rpsCapacity: 20000, latencyMs: 8, replicas: 3 },
      { label: "Raw Chunk Bucket", tech: "GCS / S3 / OCI Bucket", category: "Database / Storage", rpsCapacity: 25000, latencyMs: 25, replicas: 2 },
      { label: "Transcode Queue", tech: "Apache Kafka", category: "Cache / Queue", rpsCapacity: 40000, latencyMs: 8, replicas: 3 },
      { label: "GPU Transcode Workers", tech: "Kubernetes Deployment", category: "Compute / API", rpsCapacity: 4000, latencyMs: 80, replicas: 6 },
      { label: "Edge Video CDN", tech: "AWS CloudFront", category: "Trigger / Edge", rpsCapacity: 100000, latencyMs: 10, replicas: 4 },
    ],
    links: [
      [0, 1, "Store Raw"],
      [0, 2, "Enqueue Job"],
      [1, 3, "Read Chunks"],
      [2, 3, "Dispatch"],
      [3, 4, "Publish HLS"],
    ],
  }),
  buildDagArch({
    id: "co_instagram",
    name: "Instagram — Hybrid Fan-Out Feed & Media Pipeline",
    situation: "Instant photo/reel feed generation for regular users (push) and celebrities (pull).",
    tradeOffs: "Push fan-out bloats celebrity followers' caches; hybrid push+pull solves write amplification.",
    stages: [
      { label: "Edge CDN", tech: "Cloudflare CDN", category: "Trigger / Edge", rpsCapacity: 80000, latencyMs: 10, replicas: 3 },
      { label: "Feed Service", tech: "Python FastAPI", category: "Compute / API", rpsCapacity: 12000, latencyMs: 20, replicas: 4 },
      { label: "Timeline Cache", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 60000, latencyMs: 2, replicas: 4 },
      { label: "Fan-Out Queue", tech: "Apache Kafka", category: "Cache / Queue", rpsCapacity: 45000, latencyMs: 6, replicas: 3 },
      { label: "Sharded Postgres", tech: "PostgreSQL / Supabase", category: "Database / Storage", rpsCapacity: 8000, latencyMs: 15, replicas: 4 },
    ],
    links: [
      [0, 1, "Feed Req"],
      [1, 2, "Read Cache"],
      [1, 3, "New Post"],
      [3, 2, "Fan-Out Push"],
      [1, 4, "Celeb Pull"],
    ],
  }),
  buildDagArch({
    id: "co_whatsapp",
    name: "WhatsApp — Persistent WebSocket & Store-and-Forward",
    situation: "Billions of E2EE messages/day with offline queuing and instant delivery receipts.",
    tradeOffs: "Server deletes message once ACKed; multi-device sync requires device-key fan-out.",
    stages: [
      { label: "Edge Socket Gateway", tech: "WebSocket / SSE", category: "Trigger / Edge", rpsCapacity: 60000, latencyMs: 4, replicas: 6 },
      { label: "Session Router", tech: "Go Fiber / Rust Axum", category: "Compute / API", rpsCapacity: 40000, latencyMs: 5, replicas: 6 },
      { label: "Presence Cache", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 80000, latencyMs: 2, replicas: 4 },
      { label: "Offline Queue", tech: "Apache Kafka", category: "Cache / Queue", rpsCapacity: 50000, latencyMs: 6, replicas: 3 },
      { label: "Media Blob Store", tech: "GCS / S3 / OCI Bucket", category: "Database / Storage", rpsCapacity: 20000, latencyMs: 20, replicas: 2 },
    ],
    links: [
      [0, 1, "E2EE Frame"],
      [1, 2, "Online Check"],
      [1, 3, "If Offline"],
      [1, 4, "Encrypted Media"],
    ],
  }),
  buildDagArch({
    id: "co_twitter",
    name: "X (Twitter) — Celebrity Hybrid Timeline & Search",
    situation: "Sub-100ms home timeline reads under massive viral burst traffic.",
    tradeOffs: "In-memory timeline cache consumes heavy RAM; requires async cache warming.",
    stages: [
      { label: "Edge Proxy", tech: "Cloudflare CDN", category: "Trigger / Edge", rpsCapacity: 80000, latencyMs: 8, replicas: 3 },
      { label: "Timeline Service", tech: "Go Fiber / Rust Axum", category: "Compute / API", rpsCapacity: 25000, latencyMs: 8, replicas: 4 },
      { label: "Home Feed Cache", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 70000, latencyMs: 2, replicas: 4 },
      { label: "Tweet Fan-Out Bus", tech: "Apache Kafka", category: "Cache / Queue", rpsCapacity: 50000, latencyMs: 6, replicas: 3 },
      { label: "Manhattan / NoSQL", tech: "AWS DynamoDB", category: "Database / Storage", rpsCapacity: 25000, latencyMs: 6, replicas: 3 },
    ],
    links: [
      [0, 1, "HTTPS"],
      [1, 2, "Get Feed"],
      [1, 3, "Publish Tweet"],
      [3, 2, "Update Followers"],
      [1, 4, "Persist Tweet"],
    ],
  }),
  buildDagArch({
    id: "co_spotify",
    name: "Spotify — Audio Chunk Streaming & Recommendations",
    situation: "Zero-buffer music playback + ML playlist personalization.",
    tradeOffs: "Prefetching next track increases bandwidth slightly in exchange for instant skip.",
    stages: [
      { label: "Audio Edge CDN", tech: "AWS CloudFront", category: "Trigger / Edge", rpsCapacity: 90000, latencyMs: 8, replicas: 3 },
      { label: "Playback API", tech: "Go Fiber / Rust Axum", category: "Compute / API", rpsCapacity: 20000, latencyMs: 10, replicas: 3 },
      { label: "Session Redis", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 50000, latencyMs: 2, replicas: 2 },
      { label: "Listen Event Stream", tech: "Apache Kafka", category: "Cache / Queue", rpsCapacity: 50000, latencyMs: 8, replicas: 3 },
      { label: "ML Ranker", tech: "XGBoost / ONNX Model", category: "AI / ML", rpsCapacity: 8000, latencyMs: 20, replicas: 4 },
    ],
    links: [
      [0, 1, "Auth/Queue"],
      [1, 2, "Player State"],
      [1, 3, "Track Plays"],
      [3, 4, "Train/Score"],
    ],
  }),
  buildDagArch({
    id: "co_airbnb",
    name: "Airbnb — Geo-Search & Double-Booking-Proof Ledger",
    situation: "Consistent calendar availability + fast map/filter property search.",
    tradeOffs: "Strong transactional locking on booking conflicts vs eventual search index updates.",
    stages: [
      { label: "CDN / WAF", tech: "Cloudflare CDN", category: "Trigger / Edge", rpsCapacity: 50000, latencyMs: 10, replicas: 2 },
      { label: "Search & Booking API", tech: "Node / Express / Fastify", category: "Compute / API", rpsCapacity: 8000, latencyMs: 20, replicas: 3 },
      { label: "Availability Cache", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 30000, latencyMs: 2, replicas: 2 },
      { label: "Booking Ledger", tech: "PostgreSQL / Supabase", category: "Database / Storage", rpsCapacity: 3000, latencyMs: 14, replicas: 2 },
      { label: "Analytics Lake", tech: "DuckDB / BigQuery", category: "Database / Storage", rpsCapacity: 1000, latencyMs: 80, replicas: 1 },
    ],
    links: [
      [0, 1, "Search/Book"],
      [1, 2, "Fast Calendar"],
      [1, 3, "ACID Reserve"],
      [3, 4, "CDC Sync"],
    ],
  }),
  buildDagArch({
    id: "co_stripe",
    name: "Stripe — Idempotent Payments & Double-Entry Ledger",
    situation: "Zero-double-charge financial APIs with idempotency keys, webhooks, and audit trails.",
    tradeOffs: "Strict serialization on account balances trades raw throughput for 100% correctness.",
    stages: [
      { label: "API Gateway + Auth", tech: "API Gateway (Kong/Envoy)", category: "Trigger / Edge", rpsCapacity: 20000, latencyMs: 5, replicas: 4 },
      { label: "Payment Orchestrator", tech: "Go Fiber / Rust Axum", category: "Compute / API", rpsCapacity: 10000, latencyMs: 12, replicas: 4 },
      { label: "Idempotency Cache", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 30000, latencyMs: 2, replicas: 3 },
      { label: "ACID Ledger DB", tech: "PostgreSQL / Supabase", category: "Database / Storage", rpsCapacity: 4000, latencyMs: 12, replicas: 3 },
      { label: "Webhook Dispatcher", tech: "RabbitMQ (AMQP)", category: "Cache / Queue", rpsCapacity: 15000, latencyMs: 6, replicas: 2 },
    ],
    links: [
      [0, 1, "Auth Charge"],
      [1, 2, "Idempotency Key"],
      [1, 3, "Double-Entry"],
      [1, 4, "Emit Webhook"],
    ],
  }),
  buildDagArch({
    id: "co_amazon",
    name: "Amazon — High-Concurrency Cart, Inventory & Checkout",
    situation: "Prime-Day scale cart availability (DynamoDB) + strict inventory reservation at checkout.",
    tradeOffs: "Eventual consistency on catalog browsing; distributed saga/lock on final order.",
    stages: [
      { label: "CloudFront Edge", tech: "AWS CloudFront", category: "Trigger / Edge", rpsCapacity: 100000, latencyMs: 8, replicas: 4 },
      { label: "Cart Microservice", tech: "AWS ECS / Fargate", category: "Compute / API", rpsCapacity: 25000, latencyMs: 18, replicas: 4 },
      { label: "Cart KV Store", tech: "AWS DynamoDB", category: "Database / Storage", rpsCapacity: 50000, latencyMs: 5, replicas: 4 },
      { label: "Order Queue", tech: "GCP Pub/Sub / SQS", category: "Cache / Queue", rpsCapacity: 40000, latencyMs: 10, replicas: 3 },
      { label: "Inventory Lock DB", tech: "PostgreSQL / Supabase", category: "Database / Storage", rpsCapacity: 5000, latencyMs: 14, replicas: 3 },
    ],
    links: [
      [0, 1, "Cart/Checkout"],
      [1, 2, "Save Cart"],
      [1, 3, "Checkout Saga"],
      [3, 4, "Reserve Stock"],
    ],
  }),
  buildDagArch({
    id: "co_google_search",
    name: "Google Search — Distributed Crawler, Inverted Index & Ranker",
    situation: "Sub-second full-web keyword & semantic retrieval across billions of documents.",
    tradeOffs: "Massive index replication across RAM/SSD shards for single-digit ms fan-out.",
    stages: [
      { label: "Edge Anycast LB", tech: "Load Balancer", category: "Trigger / Edge", rpsCapacity: 100000, latencyMs: 4, replicas: 6 },
      { label: "Query Rewriter", tech: "Go Fiber / Rust Axum", category: "Compute / API", rpsCapacity: 40000, latencyMs: 8, replicas: 4 },
      { label: "Hot Query Cache", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 80000, latencyMs: 2, replicas: 4 },
      { label: "Index Shards", tech: "ClickHouse", category: "Database / Storage", rpsCapacity: 25000, latencyMs: 15, replicas: 5 },
      { label: "ML Reranker", tech: "Embedding + Reranker", category: "AI / ML", rpsCapacity: 5000, latencyMs: 25, replicas: 6 },
    ],
    links: [
      [0, 1, "Query"],
      [1, 2, "Cache Hit?"],
      [1, 3, "Shard Fan-Out"],
      [3, 4, "Top-K Rank"],
    ],
  }),
  buildDagArch({
    id: "co_google_maps",
    name: "Google Maps — Tile Sharding & Live Traffic ETA",
    situation: "Fast vector map tiles + real-time shortest-path routing with GPS probe aggregation.",
    tradeOffs: "Precomputed contraction hierarchies speed up routing but need periodic traffic rebuilds.",
    stages: [
      { label: "Map Tile CDN", tech: "Cloudflare CDN", category: "Trigger / Edge", rpsCapacity: 90000, latencyMs: 8, replicas: 3 },
      { label: "Routing Engine", tech: "Go Fiber / Rust Axum", category: "Compute / API", rpsCapacity: 18000, latencyMs: 14, replicas: 4 },
      { label: "Traffic Stream", tech: "Apache Kafka", category: "Cache / Queue", rpsCapacity: 50000, latencyMs: 8, replicas: 3 },
      { label: "Segment Speed Cache", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 50000, latencyMs: 2, replicas: 3 },
      { label: "Geo Tile Store", tech: "GCS / S3 / OCI Bucket", category: "Database / Storage", rpsCapacity: 25000, latencyMs: 20, replicas: 2 },
    ],
    links: [
      [0, 1, "Route Req"],
      [0, 4, "Vector Tiles"],
      [2, 3, "Live Speeds"],
      [1, 3, "Edge Weights"],
    ],
  }),
  buildDagArch({
    id: "co_slack",
    name: "Slack — Workspace WebSocket Gateway & Search",
    situation: "Real-time team channels, presence, threads, and instant workspace search.",
    tradeOffs: "Large enterprise workspaces create hot channels requiring shard-level fan-out.",
    stages: [
      { label: "WebSocket Edge", tech: "WebSocket / SSE", category: "Trigger / Edge", rpsCapacity: 35000, latencyMs: 5, replicas: 4 },
      { label: "Channel Router", tech: "Go Fiber / Rust Axum", category: "Compute / API", rpsCapacity: 20000, latencyMs: 10, replicas: 3 },
      { label: "Presence Redis", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 50000, latencyMs: 2, replicas: 3 },
      { label: "Message Bus", tech: "Apache Kafka", category: "Cache / Queue", rpsCapacity: 40000, latencyMs: 8, replicas: 2 },
      { label: "Workspace DB", tech: "PostgreSQL / Supabase", category: "Database / Storage", rpsCapacity: 6000, latencyMs: 14, replicas: 3 },
    ],
    links: [
      [0, 1, "Channel Msg"],
      [1, 2, "Presence"],
      [1, 3, "Fan-Out"],
      [3, 4, "Persist"],
    ],
  }),
  buildDagArch({
    id: "co_discord",
    name: "Discord — Sharded Guild Fan-Out & Voice Media",
    situation: "Millions of concurrent guild chat users + ultra-low-latency voice channels.",
    tradeOffs: "Hot servers (>500k members) require presence throttling and Rust-backed data structures.",
    stages: [
      { label: "Gateway WebSockets", tech: "WebSocket / SSE", category: "Trigger / Edge", rpsCapacity: 50000, latencyMs: 5, replicas: 5 },
      { label: "Guild Shards", tech: "Go Fiber / Rust Axum", category: "Compute / API", rpsCapacity: 30000, latencyMs: 8, replicas: 4 },
      { label: "Ring Buffer Cache", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 60000, latencyMs: 2, replicas: 3 },
      { label: "ScyllaDB Messages", tech: "AWS DynamoDB", category: "Database / Storage", rpsCapacity: 30000, latencyMs: 6, replicas: 4 },
      { label: "Metrics Pipeline", tech: "Prometheus + Grafana", category: "Security / Ops", rpsCapacity: 30000, latencyMs: 2, replicas: 2 },
    ],
    links: [
      [0, 1, "Guild Dispatch"],
      [1, 2, "Hot Cache"],
      [1, 3, "Store Msg"],
      [1, 4, "Shard Health"],
    ],
  }),
  buildDagArch({
    id: "co_zoom",
    name: "Zoom — SFU Selective Video Forwarding & Signaling",
    situation: "Low-latency multi-party HD video meetings with adaptive simulcast.",
    tradeOffs: "Stateful SFU media servers require geo-affinity routing instead of stateless round-robin.",
    stages: [
      { label: "Signaling Gateway", tech: "WebSocket / SSE", category: "Trigger / Edge", rpsCapacity: 25000, latencyMs: 6, replicas: 3 },
      { label: "Meeting Controller", tech: "Kubernetes Deployment", category: "Compute / API", rpsCapacity: 12000, latencyMs: 12, replicas: 4 },
      { label: "SFU Media Nodes", tech: "Go Fiber / Rust Axum", category: "Compute / API", rpsCapacity: 20000, latencyMs: 6, replicas: 6 },
      { label: "Recording Bucket", tech: "GCS / S3 / OCI Bucket", category: "Database / Storage", rpsCapacity: 15000, latencyMs: 25, replicas: 2 },
      { label: "QoS Telemetry", tech: "OpenTelemetry / Sentry", category: "Security / Ops", rpsCapacity: 30000, latencyMs: 2, replicas: 2 },
    ],
    links: [
      [0, 1, "Join Room"],
      [1, 2, "Assign SFU"],
      [2, 3, "Cloud Record"],
      [2, 4, "Jitter/Loss"],
    ],
  }),
  buildDagArch({
    id: "co_dropbox",
    name: "Dropbox — 4MB Block Deduplication & Delta Sync",
    situation: "Fast cross-device file sync uploading only changed 4MB content-addressed chunks.",
    tradeOffs: "Separating metadata DB from chunk storage adds coordination but cuts bandwidth 80%+.",
    stages: [
      { label: "Sync Gateway", tech: "API Gateway (Kong/Envoy)", category: "Trigger / Edge", rpsCapacity: 20000, latencyMs: 6, replicas: 3 },
      { label: "Block Service", tech: "Go Fiber / Rust Axum", category: "Compute / API", rpsCapacity: 15000, latencyMs: 10, replicas: 3 },
      { label: "Chunk Blob Store", tech: "GCS / S3 / OCI Bucket", category: "Database / Storage", rpsCapacity: 25000, latencyMs: 25, replicas: 3 },
      { label: "File Tree Metadata", tech: "PostgreSQL / Supabase", category: "Database / Storage", rpsCapacity: 5000, latencyMs: 14, replicas: 3 },
      { label: "Sync Notification", tech: "WebSocket / SSE", category: "Trigger / Edge", rpsCapacity: 20000, latencyMs: 5, replicas: 2 },
    ],
    links: [
      [0, 1, "Hash Chunks"],
      [1, 2, "Put Missing"],
      [1, 3, "Commit Tree"],
      [3, 4, "Notify Devices"],
    ],
  }),
  buildDagArch({
    id: "co_tiktok",
    name: "TikTok — For-You Feed & Real-Time Feature Store",
    situation: "Sub-second swipe-based video ranking updated by live watch-time & skip signals.",
    tradeOffs: "Aggressive feature freshness requires continuous streaming joins & GPU inference.",
    stages: [
      { label: "Global Video CDN", tech: "Cloudflare CDN", category: "Trigger / Edge", rpsCapacity: 100000, latencyMs: 8, replicas: 4 },
      { label: "Feed Rank API", tech: "Python FastAPI", category: "Compute / API", rpsCapacity: 15000, latencyMs: 18, replicas: 5 },
      { label: "Feature Store", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 60000, latencyMs: 2, replicas: 4 },
      { label: "Watch Event Stream", tech: "Apache Kafka", category: "Cache / Queue", rpsCapacity: 60000, latencyMs: 6, replicas: 4 },
      { label: "Two-Tower Ranker", tech: "XGBoost / ONNX Model", category: "AI / ML", rpsCapacity: 10000, latencyMs: 15, replicas: 5 },
    ],
    links: [
      [0, 1, "Swipe Req"],
      [1, 2, "User Features"],
      [1, 4, "Score Candidates"],
      [1, 3, "Watch Signals"],
      [3, 2, "Update Features"],
    ],
  }),
  buildDagArch({
    id: "co_linkedin",
    name: "LinkedIn — Economic Graph, Feed & Kafka Ingestion",
    situation: "Unified event backbone powering job matching, people-you-may-know, and analytics.",
    tradeOffs: "Heavy Kafka + graph cache investment pays off in decoupled downstream ML teams.",
    stages: [
      { label: "Edge API Gateway", tech: "API Gateway (Kong/Envoy)", category: "Trigger / Edge", rpsCapacity: 25000, latencyMs: 6, replicas: 3 },
      { label: "Graph & Feed Service", tech: "Kubernetes Deployment", category: "Compute / API", rpsCapacity: 12000, latencyMs: 15, replicas: 4 },
      { label: "Profile Cache", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 40000, latencyMs: 2, replicas: 3 },
      { label: "Kafka Event Hub", tech: "Apache Kafka", category: "Cache / Queue", rpsCapacity: 60000, latencyMs: 8, replicas: 4 },
      { label: "Analytics OLAP", tech: "ClickHouse", category: "Database / Storage", rpsCapacity: 10000, latencyMs: 20, replicas: 2 },
    ],
    links: [
      [0, 1, "Graph Query"],
      [1, 2, "Warm Cache"],
      [1, 3, "Activity Stream"],
      [3, 4, "Ingest OLAP"],
    ],
  }),
  buildDagArch({
    id: "co_reddit",
    name: "Reddit — Sharded Comment Trees & Hot-Post Cache",
    situation: "High read-to-write ratio on viral threads with nested comment ranking.",
    tradeOffs: "Precomputing hot rankings avoids expensive SQL joins on read.",
    stages: [
      { label: "Fastly / Edge CDN", tech: "Cloudflare CDN", category: "Trigger / Edge", rpsCapacity: 70000, latencyMs: 10, replicas: 2 },
      { label: "Thread API", tech: "Python FastAPI", category: "Compute / API", rpsCapacity: 10000, latencyMs: 20, replicas: 4 },
      { label: "Vote & Hot Cache", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 50000, latencyMs: 2, replicas: 3 },
      { label: "Vote Event Queue", tech: "RabbitMQ (AMQP)", category: "Cache / Queue", rpsCapacity: 25000, latencyMs: 6, replicas: 2 },
      { label: "Comment Tree DB", tech: "PostgreSQL / Supabase", category: "Database / Storage", rpsCapacity: 5000, latencyMs: 16, replicas: 3 },
    ],
    links: [
      [0, 1, "Read Thread"],
      [1, 2, "Hot Cache"],
      [1, 3, "Async Votes"],
      [3, 4, "Rollup"],
      [1, 4, "Comment Tree"],
    ],
  }),
  buildDagArch({
    id: "co_shopify",
    name: "Shopify — Multi-Tenant Flash-Sale Storefront",
    situation: "Isolated tenant pods handling 100K+ RPS flash drops without noisy-neighbor collapse.",
    tradeOffs: "Pod-based tenant sharding isolates blast radius but adds shard routing complexity.",
    stages: [
      { label: "Edge Worker CDN", tech: "Cloudflare CDN", category: "Trigger / Edge", rpsCapacity: 90000, latencyMs: 8, replicas: 4 },
      { label: "Storefront Pod", tech: "Next.js (Vercel)", category: "Compute / API", rpsCapacity: 15000, latencyMs: 25, replicas: 4 },
      { label: "Checkout Queue", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 50000, latencyMs: 2, replicas: 3 },
      { label: "Tenant Shard DB", tech: "PostgreSQL / Supabase", category: "Database / Storage", rpsCapacity: 5000, latencyMs: 14, replicas: 4 },
      { label: "Order Webhook Bus", tech: "Apache Kafka", category: "Cache / Queue", rpsCapacity: 40000, latencyMs: 8, replicas: 2 },
    ],
    links: [
      [0, 1, "Tenant Route"],
      [1, 2, "Drop Queue"],
      [2, 3, "Commit Order"],
      [3, 4, "App Webhooks"],
    ],
  }),
  buildDagArch({
    id: "co_doordash",
    name: "DoorDash — 3-Sided Marketplace & Courier ETA",
    situation: "Coordinating restaurants, consumers, and couriers with live ML ETA predictions.",
    tradeOffs: "Real-time ML ETA + order state machine must stay resilient under dinner-rush spikes.",
    stages: [
      { label: "API Gateway", tech: "API Gateway (Kong/Envoy)", category: "Trigger / Edge", rpsCapacity: 20000, latencyMs: 6, replicas: 3 },
      { label: "Dispatch Engine", tech: "Go Fiber / Rust Axum", category: "Compute / API", rpsCapacity: 12000, latencyMs: 10, replicas: 3 },
      { label: "Courier State Cache", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 40000, latencyMs: 2, replicas: 3 },
      { label: "ETA ML Scorer", tech: "XGBoost / ONNX Model", category: "AI / ML", rpsCapacity: 5000, latencyMs: 18, replicas: 3 },
      { label: "Order Postgres", tech: "PostgreSQL / Supabase", category: "Database / Storage", rpsCapacity: 4000, latencyMs: 15, replicas: 3 },
    ],
    links: [
      [0, 1, "Order Req"],
      [1, 2, "Courier GPS"],
      [1, 3, "Predict ETA"],
      [1, 4, "Order State"],
    ],
  }),
  buildDagArch({
    id: "co_razorpay",
    name: "Razorpay — UPI/Card Orchestration & Reconciliation",
    situation: "High-reliability Indian payment gateway routing across bank switches with webhook retries.",
    tradeOffs: "Bank gateway timeouts require circuit breakers, DLQs, and async T+1 settlement checks.",
    stages: [
      { label: "WAF + TLS Edge", tech: "Cloudflare CDN", category: "Trigger / Edge", rpsCapacity: 40000, latencyMs: 10, replicas: 2 },
      { label: "Checkout Router", tech: "Go Fiber / Rust Axum", category: "Compute / API", rpsCapacity: 15000, latencyMs: 10, replicas: 4 },
      { label: "Idempotency Redis", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 35000, latencyMs: 2, replicas: 3 },
      { label: "Settlement Ledger", tech: "PostgreSQL / Supabase", category: "Database / Storage", rpsCapacity: 4000, latencyMs: 12, replicas: 3 },
      { label: "Webhook DLQ", tech: "Dead-Letter Queue (DLQ)", category: "Cache / Queue", rpsCapacity: 15000, latencyMs: 5, replicas: 2 },
    ],
    links: [
      [0, 1, "UPI/Card"],
      [1, 2, "Dedup Key"],
      [1, 3, "Ledger Write"],
      [1, 4, "Retry Hooks"],
    ],
  }),
  buildDagArch({
    id: "co_zerodha",
    name: "Zerodha Kite — Low-Latency Order & Tick Broadcast",
    situation: "Millions of concurrent retail traders receiving live exchange ticks and placing orders.",
    tradeOffs: "In-memory risk checks + edge WebSocket fan-out keep latency minimal during market open.",
    stages: [
      { label: "Kite WebSocket", tech: "WebSocket / SSE", category: "Trigger / Edge", rpsCapacity: 60000, latencyMs: 3, replicas: 6 },
      { label: "Order Risk Engine", tech: "Go Fiber / Rust Axum", category: "Compute / API", rpsCapacity: 35000, latencyMs: 4, replicas: 4 },
      { label: "Margin Cache", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 70000, latencyMs: 1, replicas: 3 },
      { label: "Trade Audit Log", tech: "ClickHouse", category: "Database / Storage", rpsCapacity: 20000, latencyMs: 10, replicas: 2 },
      { label: "Ledger DB", tech: "PostgreSQL / Supabase", category: "Database / Storage", rpsCapacity: 6000, latencyMs: 10, replicas: 3 },
    ],
    links: [
      [0, 1, "Place Order"],
      [1, 2, "Check Margin"],
      [1, 3, "Tick/Audit"],
      [1, 4, "Settle Trade"],
    ],
  }),
  buildDagArch({
    id: "co_swiggy",
    name: "Swiggy / Zomato — Live Tracking & Surge Engine",
    situation: "Hyperlocal restaurant discovery, live delivery tracking, and rain/peak surge pricing.",
    tradeOffs: "Menu cache invalidation must be fast when restaurants toggle item stock.",
    stages: [
      { label: "Mobile Edge", tech: "Load Balancer", category: "Trigger / Edge", rpsCapacity: 35000, latencyMs: 5, replicas: 3 },
      { label: "Catalog & Order API", tech: "Node / Express / Fastify", category: "Compute / API", rpsCapacity: 15000, latencyMs: 15, replicas: 4 },
      { label: "Menu & Cart Cache", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 50000, latencyMs: 2, replicas: 3 },
      { label: "Location Stream", tech: "Apache Kafka", category: "Cache / Queue", rpsCapacity: 40000, latencyMs: 8, replicas: 3 },
      { label: "Order Store", tech: "AWS DynamoDB", category: "Database / Storage", rpsCapacity: 20000, latencyMs: 6, replicas: 3 },
    ],
    links: [
      [0, 1, "Browse/Order"],
      [1, 2, "Menu Cache"],
      [1, 3, "Rider Ping"],
      [1, 4, "Save Order"],
    ],
  }),
  buildDagArch({
    id: "co_chatgpt",
    name: "OpenAI ChatGPT — SSE Token Streaming & Inference",
    situation: "Low-TTFT conversational AI with auth rate-limiting, SSE streaming, and chat persistence.",
    tradeOffs: "GPU KV-cache saturation requires token-bucket queuing and regional model failover.",
    stages: [
      { label: "SSE Stream Edge", tech: "WebSocket / SSE", category: "Trigger / Edge", rpsCapacity: 25000, latencyMs: 6, replicas: 4 },
      { label: "Rate Limit & Auth", tech: "Auth / JWT / OAuth", category: "Security / Ops", rpsCapacity: 20000, latencyMs: 6, replicas: 3 },
      { label: "Prompt Router", tech: "Python FastAPI", category: "Compute / API", rpsCapacity: 8000, latencyMs: 15, replicas: 4 },
      { label: "GPU Inference Pool", tech: "LLM (OpenAI / Gemini)", category: "AI / ML", rpsCapacity: 1000, latencyMs: 450, replicas: 8 },
      { label: "Conversation History", tech: "PostgreSQL / Supabase", category: "Database / Storage", rpsCapacity: 6000, latencyMs: 14, replicas: 3 },
    ],
    links: [
      [0, 1, "Token Check"],
      [1, 2, "Dispatch"],
      [2, 3, "Stream Tokens"],
      [2, 4, "Save Thread"],
    ],
  }),
  buildDagArch({
    id: "co_perplexity",
    name: "Perplexity — Real-Time Web RAG & Reranking",
    situation: "Live web search + vector retrieval + cross-encoder reranking + cited streaming answer.",
    tradeOffs: "Multi-stage retrieval adds ~300ms before first token but eliminates hallucinations.",
    stages: [
      { label: "SSE Answer Gateway", tech: "WebSocket / SSE", category: "Trigger / Edge", rpsCapacity: 15000, latencyMs: 6, replicas: 2 },
      { label: "Query Planner", tech: "Python FastAPI", category: "Compute / API", rpsCapacity: 5000, latencyMs: 20, replicas: 3 },
      { label: "Vector Index", tech: "Qdrant / pgvector", category: "AI / ML", rpsCapacity: 4000, latencyMs: 22, replicas: 3 },
      { label: "Reranker", tech: "Embedding + Reranker", category: "AI / ML", rpsCapacity: 2000, latencyMs: 60, replicas: 4 },
      { label: "Citation Synthesizer", tech: "LLM (OpenAI / Gemini)", category: "AI / ML", rpsCapacity: 600, latencyMs: 650, replicas: 6 },
    ],
    links: [
      [0, 1, "Search Query"],
      [1, 2, "Retrieve Chunks"],
      [2, 3, "Cross-Encode"],
      [3, 4, "Cited Stream"],
    ],
  }),
  buildDagArch({
    id: "co_notion",
    name: "Notion — Block-Based CRDT Sync & Workspace Search",
    situation: "Collaborative document editing with offline support and granular block permissions.",
    tradeOffs: "Block-tree transaction logs require background compaction to keep reads fast.",
    stages: [
      { label: "Edge CDN", tech: "Cloudflare CDN", category: "Trigger / Edge", rpsCapacity: 40000, latencyMs: 10, replicas: 2 },
      { label: "Sync WebSocket", tech: "WebSocket / SSE", category: "Trigger / Edge", rpsCapacity: 20000, latencyMs: 5, replicas: 3 },
      { label: "Block API", tech: "Node / Express / Fastify", category: "Compute / API", rpsCapacity: 8000, latencyMs: 18, replicas: 4 },
      { label: "Presence & Lock Cache", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 35000, latencyMs: 2, replicas: 2 },
      { label: "Sharded Block DB", tech: "PostgreSQL / Supabase", category: "Database / Storage", rpsCapacity: 5000, latencyMs: 16, replicas: 4 },
    ],
    links: [
      [0, 1, "Upgrade WS"],
      [1, 2, "Block Delta"],
      [2, 3, "Collab Cursors"],
      [2, 4, "Persist Blocks"],
    ],
  }),
  buildDagArch({
    id: "co_figma",
    name: "Figma — Multiplayer CRDT Canvas & Sync Engine",
    situation: "60fps collaborative vector editing with deterministic conflict resolution in Rust/Wasm.",
    tradeOffs: "Keeping active document state in RAM gives instant multiplayer but needs checkpointing.",
    stages: [
      { label: "Multiplayer Socket", tech: "WebSocket / SSE", category: "Trigger / Edge", rpsCapacity: 40000, latencyMs: 4, replicas: 4 },
      { label: "CRDT Sync Server", tech: "Go Fiber / Rust Axum", category: "Compute / API", rpsCapacity: 25000, latencyMs: 5, replicas: 5 },
      { label: "Canvas Snapshot", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 40000, latencyMs: 2, replicas: 3 },
      { label: "Checkpoint Bucket", tech: "GCS / S3 / OCI Bucket", category: "Database / Storage", rpsCapacity: 15000, latencyMs: 25, replicas: 2 },
      { label: "Org & File DB", tech: "PostgreSQL / Supabase", category: "Database / Storage", rpsCapacity: 3000, latencyMs: 14, replicas: 2 },
    ],
    links: [
      [0, 1, "CRDT Ops"],
      [1, 2, "RAM Snapshot"],
      [1, 3, "S3 Checkpoint"],
      [1, 4, "Permissions"],
    ],
  }),
  buildDagArch({
    id: "co_cloudflare",
    name: "Cloudflare — Anycast Edge Workers, KV & DDoS Shield",
    situation: "Sub-10ms globally distributed serverless compute + WAF + edge key-value store.",
    tradeOffs: "V8 isolates start in <5ms but restrict long-running CPU tasks & heavy native binaries.",
    stages: [
      { label: "Anycast DDoS WAF", tech: "Cloudflare CDN", category: "Trigger / Edge", rpsCapacity: 150000, latencyMs: 4, replicas: 6 },
      { label: "Edge Isolate Compute", tech: "AWS Lambda", category: "Compute / API", rpsCapacity: 50000, latencyMs: 8, replicas: 6 },
      { label: "Edge KV Store", tech: "Redis / Upstash", category: "Cache / Queue", rpsCapacity: 80000, latencyMs: 2, replicas: 4 },
      { label: "Logpush Stream", tech: "Apache Kafka", category: "Cache / Queue", rpsCapacity: 60000, latencyMs: 8, replicas: 3 },
      { label: "Analytics ClickHouse", tech: "ClickHouse", category: "Database / Storage", rpsCapacity: 20000, latencyMs: 18, replicas: 3 },
    ],
    links: [
      [0, 1, "Execute Worker"],
      [1, 2, "Read/Write KV"],
      [1, 3, "Logpush"],
      [3, 4, "Aggregate"],
    ],
  }),
  buildDagArch({
    id: "co_datadog",
    name: "Datadog — High-Cardinality Metrics & Trace Ingestion",
    situation: "Ingesting millions of logs, spans, and metrics/sec with real-time anomaly alerting.",
    tradeOffs: "High ingestion throughput requires columnar compression and aggressive retention tiers.",
    stages: [
      { label: "Collector LB", tech: "Load Balancer", category: "Trigger / Edge", rpsCapacity: 80000, latencyMs: 4, replicas: 4 },
      { label: "OTel Ingestor", tech: "Go Fiber / Rust Axum", category: "Compute / API", rpsCapacity: 40000, latencyMs: 6, replicas: 5 },
      { label: "Kafka Ingest Bus", tech: "Apache Kafka", category: "Cache / Queue", rpsCapacity: 80000, latencyMs: 8, replicas: 4 },
      { label: "Columnar TSDB", tech: "ClickHouse", category: "Database / Storage", rpsCapacity: 30000, latencyMs: 15, replicas: 4 },
      { label: "Alert Notification", tech: "Email / Slack / Webhook", category: "Security / Ops", rpsCapacity: 10000, latencyMs: 25, replicas: 2 },
    ],
    links: [
      [0, 1, "Spans/Logs"],
      [1, 2, "Buffer"],
      [2, 3, "Columnar Write"],
      [2, 4, "Anomaly Alert"],
    ],
  }),
];
