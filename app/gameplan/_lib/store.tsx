"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

export type Item = {
  id: string;
  kind: "issue" | "todo" | "rock" | "milestone" | "headline" | "measurable";
  owner: string | null;
  data: any;
  sort: number;
  private: boolean;
  created_by?: string | null;
  created_at: string;
  updated_at?: string;
  deleted?: boolean;
};
export type Score = { measurable_id: string; week: string; value: string | null; auto: boolean; note?: string | null; updated_at?: string };
export type Meeting = { id: string; date: string; started_at: string | null; ended_at: string | null; data: any; updated_at?: string };
export type User = { name: string; role: string; email?: string | null; last_seen_at?: string | null };
export type Me = { id: string; name: string; email: string | null; role: string };

type State = {
  ready: boolean;
  me: Me | null;
  users: User[];
  items: Record<string, Item>;
  scores: Record<string, Score>;
  docs: Record<string, any>;
  meetings: Record<string, Meeting>;
  offset: number; // server time - local time (ms)
  online: boolean;
  lastSync: number;
};

type Op = Record<string, any>;

type Ctx = State & {
  upsert: (it: Partial<Item> & { id: string; kind: Item["kind"] }, patch?: any) => void;
  patch: (id: string, patch: any, extra?: { owner?: string | null; sort?: number }) => void;
  remove: (id: string) => void;
  restore: (it: Item) => void;
  setScore: (mid: string, week: string, value: string | null, note?: string | null) => void;
  patchDoc: (key: string, patch: any) => void;
  patchMeeting: (id: string, date: string | null, patch: any, started?: string | null, ended?: string | null) => void;
  send: (ops: Op[]) => Promise<any>;
  serverNow: () => number;
  refreshNumbers: () => Promise<void>;
  toast: (msg: string, undo?: () => void) => void;
  toastState: { msg: string; undo?: () => void; id: number } | null;
};

const C = createContext<Ctx | null>(null);
export const useGP = () => {
  const c = useContext(C);
  if (!c) throw new Error("no store");
  return c;
};

export function uid(): string {
  const a = new Uint8Array(9);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 14);
}

export function GPProvider({ children, onLoggedOut }: { children: React.ReactNode; onLoggedOut: () => void }) {
  const [s, setS] = useState<State>({
    ready: false,
    me: null,
    users: [],
    items: {},
    scores: {},
    docs: {},
    meetings: {},
    offset: 0,
    online: true,
    lastSync: 0,
  });
  const since = useRef<string | null>(null);
  const queue = useRef<Op[]>([]);
  // Rows with local changes not yet confirmed by the server: incoming copies are ignored until then,
  // so a slow poll can never undo what you just typed or deleted.
  const inflight = useRef<Map<string, number>>(new Map());
  const flushing = useRef(false);
  const [toastState, setToast] = useState<Ctx["toastState"]>(null);

  const keyOf = (op: Op) =>
    op.t === "item" || op.t === "del" ? `i:${op.id}` : op.t === "score" ? `s:${op.mid}|${op.week}` : op.t === "doc" ? `d:${op.key}` : op.t === "meeting" ? `m:${op.id}` : "";

  const mark = (k: string, d: number) => {
    if (!k) return;
    const m = inflight.current;
    const n = (m.get(k) || 0) + d;
    if (n <= 0) m.delete(k);
    else m.set(k, n);
  };

  const flush = useCallback(async () => {
    if (flushing.current || !queue.current.length) return;
    flushing.current = true;
    const ops = queue.current.splice(0, 100);
    try {
      const r = await fetch("/api/gp/mutate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ops }) });
      if (r.status === 401) {
        onLoggedOut();
        return;
      }
      if (!r.ok) throw new Error(String(r.status));
      // Keep the guard a moment longer: the next poll then returns the merged row.
      setTimeout(() => ops.forEach((o) => mark(keyOf(o), -1)), 4500);
      setS((x) => (x.online ? x : { ...x, online: true }));
    } catch {
      queue.current.unshift(...ops);
      setS((x) => ({ ...x, online: false }));
      await new Promise((res) => setTimeout(res, 2500));
    } finally {
      flushing.current = false;
      if (queue.current.length) setTimeout(flush, 50);
    }
  }, [onLoggedOut]);

  const enqueue = useCallback(
    (op: Op) => {
      mark(keyOf(op), 1);
      // Collapse repeated edits to the same row in the queue (typing).
      const q = queue.current;
      const k = keyOf(op);
      const last = q.length ? q[q.length - 1] : null;
      if (last && keyOf(last) === k && last.t === op.t && (op.t === "item" || op.t === "doc" || op.t === "meeting")) {
        mark(k, -1);
        const merged: Op = { ...last, ...op };
        if (op.t === "item") merged.data = { ...(last.data || {}), ...(op.data || {}) };
        if (op.t === "doc" || op.t === "meeting") merged.patch = { ...(last.patch || {}), ...(op.patch || {}) };
        q[q.length - 1] = merged;
      } else q.push(op);
      setTimeout(flush, 250);
    },
    [flush]
  );

  const apply = useCallback((j: any, full: boolean) => {
    setS((x) => {
      const items = full ? {} : { ...x.items };
      for (const it of j.items || []) {
        if (!full && inflight.current.has(`i:${it.id}`)) continue;
        if (it.deleted) delete items[it.id];
        else items[it.id] = it;
      }
      const scores = full ? {} : { ...x.scores };
      for (const sc of j.scores || []) {
        const k = `${sc.measurable_id}|${sc.week}`;
        if (!full && inflight.current.has(`s:${k}`)) continue;
        scores[k] = sc;
      }
      const docs = full ? {} : { ...x.docs };
      for (const d of j.docs || []) {
        if (!full && inflight.current.has(`d:${d.key}`)) continue;
        docs[d.key] = d.data;
      }
      const meetings = full ? {} : { ...x.meetings };
      for (const m of j.meetings || []) {
        if (!full && inflight.current.has(`m:${m.id}`)) continue;
        meetings[m.id] = m;
      }
      return {
        ...x,
        ready: true,
        me: j.me || x.me,
        users: j.users || x.users,
        items,
        scores,
        docs,
        meetings,
        offset: new Date(j.now).getTime() - Date.now(),
        online: true,
        lastSync: Date.now(),
      };
    });
  }, []);

  const poll = useCallback(async () => {
    const full = !since.current;
    try {
      const r = await fetch("/api/gp/sync" + (full ? "" : `?since=${encodeURIComponent(since.current!)}`), { cache: "no-store" });
      if (r.status === 401) return onLoggedOut();
      if (!r.ok) throw new Error(String(r.status));
      const j = await r.json();
      since.current = j.now;
      apply(j, full);
    } catch {
      setS((x) => ({ ...x, online: false }));
    }
  }, [apply, onLoggedOut]);

  useEffect(() => {
    let stop = false;
    let t: any;
    const loop = async () => {
      await poll();
      if (stop) return;
      t = setTimeout(loop, document.visibilityState === "visible" ? 2000 : 15000);
    };
    loop();
    const vis = () => {
      if (document.visibilityState === "visible") {
        clearTimeout(t);
        loop();
      }
    };
    document.addEventListener("visibilitychange", vis);
    const before = () => {
      if (queue.current.length) navigator.sendBeacon?.("/api/gp/mutate", new Blob([JSON.stringify({ ops: queue.current })], { type: "application/json" }));
    };
    window.addEventListener("beforeunload", before);
    return () => {
      stop = true;
      clearTimeout(t);
      document.removeEventListener("visibilitychange", vis);
      window.removeEventListener("beforeunload", before);
    };
  }, [poll]);

  const upsert: Ctx["upsert"] = useCallback(
    (it, patch) => {
      const data = { ...(it.data || {}), ...(patch || {}) };
      setS((x) => {
        const cur = x.items[it.id];
        const next: Item = {
          id: it.id,
          kind: it.kind,
          owner: it.owner !== undefined ? it.owner : cur?.owner ?? null,
          data: { ...(cur?.data || {}), ...data },
          sort: it.sort ?? cur?.sort ?? Date.now() / 1000,
          private: it.private ?? cur?.private ?? true,
          created_by: cur?.created_by ?? x.me?.name,
          created_at: cur?.created_at ?? new Date(Date.now() + x.offset).toISOString(),
        };
        return { ...x, items: { ...x.items, [it.id]: next } };
      });
      const op: Op = { t: "item", id: it.id, kind: it.kind, data };
      if (it.owner !== undefined) op.owner = it.owner;
      if (it.sort !== undefined) op.sort = it.sort;
      if (it.private !== undefined) op.private = it.private;
      enqueue(op);
    },
    [enqueue]
  );

  const sRef = useRef(s);
  sRef.current = s;

  const patch: Ctx["patch"] = useCallback(
    (id, p, extra) => {
      const cur = sRef.current.items[id];
      if (!cur) return;
      upsert({ id, kind: cur.kind, ...(extra || {}) } as any, p);
    },
    [upsert]
  );

  const remove = useCallback(
    (id: string) => {
      setS((x) => {
        const items = { ...x.items };
        delete items[id];
        return { ...x, items };
      });
      enqueue({ t: "del", id });
    },
    [enqueue]
  );

  const restore = useCallback(
    (it: Item) => {
      setS((x) => ({ ...x, items: { ...x.items, [it.id]: it } }));
      // Re-saving the row un-deletes it on the server.
      enqueue({ t: "item", id: it.id, kind: it.kind, data: {} });
    },
    [enqueue]
  );

  const setScore: Ctx["setScore"] = useCallback(
    (mid, week, value, note) => {
      setS((x) => {
        const k = `${mid}|${week}`;
        const cur = x.scores[k];
        const next: Score = { measurable_id: mid, week, value, auto: false, note: note !== undefined ? note : cur?.note ?? null };
        return { ...x, scores: { ...x.scores, [k]: next } };
      });
      const op: Op = { t: "score", mid, week, value };
      if (note !== undefined) op.note = note;
      enqueue(op);
    },
    [enqueue]
  );

  const patchDoc: Ctx["patchDoc"] = useCallback(
    (key, p) => {
      setS((x) => ({ ...x, docs: { ...x.docs, [key]: { ...(x.docs[key] || {}), ...p } } }));
      enqueue({ t: "doc", key, patch: p });
    },
    [enqueue]
  );

  const patchMeeting: Ctx["patchMeeting"] = useCallback(
    (id, date, p, started, ended) => {
      setS((x) => {
        const cur = x.meetings[id];
        const next: Meeting = {
          id,
          date: date || cur?.date || new Date().toISOString().slice(0, 10),
          started_at: started ?? cur?.started_at ?? null,
          ended_at: ended ?? cur?.ended_at ?? null,
          data: { ...(cur?.data || {}), ...(p || {}) },
        };
        return { ...x, meetings: { ...x.meetings, [id]: next } };
      });
      enqueue({ t: "meeting", id, date, patch: p, started_at: started ?? null, ended_at: ended ?? null });
    },
    [enqueue]
  );

  const send = useCallback(async (ops: Op[]) => {
    await flush();
    const r = await fetch("/api/gp/mutate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ops }) });
    return r.json();
  }, [flush]);

  const refreshNumbers = useCallback(async () => {
    await fetch("/api/gp/metrics", { method: "POST" });
    await poll();
  }, [poll]);

  const toast = useCallback((msg: string, undo?: () => void) => {
    const id = Date.now();
    setToast({ msg, undo, id });
    setTimeout(() => setToast((t) => (t && t.id === id ? null : t)), 6000);
  }, []);

  const serverNow = useCallback(() => Date.now() + sRef.current.offset, []);

  const value = useMemo<Ctx>(
    () => ({ ...s, upsert, patch, remove, restore, setScore, patchDoc, patchMeeting, send, serverNow, refreshNumbers, toast, toastState }),
    [s, upsert, patch, remove, restore, setScore, patchDoc, patchMeeting, send, serverNow, refreshNumbers, toast, toastState]
  );
  return <C.Provider value={value}>{children}</C.Provider>;
}
