"use client";

import { useEffect, useState } from "react";

export default function Setup() {
  const [token, setToken] = useState("");
  const [info, setInfo] = useState<{ name: string; email: string | null } | null | undefined>(undefined);
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("t") || "";
    setToken(t);
    fetch("/api/gp/auth?setup=" + encodeURIComponent(t), { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        setInfo(j.setup);
        if (j.setup?.email) setEmail(j.setup.email);
      })
      .catch(() => setInfo(null));
  }, []);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw !== pw2) return setErr("The two passwords don't match.");
    setBusy(true);
    setErr("");
    const r = await fetch("/api/gp/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "setup", token, email, password: pw }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(j.error || "Something went wrong.");
    window.location.href = "/gameplan";
  };
  return (
    <div className="gp-login">
      <form onSubmit={submit} className="gp-panel">
        <div className="crest" aria-hidden>PSS</div>
        <h1>Game Plan</h1>
        {info === undefined && <p>Checking your link…</p>}
        {info === null && <p className="err">This setup link has expired or was already used. Ask Mina for a new one.</p>}
        {info && (
          <>
            <p>Hi {info.name}. Make your password. Only you will know it.</p>
            <label>
              <span className="gp-k">Your email (for meeting recaps)</span>
              <input className="gp-in" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </label>
            <label>
              <span className="gp-k">New password (8+ characters)</span>
              <input className="gp-in" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" minLength={8} required />
            </label>
            <label>
              <span className="gp-k">Type it again</span>
              <input className="gp-in" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" minLength={8} required />
            </label>
            {err && <p className="err">{err}</p>}
            <button className="gp-btn primary big" disabled={busy}>{busy ? "Saving…" : "Save and open the Game Plan"}</button>
          </>
        )}
      </form>
    </div>
  );
}
