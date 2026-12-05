import { NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { COOKIE, checkPassword, currentUser, hashPassword, json, makeSession } from "@/lib/gameplan/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function withCookie(body: unknown, value: string, maxAge: number) {
  const r = json(body);
  r.headers.append(
    "Set-Cookie",
    `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`
  );
  return r;
}

export async function GET(req: NextRequest) {
  const u = await currentUser(req);
  const url = new URL(req.url);
  const t = url.searchParams.get("setup");
  if (t) {
    const { data } = await getSupabaseAdmin()
      .from("gp_users")
      .select("name,email,setup_expires")
      .eq("setup_token", t)
      .maybeSingle();
    if (!data || (data.setup_expires && new Date(data.setup_expires) < new Date()))
      return json({ setup: null });
    return json({ setup: { name: data.name, email: data.email } });
  }
  const { data: users } = await getSupabaseAdmin().from("gp_users").select("name").eq("active", true).order("name");
  return json({ user: u, names: (users || []).map((x) => x.name) });
}

export async function POST(req: NextRequest) {
  const db = getSupabaseAdmin();
  const b = await req.json().catch(() => ({}));
  const action = b.action as string;

  if (action === "logout") return withCookie({ ok: true }, "", 0);

  if (action === "login") {
    const name = String(b.name || "").trim();
    const pw = String(b.password || "");
    const { data } = await db.from("gp_users").select("id,pass_hash,active").ilike("name", name).maybeSingle();
    if (!data || !data.active || !checkPassword(pw, data.pass_hash)) {
      await new Promise((r) => setTimeout(r, 600));
      return json({ error: "That name and password don't match." }, 401);
    }
    await db.from("gp_users").update({ last_seen_at: new Date().toISOString() }).eq("id", data.id);
    const s = makeSession(data.id);
    return withCookie({ ok: true }, s.value, s.maxAge);
  }

  if (action === "setup") {
    const t = String(b.token || "");
    const pw = String(b.password || "");
    const email = String(b.email || "").trim().toLowerCase();
    if (pw.length < 8) return json({ error: "Use at least 8 characters." }, 400);
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "That email doesn't look right." }, 400);
    const { data } = await db.from("gp_users").select("id,setup_expires").eq("setup_token", t).maybeSingle();
    if (!t || !data || (data.setup_expires && new Date(data.setup_expires) < new Date()))
      return json({ error: "This link has expired. Ask for a new one." }, 400);
    await db
      .from("gp_users")
      .update({ pass_hash: hashPassword(pw), setup_token: null, setup_expires: null, ...(email ? { email } : {}), last_seen_at: new Date().toISOString() })
      .eq("id", data.id);
    const s = makeSession(data.id);
    return withCookie({ ok: true }, s.value, s.maxAge);
  }

  return json({ error: "bad request" }, 400);
}
