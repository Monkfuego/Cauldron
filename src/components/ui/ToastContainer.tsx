import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from "lucide-react";
import { useAppStore } from "@/stores/useAppStore";

export function ToastContainer() {
  const toasts = useAppStore((s) => s.toasts);
  const removeToast = useAppStore((s) => s.removeToast);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex w-80 flex-col gap-2">
      {toasts.map((t) => {
        const Icon =
          t.type === "success"
            ? CheckCircle2
            : t.type === "error"
              ? AlertCircle
              : t.type === "warning"
                ? AlertTriangle
                : Info;
        const iconColor =
          t.type === "success"
            ? "text-emerald-500"
            : t.type === "error"
              ? "text-red-500"
              : t.type === "warning"
                ? "text-amber-500"
                : "text-blue-500";

        return (
          <div
            key={t.id}
            className="flex items-start gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 shadow-lg"
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[var(--text)]">{t.title}</p>
              {t.description && (
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{t.description}</p>
              )}
            </div>
            <button
              onClick={() => removeToast(t.id)}
              className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
