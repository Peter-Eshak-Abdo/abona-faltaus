// app/settings/page.tsx
'use client';

import { useState, useEffect, useEffectEvent, useMemo } from "react";
import { useIsClient, useOnlineStatus } from "@/lib/use-stored-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import LiturgicalThemePicker from "@/components/liturgical/LiturgicalThemePicker";
import { User, Bell, Palette, HardDrive, WifiOff, Languages } from "lucide-react";
import { useTheme } from "next-themes";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import OneSignal from 'react-onesignal';
import { disablePush, enablePushFromTap, initPush, isPushOptedIn, notificationPermission } from "@/lib/push/client";
import { currentPlatform, detectPlatform, pushRequirement } from "@/lib/platform";
import PushGuidance, { type PushHint } from "@/components/push/PushGuidance";
import { Link } from "@/i18n/navigation";
import BackButton from "@/components/navigation/BackButton";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import type { User as AuthUser } from "@supabase/supabase-js";

const PRESET_COLORS = [
  { name: 'افتراضي', primary: '#4a0012', secondary: '#735c00' },
  { name: 'ذهبي قبطي', primary: '#d4af37', secondary: '#b8860b' },
  { name: 'رهباني', primary: '#2c3e50', secondary: '#95a5a6' },
  { name: 'أزرق ملكي', primary: '#1a237e', secondary: '#0d47a1' },
];
void PRESET_COLORS;

export default function SettingsView() {
  const t = useTranslations("Settings");
  const tHome = useTranslations("Home");
  const tLang = useTranslations("Language");
  const tCommon = useTranslations("Common");
  const NOTIFICATION_CATEGORIES = useMemo(
    () => [
      { id: 'verse_enabled', name: t("categories.verse.name"), desc: t("categories.verse.desc") },
      { id: 'mass_enabled', name: t("categories.mass.name"), desc: t("categories.mass.desc") },
      { id: 'confession_enabled', name: t("categories.confession.name"), desc: t("categories.confession.desc") },
    ],
    [t],
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const { theme, setTheme } = useTheme();
  const mounted = useIsClient();
  const isOfflineMode = !useOnlineStatus();

  const [isOptedIn, setIsOptedIn] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushHint, setPushHint] = useState<PushHint>(null);
  const platform = useMemo(() => (mounted ? currentPlatform() : detectPlatform("")), [mounted]);
  const [tags, setTags] = useState<Record<string, string>>({});
  const [settings, setSettings] = useState({
    displayName: "",
    email: "",
    primaryColor: "",
    secondaryColor: ""
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // One-time load on mount; an effect event so it reads the current `t` without re-running.
  const loadInitialData = useEffectEvent(() => {
    const initNotifications = async () => {
      if (typeof window === "undefined") return;

      // Say up front what blocks push on this device (iOS outside the Home Screen app, in-app
      // browsers, a permission revoked in the system settings).
      const need = pushRequirement(currentPlatform());
      const permission = notificationPermission();
      if (need !== "ok") setPushHint(need === "install" ? "needs-install" : need);
      else if (permission === "denied") setPushHint("denied");
      else if (permission === "unsupported") setPushHint("unsupported");
      if (permission !== "granted") return;

      try {
        if (!(await initPush())) return;
        setIsOptedIn(isPushOptedIn());
        const currentTags = await OneSignal.User.getTags();
        setTags(currentTags || {});
      } catch (err) {
        console.error("Error initializing notifications:", err);
      }
    };

    const loadProfile = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setUser(user);
        // profiles has no theme columns: colours are a per-device preference kept in localStorage.
        // (Selecting theme_primary/theme_secondary made PostgREST answer 400 on every visit.)
        const { data: profile } = await supabase
          .from("profiles")
          .select("full_name")
          .eq("id", user.id)
          .maybeSingle();

        const primary = localStorage.getItem('theme-primary') || "#4a0012";
        const secondary = localStorage.getItem('theme-secondary') || "#735c00";

        setSettings({
          displayName: profile?.full_name || user.user_metadata?.full_name || "",
          email: user.email || "",
          primaryColor: primary,
          secondaryColor: secondary
        });
      } else {
        // Guest mode
        setSettings({
          displayName: t("guest"),
          email: "",
          primaryColor: localStorage.getItem('theme-primary') || "#4a0012",
          secondaryColor: localStorage.getItem('theme-secondary') || "#735c00"
        });
      }
      setLoading(false);
    };

    initNotifications();
    loadProfile();
  });

  useEffect(() => {
    loadInitialData();
  }, []);

  // Runs from the switch tap: enablePushFromTap asks for permission before anything is awaited (iOS
  // only allows the request inside the user gesture).
  const toggleMainSubscription = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      if (isOptedIn) {
        await disablePush();
        setIsOptedIn(isPushOptedIn());
        toast.success(t("notifOff"));
        return;
      }
      const result = await enablePushFromTap();
      setIsOptedIn(result === "granted");
      setPushHint(result === "granted" || result === "error" ? null : result);
      if (result === "granted") {
        toast.success(t("notifOn"));
        setTags((await OneSignal.User.getTags()) || {});
      } else if (result === "error") toast.error(t("notifError"));
      else if (result === "denied" || result === "dismissed") toast.error(t("notifFail"));
    } catch (error) {
      console.error("Notification permission error:", error);
      toast.error(t("notifError"));
    } finally {
      setPushBusy(false);
    }
  };

  const toggleTag = async (tagId: string) => {
    if (!isOptedIn) {
      toast.error(t("notifEnableFirst"));
      return;
    }

    const currentValue = tags[tagId] !== "false";
    const newValue = !currentValue;

    setTags(prev => ({ ...prev, [tagId]: String(newValue) }));

    try {
      await OneSignal.User.addTag(tagId, String(newValue));
      const updatedTags = await OneSignal.User.getTags();
      setTags(updatedTags || {});

      const categoryName = NOTIFICATION_CATEGORIES.find((cat) => cat.id === tagId)?.name;
      toast.success(`${newValue ? "✓" : "·"} ${categoryName}`);
    } catch (error) {
      console.error("Tag toggle error:", error);
      setTags(prev => ({ ...prev, [tagId]: String(currentValue) }));
      toast.error(t("notifTagFail"));
    }
  };

  const saveProfile = async () => {
    setSaving(true);
    const { error } = await supabase.from("profiles").update({ full_name: settings.displayName }).eq("id", user?.id);
    if (!error) toast.success(t("saved"));
    else toast.error(t("saveError"));
    setSaving(false);
  };

  const clearCache = async () => {
    if ('caches' in window) {
      const cacheNames = await caches.keys();
      await Promise.all(cacheNames.map(name => caches.delete(name)));
      toast.success(t("cacheCleared"));
    }
  };

  if (loading || !mounted) {
    return (
      <div className="flex justify-center items-center min-h-[50vh]">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent flex items-center justify-center p-1">
      <div className="w-full max-w-7xl space-y-1">

        <div className="text-center">
          <BackButton
            className="p-2 m-2 bg-zinc-200 dark:bg-zinc-800 rounded-full hover:bg-zinc-300 dark:hover:bg-zinc-700 transition self-baseline inline-flex"
            iconSize={18}
            title={t("title")}
          />
          <h1 className="text-4xl font-bold text-black dark:text-white">{t("title")}</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1">{t("subtitle")}</p>
        </div>

        {/* وضع الأوفلاين ومسح الكاش */}
        <Card className="backdrop-blur-lg bg-white/60 dark:bg-black/40 border-white/40 dark:border-white/10 shadow-xl">
          <CardHeader className="pb-1">
            <CardTitle className="flex items-center gap-1"><HardDrive className="w-12 h-12 text-gray-500" /> {t("storage")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="flex items-center justify-between p-1 rounded-lg bg-gray-100 dark:bg-gray-800">
              <div className="flex items-center gap-1">
                <WifiOff className={isOfflineMode ? "text-red-500" : "text-green-500"} />
                <span className="font-medium">{t("connectionStatus")}</span>
              </div>
              <span className={`font-bold ${isOfflineMode ? "text-red-500" : "text-green-500"}`}>
                {isOfflineMode ? tCommon("offline") : tCommon("online")}
              </span>
            </div>
            <Button onClick={clearCache} variant="destructive" className="w-full">
              {t("clearCache")}
            </Button>
          </CardContent>
        </Card>

        {/* اللغة */}
        <Card className="backdrop-blur-lg bg-white/60 dark:bg-black/40 border-white/40 dark:border-white/10 shadow-xl">
          <CardHeader className="pb-1">
            <CardTitle className="flex items-center gap-1"><Languages className="w-12 h-12 text-amber-600" /> {tLang("title")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-medium">{tLang("hint")}</span>
              <LanguageSwitcher />
            </div>
          </CardContent>
        </Card>

        {/* المظهر */}
        <Card className="backdrop-blur-lg bg-white/60 dark:bg-black/40 border-white/40 dark:border-white/10 shadow-xl">
          <CardHeader className="pb-1">
            <CardTitle className="flex items-center gap-1"><Palette className="w-12 h-12 text-blue-500" /> {t("appearance")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <label htmlFor="settings-theme" className="font-medium">{t("chooseTheme")}</label>
              <select
                id="settings-theme"
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
                className="bg-white dark:bg-zinc-800 border rounded-lg p-1 outline-none focus:ring-2 ring-blue-500"
              >
                <option value="system">{t("themeSystem")}</option>
                <option value="light">{t("themeLight")}</option>
                <option value="dark">{t("themeDark")}</option>
                <option value="gold">{t("themeGold")}</option>
              </select>
            </div>
            <div className="mt-4 border-t border-border pt-4">
              <LiturgicalThemePicker />
            </div>
          </CardContent>
        </Card>

        {/* الإشعارات المتقدمة */}
        <Card className="backdrop-blur-lg bg-white/60 dark:bg-black/40 border-white/40 dark:border-white/10 shadow-xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-1"><Bell className="w-12 h-12 text-red-500" /> {t("notifications")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="flex items-center justify-between p-1 bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-100 dark:border-blue-800">
              <div>
                <p className="font-bold text-blue-900 dark:text-blue-100">{t("notificationsMain")}</p>
                <p className="text-sm text-blue-700 dark:text-blue-300">{t("notificationsMainHint")}</p>
              </div>
              <Switch
                checked={isOptedIn}
                disabled={pushBusy}
                aria-busy={pushBusy}
                onCheckedChange={() => toggleMainSubscription()}
                aria-label={t("notificationsMain")}
                className="shrink-0 data-[state=checked]:bg-green-600"
              />
            </div>

            <PushGuidance hint={pushHint} platform={platform} />

            <div className="grid gap-1 transition-opacity" style={{ opacity: isOptedIn ? 1 : 0.75 }}>
              <p className="text-sm font-semibold text-gray-600 dark:text-gray-300">{t("notificationsCustomize")}</p>
              {NOTIFICATION_CATEGORIES.map((cat) => (
                <div key={cat.id} className="flex items-center justify-between p-1 border-b border-black/5 dark:border-white/5 last:border-0">
                  <div>
                    <p className="font-medium dark:text-gray-200">{cat.name}</p>
                    <p className="text-xs text-gray-700 dark:text-gray-300">{cat.desc}</p>
                  </div>
                  <Switch
                    disabled={!isOptedIn}
                    checked={tags[cat.id] !== 'false' && isOptedIn}
                    onCheckedChange={() => toggleTag(cat.id)}
                    aria-label={cat.name}
                    className="shrink-0 data-[state=checked]:bg-blue-600"
                  />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* الملف الشخصي */}
        <Card className="backdrop-blur-lg bg-white/60 dark:bg-black/40 border-white/40 dark:border-white/10 shadow-xl">
          <CardHeader><CardTitle className="flex items-center gap-1"><User className="w-12 h-12 text-green-500" /> {t("profile")}</CardTitle></CardHeader>
          <CardContent className="space-y-1">
            <div className="space-y-1">
              <Label htmlFor="settings-display-name">{t("displayName")}</Label>
              <Input
                id="settings-display-name"
                value={settings.displayName}
                onChange={(e) => setSettings({ ...settings, displayName: e.target.value })}
                className="bg-white/50 dark:bg-black/20"
              />
            </div>
            <div className="space-y-1 text-left" dir="ltr">
              <Label htmlFor="settings-email" className="block text-left">{t("emailReadOnly")}</Label>
              <Input id="settings-email" value={settings.email} disabled className="opacity-60" />
            </div>
            <div className="pt-4 border-t border-black/5 dark:border-white/5 space-y-2">
              <Link
                href="/auth/profile"
                className="w-full flex h-12 rounded-xl justify-center items-center gap-2 border border-amber-700/30 text-amber-900 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-sm font-semibold transition"
              >
                {t("accountManagement")}
              </Link>
            </div>

            <Button onClick={saveProfile} disabled={saving} className="w-full flex h-12 rounded-xl justify-center items-center bg-blue-600 hover:bg-blue-700 text-white font-semibold">
              {saving ? tCommon("saving") : tCommon("save")}
            </Button>

            <div className="flex justify-center gap-1 pointer-events-auto flex-wrap">
              <Link href="/privacy" className="hover:underline">{tHome("privacy")}</Link>
              <span>•</span>
              <Link href="/terms" className="hover:underline">{tHome("terms")}</Link>
              <span>•</span>
              <Link href="/about" className="hover:underline">{tHome("about")}</Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
