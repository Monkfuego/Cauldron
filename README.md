<div align="center">

<!-- Animated Typing Hero Banner -->
<<<<<<< HEAD
<img src="https://readme-typing-svg.demolab.com?font=Inter&weight=700&size=28&duration=3200&pause=1000&color=A78BFA&center=true&vCenter=true&width=760&lines=Cauldron+%E2%80%94+Fernace+Lab;Built+by+Monkfuego+%E2%80%A2+AI+Code+Studio+%26+Agency+OS;24+Integrated+Modules+%E2%80%A2+Windows+%26+macOS" alt="Cauldron — Fernace Lab by Monkfuego" />
=======
<img src="https://readme-typing-svg.demolab.com?font=Inter&weight=700&size=28&duration=3200&pause=1000&color=A78BFA&center=true&vCenter=true&width=760&lines=Cauldron+%E2%80%94+Fernace+Lab+(Rexx+OS);Local-First+AI+Code+Studio+%26+Agency+OS;24+Integrated+Modules+%E2%80%A2+Windows+%26+macOS" alt="Cauldron by Fernace Lab" />
>>>>>>> 22a2321c07c7b3f03317561ef067d3dcaa72d9ae

<p>
  <a href="https://github.com/Monkfuego">
    <img src="https://github.com/Monkfuego.png" width="64" height="64" alt="Monkfuego" style="border-radius: 50%;" />
  </a><br/>
  <strong>Cauldron — Fernace Lab</strong> • Author &amp; Developer: <a href="https://github.com/Monkfuego"><strong>Monkfuego</strong></a><br/>
  <em>A native, local-first desktop Engineering, AI Code Studio, DevOps, and Client Operations OS</em><br/>
  Built with <strong>Tauri v2</strong>, <strong>Rust</strong>, <strong>React 19</strong>, <strong>TypeScript</strong>, and <strong>SQLite</strong>.
</p>

<!-- Colorful Tech & Platform Badges -->
<p>
  <a href="https://github.com/Monkfuego"><img src="https://img.shields.io/badge/Author-Monkfuego-7C3AED?style=for-the-badge&logo=github&logoColor=white" alt="Author Monkfuego" /></a>
  <img src="https://img.shields.io/badge/Tauri-v2-24C8DB?style=for-the-badge&logo=tauri&logoColor=white" alt="Tauri v2" />
  <img src="https://img.shields.io/badge/Rust-Native_Backend-EA580C?style=for-the-badge&logo=rust&logoColor=white" alt="Rust" />
  <img src="https://img.shields.io/badge/React-19-38BDF8?style=for-the-badge&logo=react&logoColor=0B0B0F" alt="React 19" />
  <img src="https://img.shields.io/badge/SQLite-Local_First-10B981?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite" />
  <img src="https://img.shields.io/badge/Windows_%26_macOS-Ready-8B5CF6?style=for-the-badge" alt="Windows & macOS" />
</p>

<p>
  <a href="#-installation-windows--macos">Installation</a> •
  <a href="#-key-use-cases">Use Cases</a> •
  <a href="#-all-24-modules">All 24 Modules</a> •
  <a href="#-architecture">Architecture</a> •
  <a href="#-security--privacy">Security</a>
</p>

</div>

---

## 🚀 Installation (Windows & macOS)

### 🪟 Windows 10 / 11

#### Option A — Open the Ready-to-Run Desktop App (Fastest, No Terminal)
1. Open the folder `src-tauri\target\release\`
2. Double-click **`rexx-os.exe`** to launch Cauldron immediately.
3. *(Optional)* Right-click `rexx-os.exe` → **Pin to Start**, **Pin to taskbar**, or **Create shortcut** on your Desktop.

#### Option B — Build & Install from Source (Creates `.msi` / `setup.exe`)
1. **Prerequisites**:
   - **Node.js** `v20+`
   - **Rust** (`rustup`)
   - **Microsoft C++ Build Tools** *(Desktop development with C++ workload)*
2. **Install dependencies & build**:
   ```powershell
   npm install
   npm run tauri build
   ```
3. **Run the generated installer**:
   - `src-tauri\target\release\bundle\nsis\Cauldron_0.1.0_x64-setup.exe` *(or `.msi`)*

---

### 🍎 macOS (Apple Silicon & Intel)

1. **Install macOS Prerequisites** in **Terminal.app**:
   ```bash
   xcode-select --install
   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
   ```
   *(Also install **Node.js v20+** if not already installed.)*
2. **Install dependencies & build the native Mac app**:
   ```bash
   npm install
   npm run tauri build
   ```
3. **Install**:
   - Open the generated `.dmg` in `src-tauri/target/release/bundle/dmg/` and drag **Cauldron.app** into **Applications**.
   - API keys are stored natively in **macOS Keychain** (`apple-native`) and the Code Studio terminal defaults to **Zsh**.

---

### ⚡ First-Time Setup Inside Cauldron
1. Open **Settings → AI Provider** in the left sidebar.
2. Select your provider (**OpenAI**, **Anthropic**, **Google Gemini**, or **OpenAI-Compatible**), choose a model, and paste your API key.
3. Click **Save Settings** — your key is saved securely in **Windows Credential Manager** or **macOS Keychain**.
4. *(Optional)* Scroll to **Cloud & Developer CLIs** in Settings to verify or auto-install `aws`, `gcloud`, `az`, `oci`, `git`, `docker`, `terraform`, and `kubectl`.

---

## 🎯 Key Use Cases

| Use Case | How Cauldron Helps |
| :--- | :--- |
| **💻 AI-Assisted Full-Stack Coding** | Scaffold projects from templates, browse a hierarchical VS Code-style folder tree (create/rename/delete), edit with Light/Dark syntax highlighting, review AI diffs, and run tests in the inline terminal. |
| **🗺️ System Design & Client Walkthroughs** | Pan and zoom infinitely across **40 built-in 7–8 node architecture & company blueprints** on the Workflow & Architecture Board. |
| **🐳 Zero-Friction DevOps & Terraform** | Run Docker, Kubernetes, and Terraform (`init`, `fmt`, `validate`, `plan`, `apply`, `destroy`) on any chosen folder with built-in step-by-step Helpbooks. |
| **💼 Client CRM & Multi-Currency Billing** | Manage client intake forms, projects, and milestones; generate invoices/receipts with live FX currency conversion; create **Cashfree / Razorpay / Stripe** payment links. |
| **🧪 API & Local Mock Prototyping** | Spin up a local `127.0.0.1` mock REST server with dynamic `:param` routes, inspect requests in the HTTP Toolkit, and run `pytest` / `vitest` / `cargo` test suites. |
| **📊 AI Token Governance & Privacy** | Track token usage per model/provider in SQLite, keep secrets in OS Keyring/Keychain, and automatically redact `.env` / `.key` / `.pem` files from external AI prompts. |

---

## 🧩 All 24 Modules

### 🏠 Core Workspace & Delivery (6 Modules)
| Module | What It Does |
| :--- | :--- |
| **Command Dashboard** | Project KPIs, live currency FX converter, live Tech News & Market Stocks pulse, and recent activity log. |
| **Project Architect** | AI-guided project blueprint generator and starter workspace initializer on local disk. |
| **Projects & Task Board** | Multi-project manager with local folder binding, task tracking, and per-project detail workspaces. |
| **Playbooks Library** | Reusable engineering SOPs, runbooks, and client delivery checklists stored locally in SQLite. |
| **Intake Forms** | Client discovery & technical specification intake forms linked to projects. |
| **Clients Directory** | Client profiles, contact details, engagement status, and linked project portfolios. |

### 🤖 Engineering, AI & Data (6 Modules)
| Module | What It Does |
| :--- | :--- |
| **Code Studio (IDE)** | Hierarchical file tree (create/rename/delete), Light/Dark syntax coloring, inline interactive terminal (`.venv` & `node_modules/.bin` auto-activated), and multi-model AI Agent with **Stop**, **Review Diffs**, and **Apply All**. |
| **LLM & LangGraph Lab** | Design multi-agent LangGraph workflows, prompt chains, and RAG blueprints. |
| **ML & ETL Lab** | Dataset profiling, ETL pipelines, scikit-learn / PyTorch templates, and experiment tracking. |
| **Workflow & Architecture Board** | Unlimited pan/zoom interactive canvas with **40 end-to-end 7–8 node system & company architecture templates**. |
| **Database Hub** | Engine-enforced read-only SQLite inspector (`PRAGMA query_only = ON`) plus Postgres/MySQL/Mongo schemas. |
| **Testing & HTTP Toolkit** | Live REST client (headers, body, timing) + allowlisted `pytest`, `vitest`, `cargo`, `npm`, `newman` runner. |

### ☁️ Infrastructure, DevOps & Prototyping (8 Modules)
| Module | What It Does |
| :--- | :--- |
| **Docker · K8s · Queues** | Step-by-step Docker, Kubernetes, and Redis/Kafka queue runner for any project folder + Helpbook. |
| **GitHub & PRs** | Visual commit graph, branches, remotes, stashes, `gh` PR list, and Git command Helpbook. |
| **CI/CD & Terraform** | Step-by-step Terraform (`init`, `plan`, `apply`, `destroy`) & CI/CD runner for any folder + Helpbook. |
| **OpenAPI & Mock Server** | Local `127.0.0.1` mock HTTP server with dynamic route matching and automatic CORS headers. |
| **Hosting & Portfolio** | Live portfolio showcase items and Vercel / Netlify / Cloudflare / Railway deployment guides. |
| **Mobile & Desktop** | React Native, Flutter, Electron, and Tauri cross-platform delivery guides. |
| **Auth & Payments** | JWT, OAuth, Auth0, Clerk, Cashfree, Razorpay, and Stripe integration templates. |
| **.env & Secrets Vault** | Per-project `dev` / `staging` / `prod` environment variables backed by OS Keyring. |

### ⚙️ Operations, Terminal & System (4 Modules)
| Module | What It Does |
| :--- | :--- |
| **Finance & Invoicing** | Invoices, payment tracking, PDF receipts, live FX conversion, and payment link generation. |
| **Terminal Hub** | Multi-shell runner (**PowerShell**, **CMD**, **Git Bash**, **macOS Zsh**) + external terminal launcher. |
| **Settings & AI Inventory** | OS Keyring/Keychain API key manager, per-model AI usage table, Discord Rich Presence, Cloud CLI installer, Light/Dark theme. |
| **Resilience & Crash Recovery** | Per-route React Error Boundaries + local SQLite WAL persistence across restarts. |

---

## 🏛️ Architecture

```mermaid
flowchart LR
    UI["React 19 + TypeScript UI<br/>(24 Modules + Light/Dark Theme)"] -->|Tauri IPC| Rust["Rust Backend<br/>(Commands & Services)"]
    Rust --> DB["Local SQLite (WAL)<br/>Projects, Tasks, Invoices, AI Usage"]
    Rust --> Keyring["OS Native Credential Store<br/>Windows Credential Manager / macOS Keychain"]
    Rust --> FS["Sandboxed Workspace FS<br/>Path Canonicalization"]
    Rust --> CLI["Background CLIs (No Console Flash)<br/>git, docker, terraform, kubectl, python"]
    Rust --> AI["External AI & Cloud APIs<br/>OpenAI, Anthropic, Gemini, FX, News"]
```

---

## 🔐 Security & Privacy

- **OS-Native Secret Storage**: AI API keys and billing credentials live in **Windows Credential Manager** (`windows-native`) or **macOS Keychain** (`apple-native`) — never in `localStorage` or plaintext frontend state.
- **Workspace Path Guard**: All file read/write/rename/delete operations validate relative paths and canonicalize targets inside the approved project root.
- **Read-Only SQLite Guard**: Database Hub queries strip multi-statements (`;`) and enforce `PRAGMA query_only = ON` at the SQLite engine level.
- **Sensitive Prompt Redaction**: Open `.env`, `.env.*`, `credentials.json`, `*.pem`, `*.key`, and `id_rsa*` files are automatically redacted before sending Code Studio context to external AI providers.

---

<details>
<summary><strong>🛠️ Developer Verification Commands</strong> (click to expand)</summary>

```bash
# Run frontend unit tests (Vitest)
npm test

# Type-check and build frontend bundle
npm run build

# Run Rust backend unit tests
cargo test --manifest-path src-tauri/Cargo.toml
```

</details>

---

<div align="center">
  <a href="https://github.com/Monkfuego">
    <img src="https://github.com/Monkfuego.png" width="36" height="36" alt="Monkfuego" style="border-radius: 50%;" />
  </a><br/>
  <sub>Designed &amp; Engineered by <a href="https://github.com/Monkfuego"><strong>Monkfuego</strong></a></sub>
</div>
