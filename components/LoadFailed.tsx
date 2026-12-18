"use client";

import ActionableErrorCard from "@/components/errors/ActionableErrorCard";

/** Inside a page, where the content would be: the request failed (which is not the same as "nothing found"). */
export default function LoadFailed({ onRetry, component = "LoadFailed" }: { onRetry: () => void; component?: string }) {
  return <ActionableErrorCard error="Failed to fetch" onRetry={onRetry} component={component} />;
}
