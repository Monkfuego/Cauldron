import type { TabularDataset } from "@/services/ml/etlEngine";

export interface CsvSqlResult {
  columns: string[];
  rows: string[][];
}

/**
 * Lightweight SQL query engine for in-memory CSV/JSONL datasets.
 * Supports: SELECT [cols | * | COUNT(*) | SUM(col) | AVG(col) | MIN(col) | MAX(col)]
 *           FROM dataset [WHERE col op val] [GROUP BY col] [ORDER BY col [ASC|DESC]] [LIMIT n]
 */
export function runSqlOnDataset(dataset: TabularDataset, sql: string): CsvSqlResult {
  const clean = sql.trim().replace(/;+$/, "");
  const match = clean.match(
    /^SELECT\s+(.+?)\s+FROM\s+\w+(?:\s+WHERE\s+(.+?))?(?:\s+GROUP\s+BY\s+([a-zA-Z0-9_]+))?(?:\s+ORDER\s+BY\s+([a-zA-Z0-9_().*]+)(?:\s+(ASC|DESC))?)?(?:\s+LIMIT\s+(\d+))?$/i
  );

  if (!match) {
    throw new Error(
      "Supported syntax: SELECT <cols|*> FROM dataset [WHERE col = val] [GROUP BY col] [ORDER BY col ASC|DESC] [LIMIT n]"
    );
  }

  const [, selectClause, whereClause, groupByCol, orderCol, orderDir, limitStr] = match;

  let workingRows = [...dataset.rows];

  // WHERE filtering
  if (whereClause) {
    const conds = whereClause.split(/\s+AND\s+/i);
    for (const cond of conds) {
      const m = cond.trim().match(/^([a-zA-Z0-9_]+)\s*(=|!=|<>|>=|<=|>|<|LIKE)\s*(.+)$/i);
      if (!m) throw new Error(`Unsupported WHERE condition: "${cond}"`);
      const [, col, op, rawVal] = m;
      const target = rawVal.trim().replace(/^['"]|['"]$/g, "");
      workingRows = workingRows.filter((r) => {
        const cell = r[col] ?? "";
        const numCell = Number(cell);
        const numTarget = Number(target);
        const bothNum = cell !== "" && !Number.isNaN(numCell) && !Number.isNaN(numTarget);
        switch (op.toUpperCase()) {
          case "=":
            return bothNum ? numCell === numTarget : cell === target;
          case "!=":
          case "<>":
            return bothNum ? numCell !== numTarget : cell !== target;
          case ">":
            return bothNum ? numCell > numTarget : cell > target;
          case "<":
            return bothNum ? numCell < numTarget : cell < target;
          case ">=":
            return bothNum ? numCell >= numTarget : cell >= target;
          case "<=":
            return bothNum ? numCell <= numTarget : cell <= target;
          case "LIKE": {
            const pattern = target.replace(/%/g, ".*").replace(/_/g, ".");
            return new RegExp(`^${pattern}$`, "i").test(cell);
          }
          default:
            return true;
        }
      });
    }
  }

  const selectItems = selectClause.split(",").map((s) => s.trim());
  const hasAggregate = selectItems.some((s) => /^(COUNT|SUM|AVG|MIN|MAX)\s*\(/i.test(s));

  let columns: string[] = [];
  let resultRows: Record<string, string>[] = [];

  if (groupByCol || hasAggregate) {
    const groups = new Map<string, Record<string, string>[]>();
    if (groupByCol) {
      for (const r of workingRows) {
        const key = r[groupByCol] ?? "";
        const arr = groups.get(key) ?? [];
        arr.push(r);
        groups.set(key, arr);
      }
    } else {
      groups.set("__all__", workingRows);
    }

    const evalExpr = (expr: string, grpKey: string, grpRows: Record<string, string>[]): { colName: string; val: string } => {
      const aliasMatch = expr.match(/^(.+?)\s+AS\s+([a-zA-Z0-9_]+)$/i);
      const rawExpr = aliasMatch ? aliasMatch[1].trim() : expr;
      const alias = aliasMatch ? aliasMatch[2].trim() : rawExpr;

      const agg = rawExpr.match(/^(COUNT|SUM|AVG|MIN|MAX)\s*\(\s*([a-zA-Z0-9_*]+)\s*\)$/i);
      if (!agg) {
        return { colName: alias, val: groupByCol ? grpKey : (grpRows[0]?.[rawExpr] ?? "") };
      }
      const [, fn, col] = agg;
      const fnUp = fn.toUpperCase();
      if (fnUp === "COUNT") {
        const cnt = col === "*" ? grpRows.length : grpRows.filter((r) => (r[col] ?? "") !== "").length;
        return { colName: alias, val: String(cnt) };
      }
      const nums = grpRows.map((r) => Number(r[col])).filter((n) => !Number.isNaN(n));
      if (nums.length === 0) return { colName: alias, val: "0" };
      if (fnUp === "SUM") return { colName: alias, val: String(Math.round(nums.reduce((a, b) => a + b, 0) * 1000) / 1000) };
      if (fnUp === "AVG") return { colName: alias, val: String(Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 1000) / 1000) };
      if (fnUp === "MIN") return { colName: alias, val: String(Math.min(...nums)) };
      return { colName: alias, val: String(Math.max(...nums)) };
    };

    for (const [gk, grows] of groups.entries()) {
      const rowObj: Record<string, string> = {};
      const colsForRow: string[] = [];
      for (const item of selectItems) {
        const { colName, val } = evalExpr(item, gk, grows);
        colsForRow.push(colName);
        rowObj[colName] = val;
      }
      columns = colsForRow;
      resultRows.push(rowObj);
    }
  } else {
    columns =
      selectItems.length === 1 && selectItems[0] === "*"
        ? [...dataset.headers]
        : selectItems.map((s) => s.replace(/^.+\s+AS\s+/i, "").trim());

    resultRows = workingRows.map((r) => {
      const obj: Record<string, string> = {};
      for (const col of columns) obj[col] = r[col] ?? "";
      return obj;
    });
  }

  if (orderCol) {
    const desc = orderDir?.toUpperCase() === "DESC";
    resultRows.sort((a, b) => {
      const av = a[orderCol] ?? "";
      const bv = b[orderCol] ?? "";
      const an = Number(av);
      const bn = Number(bv);
      const cmp = !Number.isNaN(an) && !Number.isNaN(bn) ? an - bn : av.localeCompare(bv);
      return desc ? -cmp : cmp;
    });
  }

  const limit = limitStr ? Number(limitStr) : 200;
  resultRows = resultRows.slice(0, limit);

  return {
    columns,
    rows: resultRows.map((r) => columns.map((c) => r[c] ?? "")),
  };
}
