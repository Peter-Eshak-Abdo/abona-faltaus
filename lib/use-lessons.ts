"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import kv from "@/lib/kv-store";
import { cleanPlan, fromRow, isEmpty, mergeLessons, toRow, type Lesson, type LessonRow } from "@/lib/lessons";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/use-session";
import type { SyncState } from "@/lib/use-class-rooms";

const KEY = "lessons_v1";
const COLUMNS = "id, title, note_content, generated_content, requirements, created_at, updated_at";

/** What the older notebook kept: one draft and a list. Read once; the old keys go when the new copy is written. */
function oldLessons(): Lesson[] {
  const found: Lesson[] = [];
  const add = (title: unknown, body: unknown, at: number) => {
    const lesson: Lesson = { id: crypto.randomUUID(), title: typeof title === "string" ? title.slice(0, 200) : "", plan: cleanPlan({ body }), at, account: null };
    if (lesson.plan.body?.trim() && !found.some((l) => l.plan.body === lesson.plan.body)) found.push(lesson);
  };
  try {
    add(localStorage.getItem("prep_draft_title"), localStorage.getItem("prep_draft_content"), Date.now());
    const list: unknown = JSON.parse(localStorage.getItem("local_saved_lessons") ?? "[]");
    for (const l of Array.isArray(list) ? list.slice(0, 200) : []) add(l?.title, l?.generated_content || l?.note_content, Date.parse(l?.created_at) || Date.now());
  } catch {
    // blocked or broken storage: nothing to bring over
  }
  return found;
}
const forgetOld = () => {
  try {
    for (const key of ["prep_draft_title", "prep_draft_content", "local_saved_lessons"]) localStorage.removeItem(key);
  } catch {
    // blocked storage
  }
};

/** The lessons of this person: on the device at once, in the account a moment later, or when the connection is back. */
export function useLessons() {
  const user = useSession();
  const me = user?.id ?? null;
  const [all, setAll] = useState<Lesson[] | null>(null);
  const [sync, setSync] = useState<SyncState>("local");
  const now = useRef<Lesson[]>([]);
  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const store = useCallback((next: Lesson[]) => {
    now.current = next;
    setAll(next);
    return kv.setItem(KEY, next).then(
      () => true,
      () => false,
    );
  }, []);
  useEffect(() => {
    let live = true;
    void (async () => {
      const saved = await kv.getItem<Lesson[]>(KEY).catch(() => null);
      if (!live) return;
      const list = (Array.isArray(saved) ? saved : []).filter((l) => typeof l?.id === "string");
      const old = oldLessons();
      if (await store([...old, ...list])) forgetOld();
    })();
    return () => {
      live = false;
      clearTimeout(timer.current);
    };
  }, [store]);

  const send = useCallback(async () => {
    if (!me || busy.current) return;
    busy.current = true;
    setSync("waiting");
    try {
      const table = () => supabase.from("lesson_notes");
      const { data, error } = await table().select(COLUMNS).eq("user_id", me).order("created_at", { ascending: false }).limit(1000);
      if (error) throw error;
      const theirs = (data as LessonRow[]).map((r) => fromRow(r, me));
      const mine = now.current.filter((l) => l.account === me || l.account === null);
      // The older notebook saved a lesson in both places: the copy of the account is enough.
      const copies = new Set(theirs.map((l) => `${l.title}\n${l.plan.body ?? ""}`));
      const merged = mergeLessons(mine.filter((l) => l.synced !== undefined || l.account === me || !copies.has(`${l.title}\n${l.plan.body ?? ""}`)), theirs);
      await store([...now.current.filter((l) => l.account !== me && l.account !== null), ...merged]);
      const there = new Set(theirs.map((l) => l.id));
      for (const lesson of merged.filter((l) => l.gone || l.synced === undefined || l.at > l.synced)) {
        if (lesson.gone) {
          if (there.has(lesson.id) && (await table().delete().eq("id", lesson.id)).error) throw new Error("delete");
          await store(now.current.filter((l) => l.id !== lesson.id || !l.gone));
        } else if (!isEmpty(lesson)) {
          const { error: refused } = await table().upsert(toRow(lesson, me));
          if (refused) throw refused;
          // Written on meanwhile: `at` is newer, and the next round sends it.
          await store(now.current.map((l) => (l.id === lesson.id ? { ...l, account: me, synced: lesson.at } : l)));
        }
      }
      setSync("saved");
    } catch {
      setSync("offline");
    } finally {
      busy.current = false;
    }
  }, [me, store]);

  const loaded = all !== null;
  useEffect(() => {
    if (!loaded || !me) return;
    const go = () => void send();
    void Promise.resolve().then(go);
    window.addEventListener("online", go);
    return () => window.removeEventListener("online", go);
  }, [loaded, me, send]);

  const save = useCallback(
    (lesson: Pick<Lesson, "id" | "title" | "plan"> & { gone?: true }) => {
      const known = now.current.find((l) => l.id === lesson.id);
      void store([{ ...known, ...lesson, account: known?.account ?? me, at: Date.now() }, ...now.current.filter((l) => l.id !== lesson.id)]);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void send(), 2500);
    },
    [me, store, send],
  );
  /** Without an account there is nothing to tell: it simply goes. */
  const remove = useCallback(
    (lesson: Lesson) => {
      if (lesson.synced === undefined) void store(now.current.filter((l) => l.id !== lesson.id));
      else save({ id: lesson.id, title: lesson.title, plan: lesson.plan, gone: true });
    },
    [save, store],
  );

  const lessons = user === undefined || !all ? null : all.filter((l) => !l.gone && (l.account === null || l.account === me)).sort((a, b) => b.at - a.at);
  return { user, lessons, sync: me ? sync : ("local" as const), save, remove };
}
