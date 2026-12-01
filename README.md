# Cauldron — Fernace Lab (`rexx-os`)

A local-first desktop Engineering, AI Code Studio, DevOps, and Agency Operations OS built with **Tauri v2, Rust, React 19, TypeScript, and SQLite**.

> **Interactive Colorful & Animated Guide:** Open [README.html](./README.html) in any browser for an animated client walkthrough, OS-switchable installation steps, and interactive module explorer.

---

## Installation

### Windows 10 / 11
1. **Run the built release app directly** (if already compiled):
   - Double-click `src-tauri\target\release\rexx-os.exe`
2. **Or build from source**:
   - Prerequisites: Node.js 20+, Rust (`rustup`), Microsoft C++ Build Tools
   - Run:
     ```powershell
     npm install
     npm run tauri build
     ```
   - Install from `src-tauri\target\release\bundle\nsis\Cauldron_0.1.0_x64-setup.exe` (or `.msi`).

### macOS (Apple Silicon / Intel)
1. Install Xcode Command Line Tools, Node.js 20+, and Rust (`rustup`).
2. Inside the project directory:
   ```bash
   npm install
   npm run tauri build
   ```
3. Open the `.dmg` in `src-tauri/target/release/bundle/dmg/` and drag **Cauldron.app** to **Applications**.

---

## Core Modules (24)
- **Workspace**: Command Dashboard, Project Architect, Projects & Task Board, Playbooks Library, Intake Forms
- **Engineering & AI**: Code Studio (Hierarchical Explorer, Light/Dark Syntax Highlighting, Inline Terminal, Multi-Model Agent), LLM & LangGraph Lab, ML & ETL Lab, Workflow & Architecture Board (40 templates), Database Hub (read-only SQLite), OpenAPI & Mock Server, Testing & HTTP Toolkit
- **Infra & Deploy**: Docker · K8s · Queues, GitHub & PRs, CI/CD & Terraform, Hosting & Portfolio, Mobile & Desktop, Auth & Payments, `.env` & Secrets Vault, Terminal Hub (PowerShell, CMD, Git Bash, macOS Zsh)
- **Business & System**: Clients Directory, Finance & Payment Links (Cashfree/Razorpay/Stripe + live FX), Settings & AI Usage Inventory (OS Keyring/Keychain)

---

## Verification Commands
```bash
npm test
npm run build
cargo test --manifest-path src-tauri/Cargo.toml
```
