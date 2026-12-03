export interface DockerTemplate {
  id: string;
  name: string;
  useCase: string;
  files: { relative_path: string; content: string }[];
}

export const DOCKER_TEMPLATES: DockerTemplate[] = [
  {
    id: "docker_node_ts",
    name: "Node.js / Next.js Multi-Stage Production Dockerfile",
    useCase: "Minimal Alpine image with non-root user, small footprint (~120MB), and healthcheck.",
    files: [
      {
        relative_path: "Dockerfile",
        content: `FROM node:22-alpine AS builder\nWORKDIR /app\nCOPY package*.json ./\nRUN npm ci\nCOPY . .\nRUN npm run build\n\nFROM node:22-alpine AS runner\nWORKDIR /app\nENV NODE_ENV=production\nCOPY --from=builder /app/dist ./dist\nCOPY --from=builder /app/package*.json ./\nRUN npm ci --omit=dev\nEXPOSE 3000\nCMD ["node", "dist/index.js"]\n`,
      },
      {
        relative_path: ".dockerignore",
        content: "node_modules\ndist\n.git\n.env\n*.log\n",
      },
    ],
  },
  {
    id: "docker_fastapi_ml",
    name: "Python FastAPI + ML Service + Postgres + Redis Compose",
    useCase: "Ready-to-run local & staging stack for Python APIs, ML inference, and background queues.",
    files: [
      {
        relative_path: "Dockerfile",
        content: `FROM python:3.12-slim\nWORKDIR /app\nCOPY requirements.txt .\nRUN pip install --no-cache-dir -r requirements.txt\nCOPY . .\nEXPOSE 8000\nCMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]\n`,
      },
      {
        relative_path: "docker-compose.yml",
        content: `services:\n  api:\n    build: .\n    ports:\n      - "8000:8000"\n    depends_on:\n      - postgres\n      - redis\n  postgres:\n    image: postgres:16-alpine\n    environment:\n      POSTGRES_PASSWORD: postgres\n      POSTGRES_DB: app\n    ports:\n      - "5432:5432"\n  redis:\n    image: redis:7-alpine\n    ports:\n      - "6379:6379"\n`,
      },
    ],
  },
];

export interface K8sTemplate {
  id: string;
  name: string;
  description: string;
  files: { relative_path: string; content: string }[];
}

export const K8S_TEMPLATES: K8sTemplate[] = [
  {
    id: "k8s_web_service",
    name: "Production Web/API Deployment + Service + HPA + Ingress",
    description: "Includes rolling updates, readiness/liveness probes, CPU/memory limits, and autoscaling (2–10 pods).",
    files: [
      {
        relative_path: "04_Development/k8s/deployment.yaml",
        content: `apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: app-api\nspec:\n  replicas: 2\n  selector:\n    matchLabels:\n      app: app-api\n  template:\n    metadata:\n      labels:\n        app: app-api\n    spec:\n      containers:\n        - name: api\n          image: your-registry/app-api:1.0.0\n          ports:\n            - containerPort: 8000\n          readinessProbe:\n            httpGet:\n              path: /health\n              port: 8000\n            initialDelaySeconds: 5\n          resources:\n            requests:\n              cpu: "100m"\n              memory: "128Mi"\n            limits:\n              cpu: "500m"\n              memory: "512Mi"\n`,
      },
      {
        relative_path: "04_Development/k8s/service-hpa.yaml",
        content: `apiVersion: v1\nkind: Service\nmetadata:\n  name: app-api-svc\nspec:\n  selector:\n    app: app-api\n  ports:\n    - port: 80\n      targetPort: 8000\n---\napiVersion: autoscaling/v2\nkind: HorizontalPodAutoscaler\nmetadata:\n  name: app-api-hpa\nspec:\n  scaleTargetRef:\n    apiVersion: apps/v1\n    kind: Deployment\n    name: app-api\n  minReplicas: 2\n  maxReplicas: 10\n  metrics:\n    - type: Resource\n      resource:\n        name: cpu\n        target:\n          type: Utilization\n          averageUtilization: 70\n`,
      },
    ],
  },
];

export interface MessageQueueSpec {
  id: string;
  name: string;
  protocol: string;
  deliveryGuarantee: string;
  throughputTier: string;
  bestFor: string;
  tradeOffs: string;
  dockerService: string;
  starterCodePath: string;
  starterCode: string;
}

export const MESSAGE_QUEUES_CATALOG: MessageQueueSpec[] = [
  {
    id: "mq_bullmq",
    name: "BullMQ (Redis-Backed Job Queue)",
    protocol: "Redis Streams / Lua",
    deliveryGuarantee: "At-Least-Once + Retries + Delayed Jobs",
    throughputTier: "10K – 50K jobs/sec",
    bestFor: "Node.js/TypeScript SaaS background jobs (emails, PDFs, AI batch jobs, webhooks).",
    tradeOffs: "Requires Redis; not for multi-TB long-term event replay (use Kafka for that).",
    dockerService: `services:\n  redis:\n    image: redis:7-alpine\n    ports:\n      - "6379:6379"\n`,
    starterCodePath: "04_Development/Queues/bullmq_worker.ts",
    starterCode: `import { Queue, Worker } from 'bullmq';\n\nconst connection = { host: 'localhost', port: 6379 };\nexport const jobQueue = new Queue('rexx-jobs', { connection });\n\nexport const worker = new Worker('rexx-jobs', async (job) => {\n  console.log('Processing job:', job.name, job.data);\n}, { connection });\n`,
  },
  {
    id: "mq_rabbitmq",
    name: "RabbitMQ (AMQP Broker)",
    protocol: "AMQP 0-9-1 / MQTT",
    deliveryGuarantee: "At-Least-Once with Acks & Dead-Letter Exchanges",
    throughputTier: "10K – 40K msg/sec",
    bestFor: "Complex routing (topic/fanout/headers), microservice commands, and strict per-message ACKs.",
    tradeOffs: "Stateful broker; less suited for event-sourcing replay than Kafka.",
    dockerService: `services:\n  rabbitmq:\n    image: rabbitmq:3-management-alpine\n    ports:\n      - "5672:5672"\n      - "15672:15672"\n`,
    starterCodePath: "04_Development/Queues/rabbitmq_worker.py",
    starterCode: `import pika\n\nconn = pika.BlockingConnection(pika.ConnectionParameters('localhost'))\nch = conn.channel()\nch.queue_declare(queue='tasks', durable=True)\n\ndef on_msg(ch, method, properties, body):\n    print('Received:', body.decode())\n    ch.basic_ack(delivery_tag=method.delivery_tag)\n\nch.basic_consume(queue='tasks', on_message_callback=on_msg)\nch.start_consuming()\n`,
  },
  {
    id: "mq_kafka",
    name: "Apache Kafka / Redpanda",
    protocol: "Kafka Binary Protocol (Partitioned Log)",
    deliveryGuarantee: "At-Least-Once / Exactly-Once (Idempotent + Transactions)",
    throughputTier: "100K – 1M+ events/sec",
    bestFor: "High-throughput event streaming, analytics ingestion, CDC, and multi-consumer replay.",
    tradeOffs: "Higher operational complexity; overkill for <1,000 jobs/min.",
    dockerService: `services:\n  kafka:\n    image: apache/kafka:3.7.0\n    ports:\n      - "9092:9092"\n`,
    starterCodePath: "04_Development/Queues/kafka_producer.ts",
    starterCode: `import { Kafka } from 'kafkajs';\n\nconst kafka = new Kafka({ clientId: 'cauldron-app', brokers: ['localhost:9092'] });\nexport const producer = kafka.producer();\n\nexport async function publishEvent(topic: string, payload: unknown) {\n  await producer.connect();\n  await producer.send({ topic, messages: [{ value: JSON.stringify(payload) }] });\n}\n`,
  },
  {
    id: "mq_pubsub_sqs",
    name: "GCP Pub/Sub & AWS SQS (Managed Serverless Queues)",
    protocol: "HTTPS / gRPC",
    deliveryGuarantee: "At-Least-Once + Built-in DLQ",
    throughputTier: "Auto-scaling (Unlimited)",
    bestFor: "Zero-ops cloud workloads on Cloud Run / Lambda without managing broker servers.",
    tradeOffs: "Vendor-specific SDKs; higher per-million-message cost at massive scale.",
    dockerService: "# Managed cloud service — no local Docker broker required (use gcloud emulators pubsub for local testing).\n",
    starterCodePath: "04_Development/Queues/gcp_pubsub.ts",
    starterCode: `import { PubSub } from '@google-cloud/pubsub';\n\nconst pubsub = new PubSub();\nexport async function publishMessage(topicName: string, data: unknown) {\n  const dataBuffer = Buffer.from(JSON.stringify(data));\n  return pubsub.topic(topicName).publishMessage({ data: dataBuffer });\n}\n`,
  },
];
