export interface CloudProviderSpec {
  id: "aws" | "gcp" | "oracle" | "git";
  name: string;
  cliBinary: "aws" | "gcloud" | "oci" | "git";
  authCommand: string;
  services: { name: string; useCase: string; freeTierOrNotes: string }[];
  readinessChecklist: string[];
}

export const CLOUD_PROVIDER_SPECS: CloudProviderSpec[] = [
  {
    id: "aws",
    name: "Amazon Web Services (AWS)",
    cliBinary: "aws",
    authCommand: "aws configure && aws sts get-caller-identity",
    services: [
      { name: "AWS Lambda & API Gateway", useCase: "Serverless APIs, webhooks, event-driven workers", freeTierOrNotes: "1M free requests/month forever" },
      { name: "EC2 / Lightsail / ECS Fargate", useCase: "VMs, Docker containers, microservices", freeTierOrNotes: "750 hrs/mo t2.micro/t3.micro (12 mo)" },
      { name: "Amazon S3 & CloudFront", useCase: "Object storage, static sites, global CDN", freeTierOrNotes: "5 GB S3 (12 mo) + 1 TB CloudFront free" },
      { name: "RDS / Aurora / DynamoDB", useCase: "Managed Postgres/MySQL & serverless NoSQL", freeTierOrNotes: "25 GB DynamoDB Always Free" },
      { name: "SQS / SNS / EventBridge", useCase: "Managed message queues, pub/sub, cron triggers", freeTierOrNotes: "1M SQS requests/month Always Free" },
      { name: "Amazon Bedrock & EKS", useCase: "Managed foundation models & managed Kubernetes", freeTierOrNotes: "Enterprise IAM, KMS & VPC isolation" },
    ],
    readinessChecklist: [
      "AWS Budgets & CloudWatch billing alarms enabled",
      "IAM least-privilege roles used (never root access keys)",
      "Secrets stored in AWS Secrets Manager / SSM Parameter Store",
      "Region selected near users (e.g., ap-south-1 Mumbai)",
    ],
  },
  {
    id: "gcp",
    name: "Google Cloud Platform (GCP)",
    cliBinary: "gcloud",
    authCommand: "gcloud auth login && gcloud auth application-default login",
    services: [
      { name: "Cloud Run & Cloud Functions", useCase: "Serverless containers, APIs, Next.js/FastAPI backends", freeTierOrNotes: "2M requests/mo Always Free" },
      { name: "BigQuery & Dataflow", useCase: "Analytical data warehouse, SQL BI, BigQuery ML, Beam ETL", freeTierOrNotes: "1 TB queries/mo + 10 GB storage free" },
      { name: "Cloud Storage (GCS) & Cloud CDN", useCase: "Raw/Bronze/Silver/Gold data lakes, static assets", freeTierOrNotes: "5 GB-months Standard free" },
      { name: "Vertex AI", useCase: "Managed Gemini endpoints, custom ML training, vector search", freeTierOrNotes: "Enterprise IAM & VPC controls" },
      { name: "Cloud SQL / Firestore", useCase: "Managed PostgreSQL/MySQL or serverless NoSQL", freeTierOrNotes: "1 GiB Firestore Always Free" },
      { name: "GKE & Cloud Pub/Sub", useCase: "Managed Kubernetes & global event streaming", freeTierOrNotes: "10 GB/mo Pub/Sub Always Free" },
    ],
    readinessChecklist: [
      "Billing alerts & budget caps configured",
      "Dedicated least-privilege Service Account created",
      "Secret Manager used for API keys (never .env in git)",
      "Region pinned (e.g., asia-south1 Mumbai for India clients)",
    ],
  },
  {
    id: "oracle",
    name: "Oracle Cloud Infrastructure (OCI)",
    cliBinary: "oci",
    authCommand: "oci setup config",
    services: [
      { name: "Autonomous Database (ATP / ADW)", useCase: "Managed OLTP/Analytics with built-in OML & APEX", freeTierOrNotes: "Always Free 2 Autonomous DBs (20 GB each)" },
      { name: "OCI Compute (Ampere A1 ARM)", useCase: "Cost-effective app servers, Docker, self-hosted workers", freeTierOrNotes: "Always Free up to 4 OCPUs & 24 GB RAM" },
      { name: "OCI Object Storage", useCase: "S3-compatible data lake, backups, ML artifacts", freeTierOrNotes: "20 GB Always Free + S3 compatibility API" },
      { name: "OKE (Oracle Kubernetes) & Functions", useCase: "Managed K8s control plane & serverless containers", freeTierOrNotes: "Free OKE control plane" },
      { name: "OCI Data Science & Streaming", useCase: "Managed JupyterLab, model catalog, Kafka-compatible streams", freeTierOrNotes: "Supports Conda, ONNX, and ADS SDK" },
    ],
    readinessChecklist: [
      "OCI Compartment isolated per client/environment",
      "API signing key configured in ~/.oci/config",
      "VCN Security Lists / NSGs restricted to required ports",
      "Object Storage pre-authenticated requests scoped & time-limited",
    ],
  },
  {
    id: "git",
    name: "Git & Source Control",
    cliBinary: "git",
    authCommand: "git config --global user.name && git config --global user.email",
    services: [
      { name: "GitHub / GitLab", useCase: "Client repositories, CI/CD Actions, PR reviews", freeTierOrNotes: "Private repos & branch protection" },
    ],
    readinessChecklist: [
      ".gitignore excludes .env, node_modules, target/, *.db, API keys",
      "Main branch protected with PR checks",
    ],
  },
];

export interface CloudComparisonRow {
  capability: string;
  aws: string;
  gcp: string;
  oracle: string;
  recommendation: string;
}

export const CLOUD_PROVIDER_COMPARISON: CloudComparisonRow[] = [
  {
    capability: "Serverless Containers",
    aws: "ECS Fargate / App Runner",
    gcp: "Cloud Run (Best DX, scale-to-zero)",
    oracle: "OCI Container Instances / Functions",
    recommendation: "GCP Cloud Run for fastest container deploy",
  },
  {
    capability: "Serverless Functions",
    aws: "AWS Lambda (1M req/mo free, huge ecosystem)",
    gcp: "Cloud Run Functions",
    oracle: "OCI Functions (Fn Project)",
    recommendation: "AWS Lambda for event-driven glue & webhooks",
  },
  {
    capability: "Always-Free Compute / DB",
    aws: "12-mo free tier (t2/t3.micro); DynamoDB Always Free",
    gcp: "e2-micro VM + Cloud Run + Firestore Always Free",
    oracle: "4 ARM OCPUs + 24 GB RAM + 2 Autonomous DBs Always Free",
    recommendation: "Oracle OCI for unbeatable Always-Free VPS & SQL DB",
  },
  {
    capability: "Managed SQL & Analytics",
    aws: "RDS / Aurora / Redshift",
    gcp: "Cloud SQL / BigQuery (Best serverless OLAP)",
    oracle: "Autonomous DB (ATP / ADW) + HeatWave",
    recommendation: "GCP BigQuery for analytics; RDS/Oracle ADB for OLTP",
  },
  {
    capability: "Object Storage & CDN",
    aws: "S3 + CloudFront (Industry standard)",
    gcp: "Cloud Storage (GCS) + Cloud CDN",
    oracle: "OCI Object Storage (S3-compatible)",
    recommendation: "AWS S3 for ecosystem; OCI for generous free egress (10TB/mo)",
  },
  {
    capability: "AI / ML Platform",
    aws: "Amazon Bedrock / SageMaker",
    gcp: "Vertex AI + Gemini (Best for Gemini/TPUs)",
    oracle: "OCI Data Science / Generative AI",
    recommendation: "GCP Vertex AI for Gemini/ML; AWS Bedrock for multi-model",
  },
  {
    capability: "Managed Kubernetes",
    aws: "EKS ($73/mo control plane)",
    gcp: "GKE Autopilot (Best K8s DX)",
    oracle: "OKE (Free control plane)",
    recommendation: "GKE for managed K8s DX; OKE for lowest cluster cost",
  },
  {
    capability: "Message Queues",
    aws: "SQS / SNS / MSK (Kafka)",
    gcp: "Cloud Pub/Sub (Global, zero-ops)",
    oracle: "OCI Streaming (Kafka-compatible) / Queue",
    recommendation: "AWS SQS or GCP Pub/Sub for zero-ops async jobs",
  },
];
