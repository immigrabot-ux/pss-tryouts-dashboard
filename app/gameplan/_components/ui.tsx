"use client";

import React, { useEffect, useRef, useState } from "react";
import { Item, uid, useGP } from "../_lib/store";
import { between } from "../_lib/util";

/** Text input that keeps what you're typing while the other person's changes stream in. */
export function Txt({
  value,
  onSave,
  placeholder,
  className,
  multiline,
  autoFocus,
  onEnter,
  disabled,
  label,
}: {
  value: string | null | undefined;
  onSave: (v: string) => void;
  placeholder?: string;
  className?: string;
  multiline?: boolean;
  autoFocus?: boolean;
  onEnter?: () => void;
  disabled?: boolean;
  label?: string;
}) {
  const [v, setV] = useState(value ?? "");
  const focused = useRef(false);
  const timer = useRef<any>(null);
  const last = useRef(value ?? "");
  useEffect(() => {
    if (!focused.current) setV(value ?? "");
    last.current = value ?? "";
  }, [value]);
  const commit = (nv: string) => {
    clearTimeout(timer.current);
    if (nv !== last.current) {
      last.current = nv;
      onSave(nv);
    }
  };
  const common = {
    value: v,
    placeholder,
    disabled,
    "aria-label": label || placeholder,
    autoFocus,
    className: "gp-in " + (className || ""),
    onFocus: () => (focused.current = true),
    onBlur: () => {
      focused.current = false;
      commit(v);
    },
    onChange: (e: any) => {
      const nv = e.target.value;
      setV(nv);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => commit(nv), 700);
    },
  };
  if (multiline) {
    const rows = Math.min(16, Math.max(2, String(v).split("\n").length + 1));
    return <textarea {...common} rows={rows} />;
  }
  return (
    <input
      type="text"
      {...common}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          commit(v);
          onEnter?.();
          (e.target as HTMLInputElement).blur();
        }
      }}
    />
  );
}

export function OwnerSel({ value, onChange, allowBoth = true, disabled }: { value: string | null; onChange: (v: string) => void; allowBoth?: boolean; disabled?: boolean }) {
  const { users } = useGP();
  const names = users.filter((u) => u.role === "leader").map((u) => u.name);
  const opts = [...names, ...(allowBoth ? ["Both"] : [])];
  if (value && !opts.includes(value)) opts.push(value);
  return (
    <select className="gp-sel owner" value={value || ""} onChange={(e) => onChange(e.target.value)} disabled={disabled} aria-label="Owner">
      {!value && <option value="">Owner</option>}
      {opts.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}

export function Avatar({ name }: { name?: string | null }) {
  const n = name || "?";
  const ini = n;
  return (
    <span className={"gp-av av-" + n.toLowerCase().replace(/[^a-z]/g, "")} title={n} aria-hidden>
      {ini}
    </span>
  );
}

export function DateIn({ value, onChange, label }: { value?: string | null; onChange: (v: string) => void; label?: string }) {
  return <input type="date" className="gp-date" value={value || ""} onChange={(e) => onChange(e.target.value)} aria-label={label || "Due date"} />;
}

/** Ninety's "drop down to Issues": one click turns anything into an issue on the short-term list. */
export function IssueBtn({ title, from, owner }: { title: string; from: { kind: string; id: string }; owner?: string | null }) {
  const { upsert, items, toast, me } = useGP();
  const exists = Object.values(items).some((i) => i.kind === "issue" && i.data?.status !== "solved" && i.data?.from?.id === from.id);
  return (
    <button
      className="gp-icon"
      title={exists ? "Already on the Issues list" : "Drop to Issues"}
      aria-label="Drop to Issues"
      disabled={exists}
      onClick={() => {
        upsert({ id: uid(), kind: "issue", owner: owner || me?.name || null, sort: -Date.now() / 1000 }, { title, horizon: "short", status: "open", rank: 0, from });
        toast(`Added to Issues: ${title}`);
      }}
    >
      <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden>
        <path d="M10 3v10m0 0-4-4m4 4 4-4M4 17h12" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

export function DelBtn({ item, label = "Delete", also }: { item: Item; label?: string; also?: Item[] }) {
  const { remove, restore, toast } = useGP();
  return (
    <button
      className="gp-icon del"
      title={label}
      aria-label={label}
      onClick={() => {
        remove(item.id);
        (also || []).forEach((a) => remove(a.id));
        toast("Deleted", () => {
          restore(item);
          (also || []).forEach((a) => restore(a));
        });
      }}
    >
      ×
    </button>
  );
}

export function Check({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button className={"gp-check" + (checked ? " on" : "")} role="checkbox" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}>
      {checked && (
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden>
          <path d="M3 8.5 6.5 12 13 4.5" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </button>
  );
}

/** Drag a row by its handle to reorder. Saves one sort number for the moved row only. */
export function useReorder(list: Item[]) {
  const { patch } = useGP();
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const rowProps = (it: Item) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!drag) return;
      e.preventDefault();
      if (over !== it.id) setOver(it.id);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      if (!drag || drag === it.id) return reset();
      const rest = list.filter((x) => x.id !== drag);
      const idx = rest.findIndex((x) => x.id === it.id);
      const from = list.findIndex((x) => x.id === drag);
      const to = list.findIndex((x) => x.id === it.id);
      // Dropping on a row below puts it after that row; above puts it before.
      const ins = from < to ? idx + 1 : idx;
      patch(drag, {}, { sort: between(rest[ins - 1]?.sort, rest[ins]?.sort) });
      reset();
    },
    "data-over": over === it.id && drag !== it.id ? "1" : undefined,
    "data-drag": drag === it.id ? "1" : undefined,
  });
  const reset = () => {
    setDrag(null);
    setOver(null);
  };
  const handle = (it: Item) => (
    <span
      className="gp-handle"
      draggable
      title="Drag to reorder"
      aria-hidden
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", it.id);
        setDrag(it.id);
      }}
      onDragEnd={reset}
    >
      ⋮⋮
    </span>
  );
  return { rowProps, handle };
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="gp-empty">{children}</p>;
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="gp-seg" role="group" aria-label={label}>
      {options.map(([k, l]) => (
        <button key={k} aria-pressed={k === value} onClick={() => onChange(k)}>
          {l}
        </button>
      ))}
    </div>
  );
}

export function byOwnerFilter(owner: string | null, f: string) {
  return f === "All" || owner === f || owner === "Both";
}
