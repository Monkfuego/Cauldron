import { z } from "zod";

export const ParsedRequestSchema = z.object({
  project_title: z.string().min(1),
  summary: z.string().min(1),
  client_name: z.string().default("New Client"),
  client_company: z.string().default(""),
  target_domain: z.string().default(""),
  constraints: z.array(z.string()).default([]),
  estimated_complexity: z.enum(["Low", "Medium", "High", "Enterprise"]).default("Medium"),
});

export type ParsedRequest = z.infer<typeof ParsedRequestSchema>;

export const ExtractedRequirementItemSchema = z.object({
  title: z.string().min(1),
  description: z.string().default(""),
  category: z.enum(["Functional", "Non-Functional", "Technical", "Content", "Compliance"]).default("Functional"),
  priority: z.enum(["Must Have", "Should Have", "Nice to Have"]).default("Must Have"),
  is_confirmed: z.boolean().default(false),
});

export const ExtractedRequirementsSchema = z.object({
  requirements: z.array(ExtractedRequirementItemSchema).min(1),
  deliverables: z.array(
    z.object({
      title: z.string().min(1),
      description: z.string().default(""),
      acceptance_criteria: z.string().default(""),
    })
  ).default([]),
  missing_information: z.array(z.string()).default([]),
});

export type ExtractedRequirements = z.infer<typeof ExtractedRequirementsSchema>;

export const ProjectClassificationSchema = z.object({
  category_slugs: z.array(z.string()).min(1),
  reasoning: z.string().default(""),
  recommended_playbook_ids: z.array(z.string()).default([]),
});

export type ProjectClassification = z.infer<typeof ProjectClassificationSchema>;

export const ClarificationQuestionsSchema = z.object({
  questions: z.array(
    z.object({
      id: z.string(),
      question: z.string().min(1),
      why_needed: z.string().default(""),
      impact_area: z.string().default("Scope"),
      suggested_default: z.string().default(""),
    })
  ),
});

export type ClarificationQuestions = z.infer<typeof ClarificationQuestionsSchema>;

export const ProjectBlueprintSchema = z.object({
  project_name: z.string().min(1),
  description: z.string().min(1),
  estimated_duration_weeks: z.number().min(1).default(4),
  phases: z.array(
    z.object({
      name: z.string().min(1),
      description: z.string().default(""),
      tasks: z.array(
        z.object({
          title: z.string().min(1),
          description: z.string().default(""),
          priority: z.enum(["Low", "Medium", "High", "Urgent"]).default("Medium"),
          estimated_hours: z.number().min(0).default(2),
          depends_on_title: z.string().optional(),
        })
      ),
    })
  ).min(1),
  milestones: z.array(
    z.object({
      title: z.string().min(1),
      description: z.string().default(""),
      offset_days: z.number().min(1).default(14),
    })
  ).default([]),
  folder_structure: z.array(z.string()).default([]),
  assumptions: z.array(z.string()).default([]),
});

export type ProjectBlueprint = z.infer<typeof ProjectBlueprintSchema>;

export const DynamicFormFieldSchema = z.object({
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
  placeholder: z.string().optional(),
  help_text: z.string().optional(),
  required: z.boolean().optional().default(false),
  options: z.array(z.string()).optional(),
  condition: z
    .object({
      field_key: z.string(),
      operator: z.enum(["equals", "not_equals", "contains"]),
      value: z.string(),
    })
    .optional(),
});

export const DynamicFormSchemaZod = z.object({
  title: z.string().min(1),
  description: z.string().default(""),
  fields: z.array(DynamicFormFieldSchema).min(1),
});

export type DynamicFormOutput = z.infer<typeof DynamicFormSchemaZod>;

export const QaPlanSchema = z.object({
  title: z.string().min(1),
  items: z.array(
    z.object({
      title: z.string().min(1),
      description: z.string().default(""),
      expected_result: z.string().default(""),
    })
  ).min(1),
});

export type QaPlanOutput = z.infer<typeof QaPlanSchema>;
