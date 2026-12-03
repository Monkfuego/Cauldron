import React from "react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useAppStore } from "@/stores/useAppStore";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "outline";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  className,
  children,
  ...props
}) => {
  const variants = {
    primary: "bg-[var(--primary)] text-[var(--primary-foreground)] hover:bg-[#7c3aed] border border-transparent shadow-xs",
    secondary: "bg-[var(--surface-elevated)] text-[var(--text)] hover:bg-[var(--border)] border border-[var(--border)]",
    outline: "bg-transparent text-[var(--text)] hover:bg-[var(--surface-elevated)] border border-[var(--border)]",
    ghost: "bg-transparent text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)] border border-transparent",
    danger: "bg-[var(--danger)] text-white hover:opacity-90 border border-transparent",
  };
  const sizes = {
    sm: "h-7 px-2.5 text-xs rounded-lg gap-1.5",
    md: "h-8.5 px-3.5 text-xs font-medium rounded-lg gap-2",
    lg: "h-10 px-4 text-sm font-medium rounded-lg gap-2",
  };
  return (
    <button
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center whitespace-nowrap transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
};

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => (
  <div
    className={cn(
      "glass-card rounded-xl border border-transparent transition-colors",
      className
    )}
    {...props}
  >
    {children}
  </div>
);

interface BadgeProps {
  children: React.ReactNode;
  variant?: "default" | "success" | "warning" | "danger" | "info" | "muted";
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = "default",
  className,
}) => {
  const styles = {
    default: "bg-[var(--surface-elevated)] text-[var(--text)] border-transparent",
    success: "bg-[var(--surface-elevated)]/80 text-emerald-600 dark:text-emerald-400/90 border-transparent",
    warning: "bg-[var(--surface-elevated)]/80 text-amber-600 dark:text-amber-400/90 border-transparent",
    danger: "bg-[var(--surface-elevated)]/80 text-rose-600 dark:text-rose-400/90 border-transparent",
    info: "bg-[var(--surface-elevated)]/80 text-[var(--text)] border-transparent",
    muted: "bg-transparent text-[var(--text-muted)] border-transparent",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 text-[10px] font-medium rounded-md border tracking-wide",
        styles[variant],
        className
      )}
    >
      {children}
    </span>
  );
};

export const Input: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({
  className,
  ...props
}) => (
  <input
    className={cn(
      "w-full h-8.5 px-3 text-xs bg-[var(--surface-solid)]/80 text-[var(--text)] border border-[var(--border)] rounded-lg placeholder:text-[var(--text-muted)]/80 focus:outline-none focus:border-[var(--primary)] focus:ring-1 focus:ring-[var(--primary)]/40 transition-colors",
      className
    )}
    {...props}
  />
);

export const Textarea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = ({
  className,
  ...props
}) => (
  <textarea
    className={cn(
      "w-full px-3 py-2 text-xs bg-[var(--surface-solid)]/80 text-[var(--text)] border border-[var(--border)] rounded-lg placeholder:text-[var(--text-muted)]/80 focus:outline-none focus:border-[var(--primary)] focus:ring-1 focus:ring-[var(--primary)]/40 transition-colors resize-y",
      className
    )}
    {...props}
  />
);

export const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({
  className,
  children,
  ...props
}) => (
  <select
    className={cn(
      "w-full h-8.5 px-2.5 text-xs bg-[var(--surface-solid)] text-[var(--text)] border border-[var(--border)] rounded-lg focus:outline-none focus:border-[var(--primary)] focus:ring-1 focus:ring-[var(--primary)]/40 transition-colors",
      className
    )}
    {...props}
  >
    {children}
  </select>
);

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center text-center py-12 px-6 border border-dashed border-[var(--border)] rounded-[6px] bg-[var(--surface)]/50">
    <div className="w-10 h-10 rounded-[4px] bg-[var(--surface-elevated)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)] mb-3">
      {icon}
    </div>
    <h3 className="text-sm font-medium text-[var(--text)] mb-1">{title}</h3>
    <p className="text-xs text-[var(--text-muted)] max-w-md mb-4">{description}</p>
    {action}
  </div>
);

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidth = "max-w-lg", children }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div
        className={cn(
          "w-full glass-panel border border-[var(--border)] rounded-[6px] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]",
          maxWidth
        )}
      >
        <div className="flex items-start justify-between px-5 py-3.5 border-b border-[var(--border)]">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text)]">{title}</h2>
            {subtitle && (
              <p className="text-xs text-[var(--text-muted)] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useAppStore();
  if (toasts.length === 0) return null;

  const icons = {
    success: <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />,
    error: <XCircle className="w-4 h-4 text-red-500 shrink-0" />,
    warning: <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />,
    info: <Info className="w-4 h-4 text-[#A78BFA] shrink-0" />,
  };

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 w-80">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="flex items-start gap-2.5 p-3 rounded-[6px] glass-panel border border-[var(--border)] text-xs"
        >
          {icons[t.type]}
          <div className="flex-1 min-w-0">
            <div className="font-medium text-[var(--text)]">{t.title}</div>
            {t.description && (
              <div className="text-[var(--text-muted)] mt-0.5 break-words">{t.description}</div>
            )}
          </div>
          <button
            onClick={() => removeToast(t.id)}
            className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};

export const ConfirmDialog: React.FC = () => {
  const { confirmDialog, closeConfirm } = useAppStore();
  if (!confirmDialog?.open) return null;

  return (
    <Modal open={confirmDialog.open} onClose={closeConfirm} title={confirmDialog.title} maxWidth="max-w-md">
      <p className="text-xs text-[var(--text-muted)] leading-relaxed mb-5">
        {confirmDialog.description}
      </p>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={closeConfirm}>
          Cancel
        </Button>
        <Button
          variant={confirmDialog.variant === "danger" ? "danger" : "primary"}
          onClick={async () => {
            const action = confirmDialog.onConfirm;
            closeConfirm();
            await action();
          }}
        >
          {confirmDialog.confirmLabel ?? "Confirm"}
        </Button>
      </div>
    </Modal>
  );
};
