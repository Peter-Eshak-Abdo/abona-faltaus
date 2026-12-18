"use client";

import { useId, type Ref } from "react";
import { useTranslations } from "next-intl";
import { Mail } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function EmailField({ value, onChange, inputRef }: { value: string; onChange: (v: string) => void; inputRef?: Ref<HTMLInputElement> }) {
  const t = useTranslations("Auth");
  const id = useId();
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-sm font-semibold text-foreground">
        {t("email")}
      </Label>
      <div className="relative">
        <Mail aria-hidden className="absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          id={id}
          ref={inputRef}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="name@example.com"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required
          className="rounded-xl border-border bg-muted ps-12 text-base text-foreground"
        />
      </div>
    </div>
  );
}
