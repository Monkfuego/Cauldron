import { invoke } from "@tauri-apps/api/core";
import type {
  ActivityLog,
  AiMessageRecord,
  Client,
  DashboardStats,
  DocumentRecord,
  Expense,
  FileTreeNode,
  FinanceSummary,
  FormRecord,
  FormSubmission,
  Invoice,
  Milestone,
  Payment,
  Playbook,
  Project,
  ProjectDeliverable,
  ProjectRequirement,
  QaChecklist,
  Quotation,
  ServiceCategory,
  TaskItem,
} from "@/types";

export const api = {
  // Dashboard & Settings
  getDashboardStats: () => invoke<DashboardStats>("get_dashboard_stats"),
  getAppSettings: () => invoke<Record<string, string>>("get_app_settings"),
  updateAppSettings: (settings: Record<string, string>) =>
    invoke<void>("update_app_settings", { settings }),
  backupDatabase: (destinationPath: string) =>
    invoke<string>("backup_database", { destinationPath }),
  exportAllData: () => invoke<string>("export_all_data"),

  // Categories & Projects
  listServiceCategories: () => invoke<ServiceCategory[]>("list_service_categories"),
  createServiceCategory: (name: string, description: string, color: string) =>
    invoke<ServiceCategory>("create_service_category", { name, description, color }),
  listProjects: () => invoke<Project[]>("list_projects"),
  getProject: (projectId: string) => invoke<Project>("get_project", { projectId }),
  createProject: (input: {
    client_id?: string | null;
    name: string;
    description: string;
    raw_request?: string;
    status?: string;
    priority?: string;
    start_date?: string | null;
    deadline?: string | null;
    estimated_budget?: number;
    agreed_value?: number;
    currency?: string;
    folder_path?: string;
    notes?: string;
    blueprint_json?: string;
    category_ids: string[];
  }) => invoke<Project>("create_project", { input }),
  updateProject: (input: {
    id: string;
    client_id: string | null;
    name: string;
    description: string;
    status: string;
    priority: string;
    start_date: string | null;
    deadline: string | null;
    estimated_budget: number;
    agreed_value: number;
    currency: string;
    folder_path: string;
    notes: string;
    category_ids: string[];
  }) => invoke<Project>("update_project", { input }),
  deleteProject: (projectId: string) => invoke<void>("delete_project", { projectId }),

  // Tasks & Milestones
  listTasks: (projectId?: string) => invoke<TaskItem[]>("list_tasks", { projectId: projectId ?? null }),
  createTask: (input: {
    project_id: string;
    milestone_id?: string | null;
    phase_name?: string;
    title: string;
    description?: string;
    status?: string;
    priority?: string;
    due_date?: string | null;
    depends_on_task_id?: string | null;
    estimated_hours?: number;
  }) => invoke<TaskItem>("create_task", { input }),
  updateTaskStatus: (taskId: string, status: string) =>
    invoke<void>("update_task_status", { taskId, status }),
  deleteTask: (taskId: string) => invoke<void>("delete_task", { taskId }),
  listMilestones: (projectId: string) => invoke<Milestone[]>("list_milestones", { projectId }),
  createMilestone: (projectId: string, title: string, description: string, dueDate?: string | null) =>
    invoke<Milestone>("create_milestone", { projectId, title, description, dueDate: dueDate ?? null }),
  updateMilestoneStatus: (milestoneId: string, status: string) =>
    invoke<void>("update_milestone_status", { milestoneId, status }),

  // Requirements, Deliverables, Documents, Activity
  listRequirements: (projectId: string) => invoke<ProjectRequirement[]>("list_requirements", { projectId }),
  createRequirement: (
    projectId: string,
    title: string,
    description: string,
    category: string,
    priority: string,
    isConfirmed: boolean,
    source: string
  ) =>
    invoke<ProjectRequirement>("create_requirement", {
      projectId,
      title,
      description,
      category,
      priority,
      isConfirmed,
      source,
    }),
  toggleRequirementConfirmed: (requirementId: string, isConfirmed: boolean) =>
    invoke<void>("toggle_requirement_confirmed", { requirementId, isConfirmed }),

  listDeliverables: (projectId: string) => invoke<ProjectDeliverable[]>("list_deliverables", { projectId }),
  createDeliverable: (projectId: string, title: string, description: string, acceptanceCriteria: string) =>
    invoke<ProjectDeliverable>("create_deliverable", {
      projectId,
      title,
      description,
      acceptanceCriteria,
    }),
  toggleDeliverableCompleted: (deliverableId: string, isCompleted: boolean) =>
    invoke<void>("toggle_deliverable_completed", { deliverableId, isCompleted }),

  listDocuments: (projectId: string) => invoke<DocumentRecord[]>("list_documents", { projectId }),
  saveDocument: (input: {
    id?: string | null;
    projectId: string;
    title: string;
    docType: string;
    content: string;
    filePath?: string | null;
    isApproved: boolean;
  }) => invoke<DocumentRecord>("save_document", input),
  listProjectActivity: (projectId: string) => invoke<ActivityLog[]>("list_project_activity", { projectId }),
  applyPlaybooksToProject: (projectId: string, playbookIds: string[]) =>
    invoke<number>("apply_playbooks_to_project", { projectId, playbookIds }),

  // Playbooks
  listPlaybooks: () => invoke<Playbook[]>("list_playbooks"),
  savePlaybook: (input: unknown) => invoke<Playbook>("save_playbook", { input }),
  duplicatePlaybook: (playbookId: string) => invoke<Playbook>("duplicate_playbook", { playbookId }),
  deletePlaybook: (playbookId: string) => invoke<void>("delete_playbook", { playbookId }),

  // Clients & Finance
  listClients: () => invoke<Client[]>("list_clients"),
  saveClient: (input: {
    id?: string | null;
    name: string;
    company: string;
    email: string;
    phone: string;
    website: string;
    notes: string;
    status: string;
    lead_source: string;
  }) => invoke<Client>("save_client", { input }),
  deleteClient: (clientId: string) => invoke<void>("delete_client", { clientId }),
  listQuotations: (projectId?: string) =>
    invoke<Quotation[]>("list_quotations", { projectId: projectId ?? null }),
  createQuotation: (input: {
    projectId: string;
    clientId: string | null;
    title: string;
    amount: number;
    currency: string;
    status: string;
    validUntil: string | null;
    notes: string;
  }) => invoke<Quotation>("create_quotation", input),
  listInvoices: (projectId?: string) =>
    invoke<Invoice[]>("list_invoices", { projectId: projectId ?? null }),
  createInvoice: (input: {
    projectId: string;
    clientId: string | null;
    title: string;
    amount: number;
    currency: string;
    status: string;
    issueDate: string;
    dueDate: string | null;
    notes: string;
  }) => invoke<Invoice>("create_invoice", input),
  listPayments: (projectId?: string) =>
    invoke<Payment[]>("list_payments", { projectId: projectId ?? null }),
  recordPayment: (input: {
    projectId: string;
    invoiceId: string | null;
    clientId: string | null;
    amount: number;
    currency: string;
    paymentType: string;
    paymentMethod: string;
    referenceNumber: string;
    paidAt: string;
    notes: string;
  }) => invoke<Payment>("record_payment", input),
  listExpenses: (projectId?: string) =>
    invoke<Expense[]>("list_expenses", { projectId: projectId ?? null }),
  recordExpense: (input: {
    projectId: string | null;
    title: string;
    category: string;
    amount: number;
    currency: string;
    incurredAt: string;
    notes: string;
  }) => invoke<Expense>("record_expense", input),
  getFinanceSummary: () => invoke<FinanceSummary>("get_finance_summary"),

  // Forms & QA
  listForms: (projectId?: string) => invoke<FormRecord[]>("list_forms", { projectId: projectId ?? null }),
  saveForm: (input: {
    id?: string | null;
    projectId: string | null;
    title: string;
    description: string;
    status: string;
    schemaJson: string;
  }) => invoke<FormRecord>("save_form", input),
  duplicateForm: (formId: string) => invoke<FormRecord>("duplicate_form", { formId }),
  submitFormResponse: (input: {
    formId: string;
    projectId: string | null;
    submittedBy: string;
    responsesJson: string;
    unansweredKeysJson: string;
  }) => invoke<FormSubmission>("submit_form_response", input),
  listFormSubmissions: (formId: string) => invoke<FormSubmission[]>("list_form_submissions", { formId }),
  listQaChecklists: (projectId: string) => invoke<QaChecklist[]>("list_qa_checklists", { projectId }),
  createQaChecklist: (
    projectId: string,
    title: string,
    checklistType: string,
    items: { title: string; description: string; expected_result: string }[]
  ) => invoke<QaChecklist>("create_qa_checklist", { projectId, title, checklistType, items }),
  updateQaItem: (itemId: string, status: string, actualResult: string) =>
    invoke<void>("update_qa_item", { itemId, status, actualResult }),

  // AI & Filesystem
  setAiApiKey: (provider: string, apiKey: string) => invoke<void>("set_ai_api_key", { provider, apiKey }),
  checkAiApiKey: (provider: string) => invoke<boolean>("check_ai_api_key", { provider }),
  testAiConnection: (provider: string, model: string, baseUrl: string) =>
    invoke<string>("test_ai_connection", { provider, model, baseUrl }),
  runAiCompletion: (req: {
    provider: string;
    model: string;
    base_url: string;
    system_prompt: string;
    user_prompt: string;
    temperature?: number;
    json_mode: boolean;
  }) => invoke<{ content: string; model: string; tokens_used: number }>("run_ai_completion", { req }),
  listProjectAiMessages: (projectId: string) =>
    invoke<AiMessageRecord[]>("list_project_ai_messages", { projectId }),
  saveProjectAiMessage: (
    projectId: string,
    role: string,
    content: string,
    tokensUsed: number,
    model: string
  ) => invoke<AiMessageRecord>("save_project_ai_message", { projectId, role, content, tokensUsed, model }),
  previewProjectWorkspace: (
    workspaceRoot: string,
    projectFolderName: string,
    folders: string[],
    files: { relative_path: string; content: string }[]
  ) =>
    invoke<{ project_folder_path: string; nodes: FileTreeNode[] }>("preview_project_workspace", {
      workspaceRoot,
      projectFolderName,
      folders,
      files,
    }),
  createProjectWorkspace: (
    projectId: string,
    workspaceRoot: string,
    projectFolderName: string,
    folders: string[],
    files: { relative_path: string; content: string }[],
    overwriteExisting: boolean
  ) =>
    invoke<{
      project_folder_path: string;
      created_dirs: string[];
      created_files: string[];
      skipped_existing_files: string[];
    }>("create_project_workspace_cmd", {
      projectId,
      workspaceRoot,
      projectFolderName,
      folders,
      files,
      overwriteExisting,
    }),
  listProjectFiles: (projectFolder: string) =>
    invoke<FileTreeNode[]>("list_project_files_cmd", { projectFolder }),
  openProjectFolder: (folderPath: string) => invoke<void>("open_project_folder", { folderPath }),
  checkCloudCliStatus: () =>
    invoke<Record<string, { installed: boolean; version: string }>>("check_cloud_cli_status"),
};
