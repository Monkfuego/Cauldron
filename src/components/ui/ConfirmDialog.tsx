import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { useAppStore } from "@/stores/useAppStore";
import { Button, Modal } from "./Primitives";

export function ConfirmDialog() {
  const confirmDialog = useAppStore((s) => s.confirmDialog);
  const closeConfirm = useAppStore((s) => s.closeConfirm);
  const [busy, setBusy] = useState(false);

  if (!confirmDialog?.open) return null;

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await confirmDialog.onConfirm();
      closeConfirm();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={confirmDialog.open} onClose={closeConfirm} title={confirmDialog.title} maxWidth="max-w-md">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-500">
          <AlertTriangle className="h-4 w-4" />
        </div>
        <p className="text-xs leading-relaxed text-[var(--text-muted)]">
          {confirmDialog.description}
        </p>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="ghost" onClick={closeConfirm} disabled={busy}>
          Cancel
        </Button>
        <Button
          variant={confirmDialog.variant === "danger" ? "danger" : "primary"}
          loading={busy}
          onClick={handleConfirm}
        >
          {confirmDialog.confirmLabel || "Confirm"}
        </Button>
      </div>
    </Modal>
  );
}
