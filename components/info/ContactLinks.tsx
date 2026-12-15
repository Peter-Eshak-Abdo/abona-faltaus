import { getTranslations } from "next-intl/server";
import { Code2, Mail, MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

const EMAIL = process.env.NEXT_PUBLIC_GMAIL;
const REPO = process.env.NEXT_PUBLIC_GITHUB_REPO;

/** The ways to reach whoever runs the site. */
export default async function ContactLinks({ repo = false }: { repo?: boolean }) {
  const t = await getTranslations("Info");
  return (
    <div className="flex flex-wrap gap-2">
      {EMAIL && (
        <Button asChild>
          <a href={`mailto:${EMAIL}`}>
            <Mail aria-hidden /> {t("email")}
          </a>
        </Button>
      )}
      <Button asChild variant="outline">
        <Link href="/review">
          <MessageSquareText aria-hidden /> {t("feedback")}
        </Link>
      </Button>
      {repo && REPO && (
        <Button asChild variant="outline">
          <a href={REPO} target="_blank" rel="noopener noreferrer">
            <Code2 aria-hidden /> GitHub
          </a>
        </Button>
      )}
    </div>
  );
}
