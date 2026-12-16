"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A row of choices of which one is active (views, scripts, filters). Scrolls sideways when it is too long. */
export default function PillTabs<T extends string>({
  value,
  onChange,
  options,
  label,
  size = "md",
  stretch = false,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: ReadonlyArray<{ value: T; label: ReactNode; icon?: ReactNode; title?: string }>;
  label: string;
  size?: "sm" | "md";
  /** Share the width equally. */
  stretch?: boolean;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn("scrollbar-none flex max-w-full gap-1 overflow-x-auto rounded-full bg-muted p-1", stretch ? "w-full" : "w-fit", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cn(
            "flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-bold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-primary aria-pressed:text-primary-foreground [&_svg]:size-4 [&_svg]:shrink-0",
            size === "sm" ? "min-h-9 px-3 text-xs sm:text-sm" : "min-h-10 px-4 text-sm",
            stretch && "flex-1",
          )}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}
