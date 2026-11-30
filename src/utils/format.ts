export function newId(prefix = ""): string {
  const uuid = crypto.randomUUID();
  return prefix ? `${prefix}_${uuid.slice(0, 12)}` : uuid;
}

/** Approximate FX rates relative to 1 USD; updated dynamically via `setLiveExchangeRates`. */
export const USD_RATES: Record<string, number> = {
  USD: 1,
  INR: 85,
  EUR: 0.92,
  GBP: 0.79,
  SGD: 1.34,
  AED: 3.67,
  CAD: 1.4,
  AUD: 1.54,
};

export function setLiveExchangeRates(rates: Record<string, number>): void {
  for (const [k, v] of Object.entries(rates)) {
    if (typeof v === "number" && v > 0) {
      USD_RATES[k.toUpperCase()] = v;
    }
  }
}

export function convertCurrency(
  amount: number,
  fromCurrency = "INR",
  toCurrency = "INR"
): number {
  const value = Number(amount) || 0;
  const from = (fromCurrency || "INR").toUpperCase();
  const to = (toCurrency || "INR").toUpperCase();
  if (from === to || value === 0) return value;
  const fromRate = USD_RATES[from];
  const toRate = USD_RATES[to];
  if (!fromRate || !toRate) return value;
  const converted = (value / fromRate) * toRate;
  return to === "INR" ? Math.round(converted) : Math.round(converted * 100) / 100;
}

export function formatCurrency(amount: number, currency = "INR"): string {
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: currency === "INR" ? 0 : 2,
    }).format(amount || 0);
  } catch {
    return `${currency} ${(amount || 0).toLocaleString()}`;
  }
}

export function formatDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function currentMonthPrefix(): string {
  return new Date().toISOString().slice(0, 7);
}

export function isOverdue(dateStr?: string | null): boolean {
  if (!dateStr) return false;
  return dateStr.slice(0, 10) < todayIsoDate();
}

export function isDueToday(dateStr?: string | null): boolean {
  if (!dateStr) return false;
  return dateStr.slice(0, 10) === todayIsoDate();
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
