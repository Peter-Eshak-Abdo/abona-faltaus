"use client";

import { useTranslations } from "next-intl";
import { Component, Suspense, type ReactNode } from "react";

interface BoundaryProps {
  /** What failed, for the message (already localized). */
  what: string;
  /** Extra hint shown when the browser is offline. */
  offlineHint?: string;
  children: ReactNode;
}

interface BoundaryLabels {
  failed: string;
  offline: string;
  online: string;
  retry: string;
}

interface BoundaryState {
  failed: boolean;
  attempt: number;
}

class ErrorBoundary extends Component<BoundaryProps & { labels: BoundaryLabels }, BoundaryState> {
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
        <p className="font-bold">{this.props.labels.failed}</p>
        <p className="mt-1 text-muted-foreground">
          {offline
            ? this.props.offlineHint ?? this.props.labels.offline
            : this.props.labels.online}
        </p>
        <button
          type="button"
          onClick={this.retry}
          className="mt-3 min-h-11 rounded-md bg-primary px-4 text-sm font-bold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {this.props.labels.retry}
        </button>
      </div>
    );
  }
}

/** Suspense + error boundary with a retry button, for anything that reads a loader with use(). */
export default function LoadBoundary({ fallback, ...props }: BoundaryProps & { fallback: ReactNode }) {
  const t = useTranslations("Reader");
  return (
    <ErrorBoundary {...props} labels={{ failed: t("loadFailed", { what: props.what }), offline: t("loadOffline"), online: t("checkRetry"), retry: t("retry") }}>
      <Suspense fallback={fallback}>{props.children}</Suspense>
    </ErrorBoundary>
  );
}
