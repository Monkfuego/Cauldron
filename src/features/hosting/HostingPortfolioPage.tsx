import React, { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  Cloud,
  Code2,
  ExternalLink,
  FolderOpen,
  Globe,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api } from "@/services/api";
import { generateSeoGeoPack } from "@/services/hosting/seoGeoGenerator";
import { useAppStore } from "@/stores/useAppStore";
import type { PortfolioItem, Project } from "@/types";
import { Badge, Button, Card, Input, Modal, Select, Textarea } from "@/components/ui/Primitives";
import { ServiceLogo } from "@/components/ui/ServiceLogos";
import { downloadJson, slugify } from "@/utils/format";

type HostingTab = "hosting" | "portfolio";

export const HostingPortfolioPage: React.FC = () => {
  const { addToast, openConfirm, selectedProjectId: storeProjectId, setSelectedProjectId: setStoreProjectId } = useAppStore();
  const [tab, setTab] = useState<HostingTab>("hosting");

  const [projects, setProjects] = useState<Project[]>([]);
  const selectedProjectId = storeProjectId ?? "";
  const setSelectedProjectId = (id: string) => setStoreProjectId(id || null);
  const [cliStatus, setCliStatus] = useState<Record<string, { installed: boolean; version: string }>>({});
  const [hostingProvider, setHostingProvider] = useState<"aws" | "vercel">("aws");
  const [hostingOutput, setHostingOutput] = useState<{
    command_label: string;
    success: boolean;
    stdout: string;
    stderr: string;
  } | null>(null);
  const [runningCmd, setRunningCmd] = useState(false);

  // Portfolio state
  const [items, setItems] = useState<PortfolioItem[]>([]);
  const [portfolioFolder, setPortfolioFolder] = useState("");
  const [profile, setProfile] = useState({
    portfolio_headline: "Full-Stack & AI Freelance Engineer",
    portfolio_bio: "Building production web apps, SaaS platforms, data pipelines, and AI solutions.",
    portfolio_skills: "TypeScript, React, Next.js, Rust, Python, PostgreSQL, GCP, OCI",
    portfolio_github: "",
    portfolio_linkedin: "",
    portfolio_email: "",
    portfolio_availability: "Available for Q4/Q1 Projects",
    portfolio_live_url: "",
  });

  const [itemModal, setItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<PortfolioItem | null>(null);
  const [itemForm, setItemForm] = useState({
    title: "",
    category: "Web App",
    summary: "",
    tech_stack: "React, TypeScript, Tailwind",
    live_url: "",
    repo_url: "",
    metrics_highlight: "",
    featured: true,
    published: true,
  });

  const loadAll = async () => {
    try {
      const [projs, portItems, settingsMap, clis] = await Promise.all([
        api.listProjects(),
        api.listPortfolioItems(),
        api.getAppSettings(),
        api.checkCloudCliStatus(),
      ]);
      setProjects(projs);
      const withFolder = projs.find((p) => p.folder_path);
      if (withFolder && !selectedProjectId) setSelectedProjectId(withFolder.id);
      else if (projs.length > 0 && !selectedProjectId) setSelectedProjectId(projs[0].id);

      setItems(portItems);
      setCliStatus(clis);
      setPortfolioFolder(settingsMap.portfolio_folder || "");
      setProfile((prev) => ({
        portfolio_headline: settingsMap.portfolio_headline || prev.portfolio_headline,
        portfolio_bio: settingsMap.portfolio_bio || prev.portfolio_bio,
        portfolio_skills: settingsMap.portfolio_skills || prev.portfolio_skills,
        portfolio_github: settingsMap.portfolio_github || "",
        portfolio_linkedin: settingsMap.portfolio_linkedin || "",
        portfolio_email: settingsMap.portfolio_email || "",
        portfolio_availability: settingsMap.portfolio_availability || prev.portfolio_availability,
        portfolio_live_url: settingsMap.portfolio_live_url || "",
      }));
    } catch (err) {
      addToast({ type: "error", title: "Failed to load Hosting & Portfolio", description: String(err) });
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const selectedProject = projects.find((p) => p.id === selectedProjectId);

  const runHosting = async (provider: string, action: string, folder: string) => {
    setRunningCmd(true);
    try {
      const res = await api.runHostingCommand(folder, provider, action);
      setHostingOutput(res);
      addToast({
        type: res.success ? "success" : "warning",
        title: res.success ? `Ran: ${res.command_label}` : `Command exited with warning`,
      });
    } catch (err) {
      addToast({ type: "error", title: "Hosting command failed", description: String(err) });
    } finally {
      setRunningCmd(false);
    }
  };

  const handleWriteVercelJson = async () => {
    if (!selectedProject?.folder_path) {
      addToast({ type: "warning", title: "Select a project with a local folder first" });
      return;
    }
    const vercelConfig = {
      $schema: "https://openapi.vercel.sh/vercel.json",
      rewrites: [{ source: "/(.*)", destination: "/index.html" }],
      headers: [
        {
          source: "/(.*)",
          headers: [
            { key: "X-Content-Type-Options", value: "nosniff" },
            { key: "X-Frame-Options", value: "DENY" },
          ],
        },
      ],
    };
    await api.writeProjectFilesBatch(
      selectedProject.folder_path,
      [{ relative_path: "vercel.json", content: JSON.stringify(vercelConfig, null, 2) }],
      false
    );
    addToast({ type: "success", title: "Generated vercel.json in project folder" });
  };

  const handleWriteAwsTemplate = async () => {
    if (!selectedProject?.folder_path) {
      addToast({ type: "warning", title: "Select a project with a local folder first" });
      return;
    }
    const appSlug = slugify(selectedProject.name) || "cauldron-app";
    const samTemplate = `AWSTemplateFormatVersion: '2010-09-09'
Transform: AWS::Serverless-2016-10-31
Description: ${selectedProject.name} - AWS Primary Cloud Stack (Cauldron)

Parameters:
  AwsRegion:
    Type: String
    Default: ap-southeast-2

Resources:
  WebBucket:
    Type: AWS::S3::Bucket
    Properties:
      BucketName: !Sub "${appSlug}-\${AWS::AccountId}-\${AwsRegion}"
      WebsiteConfiguration:
        IndexDocument: index.html
        ErrorDocument: index.html

Outputs:
  BucketName:
    Value: !Ref WebBucket
`;
    await api.writeProjectFilesBatch(
      selectedProject.folder_path,
      [{ relative_path: "infra/aws-sam-template.yaml", content: samTemplate }],
      false,
    );
    addToast({ type: "success", title: "Generated infra/aws-sam-template.yaml" });
  };

  const handleWriteSeoGeoPack = async () => {
    if (!selectedProject?.folder_path) {
      addToast({ type: "warning", title: "Select a project with a local folder first" });
      return;
    }
    const files = generateSeoGeoPack({
      projectName: selectedProject.name,
      description: selectedProject.description || "",
      siteUrl: profile.portfolio_live_url || "https://example.com",
    });
    await api.writeProjectFilesBatch(selectedProject.folder_path, files, false);
    addToast({
      type: "success",
      title: "Generated SEO & AI SEO (GEO) Pack",
      description: "Wrote public/llms.txt, robots.txt, sitemap.xml, seo-schema.json, and seo/meta-head-snippet.html.",
    });
  };

  const handleSaveProfile = async () => {
    await api.updateAppSettings({ ...profile, portfolio_folder: portfolioFolder });
    addToast({ type: "success", title: "Portfolio profile saved" });
  };

  const buildPortfolioPayload = () => ({
    generatedAt: new Date().toISOString(),
    profile: {
      headline: profile.portfolio_headline,
      bio: profile.portfolio_bio,
      skills: profile.portfolio_skills.split(",").map((s) => s.trim()).filter(Boolean),
      github: profile.portfolio_github,
      linkedin: profile.portfolio_linkedin,
      email: profile.portfolio_email,
      availability: profile.portfolio_availability,
    },
    projects: items
      .filter((i) => i.published)
      .map((i) => ({
        id: i.id,
        title: i.title,
        slug: i.slug,
        category: i.category,
        summary: i.summary,
        techStack: i.tech_stack,
        liveUrl: i.live_url,
        repoUrl: i.repo_url,
        metricsHighlight: i.metrics_highlight,
        featured: i.featured,
      })),
  });

  const handleSyncToPortfolioFolder = async () => {
    if (!portfolioFolder.trim()) {
      addToast({ type: "warning", title: "Select your local Portfolio repo folder first" });
      return;
    }
    const payload = buildPortfolioPayload();
    await api.writeProjectFilesBatch(
      portfolioFolder.trim(),
      [
        {
          relative_path: "portfolio-data.json",
          content: JSON.stringify(payload, null, 2),
        },
      ],
      true
    );
    addToast({
      type: "success",
      title: "Synced portfolio-data.json",
      description: `Updated ${portfolioFolder}\\portfolio-data.json (${payload.projects.length} published items)`,
    });
  };

  const handleImportFromProjects = async () => {
    const candidates = projects.filter(
      (p) => (p.status === "Completed" || p.status === "Delivered") && !items.some((i) => i.project_id === p.id)
    );
    if (candidates.length === 0) {
      addToast({ type: "info", title: "No new Completed/Delivered projects to import" });
      return;
    }
    for (const p of candidates) {
      await api.savePortfolioItem({
        project_id: p.id,
        title: p.name,
        slug: slugify(p.name),
        category: "Client Delivery",
        summary: p.description || "End-to-end client delivery.",
        tech_stack: ["TypeScript", "React"],
        live_url: "",
        repo_url: "",
        metrics_highlight: `${p.completed_tasks}/${p.total_tasks} tasks delivered`,
        featured: false,
        published: true,
      });
    }
    await loadAll();
    addToast({ type: "success", title: `Imported ${candidates.length} project(s) into portfolio` });
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)] flex items-center gap-2">
            <Rocket className="w-4 h-4 text-[var(--primary)]" />
            AWS &amp; Multi-Cloud Hosting Control Center
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Deploy to AWS (Primary Cloud), Vercel, Netlify, GCP, or OCI and sync your live portfolio from Cauldron
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={loadAll}>
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Status
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[var(--border)] pb-1">
        <button
          onClick={() => setTab("hosting")}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
            tab === "hosting"
              ? "bg-[var(--accent)] text-[var(--primary)]"
              : "text-[var(--text-muted)] hover:text-[var(--text)]"
          }`}
        >
          <Cloud className="w-3.5 h-3.5" />
          1. AWS &amp; Cloud Deployments
        </button>
        <button
          onClick={() => setTab("portfolio")}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
            tab === "portfolio"
              ? "bg-[var(--accent)] text-[var(--primary)]"
              : "text-[var(--text-muted)] hover:text-[var(--text)]"
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          2. Portfolio Site Control Center ({items.length})
        </button>
      </div>

      {/* TAB 1: AWS & MULTI-CLOUD HOSTING */}
      {tab === "hosting" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {[
              { name: "AWS CLI (Primary)", key: "aws", logo: "aws", install: "winget install Amazon.AWSCLI" },
              { name: "Vercel CLI", key: "vercel", logo: "vercel", install: "npm i -g vercel" },
              { name: "Netlify CLI", key: "netlify", logo: "netlify", install: "npm i -g netlify-cli" },
              { name: "GCP gcloud", key: "gcloud", logo: "gcp", install: "Google Cloud SDK" },
              { name: "Oracle OCI", key: "oci", logo: "oci", install: "OCI CLI" },
            ].map((tool) => {
              const st = cliStatus[tool.key];
              return (
                <Card key={tool.key} className="p-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold flex items-center gap-1.5">
                      <ServiceLogo name={tool.logo} className="w-3.5 h-3.5" />
                      {tool.name}
                    </span>
                    <Badge variant={st?.installed ? "success" : "muted"}>
                      {st?.installed ? "Ready" : "Missing"}
                    </Badge>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate">
                    {st?.installed ? st.version : `Install: ${tool.install}`}
                  </div>
                </Card>
              );
            })}
          </div>

          <Card className="p-5 space-y-4 text-xs">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex-1 min-w-60">
                <label className="block font-medium mb-1">Target Project Folder</label>
                <Select value={selectedProjectId} onChange={(e) => setSelectedProjectId(e.target.value)}>
                  {projects.length === 0 && <option value="">No projects yet</option>}
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} {p.folder_path ? `(${p.folder_path.replace(/^\\\\\?\\/, "")})` : "(No disk folder)"}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="w-48">
                <label className="block font-medium mb-1">Cloud Provider</label>
                <Select
                  value={hostingProvider}
                  onChange={(e) => setHostingProvider(e.target.value as "aws" | "vercel")}
                >
                  <option value="aws">AWS (Primary · Recommended)</option>
                  <option value="vercel">Vercel</option>
                </Select>
              </div>
              {hostingProvider === "aws" ? (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={handleWriteAwsTemplate} disabled={!selectedProject?.folder_path}>
                    Generate AWS SAM Template
                  </Button>
                  <Button size="sm" variant="secondary" disabled={runningCmd} onClick={() => runHosting("aws", "whoami", selectedProject?.folder_path || "")}>
                    aws sts whoami
                  </Button>
                  <Button size="sm" variant="secondary" disabled={runningCmd} onClick={() => runHosting("aws", "s3_ls", selectedProject?.folder_path || "")}>
                    aws s3 ls
                  </Button>
                  <Button size="sm" variant="secondary" disabled={runningCmd} onClick={() => runHosting("aws", "ecs_ls", selectedProject?.folder_path || "")}>
                    aws ecs clusters
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleWriteSeoGeoPack}
                    disabled={!selectedProject?.folder_path}
                    title="Generate llms.txt, robots.txt (AI bots), sitemap.xml, FAQ/App JSON-LD, and meta tags"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Generate SEO &amp; AI SEO Pack
                  </Button>
                  <Button
                    size="sm"
                    disabled={runningCmd || !selectedProject?.folder_path}
                    onClick={() =>
                      openConfirm({
                        title: `Deploy "${selectedProject?.name}" to AWS (SAM)?`,
                        description: `This will run "sam deploy --no-confirm-changeset" inside ${selectedProject?.folder_path?.replace(/^\\\\\?\\/, "")}.`,
                        confirmLabel: "Deploy to AWS",
                        onConfirm: () => runHosting("aws", "sam_deploy", selectedProject?.folder_path || ""),
                      })
                    }
                  >
                    <Rocket className="w-3.5 h-3.5" />
                    Deploy to AWS
                  </Button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={handleWriteVercelJson} disabled={!selectedProject?.folder_path}>
                    Generate vercel.json
                  </Button>
                  <Button size="sm" variant="secondary" disabled={runningCmd} onClick={() => runHosting("vercel", "whoami", selectedProject?.folder_path || "")}>
                    vercel whoami
                  </Button>
                  <Button size="sm" variant="secondary" disabled={runningCmd || !selectedProject?.folder_path} onClick={() => runHosting("vercel", "ls", selectedProject?.folder_path || "")}>
                    vercel ls
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleWriteSeoGeoPack}
                    disabled={!selectedProject?.folder_path}
                    title="Generate llms.txt, robots.txt (AI bots), sitemap.xml, FAQ/App JSON-LD, and meta tags"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Generate SEO &amp; AI SEO Pack
                  </Button>
                  <Button
                    size="sm"
                    disabled={runningCmd || !selectedProject?.folder_path}
                    onClick={() =>
                      openConfirm({
                        title: `Deploy "${selectedProject?.name}" to Vercel Production?`,
                        description: `This will run "vercel --prod --yes" inside ${selectedProject?.folder_path?.replace(/^\\\\\?\\/, "")}.`,
                        confirmLabel: "Deploy to Production",
                        onConfirm: () => runHosting("vercel", "deploy_prod", selectedProject?.folder_path || ""),
                      })
                    }
                  >
                    <Rocket className="w-3.5 h-3.5" />
                    Deploy to Vercel (--prod)
                  </Button>
                </div>
              )}
            </div>

            {hostingOutput && (
              <pre className="p-3 rounded bg-[var(--bg)] border border-[var(--border)] font-mono text-[11px] max-h-64 overflow-auto whitespace-pre-wrap">
                $ {hostingOutput.command_label}
                {"\n"}
                {hostingOutput.stdout || hostingOutput.stderr || "(No output)"}
              </pre>
            )}
          </Card>
        </div>
      )}

      {/* TAB 2: PORTFOLIO CONTROL CENTER */}
      {tab === "portfolio" && (
        <div className="space-y-4">
          {/* Portfolio Repo & Sync */}
          <Card className="p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-sm">Portfolio Site Repository & Sync</div>
              <div className="flex flex-wrap gap-2">
                {portfolioFolder && (
                  <>
                    <Button size="sm" variant="outline" onClick={() => api.openInEditor(portfolioFolder, "antigravity")}>
                      <Sparkles className="w-3.5 h-3.5" />
                      Antigravity
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => api.openInEditor(portfolioFolder, "vscode")}>
                      <Code2 className="w-3.5 h-3.5" />
                      VS Code
                    </Button>
                    <Button
                      size="sm"
                      onClick={() =>
                        openConfirm({
                          title: "Deploy Portfolio to Vercel?",
                          description: `Runs "vercel --prod --yes" inside ${portfolioFolder}.`,
                          confirmLabel: "Deploy Portfolio",
                          onConfirm: () => runHosting("vercel", "deploy_prod", portfolioFolder),
                        })
                      }
                    >
                      <Rocket className="w-3.5 h-3.5" />
                      Deploy Portfolio
                    </Button>
                  </>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Input
                className="flex-1 min-w-60"
                value={portfolioFolder}
                onChange={(e) => setPortfolioFolder(e.target.value)}
                placeholder="Select your local portfolio website folder (e.g. D:/Projects/my-portfolio)"
              />
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  const sel = await open({ directory: true, multiple: false });
                  if (typeof sel === "string") setPortfolioFolder(sel);
                }}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Browse
              </Button>
              <Button size="sm" onClick={handleSyncToPortfolioFolder} disabled={!portfolioFolder.trim()}>
                Sync portfolio-data.json
              </Button>
              <Button size="sm" variant="outline" onClick={() => downloadJson("portfolio-data.json", buildPortfolioPayload())}>
                Download JSON
              </Button>
            </div>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Profile Editor */}
            <Card className="lg:col-span-5 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm">Profile & Hero Content</span>
                <Button size="sm" onClick={handleSaveProfile}>
                  <Save className="w-3.5 h-3.5" />
                  Save Profile
                </Button>
              </div>
              <div>
                <label className="block font-medium mb-1">Headline</label>
                <Input value={profile.portfolio_headline} onChange={(e) => setProfile({ ...profile, portfolio_headline: e.target.value })} />
              </div>
              <div>
                <label className="block font-medium mb-1">Bio</label>
                <Textarea rows={3} value={profile.portfolio_bio} onChange={(e) => setProfile({ ...profile, portfolio_bio: e.target.value })} />
              </div>
              <div>
                <label className="block font-medium mb-1">Skills (comma-separated)</label>
                <Input value={profile.portfolio_skills} onChange={(e) => setProfile({ ...profile, portfolio_skills: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium mb-1">Availability</label>
                  <Input value={profile.portfolio_availability} onChange={(e) => setProfile({ ...profile, portfolio_availability: e.target.value })} />
                </div>
                <div>
                  <label className="block font-medium mb-1">Contact Email</label>
                  <Input value={profile.portfolio_email} onChange={(e) => setProfile({ ...profile, portfolio_email: e.target.value })} />
                </div>
                <div>
                  <label className="block font-medium mb-1">GitHub URL</label>
                  <Input value={profile.portfolio_github} onChange={(e) => setProfile({ ...profile, portfolio_github: e.target.value })} />
                </div>
                <div>
                  <label className="block font-medium mb-1">LinkedIn URL</label>
                  <Input value={profile.portfolio_linkedin} onChange={(e) => setProfile({ ...profile, portfolio_linkedin: e.target.value })} />
                </div>
              </div>
            </Card>

            {/* Portfolio Case Studies */}
            <Card className="lg:col-span-7 p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-sm">Portfolio Case Studies ({items.length})</span>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={handleImportFromProjects}>
                    Import Completed Projects
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingItem(null);
                      setItemForm({
                        title: "",
                        category: "Web App",
                        summary: "",
                        tech_stack: "React, TypeScript, Tailwind",
                        live_url: "",
                        repo_url: "",
                        metrics_highlight: "",
                        featured: true,
                        published: true,
                      });
                      setItemModal(true);
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Case Study
                  </Button>
                </div>
              </div>

              <div className="space-y-2 max-h-96 overflow-y-auto">
                {items.map((item) => (
                  <div key={item.id} className="p-3 rounded bg-[var(--bg)] border border-[var(--border)] flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{item.title}</span>
                        <Badge variant="info">{item.category}</Badge>
                        {item.featured && <Badge variant="success">Featured</Badge>}
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)] line-clamp-2">{item.summary}</p>
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {item.tech_stack.map((t) => (
                          <Badge key={t} variant="muted">{t}</Badge>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.live_url && (
                        <a href={item.live_url} target="_blank" rel="noreferrer" className="p-1 text-[var(--text-muted)] hover:text-[var(--primary)]">
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingItem(item);
                          setItemForm({
                            title: item.title,
                            category: item.category,
                            summary: item.summary,
                            tech_stack: item.tech_stack.join(", "),
                            live_url: item.live_url,
                            repo_url: item.repo_url,
                            metrics_highlight: item.metrics_highlight,
                            featured: item.featured,
                            published: item.published,
                          });
                          setItemModal(true);
                        }}
                      >
                        Edit
                      </Button>
                      <button
                        onClick={async () => {
                          await api.deletePortfolioItem(item.id);
                          loadAll();
                        }}
                        className="p-1 text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      <Modal open={itemModal} onClose={() => setItemModal(false)} title={editingItem ? "Edit Case Study" : "Add Case Study"}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await api.savePortfolioItem({
              id: editingItem?.id ?? null,
              project_id: editingItem?.project_id ?? null,
              title: itemForm.title,
              slug: slugify(itemForm.title),
              category: itemForm.category,
              summary: itemForm.summary,
              tech_stack: itemForm.tech_stack.split(",").map((s) => s.trim()).filter(Boolean),
              live_url: itemForm.live_url,
              repo_url: itemForm.repo_url,
              metrics_highlight: itemForm.metrics_highlight,
              featured: itemForm.featured,
              published: itemForm.published,
            });
            setItemModal(false);
            loadAll();
            addToast({ type: "success", title: "Portfolio item saved" });
          }}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-medium mb-1">Title *</label>
              <Input required value={itemForm.title} onChange={(e) => setItemForm({ ...itemForm, title: e.target.value })} />
            </div>
            <div>
              <label className="block font-medium mb-1">Category</label>
              <Input value={itemForm.category} onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Summary</label>
            <Textarea rows={3} value={itemForm.summary} onChange={(e) => setItemForm({ ...itemForm, summary: e.target.value })} />
          </div>
          <div>
            <label className="block font-medium mb-1">Tech Stack (comma-separated)</label>
            <Input value={itemForm.tech_stack} onChange={(e) => setItemForm({ ...itemForm, tech_stack: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block font-medium mb-1">Live URL</label>
              <Input value={itemForm.live_url} onChange={(e) => setItemForm({ ...itemForm, live_url: e.target.value })} />
            </div>
            <div>
              <label className="block font-medium mb-1">Repo URL</label>
              <Input value={itemForm.repo_url} onChange={(e) => setItemForm({ ...itemForm, repo_url: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">Metrics Highlight</label>
            <Input value={itemForm.metrics_highlight} onChange={(e) => setItemForm({ ...itemForm, metrics_highlight: e.target.value })} placeholder="e.g. 99 Lighthouse score, 3x faster checkout" />
          </div>
          <div className="flex gap-4">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={itemForm.featured} onChange={(e) => setItemForm({ ...itemForm, featured: e.target.checked })} />
              Featured
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={itemForm.published} onChange={(e) => setItemForm({ ...itemForm, published: e.target.checked })} />
              Published
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setItemModal(false)}>Cancel</Button>
            <Button type="submit">Save</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
