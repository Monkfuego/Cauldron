export type MlEra = "modern" | "legacy";
export type MlTaskCategory =
  | "classification"
  | "regression"
  | "time_series"
  | "clustering"
  | "nlp_llm"
  | "anomaly";

export interface MlAlgorithmGuide {
  id: string;
  name: string;
  era: MlEra;
  category: MlTaskCategory;
  family: string;
  bestFor: string;
  weaknesses: string;
  dataSizeSweetSpot: string;
  interpretability: "High" | "Medium" | "Low";
  trainingSpeed: "Fast" | "Moderate" | "Slow / GPU";
  primaryMetrics: string[];
  betterThanLegacyWhen: string;
  hyperparameters: string[];
  productionGotchas: string;
}

export const ML_ALGORITHM_GUIDES: MlAlgorithmGuide[] = [
  // MODERN TABULAR & ENSEMBLE
  {
    id: "xgboost",
    name: "XGBoost (Extreme Gradient Boosting)",
    era: "modern",
    category: "classification",
    family: "Gradient Boosted Decision Trees",
    bestFor: "Structured/tabular classification & regression, Kaggle-grade accuracy, missing values handled natively.",
    weaknesses: "Can overfit noisy small datasets (<500 rows) without regularization; less interpretable than linear models.",
    dataSizeSweetSpot: "1K – 10M rows",
    interpretability: "Medium",
    trainingSpeed: "Fast",
    primaryMetrics: ["ROC-AUC", "PR-AUC", "LogLoss", "F1", "RMSE"],
    betterThanLegacyWhen: "Outperforms single Decision Trees, Logistic Regression, and Random Forests on non-linear tabular feature interactions.",
    hyperparameters: ["max_depth", "learning_rate", "n_estimators", "subsample", "colsample_bytree", "reg_lambda"],
    productionGotchas: "Always use early_stopping_rounds on a validation split; monitor feature drift with PSI.",
  },
  {
    id: "lightgbm",
    name: "LightGBM",
    era: "modern",
    category: "classification",
    family: "Histogram-Based GBDT",
    bestFor: "Large tabular datasets (100K+ rows), high-speed training, native categorical split support.",
    weaknesses: "Leaf-wise growth can overfit small datasets unless num_leaves and min_child_samples are constrained.",
    dataSizeSweetSpot: "10K – 50M+ rows",
    interpretability: "Medium",
    trainingSpeed: "Fast",
    primaryMetrics: ["ROC-AUC", "LogLoss", "RMSE", "MAE"],
    betterThanLegacyWhen: "5–15x faster than legacy Random Forest & classic GBDT with lower memory footprint.",
    hyperparameters: ["num_leaves", "learning_rate", "min_child_samples", "feature_fraction"],
    productionGotchas: "Set max_depth alongside num_leaves on small client datasets to prevent memorization.",
  },
  {
    id: "catboost",
    name: "CatBoost",
    era: "modern",
    category: "classification",
    family: "Symmetric Oblivious GBDT",
    bestFor: "Datasets heavy in categorical columns (cities, SKUs, medical codes) with minimal manual encoding.",
    weaknesses: "Slower CPU training than LightGBM on very wide datasets.",
    dataSizeSweetSpot: "1K – 5M rows",
    interpretability: "Medium",
    trainingSpeed: "Moderate",
    primaryMetrics: ["ROC-AUC", "F1", "RMSE", "LogLoss"],
    betterThanLegacyWhen: "Ordered target encoding prevents target leakage that breaks naive One-Hot/Label encoding in legacy pipelines.",
    hyperparameters: ["depth", "learning_rate", "l2_leaf_reg", "iterations"],
    productionGotchas: "Pass cat_features explicitly; great default hyperparameters out of the box.",
  },
  {
    id: "tabpfn",
    name: "TabPFN (Tabular Prior-Data Fitted Network)",
    era: "modern",
    category: "classification",
    family: "In-Context Tabular Transformer",
    bestFor: "Small-to-medium tabular datasets (<=10K rows, <=500 features) needing instant strong baselines without tuning.",
    weaknesses: "Not designed for huge datasets (>10K–50K rows) or very high-cardinality text.",
    dataSizeSweetSpot: "50 – 10,000 rows",
    interpretability: "Low",
    trainingSpeed: "Fast",
    primaryMetrics: ["ROC-AUC", "Accuracy", "LogLoss"],
    betterThanLegacyWhen: "Beats tuned Random Forest and SVM on small client datasets in a single forward pass.",
    hyperparameters: ["N_ensemble_configurations"],
    productionGotchas: "Verify inference latency & license/memory constraints before deploying to CPU-only servers.",
  },
  // MODERN TIME SERIES
  {
    id: "prophet_neural",
    name: "Prophet / NeuralProphet",
    era: "modern",
    category: "time_series",
    family: "Decomposable Trend + Seasonality + AR-Net",
    bestFor: "Business KPI forecasting with holidays, multiple seasonalities (weekly/yearly), and missing dates.",
    weaknesses: "Struggles with high-frequency sensor data or complex cross-series dependencies.",
    dataSizeSweetSpot: "100 – 50K time steps",
    interpretability: "High",
    trainingSpeed: "Fast",
    primaryMetrics: ["MAPE", "sMAPE", "RMSE", "MAE"],
    betterThanLegacyWhen: "Handles irregular timestamps, holidays, and trend changepoints far more easily than manual ARIMA(p,d,q) tuning.",
    hyperparameters: ["changepoint_prior_scale", "seasonality_mode", "n_lags"],
    productionGotchas: "Always evaluate with rolling/expanding window cross-validation, never random splits.",
  },
  {
    id: "tft",
    name: "Temporal Fusion Transformer (TFT)",
    era: "modern",
    category: "time_series",
    family: "Attention-Based Multi-Horizon Forecasting",
    bestFor: "Multi-SKU retail demand, supply chain, and energy forecasting with static + known future covariates.",
    weaknesses: "Requires GPU, substantial historical data, and careful covariate alignment.",
    dataSizeSweetSpot: "50K+ rows across many series",
    interpretability: "Medium",
    trainingSpeed: "Slow / GPU",
    primaryMetrics: ["Quantile Loss (P10/P50/P90)", "RMSE", "WAPE"],
    betterThanLegacyWhen: "Learns across thousands of related series simultaneously and outputs calibrated prediction intervals.",
    hyperparameters: ["hidden_size", "attention_head_size", "dropout", "max_encoder_length"],
    productionGotchas: "Ensure future-known inputs (promotions, holidays) are strictly separated from observed-only inputs.",
  },
  // MODERN NLP / LLM / ANOMALY
  {
    id: "embeddings_rag",
    name: "Dense Embeddings + Hybrid RAG + Reranker",
    era: "modern",
    category: "nlp_llm",
    family: "Transformer Bi-Encoder + Cross-Encoder",
    bestFor: "Semantic search, enterprise Q&A over documents, support ticket routing, and grounded LLM answers.",
    weaknesses: "Needs chunking strategy, hybrid BM25 fallback for exact SKUs/IDs, and retrieval evals.",
    dataSizeSweetSpot: "100 – 10M+ documents",
    interpretability: "Medium",
    trainingSpeed: "Fast",
    primaryMetrics: ["Recall@K", "MRR", "NDCG@10", "Faithfulness"],
    betterThanLegacyWhen: "Captures synonyms and intent where legacy TF-IDF / keyword search fails completely.",
    hyperparameters: ["chunk_size", "chunk_overlap", "top_k", "bm25_weight"],
    productionGotchas: "Always combine dense vector search with BM25 lexical search for product codes and exact terms.",
  },
  {
    id: "qlora_finetune",
    name: "LoRA / QLoRA Fine-Tuned Small LLM",
    era: "modern",
    category: "nlp_llm",
    family: "Parameter-Efficient Fine-Tuning",
    bestFor: "Domain-specific structured extraction, tone matching, and low-latency local/private inference.",
    weaknesses: "Requires curated high-quality instruction pairs (500–10K+) and GPU training.",
    dataSizeSweetSpot: "500 – 50K curated examples",
    interpretability: "Low",
    trainingSpeed: "Slow / GPU",
    primaryMetrics: ["Exact Match", "JSON Schema Validity", "F1", "Latency"],
    betterThanLegacyWhen: "Replaces brittle regex/CRF pipelines for messy unstructured extraction.",
    hyperparameters: ["lora_r", "lora_alpha", "learning_rate", "epochs"],
    productionGotchas: "Benchmark against zero-shot/few-shot prompting first; fine-tune only when prompting hits a ceiling.",
  },
  {
    id: "isolation_forest",
    name: "Isolation Forest / Autoencoder",
    era: "modern",
    category: "anomaly",
    family: "Unsupervised Anomaly Detection",
    bestFor: "Fraud detection, server telemetry spikes, and defect detection with very few labeled anomalies.",
    weaknesses: "Threshold tuning (contamination) requires domain validation to control false positives.",
    dataSizeSweetSpot: "1K – 5M rows",
    interpretability: "Medium",
    trainingSpeed: "Fast",
    primaryMetrics: ["PR-AUC", "Precision@K", "Recall@Fixed-FPR"],
    betterThanLegacyWhen: "Detects multivariate anomalies that univariate Z-score / 3-sigma rules miss.",
    hyperparameters: ["contamination", "n_estimators", "max_samples"],
    productionGotchas: "Never use Accuracy for rare anomalies (99.9% negative class makes Accuracy meaningless).",
  },
  // LEGACY / CLASSIC SYSTEMS (STILL ESSENTIAL BASELINES & REGULATED ENVIRONMENTS)
  {
    id: "linear_logistic",
    name: "Linear / Logistic Regression (Ridge / Lasso)",
    era: "legacy",
    category: "classification",
    family: "Generalized Linear Model",
    bestFor: "Fast interpretable baselines, credit scoring, regulated finance/healthcare, linearly separable signals.",
    weaknesses: "Cannot capture non-linear interactions without manual polynomial/interaction feature engineering.",
    dataSizeSweetSpot: "100 – 10M rows",
    interpretability: "High",
    trainingSpeed: "Fast",
    primaryMetrics: ["ROC-AUC", "LogLoss", "RMSE", "R²"],
    betterThanLegacyWhen: "Still beats complex models when data is scarce, noisy, or requires exact coefficient auditability.",
    hyperparameters: ["C / alpha (L1/L2 penalty)", "max_iter", "class_weight"],
    productionGotchas: "Requires feature scaling (StandardScaler) and multicollinearity checks (VIF).",
  },
  {
    id: "random_forest",
    name: "Random Forest (Bagged Trees)",
    era: "legacy",
    category: "classification",
    family: "Bagging Ensemble",
    bestFor: "Robust out-of-the-box baseline resistant to outliers and minimal hyperparameter sensitivity.",
    weaknesses: "Large model size on disk, slower inference than GBDT, cannot extrapolate beyond training range in regression.",
    dataSizeSweetSpot: "500 – 500K rows",
    interpretability: "Medium",
    trainingSpeed: "Moderate",
    primaryMetrics: ["Accuracy", "F1", "ROC-AUC", "RMSE", "R²"],
    betterThanLegacyWhen: "Easier to tune than early SVMs and safer against overfitting than single Decision Trees.",
    hyperparameters: ["n_estimators", "max_depth", "min_samples_leaf", "max_features"],
    productionGotchas: "Watch memory usage with deep trees; LightGBM/XGBoost usually supersede it in production.",
  },
  {
    id: "svm_rbf",
    name: "Support Vector Machine (SVM / SVR)",
    era: "legacy",
    category: "classification",
    family: "Kernel Margin Classifier",
    bestFor: "High-dimensional small datasets (e.g., bioinformatics, small text classification).",
    weaknesses: "O(n²–n³) training time; breaks down above ~50K–100K rows; probabilities require Platt scaling.",
    dataSizeSweetSpot: "100 – 30K rows",
    interpretability: "Low",
    trainingSpeed: "Moderate",
    primaryMetrics: ["F1", "ROC-AUC", "Margin Loss"],
    betterThanLegacyWhen: "Largely superseded by GBDT for tabular data and Transformers for text.",
    hyperparameters: ["C", "kernel", "gamma"],
    productionGotchas: "Always standardize features before fitting SVM.",
  },
  {
    id: "arima_sarima",
    name: "ARIMA / SARIMA / ETS",
    era: "legacy",
    category: "time_series",
    family: "Classical Statistical Time Series",
    bestFor: "Single univariate series with strong stationarity/autocorrelation and short horizons.",
    weaknesses: "Cannot easily incorporate dozens of external features or scale across 10,000+ SKUs.",
    dataSizeSweetSpot: "50 – 5,000 time steps (single series)",
    interpretability: "High",
    trainingSpeed: "Fast",
    primaryMetrics: ["AIC", "BIC", "MAPE", "RMSE"],
    betterThanLegacyWhen: "Still a mandatory benchmark—if complex deep learning doesn't beat Seasonal Naive/ARIMA, ship the simpler model.",
    hyperparameters: ["p, d, q", "P, D, Q, m"],
    productionGotchas: "Test for stationarity (ADF test) and avoid look-ahead leakage in differencing.",
  },
  {
    id: "kmeans_pca",
    name: "K-Means + PCA",
    era: "legacy",
    category: "clustering",
    family: "Centroid Clustering & Linear Projection",
    bestFor: "Fast customer segmentation (RFM), dimensionality reduction, and exploratory cluster profiling.",
    weaknesses: "Assumes spherical equal-variance clusters; sensitive to outliers and requires choosing k.",
    dataSizeSweetSpot: "200 – 5M rows",
    interpretability: "High",
    trainingSpeed: "Fast",
    primaryMetrics: ["Silhouette Score", "Davies-Bouldin", "Inertia (Elbow)"],
    betterThanLegacyWhen: "For arbitrary-shaped clusters or noise, prefer HDBSCAN / UMAP.",
    hyperparameters: ["n_clusters (k)", "init='k-means++'"],
    productionGotchas: "Always scale features (StandardScaler) first or high-magnitude columns dominate distances.",
  },
  {
    id: "tfidf_ridge",
    name: "TF-IDF + Logistic/Ridge Classifier",
    era: "legacy",
    category: "nlp_llm",
    family: "Sparse Bag-of-Words Linear Model",
    bestFor: "Ultra-fast, sub-millisecond text classification, spam filtering, and baseline benchmarks.",
    weaknesses: "Misses semantic paraphrases and long-range context.",
    dataSizeSweetSpot: "500 – 5M documents",
    interpretability: "High",
    trainingSpeed: "Fast",
    primaryMetrics: ["Macro-F1", "PR-AUC", "Latency (<1ms)"],
    betterThanLegacyWhen: "Zero GPU needed; often achieves 90%+ of BERT accuracy at 1/1000th the cost.",
    hyperparameters: ["ngram_range", "max_features", "min_df", "C"],
    productionGotchas: "Always run TF-IDF + LogisticRegression as your first NLP baseline before paying for LLM APIs.",
  },
];

export interface DataFormatSpec {
  id: string;
  name: string;
  extension: string;
  category: "Tabular" | "Semi-Structured" | "Columnar / Big Data" | "Database" | "Model / Config";
  schemaSupport: string;
  bestFor: string;
  avoidWhen: string;
  etlNotes: string;
}

export const POPULAR_DATA_FORMATS: DataFormatSpec[] = [
  {
    id: "csv",
    name: "CSV / TSV",
    extension: ".csv, .tsv",
    category: "Tabular",
    schemaSupport: "None (all text; requires type inference)",
    bestFor: "Client exports, Excel handoffs, quick ETL, universal compatibility.",
    avoidWhen: "Nested objects, >1GB files, or strict schema/null preservation.",
    etlNotes: "Watch UTF-8 BOM, mixed date formats, quoted newlines, and leading-zero IDs (zip codes).",
  },
  {
    id: "parquet",
    name: "Apache Parquet",
    extension: ".parquet",
    category: "Columnar / Big Data",
    schemaSupport: "Strict typed columnar schema + compression",
    bestFor: "Analytics, ML feature stores, DuckDB/Spark/Polars pipelines (5–20x smaller than CSV).",
    avoidWhen: "Human manual editing or row-by-row streaming append.",
    etlNotes: "Convert raw client CSVs to Parquet as the Silver/Gold layer for fast analytical queries.",
  },
  {
    id: "jsonl",
    name: "JSONL / NDJSON",
    extension: ".jsonl, .ndjson",
    category: "Semi-Structured",
    schemaSupport: "Flexible per-line JSON object",
    bestFor: "LLM fine-tuning datasets, API logs, streaming event ingestion.",
    avoidWhen: "Heavy analytical aggregations across millions of rows (convert to Parquet).",
    etlNotes: "Stream line-by-line without loading entire file into RAM.",
  },
  {
    id: "json",
    name: "JSON",
    extension: ".json",
    category: "Semi-Structured",
    schemaSupport: "JSON Schema / Zod validation",
    bestFor: "REST API payloads, form schemas, config manifests.",
    avoidWhen: "Large datasets (>50MB) because parsers load the whole tree in memory.",
    etlNotes: "Flatten nested arrays/objects into relational tables during Bronze → Silver ETL.",
  },
  {
    id: "xlsx",
    name: "Excel Workbook",
    extension: ".xlsx",
    category: "Tabular",
    schemaSupport: "Multi-sheet + formulas + formatting",
    bestFor: "Finance/ops client inputs and executive deliverables.",
    avoidWhen: "Automated pipelines (slow to parse, merged cells break schemas).",
    etlNotes: "Export each sheet to CSV/Parquet and strip merged header rows first.",
  },
  {
    id: "duckdb_sqlite",
    name: "DuckDB / SQLite",
    extension: ".duckdb, .db, .sqlite",
    category: "Database",
    schemaSupport: "Full ACID SQL relational schema",
    bestFor: "Local desktop apps (SQLite) and blazing-fast local OLAP/feature engineering (DuckDB).",
    avoidWhen: "Multi-writer distributed cloud clusters.",
    etlNotes: "DuckDB can query CSV and Parquet files directly with zero-copy SQL.",
  },
  {
    id: "arrow",
    name: "Apache Arrow / Feather",
    extension: ".arrow, .feather",
    category: "Columnar / Big Data",
    schemaSupport: "Zero-copy in-memory columnar format",
    bestFor: "Passing DataFrames between Python, Rust, Polars, and R without serialization overhead.",
    avoidWhen: "Long-term archival storage (use Parquet instead).",
    etlNotes: "Ideal intermediate cache during iterative ML feature experiments.",
  },
  {
    id: "onnx_safetensors",
    name: "ONNX / Safetensors",
    extension: ".onnx, .safetensors",
    category: "Model / Config",
    schemaSupport: "Typed computation graph / tensor weights",
    bestFor: "Safe, fast cross-platform model inference (Rust/C++/JS) without Python pickle security risks.",
    avoidWhen: "Custom unsupported ops (check opset compatibility).",
    etlNotes: "Never load untrusted `.pkl` / Pickle files from clients—prefer Safetensors or ONNX.",
  },
];

export interface MlWorkflowTemplate {
  id: string;
  title: string;
  useCase: string;
  steps: { stage: string; action: string; guardRail: string }[];
  recommendedMetrics: string[];
}

export const ML_WORKFLOW_TEMPLATES: MlWorkflowTemplate[] = [
  {
    id: "wf-tabular-clf",
    title: "Tabular Classification (Churn, Fraud, Lead Scoring)",
    useCase: "Predict binary or multi-class outcomes from client CRM, transaction, or medical CSVs.",
    steps: [
      { stage: "1. Bronze Ingest & Profile", action: "Parse CSV/Parquet, check row counts, missing %, duplicates, ID columns.", guardRail: "Drop pure IDs & post-outcome columns immediately." },
      { stage: "2. Split BEFORE Fitting", action: "Stratified train/val/test split (or time-based split if temporal).", guardRail: "Never fit scalers/imputers on full dataset (prevents data leakage)." },
      { stage: "3. Feature Engineering", action: "Impute nulls, encode categoricals, extract date parts, clip outliers.", guardRail: "Verify all transforms fit on Train only." },
      { stage: "4. Baseline -> Modern", action: "Benchmark Logistic Regression -> Random Forest -> XGBoost / LightGBM / CatBoost.", guardRail: "Compare against Majority Class dummy baseline." },
      { stage: "5. Evaluate & Handover", action: "Inspect ROC-AUC, PR-AUC, Confusion Matrix, calibration, and Model Card.", guardRail: "Document class imbalance & decision threshold." },
    ],
    recommendedMetrics: ["ROC-AUC", "PR-AUC (imbalanced)", "F1-Score", "LogLoss"],
  },
  {
    id: "wf-forecasting",
    title: "Time-Series & Demand Forecasting",
    useCase: "Forecast sales, inventory, traffic, or revenue over future horizons.",
    steps: [
      { stage: "1. Resample & Align", action: "Ensure uniform timestamps, fill missing dates, mark holidays.", guardRail: "Check timezone consistency." },
      { stage: "2. Temporal Split", action: "Use rolling/expanding window CV (Train past -> Test future).", guardRail: "NEVER use random k-fold shuffle on time series." },
      { stage: "3. Lag & Rolling Features", action: "Create lag_1, lag_7, rolling_mean_7, day_of_week.", guardRail: "Shift all rolling features by >=1 step to prevent look-ahead leakage." },
      { stage: "4. Baseline -> Modern", action: "Compare Seasonal Naive -> ARIMA/ETS -> Prophet -> LightGBM/TFT.", guardRail: "Ship simpler model if complex model gains <2%." },
    ],
    recommendedMetrics: ["WAPE", "MAPE / sMAPE", "RMSE", "MAE"],
  },
  {
    id: "wf-rag-nlp",
    title: "Document RAG & NLP Extraction Pipeline",
    useCase: "Searchable knowledge bases, invoice/contract extraction, or ticket triage.",
    steps: [
      { stage: "1. Parse & Clean", action: "Extract text from PDF/HTML/JSONL, normalize whitespace, preserve metadata.", guardRail: "Redact PII before external LLM API calls." },
      { stage: "2. Chunk & Index", action: "Split into 300–600 token overlapping chunks; index both Dense Vectors + BM25.", guardRail: "Avoid cutting tables or headers mid-sentence." },
      { stage: "3. Retrieval Eval", action: "Test 30–50 golden Q&A pairs for Recall@5 and MRR.", guardRail: "Fix retrieval before blaming the LLM." },
      { stage: "4. Grounded Generation", action: "Enforce citation/JSON schema via Zod; log latency & token cost.", guardRail: "Validate every output against schema." },
    ],
    recommendedMetrics: ["Recall@K", "MRR", "Exact Match / JSON Validity", "Faithfulness"],
  },
];
