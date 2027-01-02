"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Minus, Plus, RotateCcw } from "lucide-react";
import Modal from "@/components/shell/Modal";
import PillTabs from "@/components/shell/PillTabs";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { type BibleLook, DEFAULT_LOOK, LEADING, LOOK_CHOICES, SIZE } from "@/lib/bible-look";
import type { BibleLayout } from "@/lib/bible-reader";

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="space-y-2">
    <p className="text-sm font-bold text-foreground">{label}</p>
    {children}
  </div>
);

/** Everything about how the chapter is set; each change shows at once behind the sheet. */
export default function LookPanel({
  look,
  onChange,
  layout,
  onLayout,
  onClose,
}: {
  look: BibleLook;
  onChange: (next: BibleLook) => void;
  layout: BibleLayout;
  onLayout: (next: BibleLayout) => void;
  onClose: () => void;
}) {
  const t = useTranslations("BibleLook");
  const set = <K extends keyof BibleLook>(key: K, value: BibleLook[K]) => onChange({ ...look, [key]: value });
  const pills = (key: keyof typeof LOOK_CHOICES) => (
    <Row label={t(key)}>
      <PillTabs<string> size="sm" label={t(key)} value={look[key]} onChange={(v) => onChange({ ...look, [key]: v })} options={LOOK_CHOICES[key].map((v) => ({ value: v, label: t(`${key}_${v}`) }))} />
    </Row>
  );
  const number = (key: "size" | "leading", range: { min: number; max: number; step: number }, shown: string) => (
    <Row label={`${t(key)}: ${shown}`}>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="icon" className="size-11 rounded-full" aria-label={`${t("less")}: ${t(key)}`} disabled={look[key] <= range.min} onClick={() => set(key, look[key] - range.step)}>
          <Minus aria-hidden />
        </Button>
        <Slider aria-label={t(key)} min={range.min} max={range.max} step={range.step} value={[look[key]]} onValueChange={([v]) => set(key, v)} className="flex-1" />
        <Button type="button" variant="outline" size="icon" className="size-11 rounded-full" aria-label={`${t("more")}: ${t(key)}`} disabled={look[key] >= range.max} onClick={() => set(key, look[key] + range.step)}>
          <Plus aria-hidden />
        </Button>
      </div>
    </Row>
  );
  return (
    <Modal
      title={t("title")}
      onClose={onClose}
      className="max-h-[70dvh] sm:max-w-xl"
      footer={
        <Button type="button" variant="outline" className="w-full" onClick={() => onChange(DEFAULT_LOOK)}>
          <RotateCcw aria-hidden /> {t("reset")}
        </Button>
      }
    >
      <div className="space-y-5">
        {number("size", SIZE, `${look.size}px`)}
        {number("leading", LEADING, (look.leading / 10).toFixed(1))}
        {pills("width")}
        <Row label={t("layout")}>
          <PillTabs
            size="sm"
            label={t("layout")}
            value={layout}
            onChange={onLayout}
            options={[
              { value: "paragraph", label: t("layout_paragraph") },
              { value: "verses", label: t("layout_verses") },
            ]}
          />
        </Row>
        {pills("theme")}
        {pills("numbers")}
        <Row label={t("headings")}>
          <PillTabs
            size="sm"
            label={t("headings")}
            value={look.headings ? "on" : "off"}
            onChange={(v) => set("headings", v === "on")}
            options={[
              { value: "on", label: t("headings_on") },
              { value: "off", label: t("headings_off") },
            ]}
          />
        </Row>
        {pills("fontAr")}
        {pills("fontEn")}
        {pills("fontCop")}
        <p className="text-xs leading-relaxed text-muted-foreground">{t("headingsSource")}</p>
      </div>
    </Modal>
  );
}
