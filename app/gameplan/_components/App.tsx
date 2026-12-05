"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { GPProvider, useGP } from "../_lib/store";
import { currentFriday, fmtGoal, fmtVal, hit, num, quarterOf, short } from "../_lib/util";
import { Headlines } from "./Headlines";
import { Issues, QuickIssue } from "./Issues";
import { Meeting, useLive } from "./Meeting";
import { RockStatus, Rocks } from "./Rocks";
import { Scorecard } from "./Scorecard";
import { TodoRow, todoStats, Todos } from "./Todos";
import { Avatar, Empty, Seg } from "./ui";
import { Chart, Vision } from "./Vision";

const TABS: [string, string][] = [
  ["home", "My 90"],
  ["meeting", "Meetings"],
  ["score", "Scorecard"],
  ["rocks", "Rocks"],
  ["todos", "To-dos"],
  ["issues", "Issues"],
  ["head", "Headlines"],
  ["vision", "Vision"],
  ["chart", "Seats"],
];

function lsGet(k: string) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function lsSet(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
  } catch {}
}

function Header() {
  const { docs, items, scores, me } = useGP();
  const v = docs.vto || {};
  const q = quarterOf();
  const sp = num(v.spring?.players) || 100;
  // "Spring 2027 players" scorecard number, latest week with a value.
  const springRow = Object.values(items).find((i) => i.kind === "measurable" && /spring 2027 players/i.test(i.data.name || ""));
  let now = num(v.spring?.now) || 0;
  if (springRow) {
    const vals = Object.values(scores)
      .filter((s) => s.measurable_id === springRow.id && num(s.value) != null)
      .sort((a, b) => b.week.localeCompare(a.week));
    if (vals.length) now = num(vals[0].value) || 0;
  }
  const pct = Math.min(100, Math.round((now / sp) * 100));
  return (
    <header className="gp-band">
      <div className="wrap">
        <div className="brand">
          <div className="crest" aria-hidden>
            PSS
          </div>
          <div>
            <div className="eyebrow">Peace Soccer School</div>
            <h1>Game Plan</h1>
            <p>
              {q.label} · {q.weeksLeft} weeks left
            </p>
          </div>
        </div>
        <div className="goals">
          <div className="goal">
            <div className="lab">Spring 2027 players</div>
            <div className="num">
              {now} <small>/ {sp}</small>
            </div>
            <div className="bar">
              <i style={{ width: pct + "%" }} />
            </div>
          </div>
          <div className="goal">
            <div className="lab">2027 revenue goal</div>
            <div className="num">{v.oneYear?.revenue || "$150,000"}</div>
          </div>
        </div>
      </div>
    </header>
  );
}

function Home({ go }: { go: (t: string) => void }) {
  const gp = useGP();
  const { items, scores, me } = gp;
  const { active } = useLive();
  const m = me?.name || "";
  const mine = (o: string | null) => o === m || o === "Both";
  const todos = Object.values(items)
    .filter((i) => i.kind === "todo" && !i.data.archived && !i.data.done && mine(i.owner) && (!i.data.personal || i.owner === m))
    .sort((a, b) => String(a.data.due || "9").localeCompare(String(b.data.due || "9")));
  const rocks = Object.values(items).filter((i) => i.kind === "rock" && !i.data.archived && mine(i.owner));
  const allRocks = Object.values(items).filter((i) => i.kind === "rock" && !i.data.archived);
  const issues = Object.values(items).filter((i) => i.kind === "issue" && i.data.status !== "solved");
  const top = issues.filter((i) => i.data.rank).sort((a, b) => a.data.rank - b.data.rank);
  const cur = currentFriday();
  const nums = Object.values(items)
    .filter((i) => i.kind === "measurable" && !i.data.archived && mine(i.owner))
    .sort((a, b) => a.sort - b.sort);
  const st = todoStats(items);
  const off = allRocks.filter((r) => r.data.status === "off").length;
  return (
    <>
      <section className="gp-hero">
        <div>
          <h2>Hi {m}.</h2>
          <p>
            {todos.length} to-dos for you · {issues.length} open issues · {off} rock{off === 1 ? "" : "s"} off track · team to-dos {st.pct}% done
          </p>
        </div>
        <button className="gp-btn primary big" onClick={() => go("meeting")}>
          {active ? "Join the meeting" : "Start Friday meeting"}
        </button>
      </section>
      <div className="gp-grid2">
        <section className="gp-panel">
          <div className="gp-ph">
            <h2>Your to-dos</h2>
            <span className="sub">{todos.length} open</span>
            <span className="sp" />
            <button className="gp-link" onClick={() => go("todos")}>
              All to-dos
            </button>
          </div>
          {todos.length ? todos.map((t) => <TodoRow key={t.id} it={t} compact />) : <Empty>Nothing on your list.</Empty>}
        </section>
        <section className="gp-panel">
          <div className="gp-ph">
            <h2>Issues</h2>
            <span className="sub">{issues.length} open</span>
            <span className="sp" />
            <button className="gp-link" onClick={() => go("issues")}>
              All issues
            </button>
          </div>
          <QuickIssue />
          <label className="gp-k" style={{ marginTop: 14 }}>
            Top 3
          </label>
          {top.length ? (
            top.map((i) => (
              <div key={i.id} className="gp-mini">
                <span className="rk on">{i.data.rank}</span>
                <span className="tx">{i.data.title}</span>
                <Avatar name={i.owner} />
              </div>
            ))
          ) : (
            <Empty>Rank issues 1, 2, 3 on the Issues tab.</Empty>
          )}
        </section>
      </div>
      <div className="gp-grid2">
        <section className="gp-panel">
          <div className="gp-ph">
            <h2>Your numbers</h2>
            <span className="sub">Week of {short(cur)}</span>
            <span className="sp" />
            <button className="gp-link" onClick={() => go("score")}>
              Scorecard
            </button>
          </div>
          {nums.length ? (
            nums.map((n) => {
              const v = scores[`${n.id}|${cur}`]?.value;
              const h = hit(n.data, v);
              return (
                <div key={n.id} className="gp-mini">
                  <span className="tx">
                    {n.data.name}
                    {n.data.auto && <span className="src"> ⚡</span>}
                  </span>
                  <span className="muted small">{fmtGoal(n.data)}</span>
                  <span className={"pill" + (h === true ? " good" : h === false ? " bad" : "")}>{fmtVal(n.data, v) || "—"}</span>
                </div>
              );
            })
          ) : (
            <Empty>No numbers assigned to you.</Empty>
          )}
        </section>
        <section className="gp-panel">
          <div className="gp-ph">
            <h2>Your rocks</h2>
            <span className="sub">
              {allRocks.filter((r) => r.data.status !== "off").length} of {allRocks.length} on track or done
            </span>
            <span className="sp" />
            <button className="gp-link" onClick={() => go("rocks")}>
              All rocks
            </button>
          </div>
          {rocks.length ? (
            rocks.map((r) => (
              <div key={r.id} className="gp-mini">
                <span className="tx">{r.data.title}</span>
                <RockStatus it={r} />
              </div>
            ))
          ) : (
            <Empty>No rocks for you this quarter.</Empty>
          )}
        </section>
      </div>
    </>
  );
}

function Toast() {
  const { toastState } = useGP();
  if (!toastState) return null;
  return (
    <div className="gp-toast" role="status">
      <span>{toastState.msg}</span>
      {toastState.undo && (
        <button
          onClick={() => {
            toastState.undo!();
          }}
        >
          Undo
        </button>
      )}
    </div>
  );
}

function Shell({ logout }: { logout: () => void }) {
  const gp = useGP();
  const { active } = useLive();
  const [tab, setTab] = useState("home");
  useEffect(() => {
    const t = lsGet("gp-tab");
    if (t && TABS.some((x) => x[0] === t)) setTab(t);
  }, []);
  const go = useCallback((t: string) => {
    setTab(t);
    lsSet("gp-tab", t);
    document.querySelector(".gp")?.scrollTo({ top: 0 });
  }, []);
  // When someone starts the meeting, the other screen gets pulled in.
  const [seen, setSeen] = useState<string | null>(null);
  const live = gp.docs.live || {};
  useEffect(() => {
    if (active && live.meeting_id && live.meeting_id !== seen) {
      setSeen(live.meeting_id);
      go("meeting");
    }
  }, [active, live.meeting_id, seen, go]);

  if (!gp.ready) return <div className="gp-loading">Loading the Game Plan…</div>;
  const others = gp.users.filter((u) => u.name !== gp.me?.name && u.last_seen_at);
  return (
    <>
      <Header />
      <nav className="gp-tabs" aria-label="Sections">
        <div className="wrap">
          <div className="tl" role="tablist">
            {TABS.map(([k, l]) => (
              <button key={k} role="tab" aria-selected={k === tab} onClick={() => go(k)}>
                {l}
                {k === "meeting" && active && <i className="livedot" aria-label="live" />}
              </button>
            ))}
          </div>
          <div className="who">
            <span className={"sync" + (gp.online ? "" : " off")} title={gp.online ? "Live: changes show on every screen" : "Reconnecting… your changes are kept"}>
              {gp.online ? "Live" : "Offline"}
            </span>
            <Avatar name={gp.me?.name} />
            <button className="gp-link" onClick={logout}>
              Log out
            </button>
          </div>
        </div>
      </nav>
      {active && tab !== "meeting" && (
        <div className="gp-livebar">
          <div className="wrap">
            <span>
              <i className="livedot" /> Meeting in progress
            </span>
            <button className="gp-btn primary sm" onClick={() => go("meeting")}>
              Go to meeting
            </button>
          </div>
        </div>
      )}
      <main>
        <div className="wrap">
          {tab === "home" && <Home go={go} />}
          {tab === "meeting" && <Meeting onDone={() => go("home")} />}
          {tab === "score" && <Scorecard />}
          {tab === "rocks" && <Rocks />}
          {tab === "todos" && <Todos />}
          {tab === "issues" && <Issues />}
          {tab === "head" && <Headlines />}
          {tab === "vision" && <Vision />}
          {tab === "chart" && <Chart />}
        </div>
      </main>
      <Toast />
    </>
  );
}

function Login({ names, onIn }: { names: string[]; onIn: () => void }) {
  const [name, setName] = useState(names[0] || "");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!name && names[0]) setName(names[0]);
  }, [names, name]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const r = await fetch("/api/gp/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "login", name, password: pw }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(j.error || "Couldn't log in.");
    onIn();
  };
  return (
    <div className="gp-login">
      <form onSubmit={submit} className="gp-panel">
        <div className="crest" aria-hidden>
          PSS
        </div>
        <h1>Game Plan</h1>
        <label>
          <span className="gp-k">Name</span>
          <select className="gp-sel" value={name} onChange={(e) => setName(e.target.value)} autoComplete="username">
            {names.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="gp-k">Password</span>
          <input className="gp-in" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" required />
        </label>
        {err && <p className="err">{err}</p>}
        <button className="gp-btn primary big" disabled={busy}>
          {busy ? "Logging in…" : "Log in"}
        </button>
        <p className="muted small">First time? Open your setup link to make your password.</p>
      </form>
    </div>
  );
}

export default function App() {
  const [state, setState] = useState<"loading" | "in" | "out">("loading");
  const [names, setNames] = useState<string[]>([]);
  const check = useCallback(async () => {
    const r = await fetch("/api/gp/auth", { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    setNames(j.names || []);
    setState(j.user ? "in" : "out");
  }, []);
  useEffect(() => {
    check();
  }, [check]);
  const out = useCallback(() => setState("out"), []);
  const logout = async () => {
    await fetch("/api/gp/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "logout" }) });
    setState("out");
  };
  if (state === "loading") return <div className="gp-loading">Loading…</div>;
  if (state === "out") return <Login names={names} onIn={() => setState("in")} />;
  return (
    <GPProvider onLoggedOut={out}>
      <Shell logout={logout} />
    </GPProvider>
  );
}
