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
  PortfolioItem,
  Project,
  ProjectDeliverable,
  ProjectRequirement,
  QaChecklist,
  Quotation,
  ServiceCategory,
  TaskItem,
} from "@/types";

let cliStatusCache: Record<string, { installed: boolean; version: string }> | null = null;
let cliStatusCacheAt = 0;
let cliStatusInflight: Promise<Record<string, { installed: boolean; version: string }>> | null = null;

export const api = {
  // Dashboard & Settings
  getDashboardStats: () => invoke<DashboardStats>("get_dashboard_stats"),
  getLiveExchangeRates: (forceRefresh = false) =>
    invoke<{ base: string; rates: Record<string, number>; source: string; updated_at: string }>(
      "get_live_exchange_rates",
      { forceRefresh }
    ),
  getLiveTechNews: (forceRefresh = false) =>
    invoke<{
      items: {
        id: string;
        title: string;
        url: string;
        source: string;
        category: string;
        score: number;
        comments: number;
        published_at: string;
      }[];
      updated_at: string;
      cached: boolean;
    }>("get_live_tech_news", { forceRefresh }),
  getLiveMarketQuotes: (forceRefresh = false) =>
    invoke<{
      quotes: {
        symbol: string;
        name: string;
        price: number;
        change: number;
        change_percent: number;
        currency: string;
      }[];
      updated_at: string;
      cached: boolean;
    }>("get_live_market_quotes", { forceRefresh }),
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
  getAiUsageSummary: () =>
    invoke<{
      total_calls: number;
      total_tokens: number;
      by_model: {
        provider: string;
        model: string;
        calls: number;
        total_tokens: number;
        last_used_at: string;
      }[];
    }>("get_ai_usage_summary"),
  runAiCompletion: (req: {
    provider: string;
    model: string;
    base_url: string;
    system_prompt: string;
    user_prompt: string;
    temperature?: number;
    json_mode: boolean;
    images?: { mime_type: string; data_base64: string }[];
  }) => invoke<{ content: string; model: string; tokens_used: number }>("run_ai_completion", { req }),
  listProviderModels: (provider: string, baseUrl: string) =>
    invoke<string[]>("list_provider_models", { provider, baseUrl }),
  generateImageToWorkspace: (
    prompt: string,
    workspaceFolder?: string | null,
    relativePath?: string | null,
    preferredProvider?: string | null
  ) =>
    invoke<{
      model_used: string;
      mime_type: string;
      saved_path: string;
      relative_path: string;
      data_url: string;
    }>("generate_image_to_workspace", {
      prompt,
      workspaceFolder: workspaceFolder ?? null,
      relativePath: relativePath ?? null,
      preferredProvider: preferredProvider ?? null,
    }),
  saveBase64AssetToWorkspace: (
    workspaceFolder: string,
    relativePath: string,
    base64Payload: string,
  ) =>
    invoke<string>("save_base64_asset_to_workspace", {
      workspaceFolder,
      relativePath,
      base64Payload,
    }),
  openStandalonePreviewWindow: (
    title: string,
    target: string,
    isUrl: boolean,
    width?: number,
    height?: number,
  ) =>
    invoke<void>("open_standalone_preview_window", {
      title,
      target,
      isUrl,
      width: width ?? null,
      height: height ?? null,
    }),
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
  readProjectFile: (folderPath: string, relativePath: string) =>
    invoke<string>("read_project_file_cmd", { folderPath, relativePath }),
  getDefaultWorkspaceRoot: () => invoke<string>("get_default_workspace_root"),
  openProjectFolder: (folderPath: string) => invoke<void>("open_project_folder", { folderPath }),
  openInEditor: (folderPath: string, editor: "antigravity" | "vscode") =>
    invoke<void>("open_in_editor", { folderPath, editor }),
  checkCloudCliStatus: async (force = false) => {
    const now = Date.now();
    if (!force && cliStatusCache && now - cliStatusCacheAt < 60_000) {
      return cliStatusCache;
    }
    if (!cliStatusInflight || force) {
      cliStatusInflight = invoke<Record<string, { installed: boolean; version: string }>>(
        "check_cloud_cli_status"
      )
        .then((res) => {
          cliStatusCache = res;
          cliStatusCacheAt = Date.now();
          return res;
        })
        .finally(() => {
          cliStatusInflight = null;
        });
    }
    return cliStatusInflight;
  },
  executeHttpRequest: (req: {
    method: string;
    url: string;
    headers: Record<string, string>;
    body?: string | null;
    timeout_ms?: number;
  }) =>
    invoke<{
      status: number;
      status_text: string;
      duration_ms: number;
      size_bytes: number;
      headers: Record<string, string>;
      body: string;
    }>("execute_http_request", { req }),
  runProjectTestCommand: (folderPath: string, runner: string, args: string[]) =>
    invoke<{
      exit_code: number;
      success: boolean;
      stdout: string;
      stderr: string;
      duration_ms: number;
    }>("run_project_test_command", { folderPath, runner, args }),

  // Time Tracking, AI Usage, Git, Cloud (GCP/OCI), Read-only SQL
  listTaskTimeLogs: (projectId: string) =>
    invoke<
      {
        id: string;
        task_id: string;
        project_id: string;
        duration_minutes: number;
        notes: string;
        logged_at: string;
      }[]
    >("list_task_time_logs", { projectId }),
  logTaskTime: (taskId: string, projectId: string, durationMinutes: number, notes: string) =>
    invoke<{
      id: string;
      task_id: string;
      project_id: string;
      duration_minutes: number;
      notes: string;
      logged_at: string;
    }>("log_task_time", { taskId, projectId, durationMinutes, notes }),
  getProjectAiUsage: (projectId: string) =>
    invoke<{ total_tokens: number; message_count: number }>("get_project_ai_usage", { projectId }),
  getProjectGitStatus: (folderPath: string) =>
    invoke<{
      is_repo: boolean;
      branch: string;
      dirty_files: string[];
      recent_commits: { hash: string; author: string; date: string; message: string }[];
    }>("get_project_git_status", { folderPath }),
  getProjectCloudConfig: (projectId: string) =>
    invoke<{
      project_id: string;
      provider: string;
      account_or_profile: string;
      project_or_compartment_id: string;
      region: string;
      notes: string;
      updated_at: string;
    }>("get_project_cloud_config", { projectId }),
  saveProjectCloudConfig: (input: {
    projectId: string;
    provider: string;
    accountOrProfile: string;
    projectOrCompartmentId: string;
    region: string;
    notes: string;
  }) =>
    invoke<{
      project_id: string;
      provider: string;
      account_or_profile: string;
      project_or_compartment_id: string;
      region: string;
      notes: string;
      updated_at: string;
    }>("save_project_cloud_config", input),
  runCloudReadonlyCommand: (provider: string, action: string, targetId: string, region: string) =>
    invoke<{
      command_label: string;
      success: boolean;
      stdout: string;
      stderr: string;
    }>("run_cloud_readonly_command", { provider, action, targetId, region }),
  runReadonlySqliteQuery: (sql: string) =>
    invoke<{ columns: string[]; rows: string[][] }>("run_readonly_sqlite_query", { sql }),
  writeProjectFilesBatch: (
    folderPath: string,
    files: { relative_path: string; content: string }[],
    overwriteExisting: boolean
  ) =>
    invoke<{
      project_folder_path: string;
      created_dirs: string[];
      created_files: string[];
      skipped_existing_files: string[];
    }>("write_project_files_batch", { folderPath, files, overwriteExisting }),
  createProjectFolder: (folderPath: string, relativePath: string) =>
    invoke<void>("create_project_folder", { folderPath, relativePath }),
  renameProjectPath: (folderPath: string, oldRelativePath: string, newRelativePath: string) =>
    invoke<void>("rename_project_path", { folderPath, oldRelativePath, newRelativePath }),
  deleteProjectPath: (folderPath: string, relativePath: string) =>
    invoke<void>("delete_project_path", { folderPath, relativePath }),
  listPortfolioItems: () => invoke<PortfolioItem[]>("list_portfolio_items"),
  savePortfolioItem: (input: {
    id?: string | null;
    project_id?: string | null;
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
  }) => invoke<PortfolioItem>("save_portfolio_item", { input }),
  deletePortfolioItem: (id: string) => invoke<void>("delete_portfolio_item", { id }),
  runHostingCommand: (folderPath: string, provider: string, action: string) =>
    invoke<{ command_label: string; success: boolean; stdout: string; stderr: string }>(
      "run_hosting_command",
      { folderPath, provider, action }
    ),
  installCliTool: (tool: string) =>
    invoke<{
      command_label: string;
      exit_code: number;
      success: boolean;
      stdout: string;
      stderr: string;
      duration_ms: number;
    }>("install_cli_tool", { tool }),
  runUserTerminalCommand: (shell: "powershell" | "cmd" | "gitbash" | "zsh", cwd: string, command: string) =>
    invoke<{
      command_label: string;
      exit_code: number;
      success: boolean;
      stdout: string;
      stderr: string;
      duration_ms: number;
    }>("run_user_terminal_command", { shell, cwd, command }),
  launchExternalTerminal: (shell: "powershell" | "cmd" | "gitbash" | "zsh", cwd: string) =>
    invoke<void>("launch_external_terminal", { shell, cwd }),
  checkLocalLlamaStatus: () =>
    invoke<{
      ollama_installed: boolean;
      server_running: boolean;
      version: string;
      installed_models: string[];
    }>("check_local_llama_status"),
  installLocalLlamaModel: (modelTag: string) =>
    invoke<string>("install_local_llama_model", { modelTag }),
  checkOpenClawStatus: () =>
    invoke<{
      installed: boolean;
      version: string;
      gateway_running: boolean;
      gateway_output: string;
      mcp_tools: string[];
      openrouter_configured: boolean;
    }>("check_openclaw_status"),
  installOpenClawCli: () =>
    invoke<{
      success: boolean;
      exit_code: number;
      command: string;
      stdout: string;
      stderr: string;
    }>("install_openclaw_cli"),
  onboardOpenClawOpenRouter: (apiKey?: string | null, model?: string | null) =>
    invoke<{
      success: boolean;
      exit_code: number;
      command: string;
      stdout: string;
      stderr: string;
    }>("onboard_openclaw_openrouter", { apiKey: apiKey ?? null, model: model ?? null }),
  controlOpenClawGateway: (action: "start" | "stop" | "restart" | "status" | "health" | "probe" | "install" | "doctor") =>
    invoke<{
      success: boolean;
      exit_code: number;
      command: string;
      stdout: string;
      stderr: string;
    }>("control_openclaw_gateway", { action }),
  runOpenClawCli: (args: string, workingDir?: string | null) =>
    invoke<{
      success: boolean;
      exit_code: number;
      command: string;
      stdout: string;
      stderr: string;
    }>("run_openclaw_cli", { args, workingDir: workingDir ?? null }),
  runOpenClawAgent: (message: string, profile?: string | null, workingDir?: string | null) =>
    invoke<{
      success: boolean;
      exit_code: number;
      command: string;
      stdout: string;
      stderr: string;
    }>("run_openclaw_agent", { message, profile: profile ?? null, workingDir: workingDir ?? null }),
  runLocalLlamaGate: (modelTag: string, prompt: string, historySummary: string) =>
    invoke<{
      used_local_llama: boolean;
      intent: "chat" | "build";
      reply?: string;
      model: string;
    }>("run_local_llama_gate", { modelTag, prompt, historySummary }),
  webSearchLive: (query: string) =>
    invoke<{ title: string; url: string; snippet: string }[]>("web_search_live", { query }),
  listWorkflowBoards: () =>
    invoke<
      {
        id: string;
        project_id: string | null;
        name: string;
        description: string;
        nodes_json: string;
        edges_json: string;
        last_analysis_json: string;
        created_at: string;
        updated_at: string;
      }[]
    >("list_workflow_boards"),
  saveWorkflowBoard: (input: {
    id?: string | null;
    projectId: string | null;
    name: string;
    description: string;
    nodesJson: string;
    edgesJson: string;
    lastAnalysisJson: string;
  }) =>
    invoke<{
      id: string;
      project_id: string | null;
      name: string;
      description: string;
      nodes_json: string;
      edges_json: string;
      last_analysis_json: string;
      created_at: string;
      updated_at: string;
    }>("save_workflow_board", input),
  deleteWorkflowBoard: (id: string) => invoke<void>("delete_workflow_board", { id }),
  listProjectEnvVars: (projectId: string) =>
    invoke<
      {
        id: string;
        project_id: string;
        environment: "dev" | "staging" | "prod";
        var_key: string;
        var_value: string;
        is_secret: boolean;
        updated_at: string;
      }[]
    >("list_project_env_vars", { projectId }),
  saveProjectEnvVar: (input: {
    projectId: string;
    environment: "dev" | "staging" | "prod";
    varKey: string;
    varValue: string;
    isSecret: boolean;
  }) => invoke<void>("save_project_env_var", input),
  deleteProjectEnvVar: (id: string) => invoke<void>("delete_project_env_var", { id }),
  startMockServer: (
    port: number,
    endpoints: { method: string; path: string; status: number; body: string }[]
  ) => invoke<string>("start_mock_server", { port, endpoints }),
  stopMockServer: () => invoke<void>("stop_mock_server"),
  getMockServerStatus: () => invoke<string | null>("get_mock_server_status"),
  runInfraReadonlyCommand: (
    action:
      | "docker_ps"
      | "docker_images"
      | "docker_compose_ps"
      | "docker_compose_up"
      | "docker_compose_down"
      | "kubectl_context"
      | "kubectl_nodes"
      | "kubectl_pods"
      | "kubectl_svc"
      | "kubectl_events",
    folderPath = ""
  ) =>
    invoke<{ command_label: string; success: boolean; stdout: string; stderr: string }>(
      "run_infra_readonly_command",
      { action, folderPath }
    ),
  runTerraformCommand: (
    action: "version" | "init" | "fmt" | "validate" | "plan" | "apply" | "destroy" | "output" | "state_list",
    folderPath = ""
  ) =>
    invoke<{ command_label: string; success: boolean; stdout: string; stderr: string }>(
      "run_terraform_command",
      { action, folderPath }
    ),
  setDiscordPresence: (clientId: string, details: string, state: string, largeImage?: string) =>
    invoke<boolean>("set_discord_presence", { clientId, details, state, largeImage }),
  clearDiscordPresence: () => invoke<void>("clear_discord_presence"),
  // Billing & Payment Links
  setBillingCredentials: (provider: "cashfree" | "razorpay" | "stripe" | "resend", secretValue: string) =>
    invoke<void>("set_billing_credentials", { provider, secretValue }),
  checkBillingCredentials: (provider: "cashfree" | "razorpay" | "stripe" | "resend") =>
    invoke<boolean>("check_billing_credentials", { provider }),
  listPaymentLinks: (projectId?: string) =>
    invoke<
      {
        id: string;
        project_id: string | null;
        project_name: string | null;
        client_id: string | null;
        provider: "cashfree" | "razorpay" | "stripe";
        external_id: string;
        short_url: string;
        amount: number;
        currency: string;
        description: string;
        customer_name: string;
        customer_email: string;
        status: string;
        recorded_payment_id: string | null;
        created_at: string;
        updated_at: string;
      }[]
    >("list_payment_links", { projectId: projectId ?? null }),
  createPaymentLink: (input: {
    project_id: string | null;
    client_id: string | null;
    provider: "cashfree" | "razorpay" | "stripe";
    amount: number;
    currency: string;
    description: string;
    customer_name: string;
    customer_email: string;
  }) =>
    invoke<{
      id: string;
      short_url: string;
      status: string;
      external_id: string;
    }>("create_payment_link", { input }),
  checkPaymentLinkStatus: (linkId: string) =>
    invoke<{
      id: string;
      status: string;
      recorded_payment_id: string | null;
    }>("check_payment_link_status", { linkId }),
  sendResendEmail: (toEmail: string, subject: string, htmlBody: string) =>
    invoke<string>("send_resend_email", { toEmail, subject, htmlBody }),
  // Git & GitHub Tree + Actions
  getProjectGitGraph: (folderPath: string) =>
    invoke<{
      is_repo: boolean;
      graph_lines: string[];
      branches: string[];
      remotes: string[];
      stashes: string[];
      pull_requests: { number: number; title: string; state: string; url: string; headRefName?: string }[];
    }>("get_project_git_graph", { folderPath }),
  runGitAction: (
    folderPath: string,
    action:
      | "init"
      | "stage_all"
      | "commit"
      | "pull"
      | "push"
      | "create_branch"
      | "checkout"
      | "stash"
      | "stash_pop"
      | "gh_pr_create"
      | "gh_repo_view",
    arg?: string
  ) =>
    invoke<{ command_label: string; success: boolean; stdout: string; stderr: string }>(
      "run_git_action",
      { folderPath, action, arg }
    ),
  probeMcpStdio: (
    command: string,
    args: string[],
    env: Record<string, string>
  ) =>
    invoke<{
      ok: boolean;
      server_name: string;
      server_version: string;
      tools: { name: string; description: string; input_schema: unknown }[];
      error: string | null;
    }>("probe_mcp_stdio", { command, args, env }),
  callMcpStdioTool: (
    command: string,
    args: string[],
    env: Record<string, string>,
    toolName: string,
    toolArgs: Record<string, unknown>
  ) =>
    invoke<string>("call_mcp_stdio_tool", {
      command,
      args,
      env,
      toolName,
      arguments: toolArgs,
    }),
  runAgentSandbox: (
    runtime: "python" | "node" | "powershell",
    code: string,
    workspaceFolder?: string | null
  ) =>
    invoke<{
      success: boolean;
      exit_code: number;
      stdout: string;
      stderr: string;
      sandbox_dir: string;
    }>("run_agent_sandbox", {
      runtime,
      code,
      workspaceFolder: workspaceFolder ?? null,
    }),
};
