"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

/** The signed-in account; null without one; undefined until the browser has looked. */
export function useSession(): User | null | undefined {
  const [user, setUser] = useState<User | null>();
  useEffect(() => {
    let live = true;
    const set = (next: User | null) => live && setUser((now) => (now !== undefined && now?.id === next?.id ? now : next));
    supabase.auth.getSession().then(({ data }) => set(data.session?.user ?? null), () => set(null));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => set(session?.user ?? null));
    return () => {
      live = false;
      data?.subscription.unsubscribe();
    };
  }, []);
  return user;
}
