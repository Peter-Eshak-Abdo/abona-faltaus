"use client";

import { useTranslations } from "next-intl";
import { CheckCircle2, Circle } from "lucide-react";
import { PASSWORD_RULES, type PasswordRule } from "@/lib/auth/password-policy";

/** The rules a new password must meet, ticked as it is typed. */
export default function PasswordRules({ password, id }: { password: string; id?: string }) {
  const t = useTranslations("Auth");
  const LABEL: Record<PasswordRule, string> = { length: t("req.length"), lower: t("req.lower"), upper: t("req.upper"), digit: t("req.digit"), symbol: t("req.symbol") };
  return (
    <div id={id} className="rounded-xl border border-border bg-muted p-3 text-sm">
      <p className="mb-2 font-semibold text-muted-foreground">{t("requirements")}</p>
      <ul className="space-y-1.5">
        {(Object.keys(PASSWORD_RULES) as PasswordRule[]).map((rule) => {
          const met = PASSWORD_RULES[rule](password);
          const Icon = met ? CheckCircle2 : Circle;
          return (
            <li key={rule} data-rule={rule} data-met={met} className={met ? "flex items-center gap-2 font-medium text-success" : "flex items-center gap-2 text-muted-foreground"}>
              <Icon aria-hidden className="size-5 shrink-0" />
              {LABEL[rule]}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
