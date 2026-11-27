import { z } from "zod";

export const ParsedRequestSchema = z.object({
  project_name: z.string().min(1),
  client_name: z.string().default("New Client"),
  client_company: z.string().default(""),
  summary: z.string().min(1),
  primary_goal: z.string().default(""),
  estimated_budget_inr: z.number().nullable().optional(),
  timeline_hint: z.string().default(""),
});

export const ClassificationSchema = z.object({
  category_ids: z.array(z.string()).min(1),
  rationale: z.string().default(""),
});

export const ExtractedRequirementsSchema = z.object({
  requirements: z.array(
    z.object({
      title: z.string().min(1),
      description: z.string().default(""),
      category: z.string().default("Functional"),
      priority: z.enum(["Must Have", "Should Have", "Nice to Have"]).default("Must Have"),
      is_confirmed: z.boolean().default(false),
    })
  ),
  deliverables: z.array(
    z.object({
      title: z.string().min(1),
      description: z.string().default(""),
      acceptance_criteria: z.string().default(""),
    })
  ),
  constraints: z.array(z.string()).default([]),
  missing_information: z.array(z.string()).default([]),
});

export const ClarificationSchema = z.object({
  questions: z.array(
    z.object({
      id: z.string(),
      question: z.string().min(1),
      why_it_matters: z.string().default(""),
      category: z.string().default("Scope"),
    })
  ),
});

export const PlaybookSelectionSchema = z.object({
  playbook_ids: z.array(z.string()).default([]),
  adaptations: z.array(z.string()).default([]),
});

export const BlueprintSchema = z.object({
  architecture_summary: z.string().default(""),
  tech_stack: z.array(z.string()).default([]),
  phases: z.array(
    z.object({
      name: z.string().min(1),
      goal: z.string().default(""),
      deliverables: z.array(z.string()).default([]),
    })
  ),
  milestones: z.array(
    z.object({
      title: z.string().min(1),
      description: z.string().default(""),
      target_week: z.number().default(1),
    })
  ),
  folder_structure: z.array(z.string()).default([]),
  risks: z.array(z.string()).default([]),
});

export const TaskPlanSchema = z.object({
  tasks: z.array(
    z.object({
      phase_name: z.string().default("General"),
      title: z.string().min(1),
      description: z.string().default(""),
      priority: z.enum(["Low", "Medium", "High", "Urgent"]).default("Medium"),
      estimated_hours: z.number().min(0).default(2),
      depends_on_title: z.string().optional(),
    })
  ),
});

export const FormFieldSchemaZod = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  type: z.enum([
    "text",
    "textarea",
    "number",
    "email",
    "url",
    "select",
    "multiselect",
    "checkbox",
    "radio",
    "date",
    "file",
  ]),
  required: z.boolean().default(false),
  placeholder: z.string().optional(),
  help_text: z.string().optional(),
  options: z.array(z.string()).optional(),
  condition: z
    .object({
      field_key: z.string(),
      operator: z.enum(["equals", "not_equals", "contains"]).default("equals"),
      value: z.string(),
    })
    .optional(),
});

export const DynamicFormSchemaZod = z.object({
  title: z.string().min(1),
  description: z.string().default(""),
  fields: z.array(FormFieldSchemaZod).min(1),
});

export const StarterDocsSchema = z.object({
  documents: z.array(
    z.object({
      title: z.string().min(1),
      doc_type: z.string().default("Brief"),
      filename: z.string().min(1),
      content: z.string().default(""),
    })
  ),
});

export const QAPlanSchema = z.object({
  checklist_title: z.string().min(1),
  checklist_type: z.enum(["Delivery", "QA", "Security"]).default("Delivery"),
  items: z.array(
    z.object({
      title: z.string().min(1),
      description: z.string().default(""),
      expected_result: z.string().default(""),
    })
  ),
});
