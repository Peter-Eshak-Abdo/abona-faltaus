"use client";

import PageHeader from "@/components/shell/PageHeader";
import { PageShell, SurfaceCard } from "@/components/shell/PageShell";
import AbDaodLam3yAltobaPlayer from "./AbDaodLam3yAltobaPlayer";
import AbDaodLam3yAlslaPlayer from "./AbDaodLam3yAlslaPlayer";
import BabaShenodyPlayer from "./BabaShenodyPlayer";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useTranslations } from "next-intl";

export default function W3zat() {
  const t = useTranslations('Sermons');

  return (
    <>
      <PageHeader title={t("pageTitle")} subtitle={t("subtitle")} width="md" />
      <PageShell width="md">
        <SurfaceCard>
        <Accordion type="single" collapsible defaultValue="dawood">
          <AccordionItem value="dawood">
            <AccordionTrigger>{t('dawoodSection')}</AccordionTrigger>
            <AccordionContent>
              <Accordion type="single" collapsible>
                <AccordionItem value="prayer">
                  <AccordionTrigger>{t('prayerSection')}</AccordionTrigger>
                  <AccordionContent>
                    <AbDaodLam3yAlslaPlayer />
                  </AccordionContent>
                </AccordionItem>
                <AccordionItem value="repentance">
                  <AccordionTrigger>{t('repentanceSection')}</AccordionTrigger>
                  <AccordionContent>
                    <AbDaodLam3yAltobaPlayer />
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="shenouda">
            <AccordionTrigger>{t('shenoudaSection')}</AccordionTrigger>
            <AccordionContent>
              <BabaShenodyPlayer />
            </AccordionContent>
          </AccordionItem>
        </Accordion>
        </SurfaceCard>
      </PageShell>
    </>
  );
}
