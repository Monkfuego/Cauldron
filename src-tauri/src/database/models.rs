use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ServiceCategory {
    pub id: String,
    pub slug: String,
    pub name: String,
    pub description: String,
    pub icon: String,
    pub color: String,
    pub is_system: bool,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Client {
    pub id: String,
    pub name: String,
    pub company: String,
    pub email: String,
    pub phone: String,
    pub website: String,
    pub notes: String,
    pub status: String,
    pub lead_source: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Project {
    pub id: String,
    pub client_id: Option<String>,
    pub client_name: Option<String>,
    pub name: String,
    pub description: String,
    pub raw_request: String,
    pub status: String,
    pub priority: String,
    pub start_date: Option<String>,
    pub deadline: Option<String>,
    pub estimated_budget: f64,
    pub agreed_value: f64,
    pub currency: String,
    pub folder_path: String,
    pub notes: String,
    pub blueprint_json: String,
    pub category_ids: Vec<String>,
    pub progress_percent: f64,
    pub total_tasks: i64,
    pub completed_tasks: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProjectRequirement {
    pub id: String,
    pub project_id: String,
    pub title: String,
    pub description: String,
    pub category: String,
    pub priority: String,
    pub is_confirmed: bool,
    pub source: String,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ProjectDeliverable {
    pub id: String,
    pub project_id: String,
    pub title: String,
    pub description: String,
    pub acceptance_criteria: String,
    pub is_completed: bool,
    pub due_date: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Milestone {
    pub id: String,
    pub project_id: String,
    pub title: String,
    pub description: String,
    pub due_date: Option<String>,
    pub status: String,
    pub sort_order: i64,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct TaskItem {
    pub id: String,
    pub project_id: String,
    pub project_name: Option<String>,
    pub milestone_id: Option<String>,
    pub phase_name: String,
    pub title: String,
    pub description: String,
    pub status: String,
    pub priority: String,
    pub due_date: Option<String>,
    pub depends_on_task_id: Option<String>,
    pub estimated_hours: f64,
    pub sort_order: i64,
    pub completed_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PlaybookPhase {
    pub id: String,
    pub playbook_id: String,
    pub name: String,
    pub description: String,
    pub sort_order: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PlaybookTask {
    pub id: String,
    pub playbook_id: String,
    pub phase_id: Option<String>,
    pub title: String,
    pub description: String,
    pub priority: String,
    pub estimated_hours: f64,
    pub depends_on_title: String,
    pub sort_order: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Playbook {
    pub id: String,
    pub category_id: Option<String>,
    pub category_name: Option<String>,
    pub name: String,
    pub description: String,
    pub folder_template: Vec<String>,
    pub required_client_info: Vec<String>,
    pub required_documents: Vec<String>,
    pub quality_standards: Vec<String>,
    pub deliverables: Vec<String>,
    pub completion_criteria: Vec<String>,
    pub phases: Vec<PlaybookPhase>,
    pub tasks: Vec<PlaybookTask>,
    pub is_system: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct FormRecord {
    pub id: String,
    pub project_id: Option<String>,
    pub title: String,
    pub description: String,
    pub status: String,
    pub schema_json: String,
    pub submission_count: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct FormSubmission {
    pub id: String,
    pub form_id: String,
    pub project_id: Option<String>,
    pub submitted_by: String,
    pub responses_json: String,
    pub unanswered_keys_json: String,
    pub submitted_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DocumentRecord {
    pub id: String,
    pub project_id: String,
    pub title: String,
    pub doc_type: String,
    pub content: String,
    pub file_path: String,
    pub is_approved: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Quotation {
    pub id: String,
    pub project_id: String,
    pub client_id: Option<String>,
    pub quote_number: String,
    pub title: String,
    pub amount: f64,
    pub currency: String,
    pub status: String,
    pub valid_until: Option<String>,
    pub line_items_json: String,
    pub notes: String,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Invoice {
    pub id: String,
    pub project_id: String,
    pub client_id: Option<String>,
    pub invoice_number: String,
    pub title: String,
    pub amount: f64,
    pub currency: String,
    pub status: String,
    pub issue_date: String,
    pub due_date: Option<String>,
    pub line_items_json: String,
    pub notes: String,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Payment {
    pub id: String,
    pub project_id: String,
    pub project_name: Option<String>,
    pub invoice_id: Option<String>,
    pub client_id: Option<String>,
    pub amount: f64,
    pub currency: String,
    pub payment_type: String,
    pub payment_method: String,
    pub reference_number: String,
    pub paid_at: String,
    pub notes: String,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Expense {
    pub id: String,
    pub project_id: Option<String>,
    pub title: String,
    pub category: String,
    pub amount: f64,
    pub currency: String,
    pub incurred_at: String,
    pub notes: String,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct QaItem {
    pub id: String,
    pub checklist_id: String,
    pub title: String,
    pub description: String,
    pub expected_result: String,
    pub actual_result: String,
    pub status: String,
    pub sort_order: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct QaChecklist {
    pub id: String,
    pub project_id: String,
    pub title: String,
    pub checklist_type: String,
    pub items: Vec<QaItem>,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ActivityLog {
    pub id: String,
    pub project_id: Option<String>,
    pub client_id: Option<String>,
    pub entity_type: String,
    pub entity_id: String,
    pub action: String,
    pub summary: String,
    pub created_at: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DashboardStats {
    pub active_projects: i64,
    pub total_projects: i64,
    pub tasks_due_today: i64,
    pub overdue_tasks: i64,
    pub awaiting_client_projects: i64,
    pub pending_payments_total: f64,
    pub monthly_collected_revenue: f64,
    pub monthly_expenses: f64,
    pub default_currency: String,
    pub status_breakdown: Vec<StatusCount>,
    pub upcoming_deadlines: Vec<Project>,
    pub recent_activity: Vec<ActivityLog>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct StatusCount {
    pub status: String,
    pub count: i64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct FinanceSummary {
    pub expected_revenue: f64,
    pub contracted_revenue: f64,
    pub invoiced_revenue: f64,
    pub collected_revenue: f64,
    pub total_expenses: f64,
    pub net_profit: f64,
    pub outstanding_payments: f64,
    pub currency: String,
    pub monthly_revenue: Vec<MonthlyMetric>,
    pub monthly_expenses: Vec<MonthlyMetric>,
    pub revenue_by_category: Vec<CategoryRevenue>,
    pub revenue_by_client: Vec<ClientRevenue>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct MonthlyMetric {
    pub month: String,
    pub amount: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct CategoryRevenue {
    pub category_name: String,
    pub amount: f64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ClientRevenue {
    pub client_name: String,
    pub agreed_value: f64,
    pub collected_amount: f64,
}
