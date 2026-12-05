"use client";

import React, { useMemo, useState } from "react";
import { Item, uid, useGP } from "../_lib/store";
import { nextWeek, pd, short, today } from "../_lib/util";
import { byOwnerFilter, Check, DateIn, DelBtn, Empty, IssueBtn, OwnerSel, Seg, Txt, useReorder } from "./ui";

export function todoStats(items: Record<string, Item>, me?: string) {
  const team = Object.values(items).filter((i) => i.kind === "todo" && !i.data.archived && !i.data.personal);
  const done = team.filter((t) => t.data.done).length;
  return { total: team.length, done, pct: team.length ? Math.round((done / team.length) * 100) : 0 };
}

export function TodoRow({ it, compact }: { it: Item; compact?: boolean }) {
  const { patch } = useGP();
  const late = !it.data.done && it.data.due && pd(it.data.due)! < today();
  return (
    <div className={"gp-todo" + (it.data.done ? " done" : "")}>
      <Check checked={!!it.data.done} onChange={(v) => patch(it.id, { done: v, done_at: v ? new Date().toISOString() : null })} label="Done" />
      <div className="ttl">
        <Txt value={it.data.title} onSave={(v) => patch(it.id, { title: v })} placeholder="What needs doing" />
        {late && <span className="tag bad">Late</span>}
      </div>
      {!compact && <OwnerSel value={it.owner} onChange={(v) => patch(it.id, {}, { owner: v })} allowBoth={false} />}
      <DateIn value={it.data.due} onChange={(v) => patch(it.id, { due: v })} />
      {!compact && <IssueBtn title={it.data.title} from={{ kind: "to-do", id: it.id }} owner={it.owner} />}
      <DelBtn item={it} label="Delete to-do" />
    </div>
  );
}

export function Todos({ meeting = false }: { meeting?: boolean }) {
  const { items, upsert, patch, me } = useGP();
  const [tab, setTab] = useState<"team" | "mine">("team");
  const [who, setWho] = useState("All");
  const [t, setT] = useState("");
  const [owner, setOwner] = useState(me?.name || "");
  const [due, setDue] = useState(nextWeek());

  const list = useMemo(
    () =>
      Object.values(items)
        .filter((i) => i.kind === "todo" && !i.data.archived)
        .filter((i) => (tab === "team" ? !i.data.personal : i.data.personal && i.owner === me?.name))
        .filter((i) => tab === "mine" || byOwnerFilter(i.owner, who))
        .sort((a, b) => Number(!!a.data.done) - Number(!!b.data.done) || a.sort - b.sort),
    [items, tab, who, me]
  );
  const { rowProps, handle } = useReorder(list);
  const st = todoStats(items);
  const add = () => {
    const title = t.trim();
    if (!title) return;
    upsert({ id: uid(), kind: "todo", owner: tab === "mine" ? me?.name || null : owner || me?.name || null, sort: Date.now() / 1000 }, { title, due, done: false, personal: tab === "mine" });
    setT("");
  };
  const doneOnes = list.filter((i) => i.data.done);

  return (
    <section className="gp-panel">
      <div className="gp-ph">
        <h2>To-dos</h2>
        <span className="sub">
          7-day actions · {st.done} of {st.total} done ({st.pct}%)
        </span>
        <span className="sp" />
        {!meeting && <Seg value={tab} onChange={setTab} label="List" options={[["team", "Team"], ["mine", "Private"]]} />}
      </div>
      {meeting && (
        <div className={"gp-meter" + (st.pct >= 90 ? " good" : st.pct >= 70 ? " warn" : " bad")}>
          <b>{st.pct}%</b> done. Goal is 90% or better.
        </div>
      )}
      <div className="gp-quick">
        <input className="gp-in" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder={tab === "mine" ? "Add a private to-do (only you see it)" : "Add a to-do, press Enter"} aria-label="New to-do" />
        {tab === "team" && <OwnerSel value={owner} onChange={setOwner} allowBoth={false} />}
        <DateIn value={due} onChange={setDue} />
        <button className="gp-btn primary" onClick={add}>
          Add
        </button>
      </div>
      {tab === "team" && (
        <div className="gp-filters">
          <Seg value={who} onChange={setWho} label="Owner" options={[["All", "Everyone"], ["Mina", "Mina"], ["Michael", "Michael"]]} />
          <span className="sp" />
          {doneOnes.length > 0 && !meeting && (
            <button className="gp-btn ghost sm" onClick={() => doneOnes.forEach((d) => patch(d.id, { archived: true }))}>
              Archive {doneOnes.length} done
            </button>
          )}
        </div>
      )}
      <div className="gp-rows">
        {list.length ? (
          list.map((it) => (
            <div key={it.id} className="gp-dragrow" {...rowProps(it)}>
              {handle(it)}
              <TodoRow it={it} />
            </div>
          ))
        ) : (
          <Empty>{tab === "mine" ? "No private to-dos." : "Nothing on the list. To-dos come out of solving issues."}</Empty>
        )}
      </div>
      {meeting && <p className="gp-hint">Done to-dos are archived when you finish the meeting.</p>}
    </section>
  );
}
