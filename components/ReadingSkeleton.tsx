/** Placeholder with the shape of the reading cards, so the page does not jump when the text arrives. */
export default function ReadingSkeleton({ label, cards = 3 }: { label: string; cards?: number }) {
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} aria-hidden className="animate-pulse space-y-3 rounded-2xl border border-border bg-card p-4 motion-reduce:animate-none">
          <div className="h-5 w-1/3 rounded bg-muted" />
          <div className="h-4 rounded bg-muted" />
          <div className="h-4 rounded bg-muted" />
          <div className="h-4 w-2/3 rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}
