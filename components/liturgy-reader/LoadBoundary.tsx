"use client";

import { Component, Suspense, type ReactNode } from "react";

interface BoundaryProps {
  /** What failed, for the message ("القراءات", "هذا الجزء"). */
  what: string;
  /** Extra hint shown when the browser is offline. */
  offlineHint?: string;
  children: ReactNode;
}

interface BoundaryState {
  failed: boolean;
  attempt: number;
}

class ErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { failed: false, attempt: 0 };

  static getDerivedStateFromError(): Partial<BoundaryState> {
    return { failed: true };
  }

  retry = () => this.setState((s) => ({ failed: false, attempt: s.attempt + 1 }));

  render() {
    if (!this.state.failed) return <div key={this.state.attempt}>{this.props.children}</div>;
    const offline = typeof navigator !== "undefined" && !navigator.onLine;
    return (
      <div role="alert" className="my-4 rounded-lg border border-border bg-card px-4 py-3 text-sm">
        <p className="font-bold">تعذّر تحميل {this.props.what}.</p>
        <p className="mt-1 text-muted-foreground">
          {offline
            ? this.props.offlineHint ?? "أنت غير متصل بالإنترنت. افتح هذه الصفحة مرة وأنت متصل ليُحفظ محتواها للاستخدام دون اتصال."
            : "تحقق من الاتصال ثم أعد المحاولة."}
        </p>
        <button
          type="button"
          onClick={this.retry}
          className="mt-3 min-h-11 rounded-md bg-primary px-4 text-sm font-bold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          إعادة المحاولة
        </button>
      </div>
    );
  }
}

/** Suspense + error boundary with a retry button, for anything that reads a loader with use(). */
export default function LoadBoundary({ fallback, ...props }: BoundaryProps & { fallback: ReactNode }) {
  return (
    <ErrorBoundary {...props}>
      <Suspense fallback={fallback}>{props.children}</Suspense>
    </ErrorBoundary>
  );
}
