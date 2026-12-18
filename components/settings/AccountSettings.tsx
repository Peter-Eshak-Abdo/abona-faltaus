"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { LogIn, UserCog } from "lucide-react";
import { toast } from "@/lib/toast";
import { SettingRow } from "@/components/settings/rows";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { sendOrQueue } from "@/lib/offline/background-sync";
import { supabase } from "@/lib/supabase";

interface Account {
  id: string;
  email: string;
  name: string;
}

export default function AccountSettings() {
  const t = useTranslations("Settings");
  const tCommon = useTranslations("Common");
  const tChat = useTranslations("Chat");
  const tOutbox = useTranslations("Outbox");
  /** undefined: not known yet; null: signed out. */
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user;
      if (!user) {
        if (!cancelled) setAccount(null);
        return;
      }
      const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();
      if (cancelled) return;
      const known = profile?.full_name || user.user_metadata?.full_name || "";
      setAccount({ id: user.id, email: user.email ?? "", name: known });
      setName(known);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async () => {
    if (!account) return;
    setSaving(true);
    const { status } = await sendOrQueue({ kind: "settings", url: "/api/account", body: { action: "name", name: name.trim() }, replaceKey: "name" });
    setSaving(false);
    if (status === "refused") toast.error(t("saveError"));
    else {
      setAccount({ ...account, name: name.trim() });
      toast.success(status === "queued" ? tOutbox("queued") : t("saved"));
    }
  };

  if (account === undefined) return <Skeleton className="my-4 h-24 rounded-xl" />;
  if (!account)
    return (
      <SettingRow label={t("guest")} hint={t("guestHint")}>
        <Button asChild>
          <Link href="/auth/signin">
            <LogIn aria-hidden /> {tChat("signIn")}
          </Link>
        </Button>
      </SettingRow>
    );
  return (
    <>
      <form
        className="space-y-2 py-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label htmlFor="settings-display-name" className="block font-bold">
          {t("displayName")}
        </label>
        <div className="flex gap-2">
          <Input id="settings-display-name" maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" disabled={saving || !name.trim() || name.trim() === account.name}>
            {saving ? tCommon("saving") : tCommon("save")}
          </Button>
        </div>
      </form>
      <SettingRow label={<bdi>{account.email}</bdi>} hint={t("syncHint")}>
        <Button asChild variant="outline">
          <Link href="/auth/profile">
            <UserCog aria-hidden /> {t("accountManagement")}
          </Link>
        </Button>
      </SettingRow>
    </>
  );
}
