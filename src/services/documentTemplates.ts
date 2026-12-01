import type {
  ProjectRequirement,
  ProjectDeliverable,
  StarterFileInput,
  TaskItem,
  QaItem,
} from "@/types";

export interface StarterDocContext {
  projectName: string;
  clientName: string;
  description: string;
  categories: string[];
  requirements: Pick<ProjectRequirement, "title" | "priority" | "is_confirmed">[];
  deliverables: Pick<ProjectDeliverable, "title" | "acceptance_criteria">[];
  tasks: Pick<TaskItem, "phase_name" | "title" | "priority" | "status">[];
  qaItems?: Pick<QaItem, "title" | "expected_result" | "status">[];
  assumptions?: string[];
  clarifications?: { question: string; answer: string }[];
}

export function buildStarterDocuments(ctx: StarterDocContext): StarterFileInput[] {
  const today = new Date().toISOString().slice(0, 10);

  const readme = `# ${ctx.projectName}

**Client:** ${ctx.clientName || "TBD"}  
**Categories:** ${ctx.categories.join(", ") || "General"}  
**Initialized:** ${today} (via Cauldron · by Monkfuego)

## Overview
${ctx.description}

## Deliverables
${ctx.deliverables.length > 0 ? ctx.deliverables.map((d) => `- **${d.title}**${d.acceptance_criteria ? ` — ${d.acceptance_criteria}` : ""}`).join("\n") : "- To be defined"}

## Quick Links
- \`01_Client_Brief.md\` — Confirmed requirements & clarifications
- \`02_Task_Checklist.md\` — Phased execution checklist
- \`03_Testing_Plan.md\` — QA & validation criteria
- \`04_Delivery_Checklist.md\` — Final handover checklist
`;

  const clientBrief = `# Client Brief — ${ctx.projectName}

**Client:** ${ctx.clientName || "TBD"}  
**Date:** ${today}

## Project Summary
${ctx.description}

## Extracted Requirements
${ctx.requirements.length > 0
  ? ctx.requirements
      .map(
        (r) =>
          `- [${r.is_confirmed ? "x" : " "}] **${r.title}** (${r.priority}) — ${
            r.is_confirmed ? "Confirmed" : "Needs Confirmation"
          }`
      )
      .join("\n")
  : "- No requirements recorded yet."}

## Clarifications & Answers
${ctx.clarifications && ctx.clarifications.length > 0
  ? ctx.clarifications
      .map((c) => `### ${c.question}\n**Answer:** ${c.answer || "_Pending client response_"}\n`)
      .join("\n")
  : "_No clarification answers recorded yet._"}

## Assumptions
${ctx.assumptions && ctx.assumptions.length > 0 ? ctx.assumptions.map((a) => `- ${a}`).join("\n") : "- None recorded"}
`;

  const groupedTasks = ctx.tasks.reduce<Record<string, typeof ctx.tasks>>((acc, t) => {
    const key = t.phase_name || "General";
    acc[key] = acc[key] || [];
    acc[key].push(t);
    return acc;
  }, {});

  const taskChecklist = `# Task Checklist — ${ctx.projectName}

${Object.entries(groupedTasks)
  .map(
    ([phase, list]) =>
      `## ${phase}\n${list
        .map((t) => `- [${t.status === "Done" ? "x" : " "}] ${t.title} _(${t.priority})_`)
        .join("\n")}`
  )
  .join("\n\n")}
`;

  const testingPlan = `# Testing & Validation Plan — ${ctx.projectName}

${ctx.qaItems && ctx.qaItems.length > 0
  ? ctx.qaItems
      .map(
        (q, i) =>
          `### ${i + 1}. ${q.title}\n- **Status:** ${q.status}\n- **Expected Result:** ${
            q.expected_result || "Verify behavior works as specified"
          }\n`
      )
      .join("\n")
  : "- [ ] Smoke test all core user flows\n- [ ] Verify edge cases and error handling\n- [ ] Confirm acceptance criteria with client"}
`;

  const deliveryChecklist = `# Delivery & Handover Checklist — ${ctx.projectName}

- [ ] All project tasks completed and reviewed
- [ ] All QA validation checks passed
- [ ] Deliverables packaged and verified
- [ ] Documentation & admin credentials prepared
- [ ] Client walkthrough / demo completed
- [ ] Client sign-off received
- [ ] Final invoice / payment settled
`;

  return [
    { relative_path: "README.md", content: readme },
    { relative_path: "01_Client_Brief.md", content: clientBrief },
    { relative_path: "02_Task_Checklist.md", content: taskChecklist },
    { relative_path: "03_Testing_Plan.md", content: testingPlan },
    { relative_path: "04_Delivery_Checklist.md", content: deliveryChecklist },
  ];
}
