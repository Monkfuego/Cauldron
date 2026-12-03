import type { Playbook, Project, ProjectDeliverable, ProjectRequirement, StarterFileInput } from "@/types";
import { slugify } from "@/utils/format";

export const DEFAULT_PROJECT_FOLDERS = [
  "01_Client_Requirements",
  "02_Research",
  "03_Design",
  "04_Development",
  "05_Testing",
  "06_Delivery",
  "07_Documentation",
  "08_Finance",
];

export function buildProjectInitializations(opts: {
  project: Pick<Project, "id" | "name" | "client_name" | "status" | "priority" | "deadline" | "description" | "agreed_value" | "currency">;
  requirements?: ProjectRequirement[];
  deliverables?: ProjectDeliverable[];
  playbooks?: Playbook[];
}): {
  folderName: string;
  folders: string[];
  files: StarterFileInput[];
} {
  const { project, requirements = [], deliverables = [], playbooks = [] } = opts;
  const folderName = slugify(project.name).replace(/-/g, "_") || "cauldron_project";

  const pbFolders = Array.from(new Set(playbooks.flatMap((p) => p.folder_template)));
  const folders = Array.from(
    new Set([...(pbFolders.length > 0 ? pbFolders : DEFAULT_PROJECT_FOLDERS), ".vscode"])
  );

  const reqLines =
    requirements.length > 0
      ? requirements.map((r) => `- [${r.is_confirmed ? "x" : " "}] **${r.title}** (${r.priority})`).join("\n")
      : "- [ ] Capture & confirm initial client requirements";

  const delLines =
    deliverables.length > 0
      ? deliverables.map((d) => `- [${d.is_completed ? "x" : " "}] ${d.title}`).join("\n")
      : "- [ ] Finalize & deliver core project scope";

  const files: StarterFileInput[] = [
    {
      relative_path: "README.md",
      content: [
        `# ${project.name}`,
        "",
        `- **Client**: ${project.client_name ?? "Unassigned"}`,
        `- **Status**: ${project.status}`,
        `- **Priority**: ${project.priority}`,
        `- **Deadline**: ${project.deadline ?? "Not set"}`,
        `- **Agreed Value**: ${project.currency} ${project.agreed_value}`,
        "",
        "## Overview",
        project.description || "Initialized via Cauldron (by Monkfuego).",
        "",
        "## Workspace Structure",
        ...folders.filter((f) => !f.startsWith(".")).map((f) => `- \`${f}/\``),
        "",
      ].join("\n"),
    },
    {
      relative_path: ".gitignore",
      content: [
        "node_modules/",
        "dist/",
        "build/",
        "target/",
        ".venv/",
        "__pycache__/",
        ".env",
        ".env.*",
        "*.db",
        "*.sqlite",
        ".DS_Store",
        "Thumbs.db",
        "",
      ].join("\n"),
    },
    {
      relative_path: ".vscode/settings.json",
      content: JSON.stringify(
        {
          "editor.formatOnSave": true,
          "files.exclude": {
            "**/.git": true,
            "**/node_modules": true,
          },
        },
        null,
        2
      ),
    },
    {
      relative_path: "cauldron-project.json",
      content: JSON.stringify(
        {
          cauldronProjectId: project.id,
          name: project.name,
          client: project.client_name ?? null,
          status: project.status,
          initializedAt: new Date().toISOString(),
        },
        null,
        2
      ),
    },
    {
      relative_path: "01_Client_Requirements/requirements.md",
      content: `# Requirements\n\n${reqLines}\n`,
    },
    {
      relative_path: "06_Delivery/delivery_checklist.md",
      content: `# Delivery Checklist\n\n${delLines}\n`,
    },
  ];

  return { folderName, folders, files };
}
