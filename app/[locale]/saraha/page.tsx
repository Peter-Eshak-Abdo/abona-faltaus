"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Inbox as InboxIcon } from "lucide-react";
import Inbox from "@/components/saraha/Inbox";
import Field from "@/components/shell/Field";
import PageHeader from "@/components/shell/PageHeader";
import PageHelp from "@/components/shell/PageHelp";
import { PageShell, SectionHeading, SurfaceCard } from "@/components/shell/PageShell";
import SignInCard from "@/components/shell/SignInCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useRouter } from "@/i18n/navigation";
import { useSession } from "@/lib/use-session";

/** The question boxes: a servant opens one and answers; whoever was sent a link opens it from here as well. */
export default function SarahaPage() {
  const t = useTranslations("Saraha");
  const user = useSession();
  return (
    <>
      <PageHeader title={t("pageTitle")} subtitle={t("pageIntro")} />
      <PageShell className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <PageHelp id="saraha" steps={["help1", "help2", "help3", "help4"].map((k) => t(k))} />
        {user === undefined ? (
          <Skeleton className="h-40 w-full rounded-2xl" />
        ) : user ? (
          <Inbox />
        ) : (
          <div className="grid items-start gap-4 md:grid-cols-2">
            <OpenBox />
            <SignInCard next="/saraha">
              <SectionHeading icon={<InboxIcon />}>{t("anAnonymousBoxForYourClass")}</SectionHeading>
              <p>{t("createYourOwnLinkAndShare")}</p>
            </SignInCard>
          </div>
        )}
      </PageShell>
    </>
  );
}

function OpenBox() {
  const t = useTranslations("Saraha");
  const router = useRouter();
  const [link, setLink] = useState("");
  const [wrong, setWrong] = useState(false);
  return (
    <SurfaceCard>
      <SectionHeading hint={t("haveLinkHint")}>{t("haveLink")}</SectionHeading>
      <form
        className="grid gap-3"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const slug = /^(?:.*\/saraha\/)?([a-z0-9_-]{3,50})\/?$/i.exec(link.trim().replace(/[?#].*$/, ""))?.[1];
          if (slug) router.push(`/saraha/${slug.toLowerCase()}`);
          else setWrong(true);
        }}
      >
        <Field label={t("linkOrName")} error={wrong ? t("wrongLink") : undefined}>{(c) => <Input {...c} dir="ltr" inputMode="url" value={link} onChange={(e) => { setLink(e.target.value); setWrong(false); }} />}</Field>
        <Button type="submit" className="min-h-11 justify-self-start">{t("openBox")}</Button>
      </form>
    </SurfaceCard>
  );
}
