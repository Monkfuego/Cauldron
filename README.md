<p align="center">
  <img src="public/brand/cauldron-icon.png" alt="Cauldron by Fernace Lab" width="96" height="96" style="border-radius: 20px;" />
</p>

<h1 align="center">Cauldron — Fernace Lab</h1>

<p align="center">
  <strong>Local-First Engineering, AI &amp; Freelance Operating System</strong><br />
  Built with Tauri v2, Rust, React 19, TypeScript, Tailwind CSS v4, and SQLite.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Tauri-v2-24C8D8?style=flat-square&logo=tauri&logoColor=white" alt="Tauri v2" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/Rust-Tokio%20%2B%20SQLite-DEA584?style=flat-square&logo=rust&logoColor=black" alt="Rust" />
  <img src="https://img.shields.io/badge/Vitest-36%20Passed-6E9F18?style=flat-square&logo=vitest&logoColor=white" alt="Vitest" />
  <img src="https://img.shields.io/badge/Cargo%20Test-6%20Passed-success?style=flat-square" alt="Cargo Test" />
</p>

---

## Overview

**Cauldron** (by **Fernace Lab**) is a native desktop control plane that unifies full-stack app development, AI/LLM engineering, system design, DevOps/Cloud orchestration, GitHub workflows, client CRM, and live payment billing into a single local-first application.

- **Obsidian + iOS Liquid Glass UI** with a frameless custom title bar (`src-tauri/tauri.conf.json`, `src/index.css`) and branded startup splash (`index.html`).
- **100% Local-First Persistence**: All projects, clients, tasks, workflow boards, payment links, and AI chat history are stored in local SQLite (`%APPDATA%\com.fernacelab.cauldron\rexx_os.db`) with automatic rolling backups and automatic legacy migration.
- **OS Keyring Security**: AI provider keys, `.env` Vault secrets, Cashfree/Razorpay/Stripe credentials, and Resend email keys are stored in **Windows Credential Manager** (`keyring`), never in plaintext frontend storage.

---

## Services & Modules Explained

<h3>1. Workspace &amp; App Building</h3>

<table>
  <thead>
    <tr>
      <th>Module</th>
      <th>Route / File</th>
      <th>Capabilities</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Dashboard</strong></td>
      <td><code>dashboard</code> · <code>DashboardPage.tsx</code></td>
      <td>Live KPIs, project status breakdown, upcoming deadlines, revenue summary, and recent activity feed.</td>
    </tr>
    <tr>
      <td><strong>Project Architect</strong></td>
      <td><code>architect</code> · <code>ArchitectPage.tsx</code></td>
      <td>AI pipeline that parses client requests into structured requirements, deliverables, milestones, folder trees, intake forms, and QA checklists.</td>
    </tr>
    <tr>
      <td><strong>Code Studio (IDE)</strong></td>
      <td><code>code_studio</code> · <code>CodeStudioPage.tsx</code></td>
      <td>3-pane Antigravity-style IDE with resizable/expandable panes, file explorer, line-numbered editor, Natural Language AI builder with inline model selector, offline runnable <strong>App Builder</strong> (React+Vite, FastAPI, Express, LangGraph), integrated PowerShell/CMD/Git Bash runner, and <strong>Git Help</strong> modal.</td>
    </tr>
    <tr>
      <td><strong>Projects &amp; Workspace</strong></td>
      <td><code>projects</code> · <code>ProjectWorkspace.tsx</code></td>
      <td>Multi-project management, disk folder initialization, tasks, milestones, documents, time logs, and deliverables.</td>
    </tr>
    <tr>
      <td><strong>Playbooks &amp; Intake Forms</strong></td>
      <td><code>playbooks</code> · <code>forms</code></td>
      <td>Reusable engineering SOPs/playbooks and dynamic conditional client intake forms.</td>
    </tr>
  </tbody>
</table>

<h3>2. AI, Data &amp; System Design</h3>

<table>
  <thead>
    <tr>
      <th>Module</th>
      <th>Route / File</th>
      <th>Capabilities</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>LLM &amp; LangGraph</strong></td>
      <td><code>llm_agents</code> · <code>LlmAgentsPage.tsx</code></td>
      <td>LangChain v0.3+ LCEL, LangGraph v0.2+ stateful supervisor/HITL graphs, agentic model selection matrix, Hugging Face Hub &amp; QLoRA workbench, FastMCP, and Promptfoo evals.</td>
    </tr>
    <tr>
      <td><strong>ML &amp; ETL Lab</strong></td>
      <td><code>ml_lab</code> · <code>MlLabPage.tsx</code></td>
      <td>Dataset profiling, format conversion, feature/ML workflow helpers, and read-only SQLite exploration.</td>
    </tr>
    <tr>
      <td><strong>System Design &amp; Workflow Board</strong></td>
      <td><code>architecture_board</code> · <code>ArchitectureBoardPage.tsx</code></td>
      <td>n8n-style drag-and-connect canvas with <strong>30 famous company architectures</strong> (Netflix, Uber, Stripe, Razorpay, Zerodha, ChatGPT, Perplexity, etc.), throughput/latency simulation, AI review, and starter code generation.</td>
    </tr>
    <tr>
      <td><strong>Database Studio</strong></td>
      <td><code>database_hub</code> · <code>DatabaseHubPage.tsx</code></td>
      <td>Provider templates &amp; schemas (PostgreSQL, Supabase, MongoDB, Redis, MySQL, DuckDB, BigQuery, DynamoDB, Oracle ADB) with write-to-project support.</td>
    </tr>
    <tr>
      <td><strong>OpenAPI 3.1 &amp; Mock Server</strong></td>
      <td><code>openapi_mock</code> · <code>OpenApiMockPage.tsx</code></td>
      <td>REST contract editor, OpenAPI 3.1 JSON export, and a real local Tokio HTTP mock server (<code>127.0.0.1</code>) supporting <code>:param</code> routes and CORS preflight.</td>
    </tr>
    <tr>
      <td><strong>Testing Lab &amp; HTTP Toolkit</strong></td>
      <td><code>testing_lab</code> · <code>TestingLabPage.tsx</code></td>
      <td>Native Rust HTTP client (no browser CORS issues), Postman Collection v2.1 import, Newman runner, and project test execution (<code>npm test</code>, <code>pytest</code>, <code>cargo test</code>).</td>
    </tr>
  </tbody>
</table>

<h3>3. Infrastructure, DevOps &amp; GitHub</h3>

<table>
  <thead>
    <tr>
      <th>Module</th>
      <th>Route / File</th>
      <th>Capabilities</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Docker · K8s · Queues</strong></td>
      <td><code>infra_hub</code> · <code>InfraHubPage.tsx</code></td>
      <td>Dockerfiles, Compose stacks, Kubernetes manifests, Kafka/RabbitMQ/BullMQ/SQS templates, AWS vs GCP vs OCI comparison, and live read-only <code>docker ps</code> / <code>kubectl get pods</code> inspection.</td>
    </tr>
    <tr>
      <td><strong>GitHub &amp; PRs</strong></td>
      <td><code>github_hub</code> · <code>GitHubHubPage.tsx</code></td>
      <td>Visual commit/branch tree (<code>git log --all --graph</code>), Open PRs (<code>gh pr list</code>), 1-click Stage/Commit/Pull/Push/Branch/Stash/Create PR, and searchable <strong>GitHub Helpbook Suggester</strong>.</td>
    </tr>
    <tr>
      <td><strong>CI/CD &amp; Terraform</strong></td>
      <td><code>cicd_iac</code> · <code>CicdIacPage.tsx</code></td>
      <td>GitHub Actions pipelines and Terraform IaC templates (AWS, GCP, OCI) with Terraform CLI checks.</td>
    </tr>
    <tr>
      <td><strong>Hosting &amp; Portfolio</strong></td>
      <td><code>hosting_portfolio</code> · <code>HostingPortfolioPage.tsx</code></td>
      <td>Vercel &amp; Netlify deployment controls plus SQLite-backed portfolio manager.</td>
    </tr>
    <tr>
      <td><strong>Mobile &amp; Desktop</strong></td>
      <td><code>mobile_desktop</code> · <code>MobileDesktopPage.tsx</code></td>
      <td>React Native (Expo), Flutter, and Tauri 2 starters with <code>flutter</code> &amp; <code>adb</code> CLI readiness checks.</td>
    </tr>
    <tr>
      <td><strong>Auth &amp; Payments</strong></td>
      <td><code>auth_billing</code> · <code>AuthBillingPage.tsx</code></td>
      <td>Client-app starter templates for NextAuth/Clerk, Razorpay (INR), Stripe webhooks, and Resend email.</td>
    </tr>
    <tr>
      <td><strong>.env &amp; Secrets Vault</strong></td>
      <td><code>env_vault</code> · <code>EnvVaultPage.tsx</code></td>
      <td>Per-project <code>dev</code> / <code>staging</code> / <code>prod</code> secrets stored via OS <code>keyring</code> with one-click <code>.env.local</code> / <code>.env.staging</code> / <code>.env.prod</code> export.</td>
    </tr>
  </tbody>
</table>

<h3>4. Business, Billing &amp; Desktop Integrations</h3>

<table>
  <thead>
    <tr>
      <th>Service</th>
      <th>Location</th>
      <th>Details</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Clients CRM &amp; Finance</strong></td>
      <td><code>clients</code> · <code>finance</code></td>
      <td>Client CRM, quotations, invoices, payments, expenses, and cashflow analytics.</td>
    </tr>
    <tr>
      <td><strong>Payment Links (Cashfree / Razorpay / Stripe)</strong></td>
      <td><code>billing_commands.rs</code> · <code>FinancePage.tsx</code></td>
      <td>Create shareable payment links of any amount (<code>INR</code>, <code>USD</code>, etc.), copy/open links, and poll live payment status with automatic ledger recording when <code>PAID</code>.</td>
    </tr>
    <tr>
      <td><strong>Branded Email Sender &amp; Receipt Maker</strong></td>
      <td><code>emailTemplates.ts</code> · <code>receiptGenerator.ts</code></td>
      <td>Generate printable/PDF <strong>Fernace Lab</strong> receipts (with GST/tax) and send branded payment-link or receipt emails via <strong>Resend API</strong> or <code>mailto:</code>.</td>
    </tr>
    <tr>
      <td><strong>Discord Rich Presence</strong></td>
      <td><code>discord_rpc.rs</code> · <code>SettingsPage.tsx</code></td>
      <td>Native Windows Named Pipe IPC (<code>\\.\pipe\discord-ipc-*</code>) showing your active Cauldron project and current module on Discord.</td>
    </tr>
    <tr>
      <td><strong>Terminal &amp; CLI Auto-Installer</strong></td>
      <td><code>terminal</code> · <code>ai_fs_commands.rs</code></td>
      <td>Integrated PowerShell, CMD, and Git Bash runner plus background silent CLI installation (<code>winget</code> / <code>npm</code> / <code>pip</code>) with automatic Windows <code>PATH</code> refresh.</td>
    </tr>
  </tbody>
</table>

---

## Architecture &amp; Directory Structure

```text
├── index.html                  # Branded Cauldron boot splash + SPA entry
├── public/
│   ├── brand/cauldron-icon.png # App logo
│   └── favicon.svg / .ico      # Web & window favicons
├── src/
│   ├── components/             # Sidebar, TopBar, CommandPalette, GitHelpbookModal, Primitives
│   ├── features/               # Lazy-loaded feature modules (coding, finance, github, llm, infra, etc.)
│   ├── services/               # Typed Tauri API bridge, catalogs, templates, AI & receipt generators
│   ├── stores/                 # Zustand persistent session store
│   └── utils/__tests__/        # Vitest unit test suites
└── src-tauri/
    ├── migrations/             # SQLite migrations 001 through 009
    ├── icons/                  # Windows .ico, macOS .icns, and multi-size PNGs
    └── src/
        ├── commands/           # Tauri IPC handlers (ai_fs, billing, projects, forms_qa, extras, etc.)
        ├── database/           # SQLite pool, migrations, auto-backup, and legacy DB migration
        ├── filesystem/         # Path-traversal-safe workspace creation & file operations
        └── services/           # AI provider client & native Discord Rich Presence IPC
```

---

## Getting Started

<h3>Prerequisites</h3>

<ul>
  <li><strong>Node.js</strong> 20+ &amp; npm</li>
  <li><strong>Rust</strong> (via <code>rustup</code>) &amp; MSVC Build Tools (Windows)</li>
  <li><strong>WebView2</strong> (pre-installed on Windows 10/11)</li>
</ul>

<h3>Development &amp; Production Commands</h3>

```powershell
# Install frontend dependencies
npm install

# Run frontend unit tests (Vitest)
npm test

# Typecheck and build Vite production bundle
npm run build

# Run Rust backend unit & migration tests
cargo test --manifest-path src-tauri/Cargo.toml

# Launch Cauldron desktop app in development mode
npm run tauri dev

# Build native Windows installer (.exe / .msi)
npm run tauri build
```

---

## Data Persistence &amp; Security

- **Database Location**: `%APPDATA%\com.fernacelab.cauldron\rexx_os.db`
- **Automatic Backups**: Creates `rexx_os.autobackup.db` on startup before running migrations, and automatically migrates legacy `com.rexxos.desktop\rexx_os.db` data if upgrading.
- **Credential Storage**: AI API keys, `.env` Vault secrets, Cashfree/Razorpay/Stripe keys, and Resend keys are stored in Windows Credential Manager (`keyring`).
- **Non-Blocking Execution**: External CLIs, Git operations, and installers execute asynchronously via `tokio::task::spawn_blocking` so the desktop UI never freezes.

---

<p align="center">
  Built with care by <strong>Fernace Lab</strong> · <strong>Cauldron v0.1.0</strong>
</p>
