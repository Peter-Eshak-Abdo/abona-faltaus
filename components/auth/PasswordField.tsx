"use client";

import { useId, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Eye, EyeOff, Lock } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface Props {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: "current-password" | "new-password";
  describedBy?: string;
  /** Beside the label (the "forgot password" link). */
  aside?: ReactNode;
}

/** A password input with its label and the "show" eye. */
export default function PasswordField({ label, value, onChange, autoComplete, describedBy, aside }: Props) {
  const t = useTranslations("Auth");
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} className="text-sm font-semibold text-foreground">
          {label}
        </Label>
        {aside}
      </div>
      <div className="relative">
        <Lock aria-hidden className="absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          id={id}
          type={shown ? "text" : "password"}
          placeholder="••••••••"
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={describedBy}
          required
          className="rounded-xl border-border bg-muted pe-12 ps-12 text-base text-foreground"
        />
        <button
          type="button"
          onClick={() => setShown(!shown)}
          aria-label={shown ? t("hidePassword") : t("showPassword")}
          aria-pressed={shown}
          className="absolute end-0 top-1/2 grid size-11 -translate-y-1/2 place-items-center text-muted-foreground hover:text-foreground"
        >
          {shown ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
        </button>
      </div>
    </div>
  );
}
