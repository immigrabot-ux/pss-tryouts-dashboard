"use client";

import React, { useMemo, useState } from "react";
import { Item, uid, useGP } from "../_lib/store";
import { pd, quarterOf, short, today } from "../_lib/util";
import { Avatar, Check, DateIn, DelBtn, Empty, IssueBtn, OwnerSel, Seg, Txt } from "./ui";

const ST: [string, string][] = [
  ["on", "On track"],
  ["off", "Off track"],
  ["done", "Done"],
];

export function RockStatus({ it }: { it: Item }) {
  const { patch } = useGP();
  return (
    <select className={"gp-sel st st-" + (it.data.status || "on")} value={it.data.status || "on"} onChange={(e) => patch(it.id, { status: e.target.value })} aria-label="Rock status">
      {ST.map(([k, l]) => (
        <option key={k} value={k}>
          {l}
        </option>
      ))}
    </select>
  );
}

function RockCard({ it, compact }: { it: Item; compact?: boolean }) {
  const { items, patch, upsert } = useGP();
  const [open, setOpen] = useState(false);
  const ms = Object.values(items)
    .filter((m) => m.kind === "milestone" && m.data.rock_id === it.id)
    .sort((a, b) => String(a.data.due || "9").localeCompare(String(b.data.due || "9")) || a.sort - b.sort);
  const done = ms.filter((m) => m.data.done).length;
  const pct = it.data.status === "done" ? 100 : ms.length ? Math.round((done / ms.length) * 100) : 0;
  const late = it.data.status !== "done" && it.data.due && pd(it.data.due)! < today();
  return (
    <div className={"gp-rock st-" + (it.data.status || "on") + (open ? " open" : "")}>
      <div className="line">
        <button className="gp-icon caret" aria-expanded={open} aria-label="Milestones and notes" onClick={() => setOpen(!open)}>
          {open ? "▾" : "▸"}
        </button>
        <div className="ttl">
          <Txt value={it.data.title} onSave={(v) => patch(it.id, { title: v })} placeholder="What gets done by the due date" />
          <div className="meta">
            {ms.length > 0 && (
              <span className="prog" title={`${done} of ${ms.length} milestones`}>
                <i style={{ width: pct + "%" }} />
              </span>
            )}
            {ms.length > 0 && (
              <span>
                {done}/{ms.length} milestones
              </span>
            )}
            {late && <span className="tag bad">Past due</span>}
          </div>
        </div>
        {!compact && <OwnerSel value={it.owner} onChange={(v) => patch(it.id, {}, { owner: v })} />}
        {compact && <Avatar name={it.owner} />}
        <DateIn value={it.data.due} onChange={(v) => patch(it.id, { due: v })} />
        <RockStatus it={it} />
        <IssueBtn title={`Rock: ${it.data.title}`} from={{ kind: "rock", id: it.id }} owner={it.owner} />
        {!compact && <DelBtn item={it} label="Delete rock" also={ms} />}
      </div>
      {open && (
        <div className="more">
          <label className="gp-k">Milestones</label>
          {ms.map((m) => (
            <div key={m.id} className={"gp-ms" + (m.data.done ? " done" : "")}>
              <Check checked={!!m.data.done} onChange={(v) => patch(m.id, { done: v })} label="Milestone done" />
              <Txt value={m.data.title} onSave={(v) => patch(m.id, { title: v })} placeholder="Milestone" />
              <DateIn value={m.data.due} onChange={(v) => patch(m.id, { due: v })} />
              <DelBtn item={m} label="Delete milestone" />
            </div>
          ))}
          <button className="gp-btn ghost sm" onClick={() => upsert({ id: uid(), kind: "milestone", owner: it.owner, sort: Date.now() / 1000 }, { rock_id: it.id, title: "", done: false })}>
            + Milestone
          </button>
          <label className="gp-k">Notes</label>
          <Txt multiline value={it.data.notes} onSave={(v) => patch(it.id, { notes: v })} placeholder="Notes" />
          <div className="row-acts">
            <Seg value={it.data.level || "company"} onChange={(v) => patch(it.id, { level: v })} label="Rock type" options={[["company", "Company rock"], ["individual", "Individual rock"]]} />
            <span className="sp" />
            {it.data.status === "done" && (
              <button className="gp-btn ghost sm" onClick={() => patch(it.id, { archived: true })}>
                Archive
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function Rocks({ meeting = false }: { meeting?: boolean }) {
  const { items, upsert, me, patch } = useGP();
  const [showArch, setShowArch] = useState(false);
  const q = quarterOf();
  const rocks = useMemo(() => Object.values(items).filter((i) => i.kind === "rock").sort((a, b) => a.sort - b.sort), [items]);
  const live = rocks.filter((r) => !r.data.archived);
  const arch = rocks.filter((r) => r.data.archived);
  const on = live.filter((r) => r.data.status !== "off").length;
  const owners = Array.from(new Set(live.map((r) => r.owner || "—")));
  const order = ["Mina", "Michael", "Both"];
  owners.sort((a, b) => (order.indexOf(a) + 1 || 9) - (order.indexOf(b) + 1 || 9));
  const doneOnes = live.filter((r) => r.data.status === "done");
  return (
    <section className="gp-panel">
      <div className="gp-ph">
        <h2>Rocks</h2>
        <span className="sub">
          {q.label} · {q.weeksLeft} weeks left · {on} of {live.length} on track or done
        </span>
        <span className="sp" />
        {!meeting && doneOnes.length > 0 && (
          <button className="gp-btn ghost sm" onClick={() => doneOnes.forEach((r) => patch(r.id, { archived: true }))}>
            Archive {doneOnes.length} done
          </button>
        )}
        {!meeting && (
          <button className="gp-btn primary" onClick={() => upsert({ id: uid(), kind: "rock", owner: me?.name || null, sort: Date.now() / 1000 }, { title: "", status: "on", level: "company", due: q.end })}>
            + Rock
          </button>
        )}
      </div>
      {meeting && <p className="gp-hint">Each owner says "on track" or "off track", nothing more. Off track? Click the arrow to drop it to Issues.</p>}
      {owners.map((o) => {
        const mine = live.filter((r) => (r.owner || "—") === o);
        return (
          <div key={o} className="gp-group">
            <div className="gp-gh">
              <Avatar name={o} /> {o} <span>{mine.length} rock{mine.length === 1 ? "" : "s"}</span>
            </div>
            {mine.map((r) => (
              <RockCard key={r.id} it={r} compact={meeting} />
            ))}
          </div>
        );
      })}
      {!live.length && <Empty>No rocks yet. Add the 3 to 7 things that matter most this quarter.</Empty>}
      {arch.length > 0 && !meeting && (
        <div className="gp-solved">
          <button className="gp-btn ghost sm" onClick={() => setShowArch(!showArch)}>
            {showArch ? "Hide" : "Show"} {arch.length} archived
          </button>
          {showArch &&
            arch.map((r) => (
              <div key={r.id} className="gp-issue solved">
                <div className="line">
                  <Avatar name={r.owner} />
                  <div className="ttl">
                    <span>{r.data.title}</span>
                    <span className="tag">{r.data.due ? short(r.data.due) : ""}</span>
                  </div>
                  <button className="gp-btn ghost sm" onClick={() => patch(r.id, { archived: false })}>
                    Restore
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}
    </section>
  );
}
