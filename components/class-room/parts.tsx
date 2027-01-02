"use client";

import { MessageCircle, Phone } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { ClassData, Member } from "@/lib/class-room";
import { dateLocale } from "@/lib/date-locale";
import { egyptianPhone, international, isMobile } from "@/lib/phone";

export interface TabProps {
  name: string;
  data: ClassData;
  onChange: (data: ClassData) => void;
}
/** "2027-01-08" → "الجمعة، ٨ يناير ٢٠٢٧". The date is a calendar day, so no time zone may move it. */
export function useDay() {
  const locale = useLocale();
  return (date: string, short = false) => (/^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T12:00:00Z`).toLocaleDateString(dateLocale(locale), { timeZone: "UTC", day: "numeric", month: short ? "short" : "long", ...(short ? {} : { weekday: "long", year: "numeric" }) }) : "");
}
export const newId = () => crypto.randomUUID().slice(0, 13);

/** Call and WhatsApp, for the member and the parent. */
export function Reach({ member }: { member: Member }) {
  const t = useTranslations("ClassRoom");
  const numbers = [
    { who: member.name, raw: member.phone },
    { who: member.parent || t("parentOf", { name: member.name }), raw: member.parentPhone },
  ].filter((n): n is { who: string; raw: string } => !!n.raw);
  if (!numbers.length) return null;
  return (
    <div className="flex flex-wrap gap-x-4 print:hidden">
      {numbers.map(({ who, raw }) => {
        const phone = egyptianPhone(raw);
        return (
          <span key={who + raw} className="flex items-center text-sm">
            <a href={`tel:${phone ?? raw}`} aria-label={t("callName", { name: who })} className="flex min-h-11 items-center gap-1 rounded-lg px-1 font-bold text-primary-readable underline underline-offset-4"><Phone aria-hidden className="size-4" /> <bdi>{raw}</bdi></a>
            {phone && isMobile(phone) && <a href={`https://wa.me/${international(phone)}`} target="_blank" rel="noopener noreferrer" aria-label={t("whatsappName", { name: who })} className="grid size-11 place-items-center rounded-full hover:bg-muted"><MessageCircle aria-hidden className="size-5 text-success" /></a>}
          </span>
        );
      })}
    </div>
  );
}
