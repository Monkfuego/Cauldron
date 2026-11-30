import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button, Card } from "@/components/ui/Primitives";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || "Unexpected rendering error" };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 max-w-xl mx-auto mt-10">
          <Card className="p-5 space-y-3 text-xs border-red-500/40">
            <div className="flex items-center gap-2 text-red-400 font-semibold text-sm">
              <AlertTriangle className="w-4 h-4" />
              Module crashed while rendering
            </div>
            <p className="font-mono text-[11px] text-[var(--text-muted)] break-words">
              {this.state.message}
            </p>
            <Button
              size="sm"
              onClick={() => this.setState({ hasError: false, message: "" })}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retry View
            </Button>
          </Card>
        </div>
      );
    }
    return this.props.children;
  }
}
