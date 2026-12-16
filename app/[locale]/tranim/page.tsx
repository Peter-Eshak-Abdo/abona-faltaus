"use client";

import PageHeader from "@/components/shell/PageHeader";
import { PageShell, SurfaceCard } from "@/components/shell/PageShell";
import KyamaPlayer from "./KyamaPlayer";
import MeladPlayer from "./MeladPlayer";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useTranslations } from "next-intl";

export default function Tranim() {
  const t = useTranslations('Tranim');

  return (
    <>
      <PageHeader title={t("pageTitle")} subtitle={t("subtitle")} width="md" />
      <PageShell width="md">
        <SurfaceCard>
      <Accordion type="single" collapsible defaultValue="melad" className="w-full">
        <AccordionItem value="melad">
          <AccordionTrigger>{t('meladSection')}</AccordionTrigger>
          <AccordionContent>
            <MeladPlayer />
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="kyama">
          <AccordionTrigger>{t('kyamaSection')}</AccordionTrigger>
          <AccordionContent>
            <KyamaPlayer />
          </AccordionContent>
        </AccordionItem>
        </Accordion>
        </SurfaceCard>
      </PageShell>
    </>
  );
}
