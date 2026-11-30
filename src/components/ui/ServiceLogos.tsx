import React from "react";
import {
  siAndroid,
  siAnthropic,
  siApachekafka,
  siAuth0,
  siClaude,
  siClerk,
  siCloudflare,
  siDeepseek,
  siDiscord,
  siDocker,
  siDuckdb,
  siFastapi,
  siFirebase,
  siFlutter,
  siGit,
  siGithub,
  siGooglebigquery,
  siGooglecloud,
  siGooglegemini,
  siGrafana,
  siHuggingface,
  siKubernetes,
  siLangchain,
  siMeta,
  siMistralai,
  siMongodb,
  siMysql,
  siNeon,
  siNetlify,
  siNextdotjs,
  siNodedotjs,
  siOllama,
  siOpenrouter,
  siPlanetscale,
  siPostgresql,
  siPostman,
  siPrisma,
  siPytest,
  siPython,
  siQdrant,
  siRabbitmq,
  siRailway,
  siRazorpay,
  siReact,
  siRedis,
  siRender,
  siResend,
  siRust,
  siSentry,
  siSqlite,
  siStripe,
  siSupabase,
  siTailwindcss,
  siTauri,
  siTerraform,
  siTurso,
  siVercel,
  siVite,
  siVitest,
  type SimpleIcon,
} from "simple-icons";
import cashfreeIconUrl from "@/assets/logos/cashfree.ico";
import awsSvgUrl from "@/assets/logos/aws.svg";
import openaiSvgUrl from "@/assets/logos/openai.svg";
import oracleSvgUrl from "@/assets/logos/oracle.svg";

export type ServiceLogoName =
  | "aws"
  | "gcp"
  | "gcloud"
  | "oci"
  | "docker"
  | "kubernetes"
  | "kubectl"
  | "github"
  | "gh"
  | "git"
  | "vercel"
  | "netlify"
  | "railway"
  | "render"
  | "cloudflare"
  | "terraform"
  | "openai"
  | "claude"
  | "anthropic"
  | "gemini"
  | "huggingface"
  | "ollama"
  | "langchain"
  | "openrouter"
  | "mistral"
  | "meta"
  | "cashfree"
  | "razorpay"
  | "stripe"
  | "resend"
  | "auth0"
  | "clerk"
  | "discord"
  | "postgres"
  | "supabase"
  | "neon"
  | "turso"
  | "mysql"
  | "planetscale"
  | "duckdb"
  | "bigquery"
  | "firebase"
  | "mongodb"
  | "sqlite"
  | "prisma"
  | "redis"
  | "rabbitmq"
  | "kafka"
  | "flutter"
  | "android"
  | "adb"
  | "react"
  | "nextjs"
  | "fastapi"
  | "python"
  | "rust"
  | "tauri"
  | "nodejs"
  | "vite"
  | "tailwind"
  | "postman"
  | "newman"
  | "vitest"
  | "pytest"
  | "sentry"
  | "grafana";

interface ServiceLogoProps {
  name: ServiceLogoName | string;
  className?: string;
}

const SIMPLE_ICON_MAP: Record<string, { icon: SimpleIcon; monochrome?: boolean }> = {
  github: { icon: siGithub, monochrome: true },
  gh: { icon: siGithub, monochrome: true },
  git: { icon: siGit },
  docker: { icon: siDocker },
  kubernetes: { icon: siKubernetes },
  kubectl: { icon: siKubernetes },
  k8s: { icon: siKubernetes },
  gcp: { icon: siGooglecloud },
  gcloud: { icon: siGooglecloud },
  googlecloud: { icon: siGooglecloud },
  terraform: { icon: siTerraform },
  vercel: { icon: siVercel, monochrome: true },
  netlify: { icon: siNetlify, monochrome: true },
  railway: { icon: siRailway, monochrome: true },
  render: { icon: siRender, monochrome: true },
  cloudflare: { icon: siCloudflare },
  anthropic: { icon: siAnthropic, monochrome: true },
  claude: { icon: siClaude },
  gemini: { icon: siGooglegemini },
  googlegemini: { icon: siGooglegemini },
  google: { icon: siGooglegemini },
  huggingface: { icon: siHuggingface },
  huggingfacelocal: { icon: siHuggingface },
  ollama: { icon: siOllama, monochrome: true },
  langchain: { icon: siLangchain },
  langgraph: { icon: siLangchain },
  openrouter: { icon: siOpenrouter },
  deepseek: { icon: siDeepseek },
  mistral: { icon: siMistralai },
  meta: { icon: siMeta },
  razorpay: { icon: siRazorpay },
  stripe: { icon: siStripe },
  resend: { icon: siResend, monochrome: true },
  auth0: { icon: siAuth0 },
  clerk: { icon: siClerk },
  discord: { icon: siDiscord },
  postgres: { icon: siPostgresql },
  postgresql: { icon: siPostgresql },
  supabase: { icon: siSupabase },
  neon: { icon: siNeon },
  turso: { icon: siTurso },
  mysql: { icon: siMysql },
  planetscale: { icon: siPlanetscale, monochrome: true },
  duckdb: { icon: siDuckdb },
  bigquery: { icon: siGooglebigquery },
  firebase: { icon: siFirebase },
  mongodb: { icon: siMongodb },
  sqlite: { icon: siSqlite },
  qdrant: { icon: siQdrant },
  prisma: { icon: siPrisma, monochrome: true },
  redis: { icon: siRedis },
  rabbitmq: { icon: siRabbitmq },
  kafka: { icon: siApachekafka, monochrome: true },
  flutter: { icon: siFlutter },
  android: { icon: siAndroid },
  adb: { icon: siAndroid },
  react: { icon: siReact },
  nextjs: { icon: siNextdotjs, monochrome: true },
  fastapi: { icon: siFastapi },
  python: { icon: siPython },
  rust: { icon: siRust, monochrome: true },
  tauri: { icon: siTauri },
  nodejs: { icon: siNodedotjs },
  vite: { icon: siVite },
  tailwind: { icon: siTailwindcss },
  postman: { icon: siPostman },
  newman: { icon: siPostman },
  vitest: { icon: siVitest },
  pytest: { icon: siPytest },
  sentry: { icon: siSentry },
  grafana: { icon: siGrafana },
};

const DARK_HEXES = new Set(["000000", "181717", "191919", "231F20", "2D3748", "0C2451", "003B57"]);

function resolveAlias(raw: string): string {
  const key = raw.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (key.includes("cashfree")) return "cashfree";
  if (key.includes("openai")) return "openai";
  if (key === "aws" || key.includes("amazon")) return "aws";
  if (key === "oci" || key.includes("oracle")) return "oci";
  if (key.includes("gemini")) return "gemini";
  if (key.includes("huggingface")) return "huggingface";
  if (key.includes("anthropic")) return "anthropic";
  return key;
}

export const ServiceLogo: React.FC<ServiceLogoProps> = ({ name, className = "w-4 h-4 shrink-0" }) => {
  const key = resolveAlias(name);

  if (key === "cashfree") {
    return (
      <img
        src={cashfreeIconUrl}
        alt="Cashfree"
        className={`${className} rounded-[3px] object-contain`}
        draggable={false}
      />
    );
  }

  if (key === "openai") {
    return (
      <img
        src={openaiSvgUrl}
        alt="OpenAI"
        className={`${className} dark:invert object-contain`}
        draggable={false}
      />
    );
  }

  if (key === "aws") {
    return (
      <img
        src={awsSvgUrl}
        alt="AWS"
        className={`${className} dark:invert object-contain`}
        draggable={false}
      />
    );
  }

  if (key === "oci") {
    return (
      <img
        src={oracleSvgUrl}
        alt="Oracle Cloud"
        className={`${className} object-contain`}
        style={{ filter: "brightness(0) saturate(100%) invert(24%) sepia(96%) saturate(4200%) hue-rotate(355deg) brightness(96%) contrast(106%)" }}
        draggable={false}
      />
    );
  }

  const entry = SIMPLE_ICON_MAP[key];
  if (entry) {
    const useCurrent = entry.monochrome || DARK_HEXES.has(entry.icon.hex.toUpperCase());
    return (
      <svg
        role="img"
        viewBox="0 0 24 24"
        aria-label={entry.icon.title}
        className={`${className} ${useCurrent ? "text-[var(--text)]" : ""}`}
        fill={useCurrent ? "currentColor" : `#${entry.icon.hex}`}
      >
        <path d={entry.icon.path} />
      </svg>
    );
  }

  return (
    <span
      className={`${className} inline-flex items-center justify-center rounded-[3px] bg-[var(--surface-elevated)] border border-[var(--border)] text-[9px] font-mono font-bold text-[var(--text-muted)] uppercase`}
    >
      {name.slice(0, 2)}
    </span>
  );
};
