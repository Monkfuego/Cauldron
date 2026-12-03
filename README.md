<div align="center">

# Cauldron

**Local-First AI Software Engineering, Cloud DevOps & Client Delivery Studio**

Built with **Tauri v2**, **Rust**, **React 19**, **TypeScript**, and **SQLite** for Windows & macOS.

[![Tauri v2](https://img.shields.io/badge/Tauri-v2-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)](https://v2.tauri.app/)
[![Rust](https://img.shields.io/badge/Rust-Native_Backend-EA580C?style=for-the-badge&logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![React 19](https://img.shields.io/badge/React-19-38BDF8?style=for-the-badge&logo=react&logoColor=0B0B0F)](https://react.dev/)
[![SQLite](https://img.shields.io/badge/SQLite-Local_First-10B981?style=for-the-badge&logo=sqlite&logoColor=white)](https://www.sqlite.org/)

[Overview](#overview) · [Core Capabilities](#core-capabilities) · [All Modules](#all-modules) · [Installation & Setup](#installation--setup) · [Architecture](#architecture) · [Security](#security--privacy)

</div>

---

## Overview

**Cauldron** is an all-in-one desktop engineering workspace designed for software teams, freelancers, and technical agencies. It unifies an autonomous AI engineering agent (**Blue Wizard**), a multi-file **Code Studio**, a live visual **Frontend Studio**, **AWS-first multi-cloud deployment tools**, **API & Database workspaces**, and **Client CRM + Multi-Currency Billing** inside a single local-first desktop app.

Your source code, SQLite database, and API credentials stay on your machine.

---

## Core Capabilities

| Capability | What Cauldron Delivers |
| :--- | :--- |
| **Blue Wizard (Autonomous Harness)** | Multi-step planning, live web search & URL fetching, sandboxed Python/Node/PowerShell execution, codebase RAG search, inline interactive HTML/React playable Canvas previews, voice input/TTS, and background AI image generation. |
| **Frontend Studio** | Multi-file React/TypeScript, Next.js, Flutter, and React Native visual builder with Live Sandbox preview (automatic TypeScript type-stubbing, `esm.sh` package resolution, React ErrorBoundary), device frames (Desktop, Laptop, Tablet, Phone), draggable floating cutout, Figma/media attachments, and an integrated bottom Terminal & Console. |
| **Code Studio** | Multi-tab code editor with multi-color syntax highlighting, clean file explorer, git/AI diff review, integrated terminal (PowerShell / CMD / Git Bash with `.venv` and `node_modules/.bin` auto-activation), and direct command execution. |
| **Multi-Model AI + Local Routing** | Supports **NVIDIA NIM** (Nemotron, Llama 3.3, Qwen, DeepSeek R1), **Google Gemini**, **Anthropic Claude**, **OpenAI**, **OpenRouter**, **Hugging Face**, and **Local Ollama** intent routing, with interactive model fallback prompts when a provider is unconfigured. |
| **AWS-First Cloud, DevOps & MCP** | Integrated **AWS CLI** (`sts`, `s3`, `ecs`, SAM template generation & deployment) alongside **Vercel**, **Netlify**, **GCP**, **OCI**, **Docker**, **Kubernetes**, **Terraform**, **OpenClaw**, and **MCP Connectors** (including AWS Agent Toolkit MCP, GitHub, Postgres, Playwright, Context7). |
| **Client Ops & Multi-Currency Billing** | End-to-end client directory, intake forms, playbooks, project task boards, invoices & PDF receipts, live FX conversion, and **Cashfree / Razorpay / Stripe** payment links. |

---

## All Modules

### AI & Software Studios
- **Blue Wizard**: Central AI architect and autonomous tool-calling assistant with persistent project-grouped chat history, cost/timeline Spell plans, interactive Canvas previews, and Git checkpoints.
- **Frontend Studio**: Live multi-file UI builder with responsive device viewports, self-healing preview loop, and integrated bottom terminal.
- **Code Studio**: Multi-tab IDE, file explorer, AI diffs, and integrated shell terminal.
- **LLM & LangGraph**: Visual multi-agent orchestration templates, prompt chains, and RAG workflow builders.
- **ML & ETL Lab**: CSV/JSONL dataset profiling, ETL pipelines, and read-only SQLite exploration.
- **Workflow Board**: Infinite pan/zoom system architecture canvas with 40+ end-to-end blueprints.

### Cloud, Infra, APIs & Quality
- **AWS & Hosting Control Center**: AWS (Primary Cloud), Vercel, Netlify, GCP, and OCI CLI readiness checks, SAM/Vercel config generation, and live portfolio sync.
- **Docker · K8s · Queues**: Container, orchestration, Redis/BullMQ, and Kafka workflows.
- **CI/CD & Terraform**: Terraform (`init`, `fmt`, `validate`, `plan`, `apply`) and CI/CD pipeline runner.
- **GitHub & PRs**: Commit graph, branch/PR management via `gh`, and a comprehensive Git Helpbook covering branching, worktrees, rebasing, bisect, reflog recovery, and emergency fixes.
- **Databases**: Read-only SQLite inspector (`PRAGMA query_only = ON`) plus PostgreSQL/MySQL/Mongo schema tools.
- **OpenAPI & Mock**: Local `127.0.0.1` mock REST server with dynamic `:param` routing and CORS support.
- **Testing & HTTP**: Postman v2.1 collection importer, HTTP request runner, and `vitest` / `pytest` / `cargo` test execution.
- **Mobile & Desktop / Auth & Payments / .env Vault**: Cross-platform starters, OAuth/JWT/billing templates, and OS-keyring-backed environment variable management.

### Agency & Operations
- **Dashboard**: Project KPIs, live FX converter, market & tech pulse, and activity timeline.
- **Projects / Playbooks / Intake Forms**: Workspace folder binding, reusable SOPs, and client discovery forms.
- **Clients & Finance**: Client CRM, multi-currency invoicing, PDF receipts, and payment gateway integrations.
- **Terminal & Settings**: Multi-shell terminal hub, OS Keyring API key vault, live model discovery, Light/Dark themes, and MCP server registry.

---

## Installation & Setup

### Prerequisites
- **Node.js** `v20+`
- **Rust** (`rustup`)
- **Windows**: Microsoft C++ Build Tools (Desktop development with C++)
- **macOS**: Xcode Command Line Tools (`xcode-select --install`)

### Run or Build from Source
```bash
# Install frontend dependencies
npm install

# Run in desktop development mode
npm run tauri dev

# Build native production installer (.exe / .msi on Windows, .dmg on macOS)
npm run tauri build
```

### First-Time Configuration
1. Open **Settings -> AI Provider** and add an API key for your preferred provider (**NVIDIA NIM**, **Google Gemini**, **OpenAI**, **Anthropic**, **OpenRouter**, or local **Ollama**).
2. *(Optional)* Open **Settings -> MCP Connectors** to enable **AWS Agent Toolkit MCP**, GitHub MCP, or Playwright MCP.
3. *(Optional)* Open **Settings -> Cloud & Developer CLIs** to verify `aws`, `git`, `docker`, `terraform`, `kubectl`, `vercel`, and `gh`.

---

## Architecture

```mermaid
flowchart LR
    UI["React 19 + TypeScript UI<br/>(Blue Wizard, Studios, DevOps & Ops)"] -->|Tauri IPC| Rust["Rust Backend<br/>(Commands & Services)"]
    Rust --> DB["Local SQLite (WAL)<br/>Projects, Sessions, Tasks, Invoices"]
    Rust --> Keyring["OS Credential Store<br/>Windows Credential Manager / macOS Keychain"]
    Rust --> FS["Workspace File System<br/>Path-Canonicalized R/W"]
    Rust --> CLI["Process Runner<br/>aws, git, docker, terraform, gh, node, python"]
    Rust --> AI["AI & Cloud APIs<br/>NVIDIA NIM, Gemini, OpenAI, Claude, OpenRouter, Ollama"]
```

---

## Security & Privacy

- **OS-Native Credential Vault**: API keys and payment credentials are stored in **Windows Credential Manager** or **macOS Keychain**, never in plaintext frontend storage.
- **Workspace Path Validation**: File read, write, rename, and delete commands canonicalize and verify paths inside the active project workspace.
- **Read-Only Database Guard**: Database Hub SQL inspection enforces `PRAGMA query_only = ON` and single-statement execution.
- **Automatic Secret Redaction**: `.env`, `.env.*`, `credentials.json`, `*.pem`, `*.key`, and `id_rsa*` files are redacted before context is sent to external AI providers.

---

## Verification Commands

```bash
# Frontend unit tests (Vitest)
npm test

# TypeScript check and production frontend build
npm run build

# Rust backend unit tests
cargo test --manifest-path src-tauri/Cargo.toml
```

---

<div align="center">
  <sub>Designed &amp; Engineered by <a href="https://github.com/Monkfuego"><strong>Monkfuego</strong></a></sub>
</div>
