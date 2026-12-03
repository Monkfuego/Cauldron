import { callAiRaw } from "@/services/ai/provider";
import { api } from "@/services/api";
import type { AppSettings, Project } from "@/types";

export async function buildProjectContextSnapshot(project: Project): Promise<string> {
  const [tasks, milestones, reqs, deliverables, docs, forms, qaLists, activity] =
    await Promise.all([
      api.listTasks(project.id),
      api.listMilestones(project.id),
      api.listRequirements(project.id),
      api.listDeliverables(project.id),
      api.listDocuments(project.id),
      api.listForms(project.id),
      api.listQaChecklists(project.id),
      api.listProjectActivity(project.id),
    ]);

  const submissions = (
    await Promise.all(forms.map((f) => api.listFormSubmissions(f.id)))
  ).flat();

  const confirmedReqs = reqs.filter((r) => r.is_confirmed);
  const unconfirmedReqs = reqs.filter((r) => !r.is_confirmed);

  return JSON.stringify(
    {
      project: {
        name: project.name,
        client: project.client_name,
        status: project.status,
        priority: project.priority,
        deadline: project.deadline,
        progress_percent: project.progress_percent,
        notes: project.notes,
      },
      confirmed_requirements: confirmedReqs.map((r) => ({
        title: r.title,
        priority: r.priority,
        description: r.description,
      })),
      unconfirmed_assumptions: unconfirmedReqs.map((r) => ({
        title: r.title,
        description: r.description,
      })),
      deliverables: deliverables.map((d) => ({
        title: d.title,
        completed: d.is_completed,
      })),
      milestones: milestones.map((m) => ({
        title: m.title,
        status: m.status,
        due_date: m.due_date,
      })),
      tasks_summary: {
        total: tasks.length,
        done: tasks.filter((t) => t.status === "Done").length,
        blocked: tasks.filter((t) => t.status === "Blocked").map((t) => t.title),
        remaining: tasks
          .filter((t) => t.status !== "Done")
          .slice(0, 20)
          .map((t) => ({ title: t.title, status: t.status, priority: t.priority, due: t.due_date })),
      },
      client_form_submissions: submissions.map((s) => ({
        submitted_by: s.submitted_by,
        responses: s.responses_json,
      })),
      approved_documents: docs
        .filter((d) => d.is_approved)
        .map((d) => ({ title: d.title, type: d.doc_type, excerpt: d.content.slice(0, 600) })),
      qa_summary: qaLists.map((q) => ({
        title: q.title,
        passed: q.items.filter((i) => i.status === "Passed").length,
        failed: q.items.filter((i) => i.status === "Failed").length,
        pending: q.items.filter((i) => i.status === "Pending").length,
      })),
      recent_activity: activity.slice(0, 8).map((a) => a.summary),
    },
    null,
    2
  );
}

export async function askProjectAssistant(
  settings: AppSettings,
  project: Project,
  userQuestion: string
): Promise<{ content: string; model: string; tokensUsed: number }> {
  const contextJson = await buildProjectContextSnapshot(project);
  return callAiRaw({
    settings,
    systemPrompt: `You are the context-aware Project Assistant inside Cauldron.
Rules:
1. Base your answer strictly on the provided project context JSON.
2. Clearly distinguish between CONFIRMED project requirements/client responses and UNCONFIRMED assumptions.
3. Never invent client requirements, deadlines, or test results.
4. Be concise, practical, and action-oriented for a solo freelancer.`,
    userPrompt: `Project Context:\n${contextJson}\n\nUser Question:\n${userQuestion}`,
    temperature: 0.2,
  });
}
