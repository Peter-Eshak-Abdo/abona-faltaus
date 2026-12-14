"use client";
import Image from "next/image";
import { useTranslations } from "next-intl";
import LiturgicalSeasonBadge from "@/components/liturgical/LiturgicalSeasonBadge";

export default function LogoHeader() {
  const t = useTranslations("Common");

  return (
    <div className="absolute top-2 left-1/2 -translate-x-1/2 bg-white/10 backdrop-blur-md rounded-full flex flex-col items-center shadow-xl/30 inset-shadow-sm border-white/20 w-11/12 md:w-50 z-30 py-2">
      <div className="flex items-center justify-between w-full px-2 gap-2">
        <Image
          src="/images/eagle.webp"
          alt="Logo"
          width={48}
          height={48}
          sizes="48px"
          className="rounded-full border-blue-300 justify-self-start flex-none w-auto h-auto"
          priority
        />
        <h1 className="font-bold text-2xl md:text-4xl flex-initial grow text-center">
          {t("appName")}
        </h1>
        <div className="flex items-center gap-2 shrink-0">
          {/* <LanguageSwitcher compact className="hidden sm:inline-flex" /> */}
          <Image
            src="/images/eagle.webp"
            alt="Logo"
            width={48}
            height={48}
            sizes="48px"
            className="rounded-full border-blue-300 justify-self-end flex-none w-auto h-auto"
            style={{ transform: "scaleX(-1)" }}
            priority
          />
        </div>
      </div>
      <LiturgicalSeasonBadge className="mt-3" />
      {/* <div className="sm:hidden mt-1">
        <LanguageSwitcher compact />
      </div> */}
    </div>
  );
}
