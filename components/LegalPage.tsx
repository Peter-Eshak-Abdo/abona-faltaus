import { getLocale } from "next-intl/server";
import ContactLinks from "@/components/info/ContactLinks";
import InfoPage, { BulletList } from "@/components/info/InfoPage";
import docs from "@/lib/legal-docs.json";

/** Privacy policy / terms of use in the visitor's language (Arabic is the original text). */
export default async function LegalPage({ doc }: { doc: "privacy" | "terms" }) {
  const { title, intro, updated, sections } = docs[(await getLocale()) === "ar" ? "ar" : "en"][doc];
  return (
    <InfoPage
      title={title}
      intro={intro}
      updated={updated}
      sections={sections.map((s) => ({
        id: s.id,
        title: s.h,
        body: (
          <>
            {s.p.map((p) => (
              <p key={p}>{p}</p>
            ))}
            {s.li.length > 0 && <BulletList items={s.li} />}
            {s.id === "contact" && <ContactLinks repo={doc === "terms"} />}
          </>
        ),
      }))}
    />
  );
}
