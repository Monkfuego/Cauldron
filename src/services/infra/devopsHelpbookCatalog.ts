export interface GuidedStep {
  step: number;
  title: string;
  command: string;
  whatItDoes: string;
  whenToRun: string;
  actionId?: string;
  dangerous?: boolean;
}

export interface HelpbookEntry {
  id: string;
  tool: "terraform" | "docker" | "kubernetes";
  problem: string;
  symptom: string;
  why: string;
  fixCommand: string;
  steps: string[];
}

export interface TerraformBlueprint {
  id: string;
  name: string;
  providerLogo: "aws" | "gcp" | "oci" | "terraform";
  description: string;
  files: { relative_path: string; content: string }[];
}

export const TERRAFORM_GUIDED_STEPS: GuidedStep[] = [
  {
    step: 1,
    title: "Initialize Providers",
    command: "terraform init",
    whatItDoes: "Downloads the cloud provider plugins (AWS, GCP, OCI) and sets up the local/remote state backend.",
    whenToRun: "Run once when creating a folder or adding a new provider/module.",
    actionId: "init",
  },
  {
    step: 2,
    title: "Format Code",
    command: "terraform fmt -recursive",
    whatItDoes: "Cleans up indentation and spacing across all .tf files automatically.",
    whenToRun: "Run after editing any .tf file.",
    actionId: "fmt",
  },
  {
    step: 3,
    title: "Validate Syntax",
    command: "terraform validate",
    whatItDoes: "Checks variable types, resource references, and syntax errors offline without touching cloud APIs.",
    whenToRun: "Run before planning to catch typos early.",
    actionId: "validate",
  },
  {
    step: 4,
    title: "Preview Changes (Dry Run)",
    command: "terraform plan",
    whatItDoes: "Compares your .tf files against real cloud state and prints + create / ~ update / - destroy before doing anything.",
    whenToRun: "Always run and read the plan output before applying.",
    actionId: "plan",
  },
  {
    step: 5,
    title: "Apply Infrastructure",
    command: "terraform apply -auto-approve",
    whatItDoes: "Creates or updates real cloud resources and saves their IDs into terraform.tfstate.",
    whenToRun: "Run only after reviewing the plan output.",
    actionId: "apply",
    dangerous: true,
  },
  {
    step: 6,
    title: "Inspect Outputs & State",
    command: "terraform output",
    whatItDoes: "Prints endpoints, IPs, and connection strings exported by your outputs.tf.",
    whenToRun: "Run after apply to get URLs/IDs, or use state list to see tracked resources.",
    actionId: "output",
  },
];

export const DOCKER_GUIDED_STEPS: GuidedStep[] = [
  {
    step: 1,
    title: "Write Dockerfile & Compose",
    command: "docker compose config",
    whatItDoes: "Generates a multi-stage Dockerfile and docker-compose.yml in your target folder.",
    whenToRun: "Start here for any new backend, frontend, or database stack.",
  },
  {
    step: 2,
    title: "Build & Start Stack",
    command: "docker compose up -d",
    whatItDoes: "Builds your images and starts containers in the background with networking wired.",
    whenToRun: "Run whenever you want to boot the app + Postgres + Redis locally.",
    actionId: "docker_compose_up",
  },
  {
    step: 3,
    title: "Check Running Containers",
    command: "docker ps",
    whatItDoes: "Lists active containers, exposed ports, and health/uptime status.",
    whenToRun: "Run to verify containers didn't crash on startup.",
    actionId: "docker_ps",
  },
  {
    step: 4,
    title: "Inspect Logs / Shell",
    command: "docker compose logs -f --tail=100",
    whatItDoes: "Streams live stdout/stderr from your app and database containers.",
    whenToRun: "Run whenever an API returns 500 or a container keeps restarting.",
  },
  {
    step: 5,
    title: "Stop Stack Cleanly",
    command: "docker compose down",
    whatItDoes: "Stops and removes containers and networks while keeping database volumes safe.",
    whenToRun: "Run when switching projects or freeing RAM.",
    actionId: "docker_compose_down",
  },
];

export const KUBERNETES_GUIDED_STEPS: GuidedStep[] = [
  {
    step: 1,
    title: "Verify Cluster Context",
    command: "kubectl config current-context",
    whatItDoes: "Confirms which cluster (local minikube/kind, GKE, EKS, OKE) kubectl is talking to.",
    whenToRun: "ALWAYS check first so you never deploy to the wrong cluster.",
    actionId: "kubectl_context",
  },
  {
    step: 2,
    title: "Check Cluster Nodes",
    command: "kubectl get nodes",
    whatItDoes: "Verifies worker nodes are Ready and have CPU/RAM capacity.",
    whenToRun: "Run before deploying workloads.",
    actionId: "kubectl_nodes",
  },
  {
    step: 3,
    title: "Apply Manifests",
    command: "kubectl apply -f k8s/",
    whatItDoes: "Creates or updates Deployments, Services, and HPA autoscalers declaratively.",
    whenToRun: "Run after writing K8s YAML manifests to your project folder.",
  },
  {
    step: 4,
    title: "Inspect Pods & Services",
    command: "kubectl get pods -A",
    whatItDoes: "Shows every pod's status (Running, Pending, CrashLoopBackOff) and restart count.",
    whenToRun: "Run right after apply to confirm pods are healthy.",
    actionId: "kubectl_pods",
  },
  {
    step: 5,
    title: "Debug Events & Logs",
    command: "kubectl get events -A --sort-by=.lastTimestamp",
    whatItDoes: "Lists scheduling failures, image pull errors, and OOMKills across the cluster.",
    whenToRun: "Run immediately if any pod is not Running.",
    actionId: "kubectl_events",
  },
];

export const DEVOPS_HELPBOOK: HelpbookEntry[] = [
  // Terraform
  {
    id: "tf_lock",
    tool: "terraform",
    problem: "Error acquiring the state lock",
    symptom: "A previous terraform apply crashed or was cancelled, leaving a lock ID stuck in S3/DynamoDB or GCS.",
    why: "Terraform locks state during writes to prevent two engineers from corrupting state simultaneously.",
    fixCommand: "terraform force-unlock <LOCK_ID>",
    steps: [
      "Confirm no CI/CD job or teammate is currently running apply.",
      "Copy the Lock ID printed in the error message.",
      "Run `terraform force-unlock <LOCK_ID>` in the project folder.",
    ],
  },
  {
    id: "tf_import",
    tool: "terraform",
    problem: "Resource already exists in AWS/GCP/OCI",
    symptom: "Error: A resource with the ID '...' already exists — Terraform tries to recreate something created manually in the console.",
    why: "The cloud resource exists, but it is not recorded in terraform.tfstate yet.",
    fixCommand: "terraform import aws_s3_bucket.assets my-existing-bucket",
    steps: [
      "Write the matching `resource \"...\" \"name\" { ... }` block in your .tf file.",
      "Run `terraform import <resource_type>.<name> <cloud_resource_id>`.",
      "Run `terraform plan` to verify zero unexpected diff.",
    ],
  },
  {
    id: "tf_provider_mismatch",
    tool: "terraform",
    problem: "Provider requirements changed / lockfile error",
    symptom: "Inconsistent dependency lock file or missing provider plugin after pulling git changes.",
    why: ".terraform.lock.hcl or .terraform/ is out of sync with required_providers.",
    fixCommand: "terraform init -upgrade",
    steps: [
      "Run `terraform init -upgrade` in the Terraform folder.",
      "Run `terraform validate` to confirm compatibility.",
    ],
  },
  {
    id: "tf_destroy_one",
    tool: "terraform",
    problem: "Need to recreate or destroy only ONE resource",
    symptom: "One VM or container is broken, but you must not destroy the database or entire stack.",
    why: "Running `terraform destroy` tears down everything in state.",
    fixCommand: "terraform apply -replace=\"aws_instance.web\"",
    steps: [
      "Run `terraform state list` to find the exact resource address.",
      "Run `terraform apply -replace=\"<address>\"` to recreate only that resource safely.",
    ],
  },
  {
    id: "tf_secret_state",
    tool: "terraform",
    problem: "Accidentally about to commit terraform.tfstate to Git",
    symptom: "git status shows terraform.tfstate or .terraform/ which can contain DB passwords and keys.",
    why: "State files store plaintext resource attributes.",
    fixCommand: "echo -e \".terraform/\\n*.tfstate*\\n*.tfvars\" >> .gitignore",
    steps: [
      "Add `.terraform/`, `*.tfstate*`, and `*.tfvars` to `.gitignore` immediately.",
      "Use remote state (S3, GCS, or Terraform Cloud) for team projects.",
    ],
  },
  {
    id: "tf_workspace",
    tool: "terraform",
    problem: "Need separate dev / staging / prod environments",
    symptom: "You want to deploy the same .tf code to staging and prod without overwriting state.",
    why: "Workspaces isolate state files per environment.",
    fixCommand: "terraform workspace new staging && terraform workspace select staging",
    steps: [
      "Create workspaces with `terraform workspace new staging` and `new prod`.",
      "Use `${terraform.workspace}` in resource names so names never collide.",
    ],
  },
  // Docker
  {
    id: "dk_port_used",
    tool: "docker",
    problem: "Bind for 0.0.0.0:5432 or :3000 failed: port is already allocated",
    symptom: "Container fails to start because another process or old container already owns that host port.",
    why: "Two services cannot listen on the same host port simultaneously.",
    fixCommand: "docker ps --filter publish=5432",
    steps: [
      "Run `docker ps` to see if an older container is holding the port.",
      "Stop it with `docker stop <container_id>` or change the left side of `\"5433:5432\"` in docker-compose.yml.",
    ],
  },
  {
    id: "dk_exit_immediate",
    tool: "docker",
    problem: "Container starts and exits immediately (Exited 1)",
    symptom: "`docker ps` doesn't show your container, but `docker ps -a` shows Exited (1).",
    why: "The app crashed on startup (missing .env var, syntax error, or DB not ready yet).",
    fixCommand: "docker logs --tail=100 <container_name>",
    steps: [
      "Run `docker ps -a` to get the container name.",
      "Run `docker logs --tail=100 <container_name>` to read the crash stack trace.",
      "Add `depends_on` + `healthcheck` in docker-compose.yml if it crashed waiting for Postgres.",
    ],
  },
  {
    id: "dk_stale_cache",
    tool: "docker",
    problem: "Code or package changes aren't appearing inside container",
    symptom: "Container still runs old dependencies or old build output.",
    why: "Docker reused a cached layer from a previous build.",
    fixCommand: "docker compose build --no-cache && docker compose up -d",
    steps: [
      "Rebuild without cache using `docker compose build --no-cache`.",
      "Recreate containers with `docker compose up -d --force-recreate`.",
    ],
  },
  {
    id: "dk_disk_full",
    tool: "docker",
    problem: "Disk space full from unused Docker images & build cache",
    symptom: "`no space left on device` during `docker build`.",
    why: "Old dangling images and build caches accumulate gigabytes over time.",
    fixCommand: "docker system df && docker system prune -af",
    steps: [
      "Inspect usage with `docker system df`.",
      "Clean unused images/cache with `docker system prune -af` (does not delete named volumes).",
    ],
  },
  {
    id: "dk_shell",
    tool: "docker",
    problem: "Need to open a terminal / psql inside a running container",
    symptom: "You want to inspect files, env vars, or run migrations inside the container.",
    why: "Containers have isolated filesystems and networks.",
    fixCommand: "docker exec -it <container_name> sh",
    steps: [
      "Run `docker ps` to find the container name.",
      "Run `docker exec -it <container_name> sh` (or `bash` / `psql -U postgres`).",
    ],
  },
  // Kubernetes
  {
    id: "k8s_crashloop",
    tool: "kubernetes",
    problem: "Pod stuck in CrashLoopBackOff",
    symptom: "`kubectl get pods` shows `CrashLoopBackOff` with increasing restart count.",
    why: "Your app starts, crashes, and Kubernetes keeps restarting it with exponential backoff.",
    fixCommand: "kubectl logs <pod_name> --previous",
    steps: [
      "Check previous crash logs: `kubectl logs <pod_name> --previous -n <namespace>`.",
      "Check events & exit code: `kubectl describe pod <pod_name> -n <namespace>`.",
      "Verify ConfigMap/Secret env vars exist and readinessProbe path returns HTTP 200.",
    ],
  },
  {
    id: "k8s_imagepull",
    tool: "kubernetes",
    problem: "Pod stuck in ImagePullBackOff / ErrImagePull",
    symptom: "Pod never starts; events say `manifest unknown` or `unauthorized`.",
    why: "Image tag doesn't exist in registry or cluster lacks `imagePullSecrets`.",
    fixCommand: "kubectl describe pod <pod_name> | grep -A 8 Events",
    steps: [
      "Verify the exact `image:tag` in your Deployment YAML exists.",
      "For private registries, create a docker-registry secret and link `imagePullSecrets`.",
    ],
  },
  {
    id: "k8s_pending",
    tool: "kubernetes",
    problem: "Pod stuck in Pending",
    symptom: "Pod stays `Pending` and never gets scheduled to a node.",
    why: "Not enough CPU/RAM on cluster nodes, or PVC storage class not bound.",
    fixCommand: "kubectl describe pod <pod_name>",
    steps: [
      "Run `kubectl describe pod <pod_name>` and read `FailedScheduling` message.",
      "Lower `resources.requests` or scale up node pool.",
    ],
  },
  {
    id: "k8s_portforward",
    tool: "kubernetes",
    problem: "Need to test a ClusterIP service from your laptop",
    symptom: "Service is running in cluster without a public LoadBalancer yet.",
    why: "ClusterIP services are internal to the cluster VPC.",
    fixCommand: "kubectl port-forward svc/app-api-svc 8080:80",
    steps: [
      "Run `kubectl port-forward svc/<service_name> 8080:<service_port>`.",
      "Test locally at `http://localhost:8080`.",
    ],
  },
  {
    id: "k8s_rollback",
    tool: "kubernetes",
    problem: "Bad deployment broke production — need instant rollback",
    symptom: "New release has errors or failing healthchecks.",
    why: "Kubernetes keeps previous ReplicaSet revisions automatically.",
    fixCommand: "kubectl rollout undo deployment/<deployment_name>",
    steps: [
      "Check revisions: `kubectl rollout history deployment/<name>`.",
      "Roll back immediately: `kubectl rollout undo deployment/<name>`.",
    ],
  },
];

export const TERRAFORM_BLUEPRINTS: TerraformBlueprint[] = [
  {
    id: "tf_aws_ecs_rds",
    name: "AWS Production Stack (VPC + ECS Fargate + S3)",
    providerLogo: "aws",
    description: "Production-ready AWS networking, S3 artifact bucket, and ECS cluster with variables & outputs.",
    files: [
      {
        relative_path: "infra/aws/main.tf",
        content: `terraform {
  required_version = ">= 1.6.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

resource "aws_s3_bucket" "assets" {
  bucket = "\${var.project_slug}-\${var.environment}-assets"
  tags = {
    Project     = var.project_slug
    Environment = var.environment
  }
}

resource "aws_ecs_cluster" "main" {
  name = "\${var.project_slug}-\${var.environment}-cluster"
}
`,
      },
      {
        relative_path: "infra/aws/variables.tf",
        content: `variable "aws_region" {
  type    = string
  default = "ap-south-1"
}

variable "project_slug" {
  type    = string
  default = "cauldron-app"
}

variable "environment" {
  type    = string
  default = "dev"
}
`,
      },
      {
        relative_path: "infra/aws/outputs.tf",
        content: `output "assets_bucket_name" {
  value = aws_s3_bucket.assets.bucket
}

output "ecs_cluster_arn" {
  value = aws_ecs_cluster.main.arn
}
`,
      },
    ],
  },
  {
    id: "tf_gcp_cloudrun",
    name: "GCP Serverless Stack (Cloud Run + GCS Bucket)",
    providerLogo: "gcp",
    description: "Zero-ops Google Cloud Run service + regional GCS storage bucket.",
    files: [
      {
        relative_path: "infra/gcp/main.tf",
        content: `terraform {
  required_version = ">= 1.6.0"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 5.0"
    }
  }
}

provider "google" {
  project = var.gcp_project_id
  region  = var.gcp_region
}

resource "google_storage_bucket" "uploads" {
  name                        = "\${var.gcp_project_id}-\${var.environment}-uploads"
  location                    = var.gcp_region
  uniform_bucket_level_access = true
}

resource "google_cloud_run_v2_service" "api" {
  name     = "\${var.service_name}-\${var.environment}"
  location = var.gcp_region

  template {
    containers {
      image = var.container_image
      ports {
        container_port = 8080
      }
    }
  }
}
`,
      },
      {
        relative_path: "infra/gcp/variables.tf",
        content: `variable "gcp_project_id" { type = string }
variable "gcp_region" {
  type    = string
  default = "asia-south1"
}
variable "environment" {
  type    = string
  default = "dev"
}
variable "service_name" {
  type    = string
  default = "cauldron-api"
}
variable "container_image" {
  type    = string
  default = "us-docker.pkg.dev/cloudrun/container/hello"
}
`,
      },
    ],
  },
  {
    id: "tf_oci_vcn",
    name: "Oracle Cloud OCI (VCN + Object Storage)",
    providerLogo: "oci",
    description: "Always-free friendly Oracle Cloud Infrastructure VCN & bucket setup.",
    files: [
      {
        relative_path: "infra/oci/main.tf",
        content: `terraform {
  required_version = ">= 1.6.0"
  required_providers {
    oci = {
      source  = "oracle/oci"
      version = "~> 6.0"
    }
  }
}

provider "oci" {
  region = var.oci_region
}

resource "oci_core_vcn" "main" {
  compartment_id = var.compartment_ocid
  cidr_block     = "10.0.0.0/16"
  display_name   = "\${var.project_slug}-vcn"
}
`,
      },
      {
        relative_path: "infra/oci/variables.tf",
        content: `variable "compartment_ocid" { type = string }
variable "oci_region" {
  type    = string
  default = "ap-mumbai-1"
}
variable "project_slug" {
  type    = string
  default = "cauldron-oci"
}
`,
      },
    ],
  },
  {
    id: "tf_remote_state",
    name: "Terraform Remote State & .gitignore Guard",
    providerLogo: "terraform",
    description: "Safe .gitignore + backend template so state secrets never leak to Git.",
    files: [
      {
        relative_path: ".gitignore",
        content: `# Terraform local state & plugin cache
.terraform/
.terraform.lock.hcl
*.tfstate
*.tfstate.*
crash.log
*.tfvars
!terraform.tfvars.example
`,
      },
      {
        relative_path: "backend.tf.example",
        content: `# Rename to backend.tf after creating your state bucket
terraform {
  backend "s3" {
    bucket         = "my-org-terraform-state"
    key            = "prod/terraform.tfstate"
    region         = "ap-south-1"
    encrypt        = true
  }
}
`,
      },
    ],
  },
];
