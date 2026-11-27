export type ColumnInferredType = "numeric" | "categorical" | "boolean" | "datetime" | "text";

export interface ColumnProfile {
  name: string;
  inferredType: ColumnInferredType;
  nonNullCount: number;
  missingCount: number;
  missingPercent: number;
  uniqueCount: number;
  min?: number;
  max?: number;
  mean?: number;
  std?: number;
  topValues: { value: string; count: number }[];
}

export interface TabularDataset {
  name: string;
  headers: string[];
  rows: Record<string, string>[];
}

export interface DatasetProfile {
  rowCount: number;
  columnCount: number;
  duplicateRowCount: number;
  columns: ColumnProfile[];
}

export type EtlStepConfig =
  | { id: string; type: "drop_columns"; columns: string[] }
  | { id: string; type: "drop_duplicates" }
  | { id: string; type: "impute_missing"; column: string; strategy: "mean" | "median" | "mode" | "constant"; constantValue?: string }
  | { id: string; type: "scale_numeric"; column: string; method: "standard" | "minmax" }
  | { id: string; type: "clip_outliers"; column: string; iqrMultiplier: number }
  | { id: string; type: "one_hot_encode"; column: string; maxCategories?: number }
  | { id: string; type: "extract_date_parts"; column: string }
  | { id: string; type: "extract_text_features"; column: string }
  | { id: string; type: "log1p"; column: string };

/** Parse RFC-4180 style CSV/TSV text into headers + row objects */
export function parseDelimitedText(text: string, name = "dataset.csv"): TabularDataset {
  const clean = text.replace(/^\uFEFF/, "").trim();
  if (!clean) return { name, headers: [], rows: [] };

  const firstLine = clean.split(/\r?\n/)[0] ?? "";
  const delimiter = firstLine.includes("\t") && !firstLine.includes(",") ? "\t" : ",";

  const matrix: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && next === "\n") i++;
      row.push(field.trim());
      if (row.some((cell) => cell !== "")) matrix.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell !== "")) matrix.push(row);

  if (matrix.length === 0) return { name, headers: [], rows: [] };

  const headers = matrix[0].map((h, idx) => h || `col_${idx + 1}`);
  const rows = matrix.slice(1).map((vals) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? "";
    });
    return obj;
  });

  return { name, headers, rows };
}

export function parseJsonlOrJson(text: string, name = "dataset.jsonl"): TabularDataset {
  const trimmed = text.trim();
  if (!trimmed) return { name, headers: [], rows: [] };

  let records: Record<string, unknown>[] = [];
  if (trimmed.startsWith("[")) {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) records = parsed as Record<string, unknown>[];
  } else {
    records = trimmed
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0)
      .map((l) => JSON.parse(l) as Record<string, unknown>);
  }

  const headerSet = new Set<string>();
  records.forEach((r) => Object.keys(r).forEach((k) => headerSet.add(k)));
  const headers = Array.from(headerSet);
  const rows = records.map((r) => {
    const obj: Record<string, string> = {};
    for (const h of headers) {
      const v = r[h];
      obj[h] = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
    }
    return obj;
  });

  return { name, headers, rows };
}

export function serializeDatasetToCsv(dataset: TabularDataset): string {
  const escapeCell = (val: string) => {
    if (val.includes(",") || val.includes('"') || val.includes("\n")) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };
  const lines = [
    dataset.headers.map(escapeCell).join(","),
    ...dataset.rows.map((r) => dataset.headers.map((h) => escapeCell(r[h] ?? "")).join(",")),
  ];
  return lines.join("\n");
}

export function profileDataset(dataset: TabularDataset): DatasetProfile {
  const rowCount = dataset.rows.length;
  const seenRows = new Set<string>();
  let duplicateRowCount = 0;

  for (const r of dataset.rows) {
    const sig = dataset.headers.map((h) => r[h] ?? "").join("\u0001");
    if (seenRows.has(sig)) duplicateRowCount++;
    else seenRows.add(sig);
  }

  const columns: ColumnProfile[] = dataset.headers.map((col) => {
    const rawVals = dataset.rows.map((r) => (r[col] ?? "").trim());
    const nonEmpty = rawVals.filter((v) => v !== "" && v.toLowerCase() !== "null" && v.toLowerCase() !== "na");
    const missingCount = rowCount - nonEmpty.length;
    const freq = new Map<string, number>();
    for (const v of nonEmpty) freq.set(v, (freq.get(v) ?? 0) + 1);

    const nums = nonEmpty.map((v) => Number(v)).filter((n) => !Number.isNaN(n) && Number.isFinite(n));
    const isNumeric = nonEmpty.length > 0 && nums.length === nonEmpty.length;
    const isBool =
      nonEmpty.length > 0 &&
      nonEmpty.every((v) => ["true", "false", "0", "1", "yes", "no"].includes(v.toLowerCase()));
    const isDate =
      !isNumeric &&
      nonEmpty.length > 0 &&
      nonEmpty.filter((v) => /^\d{4}-\d{2}-\d{2}/.test(v) || !Number.isNaN(Date.parse(v))).length >=
        nonEmpty.length * 0.85;

    let inferredType: ColumnInferredType = "categorical";
    if (isBool && freq.size <= 2) inferredType = "boolean";
    else if (isNumeric) inferredType = "numeric";
    else if (isDate) inferredType = "datetime";
    else if (freq.size > Math.max(20, nonEmpty.length * 0.6)) inferredType = "text";

    let min: number | undefined;
    let max: number | undefined;
    let mean: number | undefined;
    let std: number | undefined;
    if (isNumeric && nums.length > 0) {
      min = Math.min(...nums);
      max = Math.max(...nums);
      mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      const variance = nums.reduce((a, b) => a + (b - mean!) ** 2, 0) / nums.length;
      std = Math.sqrt(variance);
    }

    const topValues = Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([value, count]) => ({ value, count }));

    return {
      name: col,
      inferredType,
      nonNullCount: nonEmpty.length,
      missingCount,
      missingPercent: rowCount > 0 ? Math.round((missingCount / rowCount) * 1000) / 10 : 0,
      uniqueCount: freq.size,
      min,
      max,
      mean,
      std,
      topValues,
    };
  });

  return {
    rowCount,
    columnCount: dataset.headers.length,
    duplicateRowCount,
    columns,
  };
}

export function applyEtlPipeline(dataset: TabularDataset, steps: EtlStepConfig[]): TabularDataset {
  let headers = [...dataset.headers];
  let rows = dataset.rows.map((r) => ({ ...r }));

  const isMissing = (v: string | undefined) =>
    v === undefined || v.trim() === "" || v.trim().toLowerCase() === "null" || v.trim().toLowerCase() === "na";

  for (const step of steps) {
    if (step.type === "drop_columns") {
      const dropSet = new Set(step.columns);
      headers = headers.filter((h) => !dropSet.has(h));
      rows = rows.map((r) => {
        const next: Record<string, string> = {};
        for (const h of headers) next[h] = r[h] ?? "";
        return next;
      });
    } else if (step.type === "drop_duplicates") {
      const seen = new Set<string>();
      rows = rows.filter((r) => {
        const sig = headers.map((h) => r[h] ?? "").join("\u0001");
        if (seen.has(sig)) return false;
        seen.add(sig);
        return true;
      });
    } else if (step.type === "impute_missing") {
      const col = step.column;
      if (!headers.includes(col)) continue;
      let fill = step.constantValue ?? "0";
      if (step.strategy === "mean" || step.strategy === "median") {
        const nums = rows
          .map((r) => Number(r[col]))
          .filter((n) => !Number.isNaN(n) && Number.isFinite(n))
          .sort((a, b) => a - b);
        if (nums.length > 0) {
          if (step.strategy === "mean") {
            fill = String(Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 1000) / 1000);
          } else {
            const mid = Math.floor(nums.length / 2);
            fill = String(nums.length % 2 === 0 ? (nums[mid - 1] + nums[mid]) / 2 : nums[mid]);
          }
        }
      } else if (step.strategy === "mode") {
        const counts = new Map<string, number>();
        for (const r of rows) {
          if (!isMissing(r[col])) counts.set(r[col], (counts.get(r[col]) ?? 0) + 1);
        }
        const top = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0];
        if (top) fill = top[0];
      }
      rows.forEach((r) => {
        if (isMissing(r[col])) r[col] = fill;
      });
    } else if (step.type === "scale_numeric") {
      const col = step.column;
      if (!headers.includes(col)) continue;
      const nums = rows.map((r) => Number(r[col])).filter((n) => !Number.isNaN(n));
      if (nums.length === 0) continue;
      const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      const std = Math.sqrt(nums.reduce((a, b) => a + (b - mean) ** 2, 0) / nums.length) || 1;
      const min = Math.min(...nums);
      const span = Math.max(...nums) - min || 1;
      rows.forEach((r) => {
        const val = Number(r[col]);
        if (!Number.isNaN(val)) {
          const scaled = step.method === "standard" ? (val - mean) / std : (val - min) / span;
          r[col] = String(Math.round(scaled * 10000) / 10000);
        }
      });
    } else if (step.type === "clip_outliers") {
      const col = step.column;
      if (!headers.includes(col)) continue;
      const nums = rows.map((r) => Number(r[col])).filter((n) => !Number.isNaN(n)).sort((a, b) => a - b);
      if (nums.length < 4) continue;
      const q1 = nums[Math.floor(nums.length * 0.25)];
      const q3 = nums[Math.floor(nums.length * 0.75)];
      const iqr = q3 - q1;
      const low = q1 - step.iqrMultiplier * iqr;
      const high = q3 + step.iqrMultiplier * iqr;
      rows.forEach((r) => {
        const val = Number(r[col]);
        if (!Number.isNaN(val)) {
          r[col] = String(Math.min(high, Math.max(low, val)));
        }
      });
    } else if (step.type === "log1p") {
      const col = step.column;
      if (!headers.includes(col)) continue;
      rows.forEach((r) => {
        const val = Number(r[col]);
        if (!Number.isNaN(val) && val >= 0) {
          r[col] = String(Math.round(Math.log1p(val) * 10000) / 10000);
        }
      });
    } else if (step.type === "one_hot_encode") {
      const col = step.column;
      if (!headers.includes(col)) continue;
      const maxCats = step.maxCategories ?? 8;
      const freq = new Map<string, number>();
      for (const r of rows) {
        if (!isMissing(r[col])) freq.set(r[col], (freq.get(r[col]) ?? 0) + 1);
      }
      const cats = Array.from(freq.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, maxCats)
        .map(([k]) => k);
      const newCols = cats.map((c) => `${col}_${c.replace(/[^a-zA-Z0-9]+/g, "_")}`);
      headers = headers.filter((h) => h !== col).concat(newCols);
      rows.forEach((r) => {
        const val = r[col];
        delete r[col];
        cats.forEach((c, idx) => {
          r[newCols[idx]] = val === c ? "1" : "0";
        });
      });
    } else if (step.type === "extract_date_parts") {
      const col = step.column;
      if (!headers.includes(col)) continue;
      const yCol = `${col}_year`;
      const mCol = `${col}_month`;
      const dCol = `${col}_dow`;
      for (const nc of [yCol, mCol, dCol]) {
        if (!headers.includes(nc)) headers.push(nc);
      }
      rows.forEach((r) => {
        const d = new Date(r[col]);
        if (!Number.isNaN(d.getTime())) {
          r[yCol] = String(d.getFullYear());
          r[mCol] = String(d.getMonth() + 1);
          r[dCol] = String(d.getDay());
        } else {
          r[yCol] = "0";
          r[mCol] = "0";
          r[dCol] = "0";
        }
      });
    } else if (step.type === "extract_text_features") {
      const col = step.column;
      if (!headers.includes(col)) continue;
      const lenCol = `${col}_char_len`;
      const wordsCol = `${col}_word_count`;
      for (const nc of [lenCol, wordsCol]) {
        if (!headers.includes(nc)) headers.push(nc);
      }
      rows.forEach((r) => {
        const txt = r[col] ?? "";
        r[lenCol] = String(txt.length);
        r[wordsCol] = String(txt.trim() ? txt.trim().split(/\s+/).length : 0);
      });
    }
  }

  return { name: dataset.name, headers, rows };
}

export interface BenchmarkModelResult {
  algorithm: string;
  era: "legacy" | "modern";
  primaryScore: number;
  metrics: Record<string, number | string>;
  trainTimeMs: number;
  confusionMatrix?: { labels: string[]; matrix: number[][] };
}

export interface BenchmarkRunReport {
  taskType: "classification" | "regression" | "clustering";
  targetColumn: string;
  trainRows: number;
  testRows: number;
  featureCount: number;
  results: BenchmarkModelResult[];
}

function seededShuffle<T>(arr: T[], seed = 42): T[] {
  const out = [...arr];
  let s = seed;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) % 4294967296;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function encodeNumericMatrix(
  dataset: TabularDataset,
  featureCols: string[]
): number[][] {
  const colEncoders = featureCols.map((col) => {
    const vals = dataset.rows.map((r) => (r[col] ?? "").trim());
    const nums = vals.map((v) => Number(v));
    const isNum = vals.some((v) => v !== "") && nums.every((n, i) => vals[i] === "" || !Number.isNaN(n));
    if (isNum) {
      const valid = nums.filter((n) => !Number.isNaN(n));
      const mean = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : 0;
      const std = Math.sqrt(valid.reduce((a, b) => a + (b - mean) ** 2, 0) / (valid.length || 1)) || 1;
      return (v: string) => {
        const n = Number(v);
        return v === "" || Number.isNaN(n) ? 0 : (n - mean) / std;
      };
    }
    const map = new Map<string, number>();
    let idx = 0;
    for (const v of vals) {
      if (!map.has(v)) map.set(v, idx++);
    }
    const denom = Math.max(1, map.size - 1);
    return (v: string) => (map.get(v) ?? 0) / denom;
  });

  return dataset.rows.map((r) => colEncoders.map((enc, i) => enc((r[featureCols[i]] ?? "").trim())));
}

export function runMlBenchmark(
  dataset: TabularDataset,
  taskType: "classification" | "regression" | "clustering",
  targetColumn: string,
  trainRatio = 0.8
): BenchmarkRunReport {
  const featureCols = dataset.headers.filter((h) => h !== targetColumn);
  if (dataset.rows.length < 6 || featureCols.length === 0) {
    throw new Error("Need at least 6 rows and 1 feature column to run benchmark.");
  }

  const X = encodeNumericMatrix(dataset, featureCols);

  if (taskType === "clustering") {
    const start = performance.now();
    const k = Math.min(3, Math.max(2, Math.floor(Math.sqrt(X.length / 2))));
    const centroids = X.slice(0, k).map((v) => [...v]);
    const labels = new Array(X.length).fill(0);

    for (let iter = 0; iter < 20; iter++) {
      for (let i = 0; i < X.length; i++) {
        let bestC = 0;
        let bestD = Infinity;
        for (let c = 0; c < k; c++) {
          let d = 0;
          for (let f = 0; f < X[i].length; f++) d += (X[i][f] - centroids[c][f]) ** 2;
          if (d < bestD) {
            bestD = d;
            bestC = c;
          }
        }
        labels[i] = bestC;
      }
      for (let c = 0; c < k; c++) {
        const members = X.filter((_, i) => labels[i] === c);
        if (members.length === 0) continue;
        for (let f = 0; f < featureCols.length; f++) {
          centroids[c][f] = members.reduce((s, m) => s + m[f], 0) / members.length;
        }
      }
    }
    let inertia = 0;
    for (let i = 0; i < X.length; i++) {
      for (let f = 0; f < featureCols.length; f++) {
        inertia += (X[i][f] - centroids[labels[i]][f]) ** 2;
      }
    }
    const elapsed = Math.round((performance.now() - start) * 100) / 100;
    return {
      taskType,
      targetColumn: "(Unsupervised)",
      trainRows: X.length,
      testRows: 0,
      featureCount: featureCols.length,
      results: [
        {
          algorithm: `K-Means (k=${k})`,
          era: "legacy",
          primaryScore: Math.round(inertia * 100) / 100,
          metrics: { Inertia_WCSS: Math.round(inertia * 100) / 100, Clusters: k },
          trainTimeMs: elapsed,
        },
      ],
    };
  }

  const indices = seededShuffle(dataset.rows.map((_, i) => i));
  const splitIdx = Math.max(3, Math.min(indices.length - 2, Math.floor(indices.length * trainRatio)));
  const trainIdx = indices.slice(0, splitIdx);
  const testIdx = indices.slice(splitIdx);

  if (taskType === "regression") {
    const yAll = dataset.rows.map((r) => Number(r[targetColumn]));
    if (yAll.some((n) => Number.isNaN(n))) {
      throw new Error(`Target column "${targetColumn}" contains non-numeric values for regression.`);
    }

    const evalReg = (preds: number[]) => {
      const actuals = testIdx.map((i) => yAll[i]);
      const meanY = actuals.reduce((a, b) => a + b, 0) / actuals.length;
      let sse = 0;
      let sae = 0;
      let sst = 0;
      for (let i = 0; i < actuals.length; i++) {
        const err = actuals[i] - preds[i];
        sse += err * err;
        sae += Math.abs(err);
        sst += (actuals[i] - meanY) ** 2;
      }
      const rmse = Math.sqrt(sse / actuals.length);
      const mae = sae / actuals.length;
      const r2 = sst > 0 ? 1 - sse / sst : 0;
      return {
        RMSE: Math.round(rmse * 1000) / 1000,
        MAE: Math.round(mae * 1000) / 1000,
        R2: Math.round(r2 * 10000) / 10000,
      };
    };

    const results: BenchmarkModelResult[] = [];

    // 1. Mean Baseline
    const t0 = performance.now();
    const trainMean = trainIdx.reduce((s, i) => s + yAll[i], 0) / trainIdx.length;
    const m0 = evalReg(testIdx.map(() => trainMean));
    results.push({
      algorithm: "Dummy Mean Baseline",
      era: "legacy",
      primaryScore: m0.R2,
      metrics: m0,
      trainTimeMs: Math.round((performance.now() - t0) * 100) / 100,
    });

    // 2. Ridge Linear Regression (GD)
    const runLinear = (l2: number, label: string) => {
      const s = performance.now();
      const w = new Array(featureCols.length).fill(0);
      let b = trainMean;
      const lr = 0.05;
      for (let epoch = 0; epoch < 180; epoch++) {
        const gw = new Array(featureCols.length).fill(0);
        let gb = 0;
        for (const idx of trainIdx) {
          let pred = b;
          for (let f = 0; f < featureCols.length; f++) pred += w[f] * X[idx][f];
          const err = pred - yAll[idx];
          gb += err;
          for (let f = 0; f < featureCols.length; f++) gw[f] += err * X[idx][f];
        }
        const n = trainIdx.length;
        b -= (lr * gb) / n;
        for (let f = 0; f < featureCols.length; f++) {
          w[f] -= lr * (gw[f] / n + l2 * w[f]);
        }
      }
      const preds = testIdx.map((idx) => {
        let p = b;
        for (let f = 0; f < featureCols.length; f++) p += w[f] * X[idx][f];
        return p;
      });
      const metrics = evalReg(preds);
      results.push({
        algorithm: label,
        era: "legacy",
        primaryScore: metrics.R2,
        metrics,
        trainTimeMs: Math.round((performance.now() - s) * 100) / 100,
      });
    };
    runLinear(0, "Linear Regression (OLS)");
    runLinear(0.1, "Ridge Regression (L2)");

    // 3. k-NN Regressor
    const tKnn = performance.now();
    const k = Math.min(5, trainIdx.length);
    const knnPreds = testIdx.map((ti) => {
      const dists = trainIdx
        .map((tri) => {
          let d = 0;
          for (let f = 0; f < featureCols.length; f++) d += (X[ti][f] - X[tri][f]) ** 2;
          return { d, y: yAll[tri] };
        })
        .sort((a, b) => a.d - b.d)
        .slice(0, k);
      return dists.reduce((s, item) => s + item.y, 0) / k;
    });
    const mKnn = evalReg(knnPreds);
    results.push({
      algorithm: `k-NN Regressor (k=${k})`,
      era: "legacy",
      primaryScore: mKnn.R2,
      metrics: mKnn,
      trainTimeMs: Math.round((performance.now() - tKnn) * 100) / 100,
    });

    results.sort((a, b) => b.primaryScore - a.primaryScore);
    return {
      taskType,
      targetColumn,
      trainRows: trainIdx.length,
      testRows: testIdx.length,
      featureCount: featureCols.length,
      results,
    };
  }

  // CLASSIFICATION
  const labels = Array.from(new Set(dataset.rows.map((r) => (r[targetColumn] ?? "").trim()))).filter(Boolean);
  if (labels.length < 2) {
    throw new Error(`Target column "${targetColumn}" needs at least 2 distinct classes.`);
  }
  const labelToIdx = new Map(labels.map((l, i) => [l, i]));
  const yIdx = dataset.rows.map((r) => labelToIdx.get((r[targetColumn] ?? "").trim()) ?? 0);

  const evalClf = (preds: number[]) => {
    const K = labels.length;
    const matrix = Array.from({ length: K }, () => new Array(K).fill(0));
    let correct = 0;
    for (let i = 0; i < testIdx.length; i++) {
      const actual = yIdx[testIdx[i]];
      const pred = preds[i];
      matrix[actual][pred]++;
      if (actual === pred) correct++;
    }
    let f1Sum = 0;
    let precSum = 0;
    let recSum = 0;
    for (let c = 0; c < K; c++) {
      const tp = matrix[c][c];
      const fp = matrix.reduce((s, row, rIdx) => (rIdx === c ? s : s + row[c]), 0);
      const fn = matrix[c].reduce((s, val, cIdx) => (cIdx === c ? s : s + val), 0);
      const prec = tp + fp > 0 ? tp / (tp + fp) : 0;
      const rec = tp + fn > 0 ? tp / (tp + fn) : 0;
      const f1 = prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : 0;
      precSum += prec;
      recSum += rec;
      f1Sum += f1;
    }
    const acc = correct / testIdx.length;
    return {
      metrics: {
        Accuracy: Math.round(acc * 10000) / 10000,
        Macro_F1: Math.round((f1Sum / K) * 10000) / 10000,
        Precision: Math.round((precSum / K) * 10000) / 10000,
        Recall: Math.round((recSum / K) * 10000) / 10000,
      },
      confusionMatrix: { labels, matrix },
    };
  };

  const results: BenchmarkModelResult[] = [];

  // 1. Majority Class Baseline
  const t0 = performance.now();
  const counts = new Array(labels.length).fill(0);
  trainIdx.forEach((i) => counts[yIdx[i]]++);
  const maj = counts.indexOf(Math.max(...counts));
  const ev0 = evalClf(testIdx.map(() => maj));
  results.push({
    algorithm: "Majority Class Baseline",
    era: "legacy",
    primaryScore: ev0.metrics.Macro_F1,
    metrics: ev0.metrics,
    confusionMatrix: ev0.confusionMatrix,
    trainTimeMs: Math.round((performance.now() - t0) * 100) / 100,
  });

  // 2. Gaussian Naive Bayes
  const tNb = performance.now();
  const priors = counts.map((c) => Math.log((c + 1) / (trainIdx.length + labels.length)));
  const means = labels.map((_, c) => {
    const members = trainIdx.filter((i) => yIdx[i] === c);
    return featureCols.map((__, f) =>
      members.length ? members.reduce((s, i) => s + X[i][f], 0) / members.length : 0
    );
  });
  const vars = labels.map((_, c) => {
    const members = trainIdx.filter((i) => yIdx[i] === c);
    return featureCols.map((__, f) =>
      members.length
        ? members.reduce((s, i) => s + (X[i][f] - means[c][f]) ** 2, 0) / members.length + 1e-4
        : 1
    );
  });
  const nbPreds = testIdx.map((ti) => {
    let bestC = 0;
    let bestLogP = -Infinity;
    for (let c = 0; c < labels.length; c++) {
      let lp = priors[c];
      for (let f = 0; f < featureCols.length; f++) {
        const v = vars[c][f];
        lp += -0.5 * Math.log(2 * Math.PI * v) - ((X[ti][f] - means[c][f]) ** 2) / (2 * v);
      }
      if (lp > bestLogP) {
        bestLogP = lp;
        bestC = c;
      }
    }
    return bestC;
  });
  const evNb = evalClf(nbPreds);
  results.push({
    algorithm: "Gaussian Naive Bayes",
    era: "legacy",
    primaryScore: evNb.metrics.Macro_F1,
    metrics: evNb.metrics,
    confusionMatrix: evNb.confusionMatrix,
    trainTimeMs: Math.round((performance.now() - tNb) * 100) / 100,
  });

  // 3. k-NN Classifier
  const tKnn = performance.now();
  const k = Math.min(5, trainIdx.length);
  const knnPreds = testIdx.map((ti) => {
    const top = trainIdx
      .map((tri) => {
        let d = 0;
        for (let f = 0; f < featureCols.length; f++) d += (X[ti][f] - X[tri][f]) ** 2;
        return { d, c: yIdx[tri] };
      })
      .sort((a, b) => a.d - b.d)
      .slice(0, k);
    const votes = new Array(labels.length).fill(0);
    top.forEach((item) => votes[item.c]++);
    return votes.indexOf(Math.max(...votes));
  });
  const evKnn = evalClf(knnPreds);
  results.push({
    algorithm: `k-Nearest Neighbors (k=${k})`,
    era: "legacy",
    primaryScore: evKnn.metrics.Macro_F1,
    metrics: evKnn.metrics,
    confusionMatrix: evKnn.confusionMatrix,
    trainTimeMs: Math.round((performance.now() - tKnn) * 100) / 100,
  });

  // 4. Bagged Decision Stump Ensemble (Random-Forest style)
  const tEns = performance.now();
  const nTrees = 15;
  const stumps: { f: number; thresh: number; leftC: number; rightC: number }[] = [];
  for (let t = 0; t < nTrees; t++) {
    const bag = Array.from({ length: trainIdx.length }, (_, idx) => trainIdx[(idx * 7 + t * 13) % trainIdx.length]);
    let bestImpurity = Infinity;
    let bestStump = { f: 0, thresh: 0, leftC: maj, rightC: maj };
    for (let f = 0; f < featureCols.length; f++) {
      const vals = bag.map((i) => X[i][f]).sort((a, b) => a - b);
      const thresh = vals[Math.floor(vals.length / 2)] ?? 0;
      const lCounts = new Array(labels.length).fill(0);
      const rCounts = new Array(labels.length).fill(0);
      let lTot = 0;
      let rTot = 0;
      for (const i of bag) {
        if (X[i][f] <= thresh) {
          lCounts[yIdx[i]]++;
          lTot++;
        } else {
          rCounts[yIdx[i]]++;
          rTot++;
        }
      }
      const gini = (cArr: number[], tot: number) =>
        tot === 0 ? 0 : 1 - cArr.reduce((s, c) => s + (c / tot) ** 2, 0);
      const imp = (lTot * gini(lCounts, lTot) + rTot * gini(rCounts, rTot)) / bag.length;
      if (imp < bestImpurity) {
        bestImpurity = imp;
        bestStump = {
          f,
          thresh,
          leftC: lCounts.indexOf(Math.max(...lCounts)),
          rightC: rCounts.indexOf(Math.max(...rCounts)),
        };
      }
    }
    stumps.push(bestStump);
  }
  const ensPreds = testIdx.map((ti) => {
    const votes = new Array(labels.length).fill(0);
    stumps.forEach((st) => {
      const c = X[ti][st.f] <= st.thresh ? st.leftC : st.rightC;
      votes[c]++;
    });
    return votes.indexOf(Math.max(...votes));
  });
  const evEns = evalClf(ensPreds);
  results.push({
    algorithm: "Bagged Tree Ensemble (15 estimators)",
    era: "modern",
    primaryScore: evEns.metrics.Macro_F1,
    metrics: evEns.metrics,
    confusionMatrix: evEns.confusionMatrix,
    trainTimeMs: Math.round((performance.now() - tEns) * 100) / 100,
  });

  results.sort((a, b) => b.primaryScore - a.primaryScore);
  return {
    taskType,
    targetColumn,
    trainRows: trainIdx.length,
    testRows: testIdx.length,
    featureCount: featureCols.length,
    results,
  };
}

export const SAMPLE_CHURN_CSV = `customer_id,tenure_months,monthly_charges,support_tickets,contract_type,signup_date,churned
C001,2,2400,4,Monthly,2026-08-01,Yes
C002,36,1200,0,Annual,2023-10-12,No
C003,14,1800,1,Annual,2025-09-05,No
C004,1,2900,5,Monthly,2026-10-20,Yes
C005,24,1500,1,TwoYear,2024-11-11,No
C006,4,2600,3,Monthly,2026-07-15,Yes
C007,48,1100,0,TwoYear,2022-11-01,No
C008,3,2200,4,Monthly,2026-08-19,Yes
C009,19,1650,1,Annual,2025-04-02,No
C010,6,2100,2,Monthly,2026-05-10,No
C011,2,2800,6,Monthly,2026-09-22,Yes
C012,30,1300,0,TwoYear,2024-05-17,No
C013,5,2500,3,Monthly,2026-06-14,Yes
C014,22,1400,1,Annual,2025-01-08,No
C015,1,3100,5,Monthly,2026-10-03,Yes
C016,40,1250,0,TwoYear,2023-07-21,No`;
