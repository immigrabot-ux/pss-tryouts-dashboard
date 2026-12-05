"use client";

import React, { useMemo, useState } from "react";
import { uid, useGP } from "../_lib/store";
import { short } from "../_lib/util";
import { Avatar, DelBtn, Empty, IssueBtn, Seg, Txt } from "./ui";

const TYPES: [string, string][] = [
  ["family", "Families"],
  ["coach", "Coaches"],
  ["club", "Club & leagues"],
];

export function Headlines({ meeting = false }: { meeting?: boolean }) {
  const { items, upsert, patch, me } = useGP();
  const [t, setT] = useState("");
  const [type, setType] = useState("family");
  const [showArch, setShowArch] = useState(false);
  const all = useMemo(() => Object.values(items).filter((i) => i.kind === "headline").sort((a, b) => b.sort - a.sort), [items]);
  const live = all.filter((h) => !h.data.archived);
  const arch = all.filter((h) => h.data.archived);
  const add = () => {
    const title = t.trim();
    if (!title) return;
    upsert({ id: uid(), kind: "headline", owner: me?.name || null, sort: Date.now() / 1000 }, { title, type });
    setT("");
  };
  return (
    <section className="gp-panel">
      <div className="gp-ph">
        <h2>Headlines</h2>
        <span className="sub">Good or bad news to share. One line each, no discussion.</span>
      </div>
      <div className="gp-quick">
        <input className="gp-in" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="Add a headline, press Enter" aria-label="New headline" />
        <Seg value={type} onChange={setType} label="About" options={TYPES as any} />
        <button className="gp-btn primary" onClick={add}>
          Add
        </button>
      </div>
      {TYPES.map(([k, l]) => {
        const list = live.filter((h) => (h.data.type || "club") === k);
        if (!list.length) return null;
        return (
          <div key={k} className="gp-group">
            <div className="gp-gh">{l}</div>
            {list.map((h) => (
              <div key={h.id} className="gp-todo">
                <Avatar name={h.owner} />
                <div className="ttl">
                  <Txt value={h.data.title} onSave={(v) => patch(h.id, { title: v })} />
                </div>
                <IssueBtn title={h.data.title} from={{ kind: "headline", id: h.id }} owner={h.owner} />
                <DelBtn item={h} label="Delete headline" />
              </div>
            ))}
          </div>
        );
      })}
      {!live.length && <Empty>No headlines this week.</Empty>}
      {meeting && <p className="gp-hint">Headlines are archived when you finish the meeting.</p>}
      {!meeting && arch.length > 0 && (
        <div className="gp-solved">
          <button className="gp-btn ghost sm" onClick={() => setShowArch(!showArch)}>
            {showArch ? "Hide" : "Show"} {arch.length} past headlines
          </button>
          {showArch &&
            arch.slice(0, 80).map((h) => (
              <div key={h.id} className="gp-issue solved">
                <div className="line">
                  <Avatar name={h.owner} />
                  <div className="ttl">
                    <span>{h.data.title}</span>
                    <span className="tag">{short(h.created_at)}</span>
                  </div>
                </div>
              </div>
            ))}
        </div>
      )}
    </section>
  );
}
