"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { UserRound } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { Link } from "@/i18n/navigation";
import { supabase } from "@/lib/supabase";

/** "Hello, <name>", linking to the account. A long name is shortened, never wrapped over something else. */
export default function UserGreeting({ user }: { user: User }) {
  const t = useTranslations("Home");
  const [profileName, setProfileName] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void supabase
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (alive && data?.full_name) setProfileName(data.full_name);
      });
    return () => {
      alive = false;
    };
  }, [user.id]);

  const metaName = typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : "";
  const name = profileName || metaName;
  return (
    <Link
      href="/auth/profile"
      data-testid="home-greeting"
      title={name || undefined}
      className="flex min-h-11 max-w-full items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-bold text-card-foreground shadow-xs hover:bg-muted"
    >
      <UserRound aria-hidden className="size-4 shrink-0 text-primary-readable" />
      <span className="truncate">{name ? t("helloUser", { name }) : t("welcome")}</span>
    </Link>
  );
}
