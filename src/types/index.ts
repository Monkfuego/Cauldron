export type ProjectStatus =
  | "Lead"
  | "Discovery"
  | "Proposal"
  | "Approved"
  | "In Progress"
  | "On Hold"
  | "Review"
  | "Delivered"
  | "Completed"
  | "Cancelled";

export const PROJECT_STATUSES: ProjectStatus[] = [
  "Lead",
  "Discovery",
  "Proposal",
  "Approved",
  "In Progress",
  "On Hold",
  "Review",
  "Delivered",
  "Completed",
  "Cancelled",
];

export type ClientStatus =
  | "Lead"
  | "Contacted"
  | "Qualified"
  | "Proposal Sent"
  | "Negotiation"
  | "Active"
  | "Completed"
  | "Lost";

export const CLIENT_STATUSES: ClientStatus[] = [
  "Lead",
  "Contacted",
  "Qualified",
  "Proposal Sent",
  "Negotiation",
  "Active",
  "Completed",
  "Lost",
];

export type TaskStatus = "Todo" | "In Progress" | "Blocked" | "Review" | "Done";
export const TASK_STATUSES: TaskStatus[] = ["Todo", "In Progress", "Blocked", "Review", "Done"];

export type Priority = "Low" | "Medium" | "High" | "Urgent";
export const PRIORITIES: Priority[] = ["Low", "Medium", "High", "Urgent"];

export interface ServiceCategory {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  is_system: boolean;
  created_at: string;
}

export interface Client {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  website: string;
  notes: string;
  status: ClientStatus;
  lead_source: string;
  created_at: string;
  updated_at: string;
}

export interface Project {
  id: string;
  client_id: string | null;
  client_name?: string | null;
  name: string;
  description: string;
  raw_request: string;
  status: ProjectStatus;
  priority: Priority;
  start_date: string | null;
  deadline: string | null;
  estimated_budget: number;
  agreed_value: number;
  currency: string;
  folder_path: string;
  notes: string;
  blueprint_json: string;
  category_ids: string[];
  progress_percent: number;
  total_tasks: number;
  completed_tasks: number;
  created_at: string;
  updated_at: string;
}

export interface ProjectRequirement {
  id: string;
  project_id: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  is_confirmed: boolean;
  source: string;
  created_at: string;
}

export interface ProjectDeliverable {
  id: string;
  project_id: string;
  title: string;
  description: string;
  acceptance_criteria: string;
  is_completed: boolean;
  due_date: string | null;
  created_at: string;
}

export interface Milestone {
  id: string;
  project_id: string;
  title: string;
  description: string;
  due_date: string | null;
  status: "Pending" | "In Progress" | "Completed";
  sort_order: number;
  created_at: string;
}

export interface TaskItem {
  id: string;
  project_id: string;
  project_name?: string | null;
  milestone_id: string | null;
  phase_name: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  due_date: string | null;
  depends_on_task_id: string | null;
  estimated_hours: number;
  sort_order: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlaybookPhase {
  id: string;
  playbook_id: string;
  name: string;
  description: string;
  sort_order: number;
}

export interface PlaybookTask {
  id: string;
  playbook_id: string;
  phase_id: string | null;
  title: string;
  description: string;
  priority: Priority;
  estimated_hours: number;
  depends_on_title: string;
  sort_order: number;
}

export interface Playbook {
  id: string;
  category_id: string | null;
  category_name?: string | null;
  name: string;
  description: string;
  folder_template: string[];
  required_client_info: string[];
  required_documents: string[];
  quality_standards: string[];
  deliverables: string[];
  completion_criteria: string[];
  phases: PlaybookPhase[];
  tasks: PlaybookTask[];
  is_system: boolean;
  created_at: string;
  updated_at: string;
}

export type FormFieldType =
  | "text"
  | "textarea"
  | "number"
  | "email"
  | "url"
  | "select"
  | "multiselect"
  | "checkbox"
  | "radio"
  | "date"
  | "file";

export interface FormFieldCondition {
  field_key: string;
  operator: "equals" | "not_equals" | "contains";
  value: string;
}

export interface DynamicFormField {
  key: string;
  label: string;
  type: FormFieldType;
  placeholder?: string;
  help_text?: string;
  required?: boolean;
  options?: string[];
  condition?: FormFieldCondition;
}

export interface DynamicFormSchema {
  title: string;
  description: string;
  fields: DynamicFormField[];
}

export interface FormRecord {
  id: string;
  project_id: string | null;
  title: string;
  description: string;
  status: "Draft" | "Sent" | "Completed";
  schema_json: string;
  submission_count: number;
  created_at: string;
  updated_at: string;
}

export interface FormSubmission {
  id: string;
  form_id: string;
  project_id: string | null;
  submitted_by: string;
  responses_json: string;
  unanswered_keys_json: string;
  submitted_at: string;
}

export interface DocumentRecord {
  id: string;
  project_id: string;
  title: string;
  doc_type: string;
  content: string;
  file_path: string;
  is_approved: boolean;
  created_at: string;
  updated_at: string;
}

export interface Quotation {
  id: string;
  project_id: string;
  client_id: string | null;
  quote_number: string;
  title: string;
  amount: number;
  currency: string;
  status: "Draft" | "Sent" | "Accepted" | "Rejected" | "Expired";
  valid_until: string | null;
  line_items_json: string;
  notes: string;
  created_at: string;
}

export interface Invoice {
  id: string;
  project_id: string;
  client_id: string | null;
  invoice_number: string;
  title: string;
  amount: number;
  currency: string;
  status: "Draft" | "Sent" | "Partially Paid" | "Paid" | "Overdue" | "Cancelled";
  issue_date: string;
  due_date: string | null;
  line_items_json: string;
  notes: string;
  created_at: string;
}

export interface Payment {
  id: string;
  project_id: string;
  project_name?: string | null;
  invoice_id: string | null;
  client_id: string | null;
  amount: number;
  currency: string;
  payment_type: "Advance" | "Installment" | "Final" | "Refund";
  payment_method: string;
  reference_number: string;
  paid_at: string;
  notes: string;
  created_at: string;
}

export interface Expense {
  id: string;
  project_id: string | null;
  title: string;
  category: string;
  amount: number;
  currency: string;
  incurred_at: string;
  notes: string;
  created_at: string;
}

export interface QaItem {
  id: string;
  checklist_id: string;
  title: string;
  description: string;
  expected_result: string;
  actual_result: string;
  status: "Pending" | "Passed" | "Failed" | "Skipped";
  sort_order: number;
}

export interface QaChecklist {
  id: string;
  project_id: string;
  title: string;
  checklist_type: string;
  items: QaItem[];
  created_at: string;
}

export interface ActivityLog {
  id: string;
  project_id: string | null;
  client_id: string | null;
  entity_type: string;
  entity_id: string;
  action: string;
  summary: string;
  created_at: string;
}

export interface DashboardStats {
  active_projects: number;
  total_projects: number;
  tasks_due_today: number;
  overdue_tasks: number;
  awaiting_client_projects: number;
  pending_payments_total: number;
  monthly_collected_revenue: number;
  monthly_expenses: number;
  default_currency: string;
  status_breakdown: { status: string; count: number }[];
  upcoming_deadlines: Project[];
  recent_activity: ActivityLog[];
}

export interface FinanceSummary {
  expected_revenue: number;
  contracted_revenue: number;
  invoiced_revenue: number;
  collected_revenue: number;
  total_expenses: number;
  net_profit: number;
  outstanding_payments: number;
  currency: string;
  monthly_revenue: { month: string; amount: number }[];
  monthly_expenses: { month: string; amount: number }[];
  revenue_by_category: { category_name: string; amount: number }[];
  revenue_by_client: { client_name: string; agreed_value: number; collected_amount: number }[];
}

export interface AppSettings {
  theme: "dark" | "light";
  default_currency: string;
  workspace_root: string;
  ai_provider: "openai" | "anthropic" | "gemini" | "openrouter" | "openai_compatible";
  ai_model: string;
  ai_base_url: string;
  confirm_before_external_ai: boolean;
  sidebar_collapsed: boolean;
  discord_rpc_enabled?: boolean;
  discord_client_id?: string;
}

export interface FileTreeNode {
  name: string;
  relative_path: string;
  is_dir: boolean;
  exists: boolean;
}

export interface StarterFileInput {
  relative_path: string;
  content: string;
}

export interface WorkspaceCreationResult {
  project_folder_path: string;
  created_dirs: string[];
  created_files: string[];
  skipped_existing_files: string[];
}

export interface AiMessageRecord {
  id: string;
  conversation_id: string;
  role: "system" | "user" | "assistant";
  content: string;
  tokens_used: number;
  model: string;
  created_at: string;
}

export interface PortfolioItem {
  id: string;
  project_id: string | null;
  title: string;
  slug: string;
  category: string;
  summary: string;
  tech_stack: string[];
  live_url: string;
  repo_url: string;
  metrics_highlight: string;
  featured: boolean;
  published: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export type AppRoute =
  | "dashboard"
  | "architect"
  | "code_studio"
  | "frontend_studio"
  | "projects"
  | "project_detail"
  | "playbooks"
  | "forms"
  | "clients"
  | "finance"
  | "ml_lab"
  | "testing_lab"
  | "database_hub"
  | "hosting_portfolio"
  | "architecture_board"
  | "infra_hub"
  | "github_hub"
  | "llm_agents"
  | "mobile_desktop"
  | "auth_billing"
  | "cicd_iac"
  | "openapi_mock"
  | "env_vault"
  | "terminal"
  | "settings";
