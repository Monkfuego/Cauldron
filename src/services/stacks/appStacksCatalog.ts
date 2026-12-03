export interface StackTemplate {
  id: string;
  group: "mobile_desktop" | "auth_billing" | "cicd_iac";
  name: string;
  tags: string[];
  description: string;
  setupCommand: string;
  files: { relative_path: string; content: string }[];
}

export const APP_STACKS_CATALOG: StackTemplate[] = [
  // MOBILE & CROSS-PLATFORM
  {
    id: "mobile_expo",
    group: "mobile_desktop",
    name: "React Native / Expo (iOS + Android)",
    tags: ["Mobile", "TypeScript", "Expo"],
    description: "Cross-platform mobile app starter with typed API client, navigation config, and EAS build setup.",
    setupCommand: "npx create-expo-app@latest client-mobile --template blank-typescript",
    files: [
      {
        relative_path: "04_Development/Mobile/eas.json",
        content: JSON.stringify(
          {
            cli: { version: ">= 10.0.0" },
            build: {
              preview: { android: { buildType: "apk" } },
              production: { autoIncrement: true },
            },
          },
          null,
          2
        ),
      },
      {
        relative_path: "04_Development/Mobile/apiClient.ts",
        content: `const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8000';\n\nexport async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {\n  const res = await fetch(\`\${API_URL}\${path}\`, {\n    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },\n    ...init,\n  });\n  if (!res.ok) throw new Error(\`HTTP \${res.status}\`);\n  return res.json() as Promise<T>;\n}\n`,
      },
    ],
  },
  {
    id: "mobile_flutter",
    group: "mobile_desktop",
    name: "Flutter (iOS + Android + Web)",
    tags: ["Mobile", "Dart", "Flutter"],
    description: "Clean Flutter starter service + pubspec dependencies for REST APIs and local storage.",
    setupCommand: "flutter create client_flutter_app && flutter pub add http shared_preferences",
    files: [
      {
        relative_path: "04_Development/Mobile/api_service.dart",
        content: `import 'dart:convert';\nimport 'package:http/http.dart' as http;\n\nclass ApiService {\n  final String baseUrl;\n  ApiService(this.baseUrl);\n\n  Future<dynamic> getJson(String path) async {\n    final res = await http.get(Uri.parse('\$baseUrl\$path'));\n    if (res.statusCode >= 400) throw Exception('HTTP \${res.statusCode}');\n    return jsonDecode(res.body);\n  }\n}\n`,
      },
    ],
  },
  {
    id: "desktop_tauri",
    group: "mobile_desktop",
    name: "Tauri 2 Desktop (Rust + React)",
    tags: ["Desktop", "Windows/macOS", "Rust"],
    description: "Lightweight native desktop app boilerplate with typed Tauri invoke bridge.",
    setupCommand: "npm create tauri-app@latest",
    files: [
      {
        relative_path: "04_Development/Desktop/tauriInvoke.ts",
        content: `import { invoke } from '@tauri-apps/api/core';\n\nexport async function runSafeCommand<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {\n  return invoke<T>(cmd, args);\n}\n`,
      },
    ],
  },

  // AUTH, PAYMENTS & EMAIL
  {
    id: "pay_razorpay_inr",
    group: "auth_billing",
    name: "Razorpay INR Checkout + Webhook Signature Verification",
    tags: ["Payments", "INR", "Node.js"],
    description: "Production-safe Razorpay order creation & HMAC-SHA256 webhook verification (never trust client-side payment status alone).",
    setupCommand: "npm i razorpay",
    files: [
      {
        relative_path: "04_Development/Backend/razorpayService.ts",
        content: `import crypto from 'crypto';\nimport Razorpay from 'razorpay';\n\nexport const razorpay = new Razorpay({\n  key_id: process.env.RAZORPAY_KEY_ID!,\n  key_secret: process.env.RAZORPAY_KEY_SECRET!,\n});\n\nexport async function createInrOrder(amountInr: number, receipt: string) {\n  return razorpay.orders.create({\n    amount: Math.round(amountInr * 100), // paise\n    currency: 'INR',\n    receipt,\n  });\n}\n\nexport function verifyRazorpaySignature(orderId: string, paymentId: string, signature: string) {\n  const expected = crypto\n    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)\n    .update(\`\${orderId}|\${paymentId}\`)\n    .digest('hex');\n  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));\n}\n`,
      },
    ],
  },
  {
    id: "pay_stripe",
    group: "auth_billing",
    name: "Stripe Checkout + Webhook Verification",
    tags: ["Payments", "Global SaaS", "Stripe"],
    description: "Server-side Stripe Checkout session & raw-body webhook signature verification.",
    setupCommand: "npm i stripe",
    files: [
      {
        relative_path: "04_Development/Backend/stripeWebhook.ts",
        content: `import Stripe from 'stripe';\n\nexport const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);\n\nexport function verifyStripeWebhook(rawBody: Buffer, sig: string) {\n  return stripe.webhooks.constructEvent(rawBody, sig, process.env.STRIPE_WEBHOOK_SECRET!);\n}\n`,
      },
    ],
  },
  {
    id: "auth_jwt_rbac",
    group: "auth_billing",
    name: "JWT Auth + Role-Based Access Control (RBAC) Middleware",
    tags: ["Auth", "Security", "JWT"],
    description: "Stateless JWT verification & role guard middleware for Express/Fastify/Next APIs.",
    setupCommand: "npm i jose",
    files: [
      {
        relative_path: "04_Development/Backend/authMiddleware.ts",
        content: `import { jwtVerify } from 'jose';\n\nconst secret = new TextEncoder().encode(process.env.JWT_SECRET!);\n\nexport async function verifyAccessToken(token: string) {\n  const { payload } = await jwtVerify(token, secret);\n  return payload as { sub: string; role: 'admin' | 'client' | 'user' };\n}\n`,
      },
    ],
  },
  {
    id: "email_resend",
    group: "auth_billing",
    name: "Transactional Email (Resend / SMTP)",
    tags: ["Email", "Notifications"],
    description: "Send order confirmations, OTPs, and quotation alerts cleanly from backend.",
    setupCommand: "npm i resend",
    files: [
      {
        relative_path: "04_Development/Backend/emailService.ts",
        content: `import { Resend } from 'resend';\n\nconst resend = new Resend(process.env.RESEND_API_KEY);\n\nexport async function sendClientEmail(to: string, subject: string, html: string) {\n  return resend.emails.send({\n    from: process.env.EMAIL_FROM || 'noreply@yourdomain.com',\n    to,\n    subject,\n    html,\n  });\n}\n`,
      },
    ],
  },

  // CI/CD & TERRAFORM IaC
  {
    id: "cicd_github_actions",
    group: "cicd_iac",
    name: "GitHub Actions CI/CD (Test + Typecheck + Build)",
    tags: ["CI/CD", "GitHub Actions"],
    description: "Automated PR & main-branch pipeline running tests, TypeScript check, and production build.",
    setupCommand: "git add .github/workflows/ci.yml && git commit -m 'ci: add workflow'",
    files: [
      {
        relative_path: ".github/workflows/ci.yml",
        content: `name: CI\non:\n  push:\n    branches: [main]\n  pull_request:\n    branches: [main]\n\njobs:\n  build-and-test:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with:\n          node-version: 22\n          cache: npm\n      - run: npm ci\n      - run: npm test\n      - run: npm run build\n`,
      },
    ],
  },
  {
    id: "iac_terraform_multi",
    group: "cicd_iac",
    name: "Terraform / OpenTofu Multi-Cloud Starter (AWS / GCP / OCI)",
    tags: ["Terraform", "IaC", "AWS/GCP/OCI"],
    description: "Reproducible object storage & app infrastructure starter in Terraform HCL.",
    setupCommand: "terraform init && terraform plan",
    files: [
      {
        relative_path: "04_Development/Terraform/main.tf",
        content: `terraform {\n  required_version = ">= 1.6.0"\n  required_providers {\n    aws = {\n      source  = "hashicorp/aws"\n      version = "~> 5.0"\n    }\n  }\n}\n\nvariable "project_slug" {\n  type    = string\n  default = "cauldron-client-app"\n}\n\nresource "aws_s3_bucket" "assets" {\n  bucket = "\${var.project_slug}-assets"\n}\n`,
      },
    ],
  },
];

export interface MockEndpointSpec {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  status: number;
  summary: string;
  body: string;
}

export function generateOpenApiSpec(
  title: string,
  version: string,
  endpoints: MockEndpointSpec[]
): string {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const ep of endpoints) {
    const p = ep.path.startsWith("/") ? ep.path : `/${ep.path}`;
    if (!paths[p]) paths[p] = {};
    let exampleObj: unknown = {};
    try {
      exampleObj = JSON.parse(ep.body);
    } catch {
      exampleObj = ep.body;
    }
    paths[p][ep.method.toLowerCase()] = {
      summary: ep.summary || `${ep.method} ${p}`,
      responses: {
        [String(ep.status)]: {
          description: "Mock/Expected Response",
          content: {
            "application/json": {
              example: exampleObj,
            },
          },
        },
      },
    };
  }
  return JSON.stringify(
    {
      openapi: "3.1.0",
      info: { title, version },
      paths,
    },
    null,
    2
  );
}

export function serializeEnvVarsToDotEnv(
  vars: { var_key: string; var_value: string }[]
): string {
  return vars.map((v) => `${v.var_key}=${v.var_value}`).join("\n") + (vars.length ? "\n" : "");
}
