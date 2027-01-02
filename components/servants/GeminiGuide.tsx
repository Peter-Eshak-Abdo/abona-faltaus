import { useTranslations } from "next-intl";
import { GraduationCap, ShieldCheck } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { SectionHeading, SurfaceCard } from "@/components/shell/PageShell";

const STEPS = ["s1", "s2", "s3", "s4", "s5", "s6"] as const;
const CHECKS = ["c1", "c2", "c3", "c4"] as const;

/** From "I have never used it" to a picture on the screen of the class, in six steps. */
export default function GeminiGuide() {
  const t = useTranslations("Library.guide");
  return (
    <SurfaceCard data-testid="gemini-guide" className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <SectionHeading icon={<GraduationCap />} hint={t("hint")}>{t("title")}</SectionHeading>
      <ol className="grid gap-3 md:grid-cols-2">
        {STEPS.map((s, i) => (
          <li key={s} className="flex gap-3 rounded-xl bg-muted/50 p-3">
            <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{i + 1}</span>
            <div className="min-w-0"><h3 className="font-bold">{t(`${s}.title`)}</h3><p className="text-sm leading-relaxed text-muted-foreground">{t(`${s}.text`)}</p></div>
          </li>
        ))}
      </ol>
      <div className="rounded-xl border border-border p-3">
        <h3 className="flex items-center gap-2 font-bold"><ShieldCheck aria-hidden className="size-5 text-primary-readable" /> {t("checkTitle")}</h3>
        <ul className="mt-2 list-disc space-y-1 ps-5 text-sm leading-relaxed">{CHECKS.map((c) => <li key={c}>{t(c)}</li>)}</ul>
        <p className="mt-2 text-sm">{t.rich("studio", { link: (x) => <Link href="/studio" className="font-bold text-primary-readable underline">{x}</Link> })}</p>
      </div>
    </SurfaceCard>
  );
}
