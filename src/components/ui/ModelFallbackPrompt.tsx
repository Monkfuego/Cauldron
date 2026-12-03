import React from "react";
import { ExternalLink, KeyRound, Settings, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Primitives";
import type { CodeStudioModelOption } from "@/services/coding/codeStudioHelper";

export interface PendingModelFallbackState {
  requestedModel: CodeStudioModelOption;
  fallbackModel: CodeStudioModelOption | null;
  userPrompt: string;
  step: "ask" | "setup";
}

interface ProviderWebGuide {
  title: string;
  url: string;
  steps: string[];
}

export function getProviderWebGuide(model: CodeStudioModelOption): ProviderWebGuide {
  const base = model.baseUrl.toLowerCase();
  if (base.includes("nvidia")) {
    return {
      title: "NVIDIA NIM API Key",
      url: "https://build.nvidia.com/explore/discover",
      steps: [
        "Sign in at NVIDIA Build (build.nvidia.com) and open any Nemotron / Qwen / DeepSeek model.",
        "Click 'Get API Key' -> 'Generate Key' and copy your nvapi-... key.",
        "Open Cauldron Settings -> AI Provider, select NVIDIA NIM (Primary Harness), paste the key, and Save.",
      ],
    };
  }
  if (base.includes("11434")) {
    return {
      title: "Local Ollama Model",
      url: "https://ollama.com/download",
      steps: [
        "Download and start Ollama on your machine.",
        `Run: ollama pull ${model.model}`,
        "Return to Cauldron and retry your prompt (runs 100% locally).",
      ],
    };
  }
  if (model.provider === "gemini") {
    return {
      title: "Google Gemini API Key",
      url: "https://aistudio.google.com/apikey",
      steps: [
        "Open Google AI Studio and click 'Create API Key'.",
        "Copy the generated AIza... key.",
        "Open Cauldron Settings -> AI Provider, select Google Gemini, paste the key, and Save.",
      ],
    };
  }
  if (model.provider === "anthropic") {
    return {
      title: "Anthropic Claude API Key",
      url: "https://console.anthropic.com/settings/keys",
      steps: [
        "Sign in to Anthropic Console and create a new API key.",
        "Copy the sk-ant-... key.",
        "Open Cauldron Settings -> AI Provider, select Anthropic, paste the key, and Save.",
      ],
    };
  }
  if (model.provider === "openrouter" || base.includes("openrouter")) {
    return {
      title: "OpenRouter API Key",
      url: "https://openrouter.ai/keys",
      steps: [
        "Sign in at OpenRouter and create a new API key.",
        "Copy the sk-or-... key.",
        "Open Cauldron Settings -> AI Provider, select OpenRouter, paste the key, and Save.",
      ],
    };
  }
  return {
    title: "OpenAI API Key",
    url: "https://platform.openai.com/api-keys",
    steps: [
      "Open OpenAI Platform API Keys and click 'Create new secret key'.",
      "Copy the sk-... key.",
      "Open Cauldron Settings -> AI Provider, select OpenAI, paste the key, and Save.",
    ],
  };
}

export const ModelFallbackPrompt: React.FC<{
  state: PendingModelFallbackState;
  onYesNeedModel: () => void;
  onNoUseFallback: () => void;
  onOpenSettings?: () => void;
  onDismiss?: () => void;
}> = ({ state, onYesNeedModel, onNoUseFallback, onOpenSettings, onDismiss }) => {
  const guide = getProviderWebGuide(state.requestedModel);

  return (
    <div className="my-2 rounded-xl border border-[var(--primary)]/35 bg-[var(--surface)] p-3.5 space-y-2.5 text-xs shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold text-[var(--text)]">
          <img src="/blue-wizard-logo.png" alt="Blue Wizard" className="w-4 h-4 object-contain" />
          <span>Model Availability Check</span>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="text-[10px] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            Dismiss
          </button>
        )}
      </div>

      {state.step === "ask" ? (
        <>
          <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
            <strong className="text-[var(--text)]">{state.requestedModel.label}</strong> is not configured or unavailable right now.
            Do you specifically need this chosen model?
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <Button size="sm" variant="outline" onClick={onYesNeedModel}>
              <KeyRound className="w-3 h-3" />
              Yes, I need {state.requestedModel.label}
            </Button>
            {state.fallbackModel && (
              <Button size="sm" variant="primary" onClick={onNoUseFallback}>
                <Sparkles className="w-3 h-3" />
                No, answer with {state.fallbackModel.label}
              </Button>
            )}
          </div>
        </>
      ) : (
        <div className="space-y-2">
          <div className="text-[11px] font-medium text-[var(--text)]">
            How to enable {guide.title}:
          </div>
          <ol className="list-decimal pl-4 space-y-1 text-[11px] text-[var(--text-muted)]">
            {guide.steps.map((s, idx) => (
              <li key={idx}>{s}</li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <a
              href={guide.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-[var(--primary)]/40 bg-[var(--primary)]/10 px-2.5 py-1 text-[11px] font-medium text-[var(--primary)] hover:bg-[var(--primary)]/20"
            >
              <ExternalLink className="w-3 h-3" />
              Get {guide.title}
            </a>
            {onOpenSettings && (
              <Button size="sm" variant="outline" onClick={onOpenSettings}>
                <Settings className="w-3 h-3" />
                Open Settings
              </Button>
            )}
            {state.fallbackModel && (
              <Button size="sm" variant="secondary" onClick={onNoUseFallback}>
                Use {state.fallbackModel.label} Instead
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
