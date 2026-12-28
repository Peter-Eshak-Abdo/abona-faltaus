"use client";

import { useTranslations } from "next-intl";
import { HeartHandshake, Phone } from "lucide-react";
import { SectionHeading, SurfaceCard } from "@/components/shell/PageShell";
import { Button } from "@/components/ui/button";

/** Shown to somebody whose words sound like a cry for help: people to talk to now, before any review. */
export default function CareCard({ onClose }: { onClose: () => void }) {
  const t = useTranslations("Community.care");
  return (
    <SurfaceCard role="alert" className="border-primary" data-testid="care-card">
      <SectionHeading icon={<HeartHandshake />}>{t("title")}</SectionHeading>
      <p className="leading-relaxed">{t("text")}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {/* 16328: mental health line of Egypt's Ministry of Health, day and night. 123: ambulance. */}
        <Button asChild className="min-h-11">
          <a href="tel:16328">
            <Phone aria-hidden /> {t("mentalHealth")} <bdi>16328</bdi>
          </a>
        </Button>
        <Button asChild variant="outline" className="min-h-11">
          <a href="tel:123">
            <Phone aria-hidden /> {t("ambulance")} <bdi>123</bdi>
          </a>
        </Button>
        <Button type="button" variant="ghost" className="min-h-11" onClick={onClose}>
          {t("close")}
        </Button>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{t("outside")}</p>
    </SurfaceCard>
  );
}
