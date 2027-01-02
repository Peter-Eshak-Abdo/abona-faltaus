"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cleanClass, EMPTY_CLASS, mergeClass, type ClassData, type ClassRoom } from "@/lib/class-room";
import { fetchWithTimeout } from "@/lib/fetch-timeout";
import kv from "@/lib/kv-store";
import { useSession } from "@/lib/use-session";

const KEY = "class_rooms_v1";
/** local: no account; saved: the account has it; offline: waits for the connection; waiting: being sent; later: the site's table is missing. */
export type SyncState = "local" | "saved" | "waiting" | "offline" | "later";
type Remote = Pick<ClassRoom, "id" | "name" | "servants" | "data" | "version" | "updated" | "owner">;

/** The copy of the device and the one of the account as one class. */
export function joinRoom(mine: ClassRoom, theirs: Remote, account: string): ClassRoom {
  if (!mine.dirty) return { ...mine, ...theirs, account, dirty: false };
  return { ...mine, servants: theirs.owner ? mine.servants : theirs.servants, data: mergeClass(mine.data, theirs.data), version: theirs.version, owner: theirs.owner, account };
}
const readAll = async (): Promise<ClassRoom[]> => {
  const list = await kv.getItem<ClassRoom[]>(KEY).catch(() => null);
  return (Array.isArray(list) ? list : []).flatMap((r) => {
    const data = cleanClass(r?.data);
    return data && typeof r.id === "string" && typeof r.name === "string" ? [{ ...r, data }] : [];
  });
};

/**
 * The classes of this person. Every change is written to the device at once and sent to the account a moment later; without
 * a connection it waits. A class of one account is never shown to another account on the same device.
 */
export function useClassRooms() {
  const user = useSession();
  const me = user?.id ?? null;
  const [all, setAll] = useState<ClassRoom[] | null>(null);
  const [sync, setSync] = useState<SyncState>("local");
  const now = useRef<ClassRoom[]>([]);
  const busy = useRef(false);
  const again = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const store = useCallback((next: ClassRoom[]) => {
    now.current = next;
    setAll(next);
    void kv.setItem(KEY, next).catch(() => undefined);
  }, []);
  useEffect(() => {
    let live = true;
    void readAll().then((list) => live && (now.current = list) && setAll(list));
    return () => {
      live = false;
      clearTimeout(timer.current);
    };
  }, []);

  const send = useCallback(async () => {
    if (!me || busy.current) return void (again.current = busy.current);
    busy.current = true;
    const replace = (id: string, change: (r: ClassRoom) => ClassRoom) => store(now.current.map((r) => (r.id === id ? change(r) : r)));
    try {
      setSync("waiting");
      const res = await fetchWithTimeout("/api/class-rooms");
      if (!res.ok) return setSync(res.status === 503 ? "later" : "offline");
      const { rooms } = (await res.json()) as { rooms: Remote[] };
      const ids = new Set(rooms.map((r) => r.id));
      store([
        // Deleted from the account by its owner on another device, or no longer shared with this servant.
        ...now.current.filter((r) => !(r.account === me && r.version > 0 && !ids.has(r.id))).map((r) => {
          const theirs = rooms.find((x) => x.id === r.id);
          return theirs ? joinRoom(r, theirs, me) : r;
        }),
        ...rooms.filter((r) => !now.current.some((x) => x.id === r.id)).map((r): ClassRoom => ({ ...r, account: me, dirty: false })),
      ]);
      for (const { id } of now.current.filter((r) => r.dirty && (r.account === me || r.account === null))) {
        for (let attempt = 0; attempt < 3; attempt++) {
          const room = now.current.find((r) => r.id === id);
          if (!room) break;
          const answer = await fetchWithTimeout("/api/class-rooms", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, name: room.name, data: room.data, version: room.version, servants: room.servants }) });
          const body = (await answer.json().catch(() => null)) as { room?: Remote } | null;
          if (answer.status === 409 && body?.room) {
            const theirs = body.room;
            replace(id, (r) => joinRoom(r, theirs, me));
            continue;
          }
          if (!answer.ok || !body?.room) return setSync(answer.status === 503 ? "later" : "offline");
          const saved = body.room;
          // Something may have been written while it was on the way: that part stays to be sent.
          replace(id, (r) => (r.data === room.data && r.name === room.name && r.servants === room.servants ? { ...r, ...saved, account: me, dirty: false } : { ...r, version: saved.version, account: me }));
          if (now.current.some((r) => r.id === id && r.dirty)) again.current = true;
          break;
        }
      }
      setSync("saved");
    } catch {
      setSync("offline");
    } finally {
      busy.current = false;
      if (again.current) {
        again.current = false;
        clearTimeout(timer.current);
        timer.current = setTimeout(() => void send(), 1500);
      }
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

  const change = useCallback(
    (id: string, next: Partial<Pick<ClassRoom, "name" | "servants">> & { data?: ClassData }) => {
      store(now.current.map((r) => (r.id === id ? { ...r, ...next, dirty: true, updated: Date.now() } : r)));
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void send(), 1500);
    },
    [store, send],
  );
  const add = useCallback(
    (name: string, data: ClassData = EMPTY_CLASS) => {
      const id = crypto.randomUUID();
      store([...now.current, { id, name, data, servants: [], account: me, owner: true, version: 0, dirty: true, updated: Date.now() }]);
      void send();
      return id;
    },
    [me, store, send],
  );
  /** False: the account still has it (no connection, or not its owner). */
  const remove = useCallback(
    async (id: string) => {
      const room = now.current.find((r) => r.id === id);
      if (!room) return true;
      if (room.version > 0) {
        try {
          const res = await fetchWithTimeout(`/api/class-rooms?id=${id}`, { method: "DELETE" });
          if (!res.ok && res.status !== 404) return false;
        } catch {
          return false;
        }
      }
      store(now.current.filter((r) => r.id !== id));
      return true;
    },
    [store],
  );

  // A class made without an account goes with whoever signs in first on this device.
  const rooms = user === undefined || !all ? null : all.filter((r) => r.account === null || r.account === me);
  return { user, rooms, sync: me ? sync : ("local" as const), change, add, remove };
}
