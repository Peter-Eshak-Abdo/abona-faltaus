"use client";

import { useId, type ReactNode } from "react";
import { SectionHeading, SurfaceCard } from "@/components/shell/PageShell";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/** One category of settings. */
export function SettingsSection({ id, icon, title, hint, children }: { id: string; icon: ReactNode; title: string; hint?: string; children: ReactNode }) {
  return (
    <SurfaceCard id={id} role="region" aria-labelledby={`${id}-title`} className="scroll-mt-32">
      <SectionHeading id={`${id}-title`} icon={icon} hint={hint}>
        {title}
      </SectionHeading>
      <div className="divide-y divide-border">{children}</div>
    </SurfaceCard>
  );
}

/** A setting with a label, what it does, and its control (below the text when the control is wide). */
export function SettingRow({ label, hint, children, wide = false }: { label: ReactNode; hint?: ReactNode; children?: ReactNode; wide?: boolean }) {
  return (
    <div className={cn("py-4 last:pb-0", wide ? "space-y-3" : "flex flex-wrap items-center justify-between gap-3")}>
      <div className="min-w-0 flex-1 basis-48">
        <p className="font-bold">{label}</p>
        {hint && <p className="text-sm leading-relaxed text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

/** An on/off setting: the whole row is the target. */
export function SwitchRow({ label, hint, checked, onChange, disabled, busy }: { label: string; hint?: ReactNode; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean; busy?: boolean }) {
  const id = useId();
  return (
    <label htmlFor={id} className={cn("flex min-h-14 cursor-pointer items-center gap-3 py-3 last:pb-0", disabled && "cursor-not-allowed")}>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{label}</span>
        {hint && (
          <span id={`${id}-hint`} className="block text-sm leading-relaxed text-muted-foreground">
            {hint}
          </span>
        )}
      </span>
      <Switch id={id} aria-label={label} aria-describedby={hint ? `${id}-hint` : undefined} checked={checked} disabled={disabled || busy} aria-busy={busy} onCheckedChange={onChange} />
    </label>
  );
}
