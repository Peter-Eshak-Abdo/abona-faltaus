import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import { ExternalLink } from "lucide-react";
import ContactLinks from "@/components/info/ContactLinks";
import InfoLinkCards from "@/components/info/InfoLinkCards";
import InfoPage from "@/components/info/InfoPage";
import LastUpdate from "@/components/info/LastUpdate";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import docs from "@/lib/info-docs.json";
import { SITE_SECTIONS } from "@/lib/site-sections";

const REPO = process.env.NEXT_PUBLIC_GITHUB_REPO;
/** The code explained, drawn and open to questions, for developers. */
const CODE_WIKI = "https://codewiki.google/github.com/peter-eshak-abdo/abona-faltaus";
const PORTFOLIO = process.env.NEXT_PUBLIC_PORTFOLIO;

export default async function AboutPage() {
  const t = await getTranslations("Info");
  const tSection = await getTranslations("Home.sections");
  const tAbout = await getTranslations("About");
  const doc = docs[(await getLocale()) === "ar" ? "ar" : "en"].about;
  const paragraphs = (list: string[]) => list.map((p) => <p key={p}>{p}</p>);

  return (
    <InfoPage
      title={doc.title}
      intro={doc.intro}
      sections={[
        { id: "mission", title: doc.toc.mission, body: paragraphs(doc.mission) },
        {
          id: "tribute",
          title: doc.toc.tribute,
          body: (
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
              <Image src="/images/logo.webp" alt="" width={112} height={112} className="size-28 shrink-0 rounded-full border-2 border-border" />
              <div className="space-y-3">{paragraphs(doc.tribute)}</div>
            </div>
          ),
        },
        {
          id: "features",
          title: doc.toc.features,
          body: (
            <ul className="grid gap-2 sm:grid-cols-2">
              {SITE_SECTIONS.map(({ key, href, icon: Icon }) => (
                <li key={key}>
                  <Link href={href} className="flex min-h-12 items-center gap-3 rounded-xl px-3 py-2 font-bold leading-snug transition-colors hover:bg-muted">
                    <Icon aria-hidden className="size-5 shrink-0 text-primary-readable" /> {tSection(key)}
                  </Link>
                </li>
              ))}
            </ul>
          ),
        },
        { id: "offline", title: doc.toc.offline, body: paragraphs(doc.offline) },
        {
          id: "open",
          title: doc.toc.open,
          body: (
            <>
              {paragraphs(doc.open)}
              {REPO && (
                <Button asChild variant="outline">
                  <a href={`${REPO}/blob/main/docs/BIBLE_SUPABASE_GUIDE.md`} target="_blank" rel="noopener noreferrer">
                    <ExternalLink aria-hidden /> {t("guide")}
                  </a>
                </Button>
              )}
            </>
          ),
        },
        {
          id: "craft",
          title: doc.toc.craft,
          body: (
            <>
              {paragraphs(doc.craft)}
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline">
                  <a href={CODE_WIKI} target="_blank" rel="noopener noreferrer">
                    <ExternalLink aria-hidden /> {t("codeWiki")}
                  </a>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/design-concepts">{t("concepts")}</Link>
                </Button>
              </div>
              <LastUpdate />
            </>
          ),
        },
        {
          id: "church",
          title: doc.toc.church,
          body: (
            <>
              {paragraphs(doc.church)}
              <ContactLinks repo />
              {PORTFOLIO && (
                <Button asChild variant="link" className="px-0">
                  <a href={PORTFOLIO} target="_blank" rel="noopener noreferrer">
                    <ExternalLink aria-hidden /> {tAbout("portfolio")}
                  </a>
                </Button>
              )}
            </>
          ),
        },
        { id: "more", title: doc.toc.more, body: <InfoLinkCards except="about" /> },
      ]}
    />
  );
}
