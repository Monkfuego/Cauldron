import React, { useEffect, useRef, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import {
  CheckCircle2,
  Cloud,
  Database,
  Download,
  FolderOpen,
  KeyRound,
  Palette,
  RefreshCw,
  Save,
  Shield,
  Sparkles,
} from "lucide-react";
import { api } from "@/services/api";
import { CLOUD_PROVIDER_SPECS } from "@/services/integrations/cloudProviders";
import { useAppStore } from "@/stores/useAppStore";
import { Badge, Button, Card, Input, Select } from "@/components/ui/Primitives";
import { ServiceLogo } from "@/components/ui/ServiceLogos";
import { AgentToolsAndMcpPanel } from "@/features/settings/AgentToolsAndMcpPanel";
import { downloadJson } from "@/utils/format";

const PROVIDER_DEFAULTS: Record<string, { model: string; baseUrl: string }> = {
  openai: { model: "gpt-4o", baseUrl: "https://api.openai.com/v1" },
  anthropic: { model: "claude-sonnet-4-5", baseUrl: "https://api.anthropic.com/v1" },
  gemini: { model: "gemini-2.5-flash", baseUrl: "https://generativelanguage.googleapis.com/v1beta" },
  openrouter: { model: "openrouter/auto", baseUrl: "https://openrouter.ai/api/v1" },
  openai_compatible: { model: "nvidia/llama-3.1-nemotron-70b-instruct", baseUrl: "https://integrate.api.nvidia.com/v1" },
};

const OPENAI_COMPATIBLE_PRESETS: { label: string; model: string; baseUrl: string }[] = [
  { label: "NVIDIA NIM (Nemotron 70B)", model: "nvidia/llama-3.1-nemotron-70b-instruct", baseUrl: "https://integrate.api.nvidia.com/v1" },
  { label: "OpenRouter", model: "nvidia/llama-3.1-nemotron-70b-instruct", baseUrl: "https://openrouter.ai/api/v1" },
  { label: "Groq", model: "llama-3.3-70b-versatile", baseUrl: "https://api.groq.com/openai/v1" },
  { label: "DeepSeek", model: "deepseek-chat", baseUrl: "https://api.deepseek.com/v1" },
  { label: "Mistral", model: "mistral-large-latest", baseUrl: "https://api.mistral.ai/v1" },
  { label: "xAI Grok", model: "grok-3", baseUrl: "https://api.x.ai/v1" },
  { label: "Together AI", model: "meta-llama/Llama-3.3-70B-Instruct-Turbo", baseUrl: "https://api.together.xyz/v1" },
  { label: "Fireworks AI", model: "accounts/fireworks/models/deepseek-v3", baseUrl: "https://api.fireworks.ai/inference/v1" },
  { label: "Perplexity", model: "sonar-pro", baseUrl: "https://api.perplexity.ai" },
  { label: "Hugging Face", model: "Qwen/Qwen2.5-Coder-32B-Instruct", baseUrl: "https://router.huggingface.co/v1" },
  { label: "Ollama (Local)", model: "qwen2.5-coder:14b", baseUrl: "http://localhost:11434/v1" },
];

export const SettingsPage: React.FC = () => {
  const { settings, setSettings, addToast, openConfirm } = useAppStore();
  const [form, setForm] = useState(settings);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [hasKey, setHasKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [cliStatus, setCliStatus] = useState<Record<string, { installed: boolean; version: string }>>({});
  const [checkingCli, setCheckingCli] = useState(false);
  const [installingCli, setInstallingCli] = useState<string | null>(null);
  const [configuredKeyProviders, setConfiguredKeyProviders] = useState<string[]>([]);
  const [aiUsage, setAiUsage] = useState<Awaited<ReturnType<typeof api.getAiUsageSummary>> | null>(null);
  const [liveProviderModels, setLiveProviderModels] = useState<string[]>([]);
  const [fetchingModels, setFetchingModels] = useState(false);

  const refreshAiInventoryAndUsage = async () => {
    const providers = ["openai", "anthropic", "gemini", "openrouter", "openai_compatible"] as const;
    try {
      const checks = await Promise.all(
        providers.map(async (p) => ((await api.checkAiApiKey(p).catch(() => false)) ? p : null))
      );
      setConfiguredKeyProviders(checks.filter((x): x is NonNullable<typeof x> => x !== null));
    } catch {
      // Ignore
    }
    api.getAiUsageSummary().then(setAiUsage).catch(() => {});
  };

  const refreshCliStatus = async (force = false) => {
    setCheckingCli(true);
    try {
      const res = await api.checkCloudCliStatus(force);
      setCliStatus(res);
    } catch {
      // Ignore if outside Tauri
    } finally {
      setCheckingCli(false);
    }
  };

  useEffect(() => {
    refreshCliStatus();
    refreshAiInventoryAndUsage();
  }, []);

  const formRef = useRef(form);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hydratedRef = useRef(false);
  const lastSavedJsonRef = useRef("");

  const toSettingsPayload = (f: typeof form) => ({
    theme: f.theme,
    default_currency: f.default_currency,
    workspace_root: f.workspace_root,
    ai_provider: f.ai_provider,
    ai_model: f.ai_model,
    ai_base_url: f.ai_base_url,
    confirm_before_external_ai: String(f.confirm_before_external_ai),
    sidebar_collapsed: String(f.sidebar_collapsed),
    discord_rpc_enabled: String(Boolean(f.discord_rpc_enabled)),
    discord_client_id: (f.discord_client_id ?? "").trim(),
  });

  // Always hydrate directly from SQLite before enabling auto-save so defaultSettings never overwrite saved values
  useEffect(() => {
    let active = true;
    api
      .getAppSettings()
      .then((raw) => {
        if (!active) return;
        const merged = {
          ...settings,
          theme: (raw.theme === "light" ? "light" : "dark") as "dark" | "light",
          default_currency: raw.default_currency || settings.default_currency,
          workspace_root: raw.workspace_root ?? settings.workspace_root,
          ai_provider: (raw.ai_provider as typeof settings.ai_provider) || settings.ai_provider,
          ai_model: raw.ai_model || settings.ai_model,
          ai_base_url: raw.ai_base_url || settings.ai_base_url,
          confirm_before_external_ai: raw.confirm_before_external_ai !== "false",
          sidebar_collapsed: raw.sidebar_collapsed === "true",
          discord_rpc_enabled: raw.discord_rpc_enabled === "true",
          discord_client_id: raw.discord_client_id ?? settings.discord_client_id ?? "",
        };
        lastSavedJsonRef.current = JSON.stringify(toSettingsPayload(merged));
        setForm(merged);
        formRef.current = merged;
        setSettings(merged);
        hydratedRef.current = true;
      })
      .catch(() => {
        hydratedRef.current = true;
      });
    return () => {
      active = false;
    };
  }, []);

  // Auto-persist Settings changes only after hydration and only when values actually changed from SQLite
  useEffect(() => {
    formRef.current = form;
    if (!hydratedRef.current) return;
    const payload = toSettingsPayload(form);
    const json = JSON.stringify(payload);
    if (json === lastSavedJsonRef.current) return;
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      lastSavedJsonRef.current = json;
      setSettings(form);
      api.updateAppSettings(payload).catch(() => {});
    }, 350);
    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [form]);

  useEffect(() => {
    return () => {
      if (!hydratedRef.current) return;
      const latest = formRef.current;
      const payload = toSettingsPayload(latest);
      const json = JSON.stringify(payload);
      if (json === lastSavedJsonRef.current) return;
      lastSavedJsonRef.current = json;
      setSettings(latest);
      api.updateAppSettings(payload).catch(() => {});
    };
  }, []);

  useEffect(() => {
    api
      .checkAiApiKey(form.ai_provider)
      .then(setHasKey)
      .catch(() => setHasKey(false));
    refreshAiInventoryAndUsage();
  }, [form.ai_provider, hasKey]);

  const handleBrowseWorkspace = async () => {
    try {
      const selected = await open({ directory: true, multiple: false, title: "Select Projects Workspace Root" });
      if (typeof selected === "string" && selected.length > 0) {
        setForm((f) => ({ ...f, workspace_root: selected }));
      }
    } catch (err) {
      addToast({ type: "error", title: "Folder picker unavailable", description: String(err) });
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.updateAppSettings({
        theme: form.theme,
        default_currency: form.default_currency,
        workspace_root: form.workspace_root,
        ai_provider: form.ai_provider,
        ai_model: form.ai_model,
        ai_base_url: form.ai_base_url,
        confirm_before_external_ai: String(form.confirm_before_external_ai),
        sidebar_collapsed: String(form.sidebar_collapsed),
        discord_rpc_enabled: String(Boolean(form.discord_rpc_enabled)),
        discord_client_id: (form.discord_client_id ?? "").trim(),
      });
      if (apiKeyInput.trim()) {
        await api.setAiApiKey(form.ai_provider, apiKeyInput.trim());
        setApiKeyInput("");
        setHasKey(true);
      }
      setSettings(form);
      if (form.discord_rpc_enabled && form.discord_client_id?.trim()) {
        api
          .setDiscordPresence(
            form.discord_client_id.trim(),
            "Cauldron",
            "Configuring Settings"
          )
          .catch(() => {});
      } else {
        api.clearDiscordPresence().catch(() => {});
      }
      addToast({ type: "success", title: "Settings saved" });
    } catch (err) {
      addToast({ type: "error", title: "Failed to save settings", description: String(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleClearKey = async () => {
    try {
      await api.setAiApiKey(form.ai_provider, "");
      setHasKey(false);
      addToast({ type: "info", title: `Removed stored API key for ${form.ai_provider}` });
    } catch (err) {
      addToast({ type: "error", title: "Failed to clear API key", description: String(err) });
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    try {
      if (apiKeyInput.trim()) {
        await api.setAiApiKey(form.ai_provider, apiKeyInput.trim());
        setApiKeyInput("");
        setHasKey(true);
      }
      const msg = await api.testAiConnection(form.ai_provider, form.ai_model.trim(), form.ai_base_url.trim());
      setSettings(form);
      await refreshAiInventoryAndUsage();
      addToast({ type: "success", title: "AI Connection Verified", description: msg });
    } catch (err) {
      addToast({ type: "error", title: "AI Connection Failed", description: String(err) });
    } finally {
      setTesting(false);
    }
  };

  const handleBackupDb = async () => {
    try {
      const dest = await save({
        title: "Save SQLite Database Backup",
        defaultPath: `cauldron_backup_${new Date().toISOString().slice(0, 10)}.db`,
        filters: [{ name: "SQLite Database", extensions: ["db"] }],
      });
      if (dest) {
        await api.backupDatabase(dest);
        addToast({ type: "success", title: "Database backup saved", description: dest });
      }
    } catch (err) {
      addToast({ type: "error", title: "Backup failed", description: String(err) });
    }
  };

  const handleExportJson = async () => {
    try {
      const raw = await api.exportAllData();
      downloadJson(`cauldron_export_${new Date().toISOString().slice(0, 10)}.json`, JSON.parse(raw));
      addToast({ type: "success", title: "Exported application data JSON" });
    } catch (err) {
      addToast({ type: "error", title: "Export failed", description: String(err) });
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)]">Settings</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Configure workspace paths, AI provider credentials, theme, and local backups
          </p>
        </div>
        <Button onClick={handleSave} disabled={saving}>
          <Save className="w-3.5 h-3.5" />
          {saving ? "Saving..." : "Save Settings"}
        </Button>
      </div>

      {/* General & Workspace */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          <Palette className="w-3.5 h-3.5" />
          General & Workspace
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1.5">Theme</label>
            <Select
              value={form.theme}
              onChange={(e) => setForm({ ...form, theme: e.target.value as "dark" | "light" })}
            >
              <option value="dark">Dark (Workstation)</option>
              <option value="light">Light (Clean)</option>
            </Select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5">Default Currency</label>
            <Select
              value={form.default_currency}
              onChange={(e) => setForm({ ...form, default_currency: e.target.value })}
            >
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </Select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1.5">Approved Workspace Root Directory</label>
          <div className="flex gap-2">
            <Input
              value={form.workspace_root}
              onChange={(e) => setForm({ ...form, workspace_root: e.target.value })}
              placeholder="e.g. D:/Freelance/Projects"
            />
            <Button variant="secondary" onClick={handleBrowseWorkspace}>
              <FolderOpen className="w-3.5 h-3.5" />
              Browse
            </Button>
          </div>
          <p className="text-[11px] text-[var(--text-muted)] mt-1">
            Filesystem operations are strictly sandboxed inside this directory.
          </p>
        </div>
      </Card>

      {/* AI Provider Configuration */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <Sparkles className="w-3.5 h-3.5" />
            AI Provider Configuration
          </div>
          <Badge variant={hasKey ? "success" : "warning"}>
            {hasKey ? "API Key Stored in OS Keyring" : "No API Key Configured"}
          </Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1.5">Provider</label>
            <Select
              value={form.ai_provider}
              onChange={(e) => {
                const p = e.target.value as typeof form.ai_provider;
                const def = PROVIDER_DEFAULTS[p];
                setForm({
                  ...form,
                  ai_provider: p,
                  ai_model: def.model,
                  ai_base_url: def.baseUrl,
                });
              }}
            >
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic</option>
              <option value="gemini">Google Gemini</option>
              <option value="openrouter">OpenRouter</option>
              <option value="openai_compatible">NVIDIA NIM (Primary Harness) / OpenAI-Compatible / Ollama</option>
            </Select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-medium">Model (API ID, no spaces)</label>
              <button
                type="button"
                disabled={fetchingModels}
                onClick={async () => {
                  setFetchingModels(true);
                  try {
                    const models = await api.listProviderModels(form.ai_provider, form.ai_base_url);
                    setLiveProviderModels(models);
                    if (models.length > 0 && !models.includes(form.ai_model)) {
                      const preferred =
                        models.find((m) => m.includes("nemotron") || m.includes("flash") || m.includes("gpt-4o")) ??
                        models[0];
                      setForm((prev) => ({ ...prev, ai_model: preferred }));
                    }
                    addToast({
                      type: "success",
                      title: `Loaded ${models.length} live model(s)`,
                      description: models.slice(0, 4).join(", "),
                    });
                  } catch (err) {
                    addToast({ type: "error", title: "Could not fetch live models", description: String(err) });
                  } finally {
                    setFetchingModels(false);
                  }
                }}
                className="text-[10px] text-[var(--primary)] hover:underline cursor-pointer disabled:opacity-50"
              >
                {fetchingModels ? "Fetching..." : "Load Live Models"}
              </button>
            </div>
            <Input
              list="cauldron-ai-models"
              value={form.ai_model}
              onChange={(e) => setForm({ ...form, ai_model: e.target.value })}
              placeholder="gpt-4o-mini"
            />
            <datalist id="cauldron-ai-models">
              {liveProviderModels.map((m) => (
                <option key={m} value={m} />
              ))}
              {form.ai_provider === "gemini" ? (
                <>
                  <option value="gemini-2.5-flash" />
                  <option value="gemini-2.5-pro" />
                  <option value="gemini-2.0-flash" />
                </>
              ) : form.ai_provider === "anthropic" ? (
                <>
                  <option value="claude-sonnet-4-20250514" />
                  <option value="claude-3-5-haiku-20241022" />
                </>
              ) : form.ai_provider === "openai_compatible" ? (
                <>
                  <option value="nvidia/llama-3.3-nemotron-super-49b-v1.5" />
                  <option value="nvidia/llama-3.1-nemotron-ultra-253b-v1" />
                  <option value="nvidia/nemotron-mini-4b-instruct" />
                  <option value="llama-3.3-70b-versatile" />
                  <option value="deepseek-chat" />
                  <option value="deepseek-reasoner" />
                  <option value="mistral-large-latest" />
                  <option value="grok-3" />
                  <option value="sonar-pro" />
                  <option value="qwen2.5-coder:14b" />
                </>
              ) : (
                <>
                  <option value="gpt-4o-mini" />
                  <option value="gpt-4o" />
                  <option value="gpt-4.1-mini" />
                  <option value="gpt-4.1" />
                  <option value="o4-mini" />
                </>
              )}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1.5">Base URL</label>
            <Input
              value={form.ai_base_url}
              onChange={(e) => setForm({ ...form, ai_base_url: e.target.value })}
              placeholder="https://api.openai.com/v1"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            Quick OpenAI-Compatible Provider Presets (NVIDIA NIM, OpenRouter, Groq, DeepSeek, Mistral, xAI, Ollama)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {OPENAI_COMPATIBLE_PRESETS.map((preset) => {
              const active =
                form.ai_provider === "openai_compatible" &&
                form.ai_base_url.trim().toLowerCase() === preset.baseUrl.toLowerCase();
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      ai_provider: "openai_compatible",
                      ai_base_url: preset.baseUrl,
                      ai_model: preset.model,
                    })
                  }
                  className={`px-2 py-1 rounded border text-[10px] font-medium cursor-pointer transition-colors ${
                    active
                      ? "border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]"
                      : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1.5">
            API Key (stored in Windows Credential Manager, never in frontend or SQLite)
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <KeyRound className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                type="password"
                className="pl-8"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={hasKey ? "•••••••••••••••• (enter new key to replace)" : "Paste your API key"}
              />
            </div>
            <Button variant="secondary" onClick={handleTestConnection} disabled={testing}>
              <CheckCircle2 className="w-3.5 h-3.5" />
              {testing ? "Testing..." : "Test Connection"}
            </Button>
            {hasKey && (
              <Button variant="outline" onClick={handleClearKey}>
                Clear Key
              </Button>
            )}
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-[var(--text)] cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={form.confirm_before_external_ai}
            onChange={(e) => setForm({ ...form, confirm_before_external_ai: e.target.checked })}
          />
          <Shield className="w-3.5 h-3.5 text-[var(--text-muted)]" />
          Require explicit confirmation before sending project context to external AI providers
        </label>
      </Card>

      {/* Configured Models & Token Usage */}
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <KeyRound className="w-3.5 h-3.5" />
            Configured AI Tokens &amp; Model Usage
          </div>
          <div className="flex items-center gap-2">
            {aiUsage && (
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                {aiUsage.total_calls} calls · {aiUsage.total_tokens.toLocaleString()} tokens
              </span>
            )}
            <Button size="sm" variant="outline" onClick={refreshAiInventoryAndUsage}>
              <RefreshCw className="w-3 h-3" />
              Refresh
            </Button>
          </div>
        </div>

        {/* Providers that actually have an API token stored */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">
            Providers with Stored API Keys ({configuredKeyProviders.length})
          </div>
          {configuredKeyProviders.length === 0 ? (
            <div className="p-3 rounded-[4px] bg-[var(--bg)] border border-[var(--border)] text-xs text-[var(--text-muted)]">
              No API tokens configured yet. Paste a key above and click Test Connection or Save Settings.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {configuredKeyProviders.map((prov) => {
                const isActive = form.ai_provider === prov;
                const def = PROVIDER_DEFAULTS[prov];
                const displayModel = isActive ? form.ai_model : def?.model ?? prov;
                return (
                  <div
                    key={prov}
                    className={`p-3 rounded-[4px] border text-xs space-y-1.5 ${
                      isActive
                        ? "bg-[#8B5CF6]/10 border-[#8B5CF6]/40"
                        : "bg-[var(--bg)] border-[var(--border)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold flex items-center gap-1.5 capitalize">
                        <ServiceLogo name={prov === "openai_compatible" ? "ollama" : prov} className="w-3.5 h-3.5" />
                        {prov.replace("_", " ")}
                      </span>
                      <Badge variant="success">Key Ready</Badge>
                    </div>
                    <div className="font-mono text-[10px] text-[var(--text-muted)] truncate">{displayModel}</div>
                    {!isActive && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            ai_provider: prov as typeof form.ai_provider,
                            ai_model: def?.model ?? form.ai_model,
                            ai_base_url: def?.baseUrl ?? form.ai_base_url,
                          })
                        }
                        className="text-[11px] text-[#A78BFA] hover:underline cursor-pointer"
                      >
                        Switch to {prov}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Usage by Model Table */}
        <div className="space-y-1.5 pt-2 border-t border-[var(--border)]">
          <div className="text-[11px] font-medium text-[var(--text-muted)]">Tracked Model Usage (SQLite)</div>
          {!aiUsage || aiUsage.by_model.length === 0 ? (
            <div className="text-xs text-[var(--text-muted)] py-2">
              No AI completions logged yet. Run Test Connection or use Code Studio / Architect to track token usage.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                    <th className="py-1.5 pr-3">Provider</th>
                    <th className="py-1.5 pr-3">Model</th>
                    <th className="py-1.5 pr-3">Requests</th>
                    <th className="py-1.5 pr-3">Total Tokens</th>
                    <th className="py-1.5">Last Used</th>
                  </tr>
                </thead>
                <tbody>
                  {aiUsage.by_model.map((row) => (
                    <tr key={`${row.provider}_${row.model}`} className="border-b border-[var(--border)]/50">
                      <td className="py-1.5 pr-3 capitalize flex items-center gap-1.5">
                        <ServiceLogo
                          name={row.provider === "openai_compatible" ? "ollama" : row.provider}
                          className="w-3.5 h-3.5"
                        />
                        {row.provider}
                      </td>
                      <td className="py-1.5 pr-3 font-mono text-[11px]">{row.model}</td>
                      <td className="py-1.5 pr-3 font-mono tabular-nums">{row.calls}</td>
                      <td className="py-1.5 pr-3 font-mono tabular-nums">{row.total_tokens.toLocaleString()}</td>
                      <td className="py-1.5 text-[11px] text-[var(--text-muted)]">{row.last_used_at}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Card>

      {/* Cloud & Tool Integrations (GCP, Oracle OCI, Vercel, Netlify, Newman, Git) */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            <Cloud className="w-3.5 h-3.5" />
            Cloud & Developer CLIs (Auto-Install & Status)
          </div>
          <Button size="sm" variant="outline" onClick={() => refreshCliStatus(true)} disabled={checkingCli}>
            <RefreshCw className={`w-3.5 h-3.5 ${checkingCli ? "animate-spin" : ""}`} />
            Re-check CLIs
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {CLOUD_PROVIDER_SPECS.map((spec) => {
            const st = cliStatus[spec.cliBinary];
            const canAutoInstall =
              spec.cliBinary === "aws" || spec.cliBinary === "gcloud" || spec.cliBinary === "oci";
            return (
              <div key={spec.id} className="p-3.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold flex items-center gap-1.5">
                    <ServiceLogo name={spec.cliBinary} className="w-3.5 h-3.5 shrink-0" />
                    {spec.name}
                  </span>
                  <Badge variant={st?.installed ? "success" : "muted"}>
                    {st?.installed ? "CLI Ready" : "Not Installed"}
                  </Badge>
                </div>
                <div className="text-[11px] text-[var(--text-muted)] font-mono truncate">
                  {st?.version ?? `Checking ${spec.cliBinary}...`}
                </div>
                <div className="text-[11px] font-mono bg-[var(--surface)] p-1.5 rounded border border-[var(--border)] truncate">
                  {spec.authCommand}
                </div>
                {!st?.installed && canAutoInstall && (
                  <Button
                    size="sm"
                    variant="secondary"
                    className="w-full"
                    disabled={installingCli !== null}
                    onClick={() =>
                      openConfirm({
                        title: `Install ${spec.name} CLI?`,
                        description: `Runs silent winget install in background for ${spec.cliBinary}. Cauldron stays responsive and refreshes PATH automatically.`,
                        confirmLabel: `Install ${spec.cliBinary}`,
                        onConfirm: async () => {
                          setInstallingCli(spec.cliBinary);
                          addToast({ type: "info", title: `Installing ${spec.cliBinary}...`, description: "Running in background." });
                          try {
                            const res = await api.installCliTool(spec.cliBinary);
                            addToast({
                              type: res.success ? "success" : "error",
                              title: res.success ? `${spec.cliBinary} installed` : `Install exited ${res.exit_code}`,
                              description: (res.stdout || res.stderr).slice(0, 180),
                            });
                            await refreshCliStatus();
                          } finally {
                            setInstallingCli(null);
                          }
                        },
                      })
                    }
                  >
                    {installingCli === spec.cliBinary ? "Installing..." : `Auto-Install ${spec.cliBinary}`}
                  </Button>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border)] text-xs">
          <span className="text-[var(--text-muted)]">Extra CLIs:</span>
          {(["vercel", "netlify", "newman", "terraform", "kubectl", "docker", "gh", "flutter", "adb", "huggingface"] as const).map((tool) => {
            const statusKey = tool === "huggingface" ? "huggingface-cli" : tool;
            const st = cliStatus[statusKey];
            return (
              <div key={tool} className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[var(--bg)] border border-[var(--border)]">
                <ServiceLogo name={tool} className="w-3.5 h-3.5 shrink-0" />
                <span className="font-mono font-medium">{tool}</span>
                <Badge variant={st?.installed ? "success" : "muted"}>
                  {st?.installed ? "Ready" : "Missing"}
                </Badge>
                {!st?.installed && (
                  <button
                    type="button"
                    disabled={installingCli !== null}
                    onClick={() =>
                      openConfirm({
                        title: `Install ${tool}?`,
                        description: `Runs automated installer for ${tool} (npm/pip/winget).`,
                        confirmLabel: `Install ${tool}`,
                        onConfirm: async () => {
                          setInstallingCli(tool);
                          try {
                            const res = await api.installCliTool(tool);
                            addToast({
                              type: res.success ? "success" : "error",
                              title: res.success ? `${tool} installed` : `${tool} install exited ${res.exit_code}`,
                              description: (res.stderr || res.stdout || "Try running the installer in an elevated terminal.").slice(0, 220),
                            });
                            await refreshCliStatus();
                          } finally {
                            setInstallingCli(null);
                          }
                        },
                      })
                    }
                    className="text-[11px] text-[var(--primary)] hover:underline cursor-pointer"
                  >
                    {installingCli === tool ? "..." : "Install"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {/* Discord Rich Presence */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-2">
            <ServiceLogo name="discord" className="w-4 h-4" />
            Discord Rich Presence (Live Status)
          </div>
          <Badge variant={form.discord_rpc_enabled && form.discord_client_id ? "success" : "muted"}>
            {form.discord_rpc_enabled && form.discord_client_id ? "Enabled" : "Off"}
          </Badge>
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          Show your active Cauldron project & module live on your Discord profile (requires Discord desktop running and a free Application ID from discord.com/developers/applications).
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
          <Input
            value={form.discord_client_id ?? ""}
            onChange={(e) => setForm({ ...form, discord_client_id: e.target.value })}
            placeholder="Discord Application Client ID (e.g. 1312345678901234567)"
          />
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.discord_rpc_enabled)}
                onChange={(e) => setForm({ ...form, discord_rpc_enabled: e.target.checked })}
              />
              Enable Rich Presence
            </label>
            <Button
              size="sm"
              variant="secondary"
              disabled={!form.discord_client_id?.trim()}
              onClick={async () => {
                try {
                  await api.setDiscordPresence(
                    form.discord_client_id!.trim(),
                    "Building in Cauldron",
                    "Cauldron · Live Test"
                  );
                  addToast({ type: "success", title: "Discord Rich Presence updated!" });
                } catch (err) {
                  addToast({ type: "error", title: "Discord IPC unavailable", description: String(err) });
                }
              }}
            >
              Test Discord Status
            </Button>
          </div>
        </div>
      </Card>

      {/* Agent Tools Inspector & Universal MCP Connector */}
      <AgentToolsAndMcpPanel />

      {/* Backup & Export */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          <Database className="w-3.5 h-3.5" />
          Data & Local Backup
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          All projects, clients, tasks, forms, and financial records are stored locally in SQLite.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={handleBackupDb}>
            <Database className="w-3.5 h-3.5" />
            Backup SQLite Database (.db)
          </Button>
          <Button variant="outline" onClick={handleExportJson}>
            <Download className="w-3.5 h-3.5" />
            Export All Data (JSON)
          </Button>
        </div>
      </Card>
    </div>
  );
};
