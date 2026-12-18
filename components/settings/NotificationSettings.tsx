"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Feather } from "lucide-react";
import OneSignal from "react-onesignal";
import { toast } from "@/lib/toast";
import PushGuidance, { type PushHint } from "@/components/push/PushGuidance";
import { SwitchRow } from "@/components/settings/rows";
import { Button } from "@/components/ui/button";
import { currentPlatform, detectPlatform, pushRequirement } from "@/lib/platform";
import { disablePush, enablePushFromTap, initPush, isPushOptedIn, notificationPermission } from "@/lib/push/client";
import { KIND_TAG, OPT_IN_KINDS, type PushKind } from "@/lib/notifications/schedule";
import { EAGLE_PREF_KEY, previewEagle } from "@/lib/eagle";
import { useIsClient, useStoredState } from "@/lib/use-stored-state";

const KINDS = ["verse", "agpeya", "occasion", "mass", "confession"] as const satisfies readonly PushKind[];

/** What blocks push on this device, if anything: iOS outside the Home Screen app, in-app browsers, a revoked permission. */
function blockedBy(): PushHint {
  const need = pushRequirement(currentPlatform());
  if (need !== "ok") return need === "install" ? "needs-install" : need;
  const permission = notificationPermission();
  return permission === "denied" || permission === "unsupported" ? permission : null;
}

export default function NotificationSettings() {
  const t = useTranslations("Settings");
  const tEagle = useTranslations("Eagle");
  const [eagle, setEagle] = useStoredState<boolean>(EAGLE_PREF_KEY, true);
  const isClient = useIsClient();
  const platform = useMemo(() => (isClient ? currentPlatform() : detectPlatform("")), [isClient]);
  const [optedIn, setOptedIn] = useState(false);
  const [busy, setBusy] = useState(false);
  /** The answer to the last attempt; before one, what the device itself says. */
  const [attempt, setAttempt] = useState<PushHint | undefined>(undefined);
  const hint = attempt !== undefined ? attempt : isClient ? blockedBy() : null;
  const [tags, setTags] = useState<Record<string, string>>({});

  useEffect(() => {
    if (blockedBy() || notificationPermission() !== "granted") return;
    let cancelled = false;
    void (async () => {
      try {
        if (!(await initPush()) || cancelled) return;
        setOptedIn(isPushOptedIn());
        const current = await OneSignal.User.getTags();
        if (!cancelled) setTags(current || {});
      } catch (err) {
        console.error("Error initializing notifications:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Runs from the tap: enablePushFromTap asks for permission before anything is awaited (iOS only allows the
  // request inside the gesture).
  const toggleMain = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (optedIn) {
        await disablePush();
        setOptedIn(isPushOptedIn());
        toast.success(t("notifOff"));
        return;
      }
      const result = await enablePushFromTap();
      setOptedIn(result === "granted");
      setAttempt(result === "granted" || result === "error" ? null : result);
      if (result === "granted") {
        toast.success(t("notifOn"));
        setTags((await OneSignal.User.getTags()) || {});
      } else if (result === "error") toast.error(t("notifError"));
      else if (result === "denied" || result === "dismissed") toast.error(t("notifFail"));
    } catch (error) {
      console.error("Notification permission error:", error);
      toast.error(t("notifError"));
    } finally {
      setBusy(false);
    }
  };

  const isOn = (kind: PushKind) => {
    const value = tags[KIND_TAG[kind] ?? ""];
    return OPT_IN_KINDS.includes(kind) ? value === "true" : value !== "false";
  };

  const toggleKind = async (kind: PushKind) => {
    const tag = KIND_TAG[kind];
    if (!tag) return;
    const before = tags;
    const next = String(!isOn(kind));
    setTags({ ...before, [tag]: next });
    try {
      await OneSignal.User.addTag(tag, next);
    } catch (error) {
      console.error("Tag toggle error:", error);
      setTags(before);
      toast.error(t("notifTagFail"));
    }
  };

  return (
    <>
      <SwitchRow label={t("notificationsMain")} hint={optedIn ? t("notificationsOn") : t("notificationsMainHint")} checked={optedIn} busy={busy} onChange={() => void toggleMain()} />
      {hint && (
        <div className="py-3">
          <PushGuidance hint={hint} platform={platform} />
        </div>
      )}
      {KINDS.map((kind) => (
        <SwitchRow key={kind} label={t(`categories.${kind}.name`)} hint={t(`categories.${kind}.desc`)} checked={optedIn && isOn(kind)} disabled={!optedIn} onChange={() => void toggleKind(kind)} />
      ))}
      <SwitchRow label={tEagle("setting")} hint={tEagle("settingHint")} checked={eagle} onChange={() => setEagle(!eagle)} />
      <div className="py-3">
        <Button type="button" variant="outline" onClick={previewEagle} data-testid="eagle-preview">
          <Feather aria-hidden /> {tEagle("preview")}
        </Button>
      </div>
    </>
  );
}
