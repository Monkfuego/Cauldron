import React from "react";
import { Loader2 } from "lucide-react";

export const PageLoadingFallback: React.FC<{ label?: string }> = ({
  label = "Loading workspace module...",
}) => (
  <div className="p-6 max-w-7xl mx-auto space-y-5 animate-pulse">
    <div className="flex items-center gap-2.5 text-xs text-[var(--primary)] font-medium">
      <Loader2 className="w-4 h-4 animate-spin" />
      <span>{label}</span>
    </div>
    <div className="h-7 w-72 rounded-md bg-[var(--surface)] border border-[var(--border)]" />
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div className="h-32 rounded-lg bg-[var(--surface)] border border-[var(--border)]" />
      <div className="h-32 rounded-lg bg-[var(--surface)] border border-[var(--border)]" />
      <div className="h-32 rounded-lg bg-[var(--surface)] border border-[var(--border)]" />
    </div>
    <div className="h-64 rounded-lg bg-[var(--surface)] border border-[var(--border)]" />
  </div>
);
