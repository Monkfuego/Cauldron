export interface CloudProviderSpec {
  id: "gcp" | "oracle" | "git";
  name: string;
  cliBinary: "gcloud" | "oci" | "git";
  authCommand: string;
  services: { name: string; useCase: string; freeTierOrNotes: string }[];
  readinessChecklist: string[];
}

export const CLOUD_PROVIDER_SPECS: CloudProviderSpec[] = [
  {
    id: "gcp",
    name: "Google Cloud Platform (GCP)",
    cliBinary: "gcloud",
    authCommand: "gcloud auth login && gcloud auth application-default login",
    services: [
      { name: "Cloud Run", useCase: "Serverless containers, APIs, Next.js/FastAPI backends", freeTierOrNotes: "Scale-to-zero, pay per request" },
      { name: "BigQuery", useCase: "Analytical data warehouse, SQL BI, BigQuery ML", freeTierOrNotes: "1 TB queries/mo + 10 GB storage free" },
      { name: "Cloud Storage (GCS)", useCase: "Raw/Bronze/Silver/Gold data lakes, static assets", freeTierOrNotes: "5 GB-months Standard free" },
      { name: "Vertex AI", useCase: "Managed Gemini endpoints, custom ML training, vector search", freeTierOrNotes: "Enterprise IAM & VPC controls" },
      { name: "Cloud SQL / Firestore", useCase: "Managed PostgreSQL/MySQL or serverless NoSQL", freeTierOrNotes: "Automated backups & HA" },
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
      { name: "OCI Data Science", useCase: "Managed JupyterLab, model catalog, batch jobs", freeTierOrNotes: "Supports Conda, ONNX, and ADS SDK" },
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
