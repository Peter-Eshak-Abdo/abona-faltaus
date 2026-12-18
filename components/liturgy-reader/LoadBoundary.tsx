"use client";

import { useTranslations } from "next-intl";
import { Component, Suspense, type ReactNode } from "react";
import ActionableErrorCard from "@/components/errors/ActionableErrorCard";

interface BoundaryProps {
  /** What failed, for the message (already localized). */
  what: string;
  /** Extra hint shown when the browser is offline. */
  offlineHint?: string;
  children: ReactNode;
}

interface BoundaryLabels {
  failed: string;
}

interface BoundaryState {
  failed: boolean;
  error: unknown;
  attempt: number;
}

class ErrorBoundary extends Component<BoundaryProps & { labels: BoundaryLabels }, BoundaryState> {
  state: BoundaryState = { failed: false, error: null, attempt: 0 };

  static getDerivedStateFromError(error: unknown): Partial<BoundaryState> {
    return { failed: true, error };
  }

  retry = () => this.setState((s) => ({ failed: false, error: null, attempt: s.attempt + 1 }));

  render() {
    if (!this.state.failed) return <div key={this.state.attempt}>{this.props.children}</div>;
    const offline = typeof navigator !== "undefined" && !navigator.onLine;
    return (
      <ActionableErrorCard
        compact
        className="my-4"
        error={this.state.error}
        area="server"
        title={this.props.labels.failed}
        hint={offline ? this.props.offlineHint : undefined}
        onRetry={this.retry}
        component="LoadBoundary"
        doing={this.props.what}
      />
    );
  }
}

/** Suspense + error boundary with a retry button, for anything that reads a loader with use(). */
export default function LoadBoundary({ fallback, ...props }: BoundaryProps & { fallback: ReactNode }) {
  const t = useTranslations("Reader");
  return (
    <ErrorBoundary {...props} labels={{ failed: t("loadFailed", { what: props.what }) }}>
      <Suspense fallback={fallback}>{props.children}</Suspense>
    </ErrorBoundary>
  );
}
