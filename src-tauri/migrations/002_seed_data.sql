-- Seed primary 8 service categories, default settings, and starter playbooks
INSERT OR IGNORE INTO service_categories (id, slug, name, description, icon, color, is_system) VALUES
('cat-web-app', 'website-app-dev', 'Website / App Development', 'Full-stack websites, web apps, e-commerce, and mobile applications', 'globe', '#3b82f6', 1),
('cat-seo', 'seo-ai-seo', 'SEO / AI SEO', 'Technical SEO, on-page optimization, GEO/AI search readiness, and content strategy', 'search', '#10b981', 1),
('cat-design', 'design', 'Design', 'UI/UX design, brand identity, design systems, and interactive prototypes', 'palette', '#ec4899', 1),
('cat-saas', 'saas-freelancing', 'SaaS Freelancing', 'Multi-tenant SaaS MVPs, subscriptions, auth, billing, and cloud architecture', 'layers', '#8b5cf6', 1),
('cat-data', 'data-analytics', 'Data Analytics', 'BI dashboards, ETL pipelines, SQL modeling, and executive reporting', 'bar-chart-3', '#f59e0b', 1),
('cat-ai-ml', 'ai-ml-solutions', 'AI / ML Solutions', 'LLM integrations, RAG pipelines, predictive modeling, and model evaluation', 'brain', '#06b6d4', 1),
('cat-automation', 'automation', 'Automation', 'Workflow automation, API integrations, scrapers, and operational bots', 'workflow', '#f97316', 1),
('cat-testing', 'testing-validation', 'Testing / Validation', 'QA test plans, automated E2E suites, performance testing, and UAT reports', 'shield-check', '#14b8a6', 1);

INSERT OR IGNORE INTO app_settings (key, value) VALUES
('theme', 'dark'),
('default_currency', 'INR'),
('workspace_root', ''),
('ai_provider', 'openai'),
('ai_model', 'gpt-4o-mini'),
('ai_base_url', 'https://api.openai.com/v1'),
('confirm_before_external_ai', 'true'),
('sidebar_collapsed', 'false');

INSERT OR IGNORE INTO playbooks (
    id, category_id, name, description,
    folder_template_json, required_client_info_json, required_documents_json,
    quality_standards_json, deliverables_json, completion_criteria_json, is_system
) VALUES
(
    'pb-web-app', 'cat-web-app', 'Website & E-Commerce Delivery',
    'End-to-end delivery playbook for business websites, web portals, and e-commerce platforms.',
    '["01_Client_Requirements","02_Research","03_Design","04_Development/Frontend","04_Development/Backend","04_Development/Database","05_Testing","06_SEO","07_Delivery","08_Documentation","09_Finance"]',
    '["Business name & overview","Target audience","Required pages & features","Domain & hosting status","Brand assets (logo, colors, fonts)","Payment / quotation rules"]',
    '["Client Brief","Scope of Work","Sitemap & Wireframes","Admin Handover Guide"]',
    '["Responsive across mobile, tablet, desktop","Lighthouse Performance >= 85","All forms validated client & server side","Zero broken links or console errors","SSL & security headers configured"]',
    '["Production web application","Admin management panel","Deployment & DNS configuration","Handover documentation"]',
    '["All acceptance criteria verified","Client UAT sign-off recorded","Final invoice settled"]',
    1
),
(
    'pb-seo', 'cat-seo', 'Technical SEO & AI Search Optimization',
    'Comprehensive technical audit, keyword architecture, schema markup, and AI search (GEO) readiness.',
    '["01_Audit","02_Keyword_Research","03_OnPage_SEO","04_Technical_SEO","05_Schema_And_AI_SEO","06_Reporting","07_Delivery"]',
    '["Website URL","Google Search Console access","Google Analytics access","Target geographies","Primary competitors","Priority services/products"]',
    '["Technical SEO Audit Report","Keyword & Content Map","Schema Implementation Plan"]',
    '["Clean robots.txt & XML sitemap","Core Web Vitals passing","Valid JSON-LD structured data","Canonical & redirect chains resolved"]',
    '["Technical Audit & Fix List","On-page metadata optimization","Structured data markup","Monthly benchmark report"]',
    '["Indexing verified in Search Console","Zero critical crawl errors","Benchmark report delivered"]',
    1
),
(
    'pb-design', 'cat-design', 'UI/UX & Product Design System',
    'User research, wireframing, high-fidelity UI design, and developer-ready component tokens.',
    '["01_Discovery","02_Brand_Assets","03_Wireframes","04_High_Fidelity_UI","05_Design_System","06_Prototypes","07_Handover"]',
    '["Brand guidelines","Competitor references","User personas","Target platforms","Accessibility requirements"]',
    '["Moodboard & Style Guide","Wireframe Flows","Design System Spec"]',
    '["WCAG AA contrast compliance","Consistent spacing & typography scale","Interactive states (hover, focus, empty, error)"]',
    '["Clickable prototype","Component library & tokens","Exported assets & specs"]',
    '["Design sign-off from client","Developer handoff walkthrough completed"]',
    1
),
(
    'pb-saas', 'cat-saas', 'SaaS MVP Architecture & Launch',
    'Multi-tenant SaaS build covering authentication, RBAC, billing readiness, and production deployment.',
    '["01_Architecture","02_Database_Schema","03_Backend_API","04_Frontend_App","05_Auth_And_Billing","06_Testing","07_Deployment","08_Documentation"]',
    '["Core user roles","Subscription tiers","Data isolation needs","Third-party integrations","Compliance requirements"]',
    '["System Architecture Doc","API Contract","Runbook & Env Guide"]',
    '["Tenant isolation verified","Role-based access tested","Automated migrations","Error monitoring & logging active"]',
    '["Production SaaS application","Admin & tenant dashboards","CI/CD & deployment runbook"]',
    '["Auth & core workflows E2E tested","Staging & production verified","Handover completed"]',
    1
),
(
    'pb-data', 'cat-data', 'Data Analytics & BI Pipeline',
    'Data ingestion, warehouse modeling, KPI definitions, and executive visualization dashboards.',
    '["01_Requirements","02_Data_Sources","03_ETL_Pipelines","04_SQL_Models","05_Dashboards","06_Validation","07_Delivery"]',
    '["Data source credentials/exports","Key business KPIs","Reporting cadence","Stakeholder roles"]',
    '["KPI Glossary","Data Dictionary","Dashboard User Guide"]',
    '["Row counts & totals reconciled against source","Null/duplicate handling documented","Dashboard load time < 3s"]',
    '["Cleaned data models","Interactive BI dashboard","Automated refresh schedule"]',
    '["Data accuracy signed off by client","Stakeholder walkthrough completed"]',
    1
),
(
    'pb-ai-ml', 'cat-ai-ml', 'AI / ML Solution & Evaluation',
    'Problem framing, data preparation, baseline & model iteration, evaluation, and inference packaging.',
    '["01_Requirements","02_Data/Raw","02_Data/Processed","03_Experiments","04_Notebooks","05_Models","06_Evaluation","07_Deployment","08_Delivery"]',
    '["Dataset access & schema","Success metrics & thresholds","Latency/cost constraints","Privacy & PII rules"]',
    '["Problem Framing Doc","Evaluation Report","Model Card & Limitations"]',
    '["No data leakage verified","Baseline comparison documented","Reproducible inference pipeline","Edge cases & failure modes logged"]',
    '["Trained model / AI pipeline","Evaluation benchmark report","Inference API & usage guide"]',
    '["Target evaluation metrics met","Limitations documented","Client handover approved"]',
    1
),
(
    'pb-automation', 'cat-automation', 'Workflow & API Automation',
    'Reliable workflow automation with idempotency, retry handling, alerting, and documentation.',
    '["01_Workflow_Mapping","02_API_Specs","03_Scripts_And_Flows","04_Error_Handling","05_Testing","06_Deployment","07_Runbook"]',
    '["Trigger events","Source & destination systems","API keys/OAuth scopes","Failure notification channel","Volume expectations"]',
    '["Workflow Diagram","Credentials Checklist","Operations Runbook"]',
    '["Idempotent execution","Exponential backoff & retries","Dead-letter/failure alerts","Secrets stored outside code"]',
    '["Automated workflow/service","Monitoring & alert hooks","Operations runbook"]',
    '["Dry-run & live test passed","Error recovery verified","Runbook delivered"]',
    1
),
(
    'pb-testing', 'cat-testing', 'QA Testing & Validation Suite',
    'Structured test planning, functional/regression execution, defect tracking, and validation sign-off.',
    '["01_Test_Plan","02_Test_Cases","03_Automation_Scripts","04_Defect_Logs","05_Regression","06_Validation_Report"]',
    '["Application URL / build","Test user accounts","Scope & critical user journeys","Supported browsers/devices"]',
    '["Master Test Plan","Test Case Matrix","Defect Summary","Final Validation Report"]',
    '["100% critical path coverage","Reproducible steps for every defect","Regression pass after fixes"]',
    '["Executed test suite","Defect & resolution log","Signed Validation Report"]',
    '["Zero open P0/P1 defects","Validation report approved by client"]',
    1
);

INSERT OR IGNORE INTO playbook_phases (id, playbook_id, name, description, sort_order) VALUES
('ph-web-1', 'pb-web-app', 'Discovery & Architecture', 'Gather assets, finalize scope, and lock sitemap', 1),
('ph-web-2', 'pb-web-app', 'Design & Prototyping', 'Design key layouts and component system', 2),
('ph-web-3', 'pb-web-app', 'Core Development', 'Build frontend, backend, database, and admin', 3),
('ph-web-4', 'pb-web-app', 'QA, SEO & Launch', 'Test flows, verify SEO metadata, and deploy', 4);

INSERT OR IGNORE INTO playbook_tasks (id, playbook_id, phase_id, title, description, priority, estimated_hours, sort_order) VALUES
('pt-web-1', 'pb-web-app', 'ph-web-1', 'Finalize client requirements & scope', 'Confirm all functional and non-functional requirements', 'High', 3, 1),
('pt-web-2', 'pb-web-app', 'ph-web-1', 'Collect brand assets & domain/hosting access', 'Verify logo, color palette, DNS, and server credentials', 'High', 2, 2),
('pt-web-3', 'pb-web-app', 'ph-web-2', 'Design core page wireframes & UI', 'Create responsive layouts for desktop and mobile', 'Medium', 8, 3),
('pt-web-4', 'pb-web-app', 'ph-web-3', 'Implement database schema & backend APIs', 'Set up models, validation, and admin endpoints', 'High', 12, 4),
('pt-web-5', 'pb-web-app', 'ph-web-3', 'Build frontend pages & interactive flows', 'Implement UI, forms, and state management', 'High', 16, 5),
('pt-web-6', 'pb-web-app', 'ph-web-4', 'Run cross-device QA & SEO checks', 'Verify links, forms, metadata, sitemap, and performance', 'High', 4, 6),
('pt-web-7', 'pb-web-app', 'ph-web-4', 'Prepare handover docs & client walkthrough', 'Deliver admin guide and confirm final approval', 'Medium', 2, 7);

INSERT OR IGNORE INTO playbook_phases (id, playbook_id, name, description, sort_order) VALUES
('ph-ai-1', 'pb-ai-ml', 'Problem & Data Audit', 'Define metrics and inspect raw data quality', 1),
('ph-ai-2', 'pb-ai-ml', 'Baseline & Modeling', 'Build baseline and iterate on model/pipeline', 2),
('ph-ai-3', 'pb-ai-ml', 'Evaluation & Packaging', 'Validate metrics, check leakage, package inference', 3);

INSERT OR IGNORE INTO playbook_tasks (id, playbook_id, phase_id, title, description, priority, estimated_hours, sort_order) VALUES
('pt-ai-1', 'pb-ai-ml', 'ph-ai-1', 'Audit dataset quality & target definitions', 'Check missing values, class balance, and leakage risks', 'High', 4, 1),
('pt-ai-2', 'pb-ai-ml', 'ph-ai-2', 'Build reproducible baseline pipeline', 'Establish benchmark score before complex tuning', 'High', 6, 2),
('pt-ai-3', 'pb-ai-ml', 'ph-ai-3', 'Generate evaluation report & model card', 'Document metrics, edge cases, and deployment steps', 'Medium', 4, 3);
