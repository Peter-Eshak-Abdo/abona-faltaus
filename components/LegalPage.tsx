import Image from "next/image";
import { FaArrowRight } from "react-icons/fa";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import docs from "@/lib/legal-docs.json";

const CONTACT_EMAIL = process.env.NEXT_PUBLIC_GMAIL;
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://abona-faltaus.vercel.app";
const REPO = process.env.NEXT_PUBLIC_GITHUB_REPO;

/** Privacy policy / terms of service in the visitor's language (Arabic is the original text). */
export default async function LegalPage({ doc, showRepo = false }: { doc: "privacy" | "terms"; showRepo?: boolean }) {
  const t = await getTranslations("Legal");
  const { title, intro, sections } = docs[(await getLocale()) === "ar" ? "ar" : "en"][doc];
  const withSite = (text: string) => text.replace("{site}", SITE_URL);

  return (
    <div className="min-h-screen flex items-center justify-center p-2">
      <div data-page-main className="w-full max-w-8xl p-2 sm:p-4 rounded-2xl backdrop-blur-md bg-white/6 border border-white/10 shadow-2xl">
        <header className="flex items-center md:flex-row flex-col gap-2 mb-4">
          <Link href="/" aria-label={t("backHome")} className="p-2 m-2 bg-zinc-200 dark:bg-zinc-800 rounded-full hover:bg-zinc-300 transition self-baseline">
            <FaArrowRight aria-hidden size={18} className="ltr:rotate-180" />
          </Link>
          <div className="shrink-0 w-16 h-16 rounded-xl flex items-center justify-center bg-white/8 border border-white/8">
            <Image src="/images/logo.webp" alt="" width={48} height={48} className="w-12 h-12 object-contain" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">{title}</h1>
            <p className="text-sm mt-4 opacity-80">{intro}</p>
          </div>
        </header>

        <section className="space-y-2 text-start leading-relaxed">
          {sections.map((s, i) => (
            <article key={s.h} className="p-4 rounded-xl bg-white/3 border border-white/6">
              <h2 className="font-semibold text-lg">{s.h}</h2>
              {s.p.map((p) => (
                <p key={p} className="mt-4 break-words">{withSite(p)}</p>
              ))}
              {s.li.length > 0 && (
                <ul className="list-disc ms-4 mt-4">
                  {s.li.map((li) => <li key={li}>{li}</li>)}
                </ul>
              )}
              {i === sections.length - 1 && (
                <ul className="list-disc ms-4 mt-4 space-y-4">
                  {CONTACT_EMAIL && <li><strong>{t("email")}</strong> <a href={`mailto:${CONTACT_EMAIL}`} className="underline" dir="ltr">{CONTACT_EMAIL}</a></li>}
                  <li><strong>{t("site")}</strong> <a href={SITE_URL} className="underline" dir="ltr">{SITE_URL}</a></li>
                  {showRepo && REPO && <li>{t("sourceCode")} <a href={REPO} className="underline">GitHub</a></li>}
                </ul>
              )}
            </article>
          ))}
        </section>
      </div>
    </div>
  );
}
