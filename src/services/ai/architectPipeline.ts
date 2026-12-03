import { z } from "zod";
import {
  BlueprintSchema,
  ClarificationSchema,
  ClassificationSchema,
  DynamicFormSchemaZod,
  ExtractedRequirementsSchema,
  ParsedRequestSchema,
  PlaybookSelectionSchema,
  QAPlanSchema,
  StarterDocsSchema,
  TaskPlanSchema,
} from "@/schemas/aiSchemas";
import { callAiStructured } from "@/services/ai/provider";
import type {
  AppSettings,
  DynamicFormSchema,
  Playbook,
  ServiceCategory,
} from "@/types";

export interface ArchitectPipelineResult {
  parsed: z.infer<typeof ParsedRequestSchema>;
  classification: z.infer<typeof ClassificationSchema>;
  requirements: z.infer<typeof ExtractedRequirementsSchema>;
  clarifications: z.infer<typeof ClarificationSchema>;
  selectedPlaybooks: z.infer<typeof PlaybookSelectionSchema>;
  blueprint: z.infer<typeof BlueprintSchema>;
  tasks: z.infer<typeof TaskPlanSchema>;
  intakeForm: DynamicFormSchema;
  documents: z.infer<typeof StarterDocsSchema>;
  qaPlan: z.infer<typeof QAPlanSchema>;
  totalTokensUsed: number;
}

export async function runRequestParser(
  settings: AppSettings,
  rawRequest: string
) {
  return callAiStructured(
    {
      settings,
      systemPrompt:
        "You are RequestParser for Cauldron. Parse the freelancer's natural-language client request into structured JSON with keys: project_name, client_name, client_company, summary, primary_goal, estimated_budget_inr (number or null), timeline_hint. Never invent facts not implied by the request.",
      userPrompt: `Client Request:\n"""\n${rawRequest}\n"""`,
    },
    ParsedRequestSchema
  );
}

export async function runProjectClassifier(
  settings: AppSettings,
  rawRequest: string,
  categories: ServiceCategory[]
) {
  const catList = categories.map((c) => `- ${c.id}: ${c.name} (${c.description})`).join("\n");
  return callAiStructured(
    {
      settings,
      systemPrompt:
        "You are ProjectClassifier for Cauldron. Select all matching service category IDs from the provided list. Return JSON: { category_ids: string[], rationale: string }.",
      userPrompt: `Available Categories:\n${catList}\n\nClient Request:\n${rawRequest}`,
    },
    ClassificationSchema
  );
}

export async function runRequirementExtractor(
  settings: AppSettings,
  rawRequest: string
) {
  return callAiStructured(
    {
      settings,
      systemPrompt:
        "You are RequirementExtractor for Cauldron. Extract explicit requirements, deliverables, technical/business constraints, and missing information gaps from the client request. Return JSON matching { requirements: [{title, description, category, priority: 'Must Have'|'Should Have'|'Nice to Have', is_confirmed: boolean}], deliverables: [{title, description, acceptance_criteria}], constraints: string[], missing_information: string[] }.",
      userPrompt: `Client Request:\n${rawRequest}`,
    },
    ExtractedRequirementsSchema
  );
}

export async function runClarificationGenerator(
  settings: AppSettings,
  rawRequest: string,
  missingInfo: string[]
) {
  return callAiStructured(
    {
      settings,
      systemPrompt:
        "You are ClarificationGenerator for Cauldron. Generate concise, high-signal clarification questions for the client to resolve ambiguities. Return JSON: { questions: [{id, question, why_it_matters, category}] }.",
      userPrompt: `Client Request:\n${rawRequest}\n\nDetected Missing Information:\n${missingInfo.join("\n")}`,
    },
    ClarificationSchema
  );
}

export async function runPlaybookSelector(
  settings: AppSettings,
  rawRequest: string,
  categoryIds: string[],
  playbooks: Playbook[]
) {
  const pbList = playbooks
    .map((p) => `- ${p.id} (category: ${p.category_id ?? "general"}): ${p.name} — ${p.description}`)
    .join("\n");
  return callAiStructured(
    {
      settings,
      systemPrompt:
        "You are PlaybookSelector for Cauldron. Pick the most relevant playbook IDs and suggest any workflow adaptations needed for this specific client request. Return JSON: { playbook_ids: string[], adaptations: string[] }.",
      userPrompt: `Categories: ${categoryIds.join(", ")}\nAvailable Playbooks:\n${pbList}\n\nRequest:\n${rawRequest}`,
    },
    PlaybookSelectionSchema
  );
}

export async function runProjectBlueprintGenerator(
  settings: AppSettings,
  rawRequest: string,
  parsedSummary: string,
  playbooks: Playbook[]
) {
  const folderHints = Array.from(
    new Set(playbooks.flatMap((p) => p.folder_template))
  );
  return callAiStructured(
    {
      settings,
      systemPrompt:
        "You are ProjectBlueprintGenerator for Cauldron. Create a practical project blueprint with architecture summary, phases, milestones, risks, and a clean folder structure. Return JSON: { architecture_summary, tech_stack: string[], phases: [{name, goal, deliverables: string[]}], milestones: [{title, description, target_week: number}], folder_structure: string[], risks: string[] }.",
      userPrompt: `Summary: ${parsedSummary}\nRequest: ${rawRequest}\nPlaybook Folder Suggestions: ${JSON.stringify(folderHints)}`,
    },
    BlueprintSchema
  );
}

export async function runTaskGenerator(
  settings: AppSettings,
  rawRequest: string,
  phases: string[]
) {
  return callAiStructured(
    {
      settings,
      systemPrompt:
        "You are TaskGenerator for Cauldron. Break the project into actionable tasks organized by phase. Return JSON: { tasks: [{phase_name, title, description, priority: 'Low'|'Medium'|'High'|'Urgent', estimated_hours: number, depends_on_title?: string}] }.",
      userPrompt: `Phases: ${phases.join(", ")}\nRequest:\n${rawRequest}`,
    },
    TaskPlanSchema
  );
}

export async function runFormSchemaGenerator(
  settings: AppSettings,
  rawRequest: string,
  clarifications: string[]
) {
  return callAiStructured(
    {
      settings,
      systemPrompt:
        "You are FormSchemaGenerator for Cauldron. Generate a client intake form JSON schema tailored to this project. Supported field types: text, textarea, number, email, url, select, multi-select, checkbox, radio, date, file. Optional conditional logic: condition: { field_key, operator: 'equals'|'not_equals'|'contains', value }. Return JSON: { title, description, fields: [{key, label, type, placeholder?, help_text?, required: boolean, options?: string[], condition?: {...}}] }.",
      userPrompt: `Request:\n${rawRequest}\n\nKey Clarifications Needed:\n${clarifications.join("\n")}`,
    },
    DynamicFormSchemaZod
  );
}

export async function runDocumentGenerator(
  settings: AppSettings,
  projectName: string,
  rawRequest: string,
  requirementsSummary: string
) {
  return callAiStructured(
    {
      settings,
      systemPrompt:
        "You are DocumentGenerator for Cauldron. Generate starter Markdown documents (Client Brief, Scope & Architecture, Delivery Checklist). Return JSON: { documents: [{title, doc_type, filename, content}] }.",
      userPrompt: `Project: ${projectName}\nRequest: ${rawRequest}\nRequirements:\n${requirementsSummary}`,
    },
    StarterDocsSchema
  );
}

export async function runQAPlanGenerator(
  settings: AppSettings,
  projectName: string,
  rawRequest: string,
  categoryNames: string[]
) {
  return callAiStructured(
    {
      settings,
      systemPrompt:
        "You are QAPlanGenerator for Cauldron. Generate a thorough QA & Delivery checklist tailored to the project categories and requirements. Return JSON: { checklist_title, checklist_type: 'Delivery'|'QA'|'Security', items: [{title, description, expected_result}] }.",
      userPrompt: `Project: ${projectName}\nCategories: ${categoryNames.join(", ")}\nRequest:\n${rawRequest}`,
    },
    QAPlanSchema
  );
}

export async function runFullArchitectPipeline(
  settings: AppSettings,
  rawRequest: string,
  categories: ServiceCategory[],
  playbooks: Playbook[],
  onStage?: (stage: string) => void
): Promise<ArchitectPipelineResult> {
  let totalTokensUsed = 0;

  onStage?.("Parsing request & classifying service categories...");
  const [parsedRes, classRes, reqRes] = await Promise.all([
    runRequestParser(settings, rawRequest),
    runProjectClassifier(settings, rawRequest, categories),
    runRequirementExtractor(settings, rawRequest),
  ]);
  totalTokensUsed += parsedRes.tokensUsed + classRes.tokensUsed + reqRes.tokensUsed;

  onStage?.("Generating clarification questions & selecting playbooks...");
  const [clarRes, pbRes] = await Promise.all([
    runClarificationGenerator(settings, rawRequest, reqRes.data.missing_information),
    runPlaybookSelector(settings, rawRequest, classRes.data.category_ids, playbooks),
  ]);
  totalTokensUsed += clarRes.tokensUsed + pbRes.tokensUsed;

  const chosenPlaybooks = playbooks.filter((p) => pbRes.data.playbook_ids.includes(p.id));

  onStage?.("Designing project blueprint, tasks, intake form & QA plan...");
  const bpRes = await runProjectBlueprintGenerator(
    settings,
    rawRequest,
    parsedRes.data.summary,
    chosenPlaybooks
  );
  totalTokensUsed += bpRes.tokensUsed;

  const phaseNames = bpRes.data.phases.map((p) => p.name);
  const categoryNames = categories
    .filter((c) => classRes.data.category_ids.includes(c.id))
    .map((c) => c.name);

  const [taskRes, formRes, docRes, qaRes] = await Promise.all([
    runTaskGenerator(settings, rawRequest, phaseNames),
    runFormSchemaGenerator(
      settings,
      rawRequest,
      clarRes.data.questions.map((q) => q.question)
    ),
    runDocumentGenerator(
      settings,
      parsedRes.data.project_name,
      rawRequest,
      reqRes.data.requirements.map((r) => `- ${r.title}: ${r.description}`).join("\n")
    ),
    runQAPlanGenerator(settings, parsedRes.data.project_name, rawRequest, categoryNames),
  ]);
  totalTokensUsed +=
    taskRes.tokensUsed + formRes.tokensUsed + docRes.tokensUsed + qaRes.tokensUsed;

  return {
    parsed: parsedRes.data,
    classification: classRes.data,
    requirements: reqRes.data,
    clarifications: clarRes.data,
    selectedPlaybooks: pbRes.data,
    blueprint: bpRes.data,
    tasks: taskRes.data,
    intakeForm: formRes.data,
    documents: docRes.data,
    qaPlan: qaRes.data,
    totalTokensUsed,
  };
}
