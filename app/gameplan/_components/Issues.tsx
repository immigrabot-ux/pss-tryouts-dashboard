"use client";

import React, { useMemo, useState } from "react";
import { Item, uid, useGP } from "../_lib/store";
import { nextWeek, short } from "../_lib/util";
import { Avatar, byOwnerFilter, DelBtn, Empty, OwnerSel, Seg, Txt, useReorder } from "./ui";

export function QuickIssue({ horizon = "short" }: { horizon?: string }) {
  const { upsert, me } = useGP();
  const [t, setT] = useState("");
  const [owner, setOwner] = useState(me?.name || "");
  const add = () => {
    const title = t.trim();
    if (!title) return;
    upsert({ id: uid(), kind: "issue", owner: owner || me?.name || null, sort: -Date.now() / 1000 }, { title, horizon, status: "open", rank: 0 });
    setT("");
  };
  return (
    <div className="gp-quick">
      <input className="gp-in" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="Add an issue, press Enter" aria-label="New issue" />
      <OwnerSel value={owner} onChange={setOwner} />
      <button className="gp-btn primary" onClick={add}>
        Add issue
      </button>
    </div>
  );
}

export function Issues({ meeting = false, meetingId }: { meeting?: boolean; meetingId?: string }) {
  const { items, patch, upsert, me } = useGP();
  const [hz, setHz] = useState<"short" | "long">("short");
  const [who, setWho] = useState("All");
  const [showSolved, setShowSolved] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const all = useMemo(() => Object.values(items).filter((i) => i.kind === "issue"), [items]);
  const list = all
    .filter((i) => (i.data.horizon || "short") === hz && i.data.status !== "solved" && byOwnerFilter(i.owner, who))
    .sort((a, b) => (a.data.rank || 9) - (b.data.rank || 9) || a.sort - b.sort);
  const solved = all
    .filter((i) => i.data.status === "solved" && byOwnerFilter(i.owner, who))
    .sort((a, b) => String(b.data.solved_at || "").localeCompare(String(a.data.solved_at || "")));
  const { rowProps, handle } = useReorder(list);
  const counts = { short: all.filter((i) => (i.data.horizon || "short") === "short" && i.data.status !== "solved").length, long: all.filter((i) => i.data.horizon === "long" && i.data.status !== "solved").length };

  const setRank = (it: Item, r: number) => {
    const ops: [string, number][] = [];
    // A rank belongs to one issue: whoever held it gives it up.
    list.forEach((x) => {
      if (x.id !== it.id && x.data.rank === r) ops.push([x.id, 0]);
    });
    ops.forEach(([id, v]) => patch(id, { rank: v }));
    patch(it.id, { rank: it.data.rank === r ? 0 : r });
  };
  const solve = (it: Item) => {
    patch(it.id, { status: "solved", solved_at: new Date().toISOString(), rank: 0, solved_in: meetingId || null });
    if (open === it.id) setOpen(null);
  };
  const toTodo = (it: Item) => {
    upsert({ id: uid(), kind: "todo", owner: it.owner === "Both" ? me?.name || "Mina" : it.owner, sort: Date.now() / 1000 }, { title: it.data.title, due: nextWeek(), done: false, issue_id: it.id });
  };

  return (
    <section className="gp-panel">
      <div className="gp-ph">
        <h2>Issues</h2>
        <span className="sub">{list.length} open</span>
        <span className="sp" />
        <Seg value={hz} onChange={setHz} label="List" options={[["short", `Short-term · ${counts.short}`], ["long", `Long-term · ${counts.long}`]]} />
      </div>
      {meeting && <p className="gp-hint">Rank the top 3 (1, 2, 3). Solve #1 first: identify the real problem, discuss once, solve it with a to-do. Then #2.</p>}
      <QuickIssue horizon={hz} />
      <div className="gp-filters">
        <Seg value={who} onChange={setWho} label="Owner" options={[["All", "Everyone"], ["Mina", "Mina"], ["Michael", "Michael"]]} />
      </div>
      <div className="gp-rows">
        {list.length ? (
          list.map((it) => {
            const linked = Object.values(items).filter((x) => x.kind === "todo" && x.data.issue_id === it.id);
            const isOpen = open === it.id;
            return (
              <div key={it.id} className={"gp-issue" + (it.data.rank ? " ranked" : "") + (isOpen ? " open" : "")} {...rowProps(it)}>
                <div className="line">
                  {handle(it)}
                  <div className="ranks" role="group" aria-label="Rank">
                    {[1, 2, 3].map((r) => (
                      <button key={r} className={"rk" + (it.data.rank === r ? " on" : "")} aria-pressed={it.data.rank === r} onClick={() => setRank(it, r)} title={`Rank ${r}`}>
                        {r}
                      </button>
                    ))}
                  </div>
                  <div className="ttl">
                    <Txt value={it.data.title} onSave={(v) => patch(it.id, { title: v })} placeholder="What is the problem?" />
                    {it.data.from && <span className="tag">from {it.data.from.kind}</span>}
                    {linked.length > 0 && <span className="tag">{linked.length} to-do{linked.length > 1 ? "s" : ""}</span>}
                  </div>
                  <OwnerSel value={it.owner} onChange={(v) => patch(it.id, {}, { owner: v })} />
                  <button className="gp-btn ghost sm" onClick={() => setOpen(isOpen ? null : it.id)} aria-expanded={isOpen}>
                    {isOpen ? "Close" : it.data.notes ? "Notes •" : "Notes"}
                  </button>
                  <button className="gp-btn sm" onClick={() => toTodo(it)} title="Make a to-do from this issue">
                    + To-do
                  </button>
                  <button className="gp-btn good sm" onClick={() => solve(it)}>
                    Solved
                  </button>
                  <DelBtn item={it} label="Delete issue" />
                </div>
                {isOpen && (
                  <div className="more">
                    <Txt multiline value={it.data.notes} onSave={(v) => patch(it.id, { notes: v })} placeholder="Notes: what's the real problem? What did we decide?" />
                    {linked.length > 0 && (
                      <ul className="gp-linked">
                        {linked.map((t) => (
                          <li key={t.id} className={t.data.done ? "done" : ""}>
                            {t.data.title} · {t.owner} {t.data.due ? "· " + short(t.data.due) : ""}
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="row-acts">
                      <button className="gp-btn ghost sm" onClick={() => patch(it.id, { horizon: hz === "short" ? "long" : "short", rank: 0 })}>
                        Move to {hz === "short" ? "long-term" : "short-term"}
                      </button>
                      <span className="muted small">
                        Added {short(it.created_at)} by {it.created_by || "—"}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <Empty>No open {hz}-term issues.</Empty>
        )}
      </div>
      {solved.length > 0 && (
        <div className="gp-solved">
          <button className="gp-btn ghost sm" onClick={() => setShowSolved(!showSolved)}>
            {showSolved ? "Hide" : "Show"} {solved.length} solved
          </button>
          {showSolved &&
            solved.slice(0, 100).map((it) => (
              <div key={it.id} className="gp-issue solved">
                <div className="line">
                  <Avatar name={it.owner} />
                  <div className="ttl">
                    <span>{it.data.title}</span>
                    <span className="tag">{it.data.solved_at ? "solved " + short(it.data.solved_at) : "solved"}</span>
                  </div>
                  <button className="gp-btn ghost sm" onClick={() => patch(it.id, { status: "open", solved_at: null })}>
                    Reopen
                  </button>
                  <DelBtn item={it} label="Delete issue" />
                </div>
              </div>
            ))}
        </div>
      )}
    </section>
  );
}
