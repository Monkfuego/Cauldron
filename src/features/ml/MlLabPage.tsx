import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  BookOpen,
  BrainCircuit,
  Database,
  Download,
  FileSpreadsheet,
  FlaskConical,
  Layers,
  Play,
  Plus,
  Save,
  Trash2,
  Upload,
  Workflow,
} from "lucide-react";
import { api } from "@/services/api";
import {
  applyEtlPipeline,
  parseDelimitedText,
  parseJsonlOrJson,
  profileDataset,
  runMlBenchmark,
  SAMPLE_CHURN_CSV,
  serializeDatasetToCsv,
  type BenchmarkRunReport,
  type EtlStepConfig,
  type TabularDataset,
} from "@/services/ml/etlEngine";
import {
  ML_ALGORITHM_GUIDES,
  ML_WORKFLOW_TEMPLATES,
  POPULAR_DATA_FORMATS,
  type MlEra,
  type MlTaskCategory,
} from "@/services/ml/mlKnowledgeBase";
import { useAppStore } from "@/stores/useAppStore";
import type { Project } from "@/types";
import { Badge, Button, Card, EmptyState, Select, Textarea } from "@/components/ui/Primitives";
import { downloadJson, newId } from "@/utils/format";
import { runSqlOnDataset } from "@/utils/sqlCsvEngine";

type MlTab = "etl" | "bench" | "guide" | "workflows_formats" | "sql";

export const MlLabPage: React.FC = () => {
  const { addToast } = useAppStore();
  const [tab, setTab] = useState<MlTab>("etl");

  // Dataset & ETL state
  const [rawDataset, setRawDataset] = useState<TabularDataset | null>(null);
  const [etlSteps, setEtlSteps] = useState<EtlStepConfig[]>([]);
  const [newStepType, setNewStepType] = useState<EtlStepConfig["type"]>("impute_missing");
  const [newStepCol, setNewStepCol] = useState("");
  const [imputeStrategy, setImputeStrategy] = useState<"mean" | "median" | "mode">("median");
  const [scaleMethod, setScaleMethod] = useState<"standard" | "minmax">("standard");

  // Benchmark state
  const [taskType, setTaskType] = useState<"classification" | "regression" | "clustering">("classification");
  const [targetCol, setTargetCol] = useState("");
  const [trainRatio, setTrainRatio] = useState("0.8");
  const [report, setReport] = useState<BenchmarkRunReport | null>(null);

  // Knowledge base filters
  const [eraFilter, setEraFilter] = useState<"all" | MlEra>("all");
  const [catFilter, setCatFilter] = useState<"all" | MlTaskCategory>("all");
  const [projects, setProjects] = useState<Project[]>([]);
  const [targetProjectId, setTargetProjectId] = useState("");
  const [sqlTarget, setSqlTarget] = useState<"csv" | "sqlite">("csv");
  const [sqlQuery, setSqlQuery] = useState(
    "SELECT * FROM dataset LIMIT 20"
  );
  const [sqlResult, setSqlResult] = useState<{ columns: string[]; rows: string[][] } | null>(null);

  useEffect(() => {
    api
      .listProjects()
      .then((list) => {
        setProjects(list);
        if (list.length > 0) setTargetProjectId(list[0].id);
      })
      .catch(() => {});
  }, []);

  const handleSaveReportToProject = async () => {
    if (!targetProjectId || !transformedDataset || !profile) return;
    const mdLines = [
      `# Data & ML Report: ${transformedDataset.name}`,
      "",
      `- **Rows**: ${profile.rowCount}`,
      `- **Columns**: ${profile.columnCount}`,
      `- **Duplicate Rows**: ${profile.duplicateRowCount}`,
      `- **ETL Steps Applied**: ${etlSteps.length}`,
      "",
      "## Column Profile",
      ...profile.columns.map(
        (c) => `- **${c.name}** (${c.inferredType}): ${c.missingCount} missing (${c.missingPercent}%), ${c.uniqueCount} unique`
      ),
    ];
    if (report) {
      mdLines.push(
        "",
        `## ML Benchmark (${report.taskType} — Target: ${report.targetColumn})`,
        `Train: ${report.trainRows} rows | Test: ${report.testRows} rows | Features: ${report.featureCount}`,
        "",
        ...report.results.map(
          (r, i) =>
            `${i + 1}. **${r.algorithm}** (${r.era}) — ${Object.entries(r.metrics)
              .map(([k, v]) => `${k}=${v}`)
              .join(", ")} (${r.trainTimeMs} ms)`
        )
      );
    }
    try {
      await api.saveDocument({
        projectId: targetProjectId,
        title: `ML & ETL Report — ${transformedDataset.name}`,
        docType: "ML Report",
        content: mdLines.join("\n"),
        isApproved: true,
      });
      addToast({ type: "success", title: "Saved report to Project Documents" });
    } catch (err) {
      addToast({ type: "error", title: "Failed to save report", description: String(err) });
    }
  };

  const transformedDataset = useMemo(() => {
    if (!rawDataset) return null;
    return applyEtlPipeline(rawDataset, etlSteps);
  }, [rawDataset, etlSteps]);

  const profile = useMemo(() => {
    if (!transformedDataset) return null;
    return profileDataset(transformedDataset);
  }, [transformedDataset]);

  const loadDataset = (ds: TabularDataset) => {
    setRawDataset(ds);
    setEtlSteps([]);
    setReport(null);
    if (ds.headers.length > 0) {
      setNewStepCol(ds.headers[0]);
      setTargetCol(ds.headers[ds.headers.length - 1]);
    }
    addToast({
      type: "success",
      title: `Loaded ${ds.name}`,
      description: `${ds.rows.length} rows × ${ds.headers.length} columns`,
    });
  };

  const handleFileUpload = async (file: File) => {
    try {
      const text = await file.text();
      const lower = file.name.toLowerCase();
      const ds =
        lower.endsWith(".json") || lower.endsWith(".jsonl") || lower.endsWith(".ndjson")
          ? parseJsonlOrJson(text, file.name)
          : parseDelimitedText(text, file.name);
      if (ds.headers.length === 0 || ds.rows.length === 0) {
        addToast({ type: "warning", title: "File appears empty or invalid" });
        return;
      }
      loadDataset(ds);
    } catch (err) {
      addToast({ type: "error", title: "Failed to parse file", description: String(err) });
    }
  };

  const handleAddEtlStep = () => {
    if (!transformedDataset) return;
    const col = newStepCol || transformedDataset.headers[0];
    const id = newId("etl");
    let step: EtlStepConfig;
    switch (newStepType) {
      case "drop_duplicates":
        step = { id, type: "drop_duplicates" };
        break;
      case "drop_columns":
        step = { id, type: "drop_columns", columns: [col] };
        break;
      case "impute_missing":
        step = { id, type: "impute_missing", column: col, strategy: imputeStrategy };
        break;
      case "scale_numeric":
        step = { id, type: "scale_numeric", column: col, method: scaleMethod };
        break;
      case "clip_outliers":
        step = { id, type: "clip_outliers", column: col, iqrMultiplier: 1.5 };
        break;
      case "one_hot_encode":
        step = { id, type: "one_hot_encode", column: col, maxCategories: 8 };
        break;
      case "extract_date_parts":
        step = { id, type: "extract_date_parts", column: col };
        break;
      case "extract_text_features":
        step = { id, type: "extract_text_features", column: col };
        break;
      case "log1p":
        step = { id, type: "log1p", column: col };
        break;
    }
    setEtlSteps((prev) => [...prev, step]);
  };

  const handleExportCsv = () => {
    if (!transformedDataset) return;
    const csv = serializeDatasetToCsv(transformedDataset);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cleaned_${transformedDataset.name.replace(/\.[^.]+$/, "")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunBenchmark = () => {
    if (!transformedDataset) return;
    try {
      const res = runMlBenchmark(
        transformedDataset,
        taskType,
        targetCol || transformedDataset.headers[transformedDataset.headers.length - 1],
        Number(trainRatio) || 0.8
      );
      setReport(res);
      addToast({
        type: "success",
        title: "Benchmark completed",
        description: `Evaluated ${res.results.length} algorithms on ${res.testRows} test rows`,
      });
    } catch (err) {
      addToast({ type: "error", title: "Benchmark error", description: String(err) });
    }
  };

  const filteredGuides = ML_ALGORITHM_GUIDES.filter((g) => {
    if (eraFilter !== "all" && g.era !== eraFilter) return false;
    if (catFilter !== "all" && g.category !== catFilter) return false;
    return true;
  });

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text)] flex items-center gap-2">
            <BrainCircuit className="w-4 h-4 text-[var(--primary)]" />
            ML Lab, ETL Pipeline & Algorithm Test Bench
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Upload CSV/TSV/JSONL, profile & extract features, benchmark real algorithms, and compare Modern vs. Legacy ML systems
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => loadDataset(parseDelimitedText(SAMPLE_CHURN_CSV, "telco_churn_sample.csv"))}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Load Sample Churn CSV
          </Button>
          <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-medium bg-[var(--primary)] text-white cursor-pointer hover:opacity-90">
            <Upload className="w-3.5 h-3.5" />
            Upload CSV / JSONL
            <input
              type="file"
              accept=".csv,.tsv,.json,.jsonl,.ndjson"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileUpload(file);
              }}
            />
          </label>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[var(--border)] pb-1 overflow-x-auto">
        {[
          { id: "etl", label: "1. CSV Upload & ETL Pipeline", icon: <Database className="w-3.5 h-3.5" /> },
          { id: "bench", label: "2. ML Algorithm Test Bench", icon: <FlaskConical className="w-3.5 h-3.5" /> },
          { id: "guide", label: "3. Modern vs. Legacy ML Guide", icon: <BookOpen className="w-3.5 h-3.5" /> },
          { id: "workflows_formats", label: "4. Workflows & Popular Formats", icon: <Workflow className="w-3.5 h-3.5" /> },
          { id: "sql", label: "5. SQL Scratchpad", icon: <Database className="w-3.5 h-3.5" /> },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as MlTab)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
              tab === t.id
                ? "bg-[var(--accent)] text-[var(--primary)]"
                : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)]"
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: CSV UPLOAD & ETL */}
      {tab === "etl" && (
        <>
          {!transformedDataset || !profile ? (
            <EmptyState
              icon={<Upload className="w-5 h-5 text-[var(--primary)]" />}
              title="No dataset loaded yet"
              description="Upload any client .csv, .tsv, .json, or .jsonl file to automatically profile columns, extract date/text/one-hot features, clean nulls, and run algorithm benchmarks."
              action={
                <Button onClick={() => loadDataset(parseDelimitedText(SAMPLE_CHURN_CSV, "telco_churn_sample.csv"))}>
                  Load Sample Churn Dataset
                </Button>
              }
            />
          ) : (
            <div className="space-y-4">
              {/* Dataset Summary KPIs */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Card className="p-3.5">
                  <div className="text-[11px] text-[var(--text-muted)]">Dataset</div>
                  <div className="text-sm font-semibold truncate">{transformedDataset.name}</div>
                </Card>
                <Card className="p-3.5">
                  <div className="text-[11px] text-[var(--text-muted)]">Rows × Columns</div>
                  <div className="text-sm font-semibold tabular-nums">
                    {profile.rowCount} × {profile.columnCount}
                  </div>
                </Card>
                <Card className="p-3.5">
                  <div className="text-[11px] text-[var(--text-muted)]">Duplicate Rows</div>
                  <div className="text-sm font-semibold tabular-nums">{profile.duplicateRowCount}</div>
                </Card>
                <Card className="p-3.5 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] text-[var(--text-muted)]">ETL Steps</div>
                    <div className="text-sm font-semibold tabular-nums">{etlSteps.length} applied</div>
                  </div>
                  <Button size="sm" variant="outline" onClick={handleExportCsv}>
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </Button>
                </Card>
              </div>

              {/* ETL Pipeline Builder */}
              <Card className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    ETL & Feature Extraction Pipeline
                  </h2>
                  {etlSteps.length > 0 && (
                    <Button size="sm" variant="ghost" onClick={() => setEtlSteps([])}>
                      Clear All Steps
                    </Button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    className="w-56"
                    value={newStepType}
                    onChange={(e) => setNewStepType(e.target.value as EtlStepConfig["type"])}
                  >
                    <option value="impute_missing">Impute Missing Values</option>
                    <option value="drop_columns">Drop Column (e.g. ID)</option>
                    <option value="drop_duplicates">Drop Duplicate Rows</option>
                    <option value="scale_numeric">Scale Numeric (Z-Score / MinMax)</option>
                    <option value="clip_outliers">Clip Outliers (IQR)</option>
                    <option value="log1p">Log1p Transform (Skewed Numeric)</option>
                    <option value="one_hot_encode">One-Hot Encode Categorical</option>
                    <option value="extract_date_parts">Extract Date Features (Year/Month/DOW)</option>
                    <option value="extract_text_features">Extract Text Features (Len/Words)</option>
                  </Select>

                  {newStepType !== "drop_duplicates" && (
                    <Select
                      className="w-44"
                      value={newStepCol}
                      onChange={(e) => setNewStepCol(e.target.value)}
                    >
                      {transformedDataset.headers.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </Select>
                  )}

                  {newStepType === "impute_missing" && (
                    <Select
                      className="w-32"
                      value={imputeStrategy}
                      onChange={(e) => setImputeStrategy(e.target.value as "mean" | "median" | "mode")}
                    >
                      <option value="median">Median</option>
                      <option value="mean">Mean</option>
                      <option value="mode">Mode</option>
                    </Select>
                  )}

                  {newStepType === "scale_numeric" && (
                    <Select
                      className="w-36"
                      value={scaleMethod}
                      onChange={(e) => setScaleMethod(e.target.value as "standard" | "minmax")}
                    >
                      <option value="standard">StandardScaler</option>
                      <option value="minmax">MinMax (0-1)</option>
                    </Select>
                  )}

                  <Button size="sm" onClick={handleAddEtlStep}>
                    <Plus className="w-3.5 h-3.5" />
                    Add Step
                  </Button>
                </div>

                {etlSteps.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {etlSteps.map((s, idx) => (
                      <span
                        key={s.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[var(--bg)] border border-[var(--border)] text-[11px]"
                      >
                        <span className="font-mono text-[var(--primary)]">#{idx + 1}</span>
                        <span>{s.type}</span>
                        {"column" in s && <span className="text-[var(--text-muted)]">({s.column})</span>}
                        {"columns" in s && <span className="text-[var(--text-muted)]">({s.columns.join(",")})</span>}
                        <button
                          onClick={() => setEtlSteps((prev) => prev.filter((x) => x.id !== s.id))}
                          className="text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </Card>

              {/* Column Profiler */}
              <Card className="p-4 space-y-3 overflow-x-auto">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Column Profile & Statistics
                </h2>
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-[var(--border)] text-[11px] text-[var(--text-muted)]">
                    <tr>
                      <th className="py-2 pr-3">Column</th>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3">Missing</th>
                      <th className="py-2 pr-3">Unique</th>
                      <th className="py-2 pr-3">Stats / Top Values</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {profile.columns.map((c) => (
                      <tr key={c.name}>
                        <td className="py-2 pr-3 font-medium">{c.name}</td>
                        <td className="py-2 pr-3">
                          <Badge variant="info">{c.inferredType}</Badge>
                        </td>
                        <td className="py-2 pr-3 tabular-nums">
                          {c.missingCount} ({c.missingPercent}%)
                        </td>
                        <td className="py-2 pr-3 tabular-nums">{c.uniqueCount}</td>
                        <td className="py-2 pr-3 text-[11px] text-[var(--text-muted)]">
                          {c.inferredType === "numeric" && c.mean !== undefined
                            ? `min=${c.min}, max=${c.max}, mean=${c.mean.toFixed(2)}, std=${(c.std ?? 0).toFixed(2)}`
                            : c.topValues.map((tv) => `${tv.value} (${tv.count})`).join(", ")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>

              {/* Data Preview */}
              <Card className="p-4 space-y-2 overflow-x-auto">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Transformed Data Preview (First 10 Rows)
                </h2>
                <table className="w-full text-[11px] text-left">
                  <thead className="border-b border-[var(--border)] text-[var(--text-muted)]">
                    <tr>
                      {transformedDataset.headers.map((h) => (
                        <th key={h} className="py-1.5 pr-3 font-medium whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {transformedDataset.rows.slice(0, 10).map((r, i) => (
                      <tr key={i}>
                        {transformedDataset.headers.map((h) => (
                          <td key={h} className="py-1.5 pr-3 whitespace-nowrap">{r[h]}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            </div>
          )}
        </>
      )}

      {/* TAB 2: ML ALGORITHM TEST BENCH */}
      {tab === "bench" && (
        <div className="space-y-4">
          {!transformedDataset ? (
            <EmptyState
              icon={<FlaskConical className="w-5 h-5" />}
              title="Load a dataset first"
              description="Upload a CSV/JSONL or load the sample dataset to benchmark real Classification, Regression, and Clustering algorithms."
              action={
                <Button onClick={() => loadDataset(parseDelimitedText(SAMPLE_CHURN_CSV, "telco_churn_sample.csv"))}>
                  Load Sample Churn CSV
                </Button>
              }
            />
          ) : (
            <>
              <Card className="p-4 flex flex-wrap items-end gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Task Type</label>
                  <Select
                    className="w-44"
                    value={taskType}
                    onChange={(e) => setTaskType(e.target.value as typeof taskType)}
                  >
                    <option value="classification">Classification</option>
                    <option value="regression">Regression</option>
                    <option value="clustering">Clustering (Unsupervised)</option>
                  </Select>
                </div>

                {taskType !== "clustering" && (
                  <div>
                    <label className="block text-xs font-medium mb-1">Target Column</label>
                    <Select className="w-48" value={targetCol} onChange={(e) => setTargetCol(e.target.value)}>
                      {transformedDataset.headers.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </Select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium mb-1">Train Split</label>
                  <Select className="w-32" value={trainRatio} onChange={(e) => setTrainRatio(e.target.value)}>
                    <option value="0.8">80% / 20%</option>
                    <option value="0.7">70% / 30%</option>
                    <option value="0.75">75% / 25%</option>
                  </Select>
                </div>

                <Button onClick={handleRunBenchmark}>
                  <Play className="w-3.5 h-3.5" />
                  Run Real Algorithm Benchmark
                </Button>

                {report && (
                  <>
                    <Button
                      variant="outline"
                      onClick={() => downloadJson(`ml_benchmark_${transformedDataset.name}.json`, report)}
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export Report
                    </Button>
                    {projects.length > 0 && (
                      <div className="flex items-center gap-1.5 ml-auto">
                        <Select
                          className="w-44"
                          value={targetProjectId}
                          onChange={(e) => setTargetProjectId(e.target.value)}
                        >
                          {projects.map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                        </Select>
                        <Button variant="secondary" onClick={handleSaveReportToProject}>
                          <Save className="w-3.5 h-3.5" />
                          Save to Project
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </Card>

              {report && (
                <div className="space-y-4">
                  <Card className="p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold">
                        Leaderboard — {report.taskType.toUpperCase()} (Target: {report.targetColumn})
                      </span>
                      <span className="text-[var(--text-muted)]">
                        Train: {report.trainRows} rows · Test: {report.testRows} rows · Features: {report.featureCount}
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="border-b border-[var(--border)] text-[11px] text-[var(--text-muted)]">
                          <tr>
                            <th className="py-2 pr-3">Rank</th>
                            <th className="py-2 pr-3">Algorithm</th>
                            <th className="py-2 pr-3">Era</th>
                            <th className="py-2 pr-3">Metrics</th>
                            <th className="py-2 pr-3">Time (ms)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border)]">
                          {report.results.map((r, idx) => (
                            <tr key={r.algorithm}>
                              <td className="py-2.5 pr-3 font-semibold">#{idx + 1}</td>
                              <td className="py-2.5 pr-3 font-medium">{r.algorithm}</td>
                              <td className="py-2.5 pr-3">
                                <Badge variant={r.era === "modern" ? "success" : "muted"}>{r.era}</Badge>
                              </td>
                              <td className="py-2.5 pr-3 font-mono text-[11px]">
                                {Object.entries(r.metrics)
                                  .map(([k, v]) => `${k}: ${v}`)
                                  .join("  |  ")}
                              </td>
                              <td className="py-2.5 pr-3 tabular-nums">{r.trainTimeMs} ms</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Card>

                  {report.results[0]?.confusionMatrix && (
                    <Card className="p-4 space-y-2">
                      <div className="text-xs font-semibold">
                        Top Model Confusion Matrix ({report.results[0].algorithm})
                      </div>
                      <table className="text-xs border border-[var(--border)]">
                        <thead>
                          <tr className="bg-[var(--surface-elevated)]">
                            <th className="p-2 border border-[var(--border)]">Actual \ Pred</th>
                            {report.results[0].confusionMatrix.labels.map((l) => (
                              <th key={l} className="p-2 border border-[var(--border)]">{l}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {report.results[0].confusionMatrix.matrix.map((row, ri) => (
                            <tr key={ri}>
                              <td className="p-2 border border-[var(--border)] font-medium">
                                {report.results[0].confusionMatrix!.labels[ri]}
                              </td>
                              {row.map((cell, ci) => (
                                <td key={ci} className="p-2 border border-[var(--border)] text-center tabular-nums">
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </Card>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 3: MODERN VS LEGACY ML GUIDE */}
      {tab === "guide" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Select className="w-40" value={eraFilter} onChange={(e) => setEraFilter(e.target.value as typeof eraFilter)}>
              <option value="all">All Eras (Modern + Legacy)</option>
              <option value="modern">Modern / Up-to-Date</option>
              <option value="legacy">Legacy / Classic Baselines</option>
            </Select>
            <Select className="w-48" value={catFilter} onChange={(e) => setCatFilter(e.target.value as typeof catFilter)}>
              <option value="all">All Task Categories</option>
              <option value="classification">Tabular Clf / Reg</option>
              <option value="time_series">Time Series</option>
              <option value="nlp_llm">NLP / Embeddings / LLM</option>
              <option value="clustering">Clustering / Projection</option>
              <option value="anomaly">Anomaly Detection</option>
            </Select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredGuides.map((g) => (
              <Card key={g.id} className="p-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm text-[var(--text)]">{g.name}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">{g.family} · Sweet spot: {g.dataSizeSweetSpot}</div>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <Badge variant={g.era === "modern" ? "success" : "warning"}>
                      {g.era === "modern" ? "Modern" : "Legacy"}
                    </Badge>
                    <Badge variant="info">{g.interpretability} Interp.</Badge>
                  </div>
                </div>

                <div><strong className="text-emerald-500">Better in:</strong> {g.bestFor}</div>
                <div><strong className="text-amber-500">Trade-off / Weakness:</strong> {g.weaknesses}</div>
                <div><strong className="text-blue-500">Comparison:</strong> {g.betterThanLegacyWhen}</div>
                <div className="flex flex-wrap gap-1 pt-1">
                  {g.primaryMetrics.map((m) => (
                    <Badge key={m} variant="muted">{m}</Badge>
                  ))}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] pt-1 border-t border-[var(--border)]">
                  <strong>Production gotcha:</strong> {g.productionGotchas}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: WORKFLOWS & POPULAR FORMATS */}
      {tab === "workflows_formats" && (
        <div className="space-y-6">
          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" />
              Production ML & ETL Workflows
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
              {ML_WORKFLOW_TEMPLATES.map((wf) => (
                <Card key={wf.id} className="p-4 space-y-3 text-xs">
                  <div>
                    <div className="font-semibold text-sm">{wf.title}</div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{wf.useCase}</div>
                  </div>
                  <div className="space-y-2">
                    {wf.steps.map((st) => (
                      <div key={st.stage} className="p-2 rounded bg-[var(--bg)] border border-[var(--border)]">
                        <div className="font-semibold text-[var(--primary)]">{st.stage}</div>
                        <div className="mt-0.5">{st.action}</div>
                        <div className="text-[10px] text-amber-500 mt-0.5">Guardrail: {st.guardRail}</div>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {wf.recommendedMetrics.map((m) => (
                      <Badge key={m} variant="info">{m}</Badge>
                    ))}
                  </div>
                </Card>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              Popular Data, Analytics & Model Formats
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {POPULAR_DATA_FORMATS.map((fmt) => (
                <Card key={fmt.id} className="p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm">{fmt.name}</span>
                    <Badge variant="muted">{fmt.extension}</Badge>
                  </div>
                  <div className="text-[11px] text-[var(--primary)]">{fmt.category} · {fmt.schemaSupport}</div>
                  <div><strong>Best for:</strong> {fmt.bestFor}</div>
                  <div className="text-[11px] text-[var(--text-muted)]"><strong>Avoid when:</strong> {fmt.avoidWhen}</div>
                  <div className="text-[11px] text-amber-500 border-t border-[var(--border)] pt-1.5">
                    <strong>ETL tip:</strong> {fmt.etlNotes}
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: SQL SCRATCHPAD */}
      {tab === "sql" && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">SQL & Schema Scratchpad</h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Query your uploaded CSV/JSONL dataset in-memory or run read-only SELECT/PRAGMA queries against Cauldron SQLite
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Select
                className="w-48"
                value={sqlTarget}
                onChange={(e) => {
                  const v = e.target.value as "csv" | "sqlite";
                  setSqlTarget(v);
                  setSqlQuery(
                    v === "csv"
                      ? "SELECT * FROM dataset LIMIT 20"
                      : "SELECT name, type FROM sqlite_master WHERE type='table' ORDER BY name"
                  );
                }}
              >
                <option value="csv">Uploaded CSV / JSONL Dataset</option>
                <option value="sqlite">Cauldron SQLite DB (Read-Only)</option>
              </Select>
              <Button
                size="sm"
                onClick={async () => {
                  try {
                    if (sqlTarget === "csv") {
                      if (!transformedDataset) {
                        addToast({ type: "warning", title: "Load a CSV/JSONL dataset first" });
                        return;
                      }
                      setSqlResult(runSqlOnDataset(transformedDataset, sqlQuery));
                    } else {
                      const res = await api.runReadonlySqliteQuery(sqlQuery);
                      setSqlResult(res);
                    }
                  } catch (err) {
                    addToast({ type: "error", title: "SQL error", description: String(err) });
                  }
                }}
              >
                <Play className="w-3.5 h-3.5" />
                Run Query
              </Button>
            </div>
          </div>

          <Textarea
            rows={4}
            className="font-mono text-xs"
            value={sqlQuery}
            onChange={(e) => setSqlQuery(e.target.value)}
          />

          {sqlResult && (
            <div className="overflow-x-auto border border-[var(--border)] rounded">
              <table className="w-full text-[11px] text-left">
                <thead className="bg-[var(--surface-elevated)] border-b border-[var(--border)]">
                  <tr>
                    {sqlResult.columns.map((c) => (
                      <th key={c} className="p-2 font-semibold whitespace-nowrap">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {sqlResult.rows.map((row, ri) => (
                    <tr key={ri}>
                      {row.map((cell, ci) => (
                        <td key={ci} className="p-2 whitespace-nowrap">{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
};
