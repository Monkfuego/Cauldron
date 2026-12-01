pub mod commands;
pub mod database;
pub mod filesystem;
pub mod services;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let app_data = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("Unable to resolve app data dir: {e}"))?;
            let db_path = app_data.join("rexx_os.db");
            if let Some(roaming_root) = app_data.parent() {
                let legacy_db = roaming_root.join("com.rexxos.desktop").join("rexx_os.db");
                let _ = database::migrate_legacy_db_if_needed(&db_path, &legacy_db);
            }
            let db_state = database::init_database(db_path)
                .map_err(|e| format!("Database initialization error: {e}"))?;
            app.manage(db_state);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // Bridge Commands (SQL + FS + AI)
            commands::bridge_commands::db_query,
            commands::bridge_commands::db_execute,
            commands::bridge_commands::db_backup,
            commands::bridge_commands::db_get_info,
            commands::bridge_commands::fs_preview_workspace,
            commands::bridge_commands::fs_create_workspace,
            commands::bridge_commands::fs_list_directory,
            commands::bridge_commands::fs_write_project_file,
            commands::bridge_commands::ai_set_api_key,
            commands::bridge_commands::ai_has_api_key,
            commands::bridge_commands::ai_complete,
            // Dashboard & Settings
            commands::dashboard_commands::get_dashboard_stats,
            commands::dashboard_commands::get_live_exchange_rates,
            commands::dashboard_commands::get_live_tech_news,
            commands::dashboard_commands::get_live_market_quotes,
            commands::dashboard_commands::get_app_settings,
            commands::dashboard_commands::update_app_settings,
            commands::dashboard_commands::backup_database,
            commands::dashboard_commands::export_all_data,
            // Projects, Categories, Tasks, Milestones, Requirements, Deliverables, Docs
            commands::projects_commands::list_service_categories,
            commands::projects_commands::create_service_category,
            commands::projects_commands::list_projects,
            commands::projects_commands::get_project,
            commands::projects_commands::create_project,
            commands::projects_commands::update_project,
            commands::projects_commands::delete_project,
            commands::projects_commands::list_tasks,
            commands::projects_commands::create_task,
            commands::projects_commands::update_task_status,
            commands::projects_commands::delete_task,
            commands::projects_commands::list_milestones,
            commands::projects_commands::create_milestone,
            commands::projects_commands::update_milestone_status,
            commands::projects_commands::list_requirements,
            commands::projects_commands::create_requirement,
            commands::projects_commands::toggle_requirement_confirmed,
            commands::projects_commands::list_deliverables,
            commands::projects_commands::create_deliverable,
            commands::projects_commands::toggle_deliverable_completed,
            commands::projects_commands::list_documents,
            commands::projects_commands::save_document,
            commands::projects_commands::list_project_activity,
            commands::projects_commands::apply_playbooks_to_project,
            // Playbooks
            commands::playbooks_commands::list_playbooks,
            commands::playbooks_commands::save_playbook,
            commands::playbooks_commands::duplicate_playbook,
            commands::playbooks_commands::delete_playbook,
            // Clients & Finance
            commands::clients_finance_commands::list_clients,
            commands::clients_finance_commands::save_client,
            commands::clients_finance_commands::delete_client,
            commands::clients_finance_commands::list_quotations,
            commands::clients_finance_commands::create_quotation,
            commands::clients_finance_commands::list_invoices,
            commands::clients_finance_commands::create_invoice,
            commands::clients_finance_commands::list_payments,
            commands::clients_finance_commands::record_payment,
            commands::clients_finance_commands::list_expenses,
            commands::clients_finance_commands::record_expense,
            commands::clients_finance_commands::get_finance_summary,
            // Dynamic Forms & QA
            commands::forms_qa_commands::list_forms,
            commands::forms_qa_commands::save_form,
            commands::forms_qa_commands::duplicate_form,
            commands::forms_qa_commands::submit_form_response,
            commands::forms_qa_commands::list_form_submissions,
            commands::forms_qa_commands::list_qa_checklists,
            commands::forms_qa_commands::create_qa_checklist,
            commands::forms_qa_commands::update_qa_item,
            // AI & Filesystem
            commands::ai_fs_commands::set_ai_api_key,
            commands::ai_fs_commands::check_ai_api_key,
            commands::ai_fs_commands::run_ai_completion,
            commands::ai_fs_commands::test_ai_connection,
            commands::ai_fs_commands::list_provider_models,
            commands::ai_fs_commands::generate_image_to_workspace,
            commands::ai_fs_commands::save_base64_asset_to_workspace,
            commands::ai_fs_commands::open_standalone_preview_window,
            commands::ai_fs_commands::get_ai_usage_summary,
            commands::ai_fs_commands::list_project_ai_messages,
            commands::ai_fs_commands::save_project_ai_message,
            commands::ai_fs_commands::preview_project_workspace,
            commands::ai_fs_commands::get_default_workspace_root,
            commands::ai_fs_commands::create_project_workspace_cmd,
            commands::ai_fs_commands::list_project_files_cmd,
            commands::ai_fs_commands::read_project_file_cmd,
            commands::ai_fs_commands::open_project_folder,
            commands::ai_fs_commands::open_in_editor,
            commands::ai_fs_commands::check_cloud_cli_status,
            commands::ai_fs_commands::execute_http_request,
            commands::ai_fs_commands::run_project_test_command,
            commands::ai_fs_commands::write_project_files_batch,
            commands::ai_fs_commands::create_project_folder,
            commands::ai_fs_commands::rename_project_path,
            commands::ai_fs_commands::delete_project_path,
            commands::ai_fs_commands::install_cli_tool,
            commands::ai_fs_commands::check_openclaw_status,
            commands::ai_fs_commands::install_openclaw_cli,
            commands::ai_fs_commands::onboard_openclaw_openrouter,
            commands::ai_fs_commands::control_openclaw_gateway,
            commands::ai_fs_commands::run_openclaw_cli,
            commands::ai_fs_commands::run_openclaw_agent,
            commands::ai_fs_commands::run_user_terminal_command,
            commands::ai_fs_commands::launch_external_terminal,
            commands::ai_fs_commands::check_local_llama_status,
            commands::ai_fs_commands::install_local_llama_model,
            commands::ai_fs_commands::run_local_llama_gate,
            commands::ai_fs_commands::web_search_live,
            commands::ai_fs_commands::probe_mcp_stdio,
            commands::ai_fs_commands::call_mcp_stdio_tool,
            commands::ai_fs_commands::run_agent_sandbox,
            // Extras: Time Tracking, AI Usage, Git, Cloud (GCP/OCI), Read-only SQL, Portfolio, Hosting
            commands::extras_commands::list_task_time_logs,
            commands::extras_commands::log_task_time,
            commands::extras_commands::get_project_ai_usage,
            commands::extras_commands::get_project_git_status,
            commands::extras_commands::get_project_git_graph,
            commands::extras_commands::run_git_action,
            commands::extras_commands::get_project_cloud_config,
            commands::extras_commands::save_project_cloud_config,
            commands::extras_commands::run_cloud_readonly_command,
            commands::extras_commands::run_readonly_sqlite_query,
            commands::extras_commands::list_portfolio_items,
            commands::extras_commands::save_portfolio_item,
            commands::extras_commands::delete_portfolio_item,
            commands::extras_commands::run_hosting_command,
            commands::extras_commands::list_workflow_boards,
            commands::extras_commands::save_workflow_board,
            commands::extras_commands::delete_workflow_board,
            commands::extras_commands::list_project_env_vars,
            commands::extras_commands::save_project_env_var,
            commands::extras_commands::delete_project_env_var,
            commands::extras_commands::start_mock_server,
            commands::extras_commands::stop_mock_server,
            commands::extras_commands::get_mock_server_status,
            commands::extras_commands::run_infra_readonly_command,
            commands::extras_commands::run_terraform_command,
            commands::extras_commands::set_discord_presence,
            commands::extras_commands::clear_discord_presence,
            // Billing & Payment Links (Razorpay / Stripe)
            commands::billing_commands::set_billing_credentials,
            commands::billing_commands::check_billing_credentials,
            commands::billing_commands::list_payment_links,
            commands::billing_commands::create_payment_link,
            commands::billing_commands::check_payment_link_status,
            commands::billing_commands::send_resend_email,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Cauldron");
}
