'use client';
import { useEffect } from 'react';
import { initPush, notificationPermission } from '@/lib/push/client';

/**
 * Keeps an existing subscription alive after the page is idle. It never asks for permission: that
 * happens only when the visitor taps "enable notifications" (Settings), which iOS requires and which
 * replaces the old automatic prompt 5 seconds after load.
 */
export default function PushNotificationSetup() {
  useEffect(() => {
    if (notificationPermission() !== 'granted') return;
    const start = () => void initPush();
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(start);
      return () => window.cancelIdleCallback(id);
    }
    const t = setTimeout(start, 2000);
    return () => clearTimeout(t);
  }, []);
  return null;
}
