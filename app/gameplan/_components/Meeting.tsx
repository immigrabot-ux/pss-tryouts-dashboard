"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useGP } from "../_lib/store";
import { clock, hit, short, STEPS, todayIso, currentFriday } from "../_lib/util";
import { Headlines } from "./Headlines";
import { Issues } from "./Issues";
import { Rocks } from "./Rocks";
import { Scorecard } from "./Scorecard";
import { todoStats, Todos } from "./Todos";
import { Txt } from "./ui";

function useTick(ms = 1000) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((x) => x + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}

export function useLive() {
  const { docs, meetings } = useGP();
  const live = docs.live || {};
  const m = live.meeting_id ? meetings[live.meeting_id] : null;
  const active = !!(live.meeting_id && (!m || !m.ended_at));
  return { live, meeting: m, active };
}

export function startMeeting(gp: ReturnType<typeof useGP>) {
  const id = "m" + Date.now().toString(36);
  const now = new Date(gp.serverNow()).toISOString();
  const attendees = gp.users.filter((u) => u.role === "leader").map((u) => u.name);
  gp.patchMeeting(id, todayIso(), { attendees, ratings: {}, segue: {}, cascade: "" }, now, null);
  gp.patchDoc("live", { meeting_id: id, step: 0, step_at: gp.serverNow(), step_elapsed: 0, paused: false, started_at: gp.serverNow() });
}

export function Meeting({ onDone }: { onDone: () => void }) {
  const gp = useGP();
  const { items, scores, users, patchDoc, patchMeeting, patch, send, serverNow, me } = gp;
  const { live, meeting, active } = useLive();
  const [finishing, setFinishing] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  useTick(1000);

  const past = useMemo(
    () =>
      Object.values(gp.meetings)
        .filter((m) => m.ended_at)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [gp.meetings]
  );

  if (!active || !meeting) {
    const avg = (m: any) => {
      const n = Object.values(m.data?.ratings || {}).map(Number).filter((x) => x > 0);
      return n.length ? (n.reduce((a, b) => a + b, 0) / n.length).toFixed(1) : "—";
    };
    return (
      <>
        <section className="gp-hero">
          <div>
            <h2>Friday L10</h2>
            <p>90 minutes. Same day, same time, same agenda. Both screens move together once you start.</p>
          </div>
          <button className="gp-btn primary big" onClick={() => startMeeting(gp)}>
            Start meeting
          </button>
        </section>
        {result && <div className="gp-notice">{result}</div>}
        <section className="gp-panel">
          <div className="gp-ph">
            <h2>Past meetings</h2>
            <span className="sub">{past.length} held</span>
          </div>
          {past.length ? (
            <div className="gp-log">
              {past.map((m) => (
                <details key={m.id} className="e">
                  <summary>
                    <b>{short(m.date)}</b>
                    <span>Rating {avg(m)}</span>
                    <span className="muted">
                      {Object.entries(m.data?.ratings || {})
                        .map(([k, v]) => `${k} ${v}`)
                        .join(" · ")}
                    </span>
                  </summary>
                  {m.data?.segue && Object.values(m.data.segue).some(Boolean) && (
                    <p>
                      <b>Segue:</b>{" "}
                      {Object.entries(m.data.segue)
                        .filter(([, v]) => v)
                        .map(([k, v]) => `${k}: ${v}`)
                        .join(" / ")}
                    </p>
                  )}
                  {m.data?.headlines && <p style={{ whiteSpace: "pre-wrap" }}><b>Headlines:</b> {m.data.headlines}</p>}
                  {m.data?.cascade && <p style={{ whiteSpace: "pre-wrap" }}><b>Messages to pass on:</b> {m.data.cascade}</p>}
                  {m.data?.recap_sent_at && <p className="muted small">Recap emailed to {(m.data.recap_to || []).join(", ")}</p>}
                </details>
              ))}
            </div>
          ) : (
            <p className="gp-empty">Your first meeting will show up here.</p>
          )}
        </section>
      </>
    );
  }

  const step = Math.min(STEPS.length - 1, Math.max(0, live.step || 0));
  const st = STEPS[step];
  const now = serverNow();
  const elapsed = (live.step_elapsed || 0) + (live.paused ? 0 : now - (live.step_at || now));
  const left = st.m * 60000 - elapsed;
  const total = now - (live.started_at || now);
  const go = (i: number) => patchDoc("live", { step: i, step_at: serverNow(), step_elapsed: 0, paused: false });
  const togglePause = () =>
    live.paused ? patchDoc("live", { paused: false, step_at: serverNow() }) : patchDoc("live", { paused: true, step_elapsed: elapsed });
  const leaders = users.filter((u) => u.role === "leader").map((u) => u.name);
  const md = meeting.data || {};

  const finish = async () => {
    setFinishing(true);
    const endIso = new Date(serverNow()).toISOString();
    const heads = Object.values(items).filter((i) => i.kind === "headline" && !i.data.archived);
    patchMeeting(meeting.id, null, { headlines: heads.map((h) => h.data.title).join("\n"), todo_pct: todoStats(items).pct }, null, endIso);
    Object.values(items)
      .filter((i) => i.kind === "todo" && i.data.done && !i.data.archived)
      .forEach((t) => patch(t.id, { archived: true }));
    heads.forEach((h) => patch(h.id, { archived: true }));
    patchDoc("live", { meeting_id: null, step: 0 });
    await new Promise((r) => setTimeout(r, 1800));
    try {
      const j = await send([{ t: "recap", id: meeting.id }]);
      const r = j?.results?.[0];
      setResult(r?.ok ? (r.sent ? `Meeting saved. Recap emailed to ${r.sent} ${r.sent === 1 ? "person" : "people"}.` : "Meeting saved.") : `Meeting saved. Recap email not sent: ${r?.error || "unknown error"}`);
    } catch {
      setResult("Meeting saved. The recap email didn't go out.");
    }
    setFinishing(false);
  };

  const newTodos = Object.values(items).filter((i) => i.kind === "todo" && !i.data.personal && meeting.started_at && i.created_at >= meeting.started_at);
  const solved = Object.values(items).filter((i) => i.kind === "issue" && i.data.solved_at && meeting.started_at && i.data.solved_at >= meeting.started_at);
  const cur = currentFriday();
  const offNums = Object.values(items).filter((i) => i.kind === "measurable" && !i.data.archived && hit(i.data, scores[`${i.id}|${cur}`]?.value) === false).length;

  let body: React.ReactNode = null;
  if (st.k === "segue")
    body = (
      <section className="gp-panel">
        <div className="gp-ph">
          <h2>Good news</h2>
          <span className="sub">One personal, one PSS</span>
        </div>
        {leaders.map((n) => (
          <label key={n} className="gp-field">
            <span className="gp-k">{n}</span>
            <Txt multiline value={md.segue?.[n]} onSave={(v) => patchMeeting(meeting.id, null, { segue: { ...(meeting.data?.segue || {}), [n]: v } })} placeholder={`${n}'s personal and PSS best`} />
          </label>
        ))}
      </section>
    );
  else if (st.k === "score") body = <Scorecard meeting />;
  else if (st.k === "rocks") body = <Rocks meeting />;
  else if (st.k === "head") body = <Headlines meeting />;
  else if (st.k === "todos") body = <Todos meeting />;
  else if (st.k === "ids") body = <Issues meeting meetingId={meeting.id} />;
  else
    body = (
      <section className="gp-panel">
        <div className="gp-ph">
          <h2>Conclude</h2>
        </div>
        <div className="gp-big">
          <div>
            <span className="gp-k">New to-dos</span>
            <b className="bignum">{newTodos.length}</b>
          </div>
          <div>
            <span className="gp-k">Issues solved</span>
            <b className="bignum">{solved.length}</b>
          </div>
          <div>
            <span className="gp-k">To-dos done</span>
            <b className="bignum">{todoStats(items).pct}%</b>
          </div>
        </div>
        {newTodos.length > 0 && (
          <ul className="gp-linked">
            {newTodos.map((t) => (
              <li key={t.id}>
                {t.data.title} · {t.owner} {t.data.due ? "· " + short(t.data.due) : ""}
              </li>
            ))}
          </ul>
        )}
        <label className="gp-field">
          <span className="gp-k">Messages to pass on (to coaches, parents)</span>
          <Txt multiline value={md.cascade} onSave={(v) => patchMeeting(meeting.id, null, { cascade: v })} placeholder="Who needs to hear what from this meeting?" />
        </label>
        <div className="gp-big">
          {leaders.map((n) => (
            <div key={n}>
              <span className="gp-k">{n} rates the meeting</span>
              <div className="gp-rate" role="group" aria-label={`${n}'s rating`}>
                {[5, 6, 7, 8, 9, 10].map((r) => (
                  <button
                    key={r}
                    aria-pressed={String(md.ratings?.[n]) === String(r)}
                    onClick={() => patchMeeting(meeting.id, null, { ratings: { ...(meeting.data?.ratings || {}), [n]: r } })}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className="gp-hint">Anything under 8? Say why, and fix it next week.</p>
        <button className="gp-btn primary big" disabled={finishing} onClick={finish}>
          {finishing ? "Saving…" : "Finish meeting and email recap"}
        </button>
      </section>
    );

  return (
    <div className="gp-meet">
      <aside className="gp-steps">
        <div className="gp-total">
          <span className="gp-k">Meeting time</span>
          <b>{clock(total)}</b>
        </div>
        {STEPS.map((s, i) => (
          <button key={s.k} className="step" aria-current={i === step} onClick={() => go(i)}>
            {s.l}
            <span>
              {s.k === "score" && offNums ? `${offNums} off · ` : ""}
              {s.m} min
            </span>
          </button>
        ))}
        <button className="gp-btn ghost sm" style={{ marginTop: 8 }} onClick={() => patchDoc("live", { meeting_id: null })}>
          Cancel meeting
        </button>
      </aside>
      <div className="gp-col">
        <section className="gp-panel gp-clockbar">
          <div className="t">
            <h2>{st.l}</h2>
            <div className={"clk" + (left < 0 ? " over" : "")} aria-live="off">
              {clock(left)}
            </div>
          </div>
          <div className="acts">
            <button className="gp-btn" onClick={togglePause}>
              {live.paused ? "Resume" : "Pause"}
            </button>
            {step > 0 && (
              <button className="gp-btn" onClick={() => go(step - 1)}>
                ← Back
              </button>
            )}
            {step < STEPS.length - 1 && (
              <button className="gp-btn primary" onClick={() => go(step + 1)}>
                Next: {STEPS[step + 1].l} →
              </button>
            )}
          </div>
          <p className="gp-hint">{st.hint}</p>
        </section>
        {body}
      </div>
    </div>
  );
}
