"use client";

import React from "react";
import { uid, useGP } from "../_lib/store";
import { Txt } from "./ui";

function ListEd({ value, onSave, ph }: { value: string[] | undefined; onSave: (v: string[]) => void; ph: string }) {
  const a = value || [];
  return (
    <div className="gp-list">
      {a.map((x, i) => (
        <div key={i} className="li">
          <span className="dot" aria-hidden />
          <Txt value={x} onSave={(v) => onSave(a.map((y, j) => (j === i ? v : y)))} placeholder={ph} />
          <button className="gp-icon del" aria-label="Remove" onClick={() => onSave(a.filter((_, j) => j !== i))}>
            ×
          </button>
        </div>
      ))}
      <button className="gp-btn ghost sm" onClick={() => onSave([...a, ""])}>
        + Add
      </button>
    </div>
  );
}

function Seasons() {
  const { docs, patchDoc, items, scores } = useGP();
  const v = docs.vto || {};
  const rows: { label: string; players: string; auto?: string }[] = v.seasons || [];
  const set = (r: typeof rows) => patchDoc("vto", { seasons: r });
  // An automatic row shows the latest number from the scorecard row that uses that source.
  const autoVal = (src?: string) => {
    if (!src) return null;
    const m = Object.values(items).find((i) => i.kind === "measurable" && i.data.auto === src);
    if (!m) return null;
    const s = Object.values(scores)
      .filter((x) => x.measurable_id === m.id && x.auto && x.value != null)
      .sort((a, b) => b.week.localeCompare(a.week))[0];
    return s ? s.value : null;
  };
  const total = rows.reduce((t, r) => t + (Number(r.auto ? autoVal(r.auto) : r.players) || 0), 0);
  return (
    <section className="gp-panel">
      <div className="gp-ph">
        <h2>Players by season</h2>
        <span className="sub">{total} player spots across {rows.length} seasons</span>
      </div>
      <div className="gp-seasons">
        {rows.map((r, i) => (
          <div key={i} className="season">
            <Txt value={r.label} onSave={(x) => set(rows.map((y, j) => (j === i ? { ...y, label: x } : y)))} placeholder="Season" className="lab" />
            {r.auto ? (
              <div className="n" title="Filled in automatically from paid Winter registrations">
                {autoVal(r.auto) ?? "—"} <span className="src">⚡ auto</span>
              </div>
            ) : (
              <Txt value={r.players} onSave={(x) => set(rows.map((y, j) => (j === i ? { ...y, players: x } : y)))} placeholder="0" className="n" label={`${r.label} players`} />
            )}
            <button className="gp-icon del" aria-label="Remove season" onClick={() => set(rows.filter((_, j) => j !== i))}>
              ×
            </button>
          </div>
        ))}
      </div>
      <button className="gp-btn ghost sm" onClick={() => set([...rows, { label: "", players: "" }])}>
        + Season
      </button>
    </section>
  );
}

export function Vision() {
  const { docs, patchDoc } = useGP();
  const v = docs.vto || {};
  const set = (p: any) => patchDoc("vto", p);
  return (
    <>
      {!v.agreed && (
        <div className="gp-notice">
          <span>
            <b>Draft.</b> Lines marked "Draft:" are suggestions. Change anything together, then mark it agreed.
          </span>
          <button className="gp-btn primary sm" onClick={() => set({ agreed: true })}>
            Mark agreed
          </button>
        </div>
      )}
      <div className="gp-grid2">
        <section className="gp-panel">
          <div className="gp-ph">
            <h2>Core values</h2>
            <span className="sub">How PSS acts, always</span>
          </div>
          <ListEd value={v.values} onSave={(x) => set({ values: x })} ph="A value" />
        </section>
        <section className="gp-panel">
          <div className="gp-ph">
            <h2>Core focus</h2>
          </div>
          <label className="gp-k">Why PSS exists</label>
          <Txt multiline value={v.purpose} onSave={(x) => set({ purpose: x })} />
          <label className="gp-k">What we do best</label>
          <Txt multiline value={v.niche} onSave={(x) => set({ niche: x })} />
        </section>
      </div>
      <Seasons />
      <section className="gp-panel">
        <div className="gp-ph">
          <h2>3-year picture</h2>
          <span className="sub">By</span>
          <span style={{ width: 150 }}>
            <Txt value={v.threeYear?.date} onSave={(x) => set({ threeYear: { ...(v.threeYear || {}), date: x } })} placeholder="Fall 2029" />
          </span>
        </div>
        <ListEd value={v.threeYear?.items} onSave={(x) => set({ threeYear: { ...(v.threeYear || {}), items: x } })} ph="What it looks like" />
      </section>
      <section className="gp-panel">
        <div className="gp-ph">
          <h2>1-year plan</h2>
          <span className="sub">By</span>
          <span style={{ width: 160 }}>
            <Txt value={v.oneYear?.date} onSave={(x) => set({ oneYear: { ...(v.oneYear || {}), date: x } })} placeholder="Dec 31, 2027" />
          </span>
        </div>
        <div className="gp-big">
          <label>
            <span className="gp-k">Spring 2027 players</span>
            <Txt value={String(v.spring?.players ?? "")} onSave={(x) => set({ spring: { ...(v.spring || {}), players: x } })} placeholder="100" />
          </label>
          <label>
            <span className="gp-k">End of 2027 players</span>
            <Txt value={v.oneYear?.players} onSave={(x) => set({ oneYear: { ...(v.oneYear || {}), players: x } })} placeholder="120+" />
          </label>
          <label>
            <span className="gp-k">2027 revenue</span>
            <Txt value={v.oneYear?.revenue} onSave={(x) => set({ oneYear: { ...(v.oneYear || {}), revenue: x } })} placeholder="$150,000" />
          </label>
        </div>
        <label className="gp-k">Goals for the year</label>
        <ListEd value={v.oneYear?.goals} onSave={(x) => set({ oneYear: { ...(v.oneYear || {}), goals: x } })} ph="A goal" />
      </section>
    </>
  );
}

export function Chart() {
  const { docs, patchDoc, users } = useGP();
  const c = docs.chart || { seats: [], coaches: [] };
  const seats: any[] = c.seats || [];
  const coaches: any[] = c.coaches || [];
  const setSeats = (s: any[]) => patchDoc("chart", { seats: s });
  const setCoaches = (s: any[]) => patchDoc("chart", { coaches: s });
  const names = users.map((u) => u.name);
  return (
    <>
      <p className="gp-hint" style={{ marginTop: 0 }}>
        One owner per seat. If two people own it, nobody does. Each seat lists its 5 main roles.
      </p>
      <div className="gp-grid2">
        {seats.map((s, i) => (
          <section key={s.id || i} className="gp-panel gp-seat">
            <div className="gp-ph">
              <Txt value={s.title} onSave={(v) => setSeats(seats.map((x, j) => (j === i ? { ...x, title: v } : x)))} placeholder="Seat" className="seat-title" />
              <select className="gp-sel owner" value={s.owner || ""} onChange={(e) => setSeats(seats.map((x, j) => (j === i ? { ...x, owner: e.target.value } : x)))} aria-label="Who sits here">
                <option value="">Open seat</option>
                {[...new Set([...names, s.owner].filter(Boolean))].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              <button className="gp-icon del" aria-label="Remove seat" onClick={() => setSeats(seats.filter((_, j) => j !== i))}>
                ×
              </button>
            </div>
            <label className="gp-k">Roles</label>
            <ListEd value={s.areas} onSave={(v) => setSeats(seats.map((x, j) => (j === i ? { ...x, areas: v } : x)))} ph="Role" />
          </section>
        ))}
      </div>
      <button className="gp-btn" onClick={() => setSeats([...seats, { id: uid(), title: "", owner: "", areas: [] }])}>
        + Seat
      </button>
      <section className="gp-panel" style={{ marginTop: 16 }}>
        <div className="gp-ph">
          <h2>Coaches</h2>
          <span className="sub">Each team and its head coach</span>
        </div>
        {coaches.map((x, j) => (
          <div key={j} className="gp-coach">
            <Txt value={x.team} onSave={(v) => setCoaches(coaches.map((y, k) => (k === j ? { ...y, team: v } : y)))} placeholder="Team" />
            <Txt value={x.coach} onSave={(v) => setCoaches(coaches.map((y, k) => (k === j ? { ...y, coach: v } : y)))} placeholder="Coach" />
            <button className="gp-icon del" aria-label="Remove coach" onClick={() => setCoaches(coaches.filter((_, k) => k !== j))}>
              ×
            </button>
          </div>
        ))}
        <button className="gp-btn ghost sm" onClick={() => setCoaches([...coaches, { team: "", coach: "" }])}>
          + Coach
        </button>
      </section>
    </>
  );
}
