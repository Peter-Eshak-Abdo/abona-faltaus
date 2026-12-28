import { getLocale } from "next-intl/server";
import ContactLinks from "@/components/info/ContactLinks";
import InfoPage, { BulletList } from "@/components/info/InfoPage";
import docs from "@/lib/info-docs.json";

/** The rules of the community, and how a post is reviewed. */
export default async function GuidelinesPage() {
  const doc = docs[(await getLocale()) === "ar" ? "ar" : "en"].guidelines;
  return (
    <InfoPage
      title={doc.title}
      intro={doc.intro}
      updated={doc.updated}
      sections={doc.sections.map((s) => ({
        id: s.id,
        title: s.title,
        body: s.id === "contact" ? (
          <>
            <BulletList items={s.items} />
            <ContactLinks />
          </>
        ) : (
          <BulletList items={s.items} />
        ),
      }))}
    />
  );
}
