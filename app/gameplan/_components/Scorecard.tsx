"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AUTO_SOURCES } from "@/lib/gameplan/sources";
import { Item, uid, useGP } from "../_lib/store";
import { currentFriday, fmtGoal, fmtVal, hit, lastWeeks, num, short } from "../_lib/util";
import { Avatar, DelBtn, Empty, IssueBtn, OwnerSel, Txt, useReorder } from "./ui";

function Cell({ m, week, cur }: { m: Item; week: string; cur: boolean }) {
  const { scores, setScore } = useGP();
  const sc = scores[`${m.id}|${week}`];
  const val = sc?.value ?? "";
  const [v, setV] = useState(val);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setV(val);
  }, [val]);
  const h = hit(m.data, v);
  const isAuto = !!sc?.auto && v === val;
  return (
    <td className={"gp-cell" + (h === true ? " good" : h === false ? " miss" : "") + (cur ? " cur" : "")}>
      <input
        value={focused.current ? v : fmtVal(m.data, v)}
        onFocus={() => {
          focused.current = true;
          setV(val);
        }}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => {
          focused.current = false;
          if (v !== val) setScore(m.id, week, v.trim() === "" ? null : v.trim());
        }}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        aria-label={`${m.data.name}, week of ${short(week)}`}
        title={isAuto ? `Automatic from ${AUTO_SOURCES[m.data.auto]?.from || "the system"}. Type to override, clear to go back to automatic.` : undefined}
      />
      {isAuto && <i className="bolt" aria-hidden>⚡</i>}
    </td>
  );
}

function Editor({ m, onClose }: { m: Item; onClose: () => void }) {
  const { patch, items } = useGP();
  return (
    <tr className="gp-sced">
      <td colSpan={99}>
        <div className="grid">
          <label>
            <span className="gp-k">Name</span>
            <Txt value={m.data.name} onSave={(v) => patch(m.id, { name: v })} />
          </label>
          <label>
            <span className="gp-k">Owner</span>
            <OwnerSel value={m.owner} onChange={(v) => patch(m.id, {}, { owner: v })} />
          </label>
          <label>
            <span className="gp-k">Goal</span>
            <span className="goalrow">
              <select className="gp-sel" value={m.data.cmp || ">="} onChange={(e) => patch(m.id, { cmp: e.target.value })} aria-label="Goal type">
                <option value=">=">at least ≥</option>
                <option value="<=">at most ≤</option>
                <option value="=">exactly =</option>
              </select>
              <Txt value={m.data.goal} onSave={(v) => patch(m.id, { goal: v })} placeholder="—" label="Goal" />
            </span>
          </label>
          <label>
            <span className="gp-k">Unit</span>
            <select className="gp-sel" value={m.data.unit || "#"} onChange={(e) => patch(m.id, { unit: e.target.value })}>
              <option value="#">Number</option>
              <option value="$">Dollars</option>
              <option value="%">Percent</option>
              <option value="yes">Yes / no</option>
            </select>
          </label>
          <label className="wide">
            <span className="gp-k">Filled in</span>
            <select className="gp-sel" value={m.data.auto || ""} onChange={(e) => patch(m.id, { auto: e.target.value || null })}>
              <option value="">By hand</option>
              {Object.entries(AUTO_SOURCES).map(([k, s]) => (
                <option key={k} value={k}>
                  Automatic: {s.label} ({s.from})
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="row-acts">
          <button className="gp-btn ghost sm" onClick={() => patch(m.id, { archived: !m.data.archived })}>
            {m.data.archived ? "Restore" : "Archive"}
          </button>
          <DelBtn item={m} label="Delete number" />
          <span className="sp" />
          <button className="gp-btn sm" onClick={onClose}>
            Done
          </button>
        </div>
      </td>
    </tr>
  );
}

export function Scorecard({ meeting = false }: { meeting?: boolean }) {
  const { items, scores, upsert, me, refreshNumbers } = useGP();
  const [edit, setEdit] = useState<string | null>(null);
  const [n, setN] = useState(13);
  const [busy, setBusy] = useState(false);
  const [showArch, setShowArch] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const f = () => setN(window.innerWidth < 700 ? 4 : window.innerWidth < 1100 ? 7 : 11);
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  // Start scrolled to the newest week so this week's numbers are always in view.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [n]);
  const weeks = lastWeeks(n);
  const cur = currentFriday();
  const ms = useMemo(() => Object.values(items).filter((i) => i.kind === "measurable" && (showArch ? true : !i.data.archived)).sort((a, b) => a.sort - b.sort), [items, showArch]);
  const { rowProps, handle } = useReorder(ms);
  const archN = Object.values(items).filter((i) => i.kind === "measurable" && i.data.archived).length;

  const avg = (m: Item) => {
    const vals = lastWeeks(13)
      .map((w) => num(scores[`${m.id}|${w}`]?.value))
      .filter((x): x is number => x != null);
    if (!vals.length) return "";
    const a = vals.reduce((s, x) => s + x, 0) / vals.length;
    return fmtVal(m.data, Math.round(a * 10) / 10);
  };
  const curMisses = ms.filter((m) => hit(m.data, scores[`${m.id}|${cur}`]?.value) === false).length;

  return (
    <section className="gp-panel">
      <div className="gp-ph">
        <h2>Scorecard</h2>
        <span className="sub">
          Week of {short(cur)} · {curMisses} off track · ⚡ = filled in automatically
        </span>
        <span className="sp" />
        <button
          className="gp-btn ghost sm"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await refreshNumbers().catch(() => {});
            setBusy(false);
          }}
        >
          {busy ? "Refreshing…" : "Refresh numbers"}
        </button>
        {!meeting && (
          <button
            className="gp-btn primary"
            onClick={() => {
              const id = uid();
              upsert({ id, kind: "measurable", owner: me?.name || null, sort: Date.now() / 1000 }, { name: "", goal: "", cmp: ">=", unit: "#" });
              setEdit(id);
            }}
          >
            + Number
          </button>
        )}
      </div>
      {meeting && <p className="gp-hint">Read each number: on or off. Red ones get dropped to Issues with the arrow. Don't discuss them here.</p>}
      {ms.length ? (
        <div className="gp-scroll" ref={scroller}>
          <table className="gp-sc">
            <thead>
              <tr>
                <th className="h" />
                <th className="name">Number</th>
                <th>Who</th>
                <th>Goal</th>
                {weeks.map((w) => (
                  <th key={w} className={"wk" + (w === cur ? " cur" : "")}>
                    {short(w)}
                  </th>
                ))}
                <th className="avg">Avg</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {ms.map((m) => (
                <React.Fragment key={m.id}>
                  <tr className={"gp-dragrow" + (m.data.archived ? " arch" : "")} {...rowProps(m)}>
                    <td className="h">{handle(m)}</td>
                    <td className="name">
                      <button className="gp-link" onClick={() => setEdit(edit === m.id ? null : m.id)} title="Edit">
                        {m.data.name || <em>Untitled</em>}
                      </button>
                      {m.data.auto && <span className="src">⚡ {AUTO_SOURCES[m.data.auto]?.from}</span>}
                    </td>
                    <td>
                      <Avatar name={m.owner} />
                    </td>
                    <td className="goal">{fmtGoal(m.data)}</td>
                    {weeks.map((w) => (
                      <Cell key={w} m={m} week={w} cur={w === cur} />
                    ))}
                    <td className="avg">{avg(m)}</td>
                    <td>
                      <IssueBtn title={`${m.data.name}: ${fmtVal(m.data, scores[`${m.id}|${cur}`]?.value) || "no number"} (goal ${fmtGoal(m.data)})`} from={{ kind: "scorecard", id: m.id }} owner={m.owner} />
                    </td>
                  </tr>
                  {edit === m.id && <Editor m={m} onClose={() => setEdit(null)} />}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No numbers yet. Add the 5 to 15 numbers that tell you how PSS is doing each week.</Empty>
      )}
      {archN > 0 && !meeting && (
        <p style={{ marginTop: 10 }}>
          <button className="gp-btn ghost sm" onClick={() => setShowArch(!showArch)}>
            {showArch ? "Hide" : "Show"} {archN} archived
          </button>
        </p>
      )}
    </section>
  );
}
