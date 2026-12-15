"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { supabase } from "@/lib/supabase";
import type { User } from "@supabase/supabase-js";

interface UserHeaderProps {
  user?: User | null;
}

export default function UserHeader({ user }: UserHeaderProps) {
  const t = useTranslations("Home");
  const [customDisplayName, setCustomDisplayName] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    const fetchProfile = async () => {
      if (user?.id) {
        const { data } = await supabase
          .from("profiles")
          .select("full_name")
          .eq("id", user.id)
          .maybeSingle();

        if (isMounted && data?.full_name) {
          setCustomDisplayName(data.full_name);
        }
      }
    };

    fetchProfile();
    return () => {
      isMounted = false;
    };
  }, [user?.id]);

  const href = user ? "/auth/profile" : "/auth/signin";
  const displayName = customDisplayName || user?.user_metadata?.full_name || t("welcome");
  const subText = user
    ? t("helloUser", { name: displayName })
    : t("signInPrompt");

  return (
    <div className="absolute top-20 left-1/2 -translate-x-1/2 z-30 flex items-center justify-center gap-2 max-w-[92%] w-auto">
      <Link href={href} className="block text-center w-auto">
        <div className="bg-white/10 backdrop-blur-md rounded-full flex items-center justify-center border border-white/20 px-4 py-2 shadow-xl/30 inset-shadow-sm">
          <p className="text-black dark:text-white text-sm sm:text-sm md:text-base font-semibold whitespace-nowrap">
            {subText}
          </p>
        </div>
      </Link>
      {/* <LanguageSwitcher compact /> */}
    </div>
  );
}
