import { NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { currentUser, json } from "@/lib/gameplan/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

/**
 * Everything that changed since `since` (ISO). With no `since`, the full board.
 * Clients poll this every ~2s, so both screens stay in step without reloading.
 * A small overlap window keeps a row from slipping between two polls.
 */
export async function GET(req: NextRequest) {
  const u = await currentUser(req);
  if (!u) return json({ error: "login" }, 401);
  const db = getSupabaseAdmin();
  const sinceRaw = new URL(req.url).searchParams.get("since");
  const full = !sinceRaw;
  const since = full ? null : new Date(new Date(sinceRaw!).getTime() - 4000).toISOString();
  const now = new Date().toISOString();

  let items = db.from("gp_items").select("id,kind,owner,data,sort,private,created_by,created_at,updated_at,deleted");
  let scores = db.from("gp_scores").select("measurable_id,week,value,auto,note,updated_at");
  let docs = db.from("gp_doc").select("key,data,updated_at");
  let meetings = db.from("gp_meetings").select("id,date,started_at,ended_at,data,updated_at");
  if (full) {
    items = items.eq("deleted", false);
    meetings = meetings.order("date", { ascending: false }).limit(60);
  } else {
    items = items.gt("updated_at", since!);
    scores = scores.gt("updated_at", since!);
    docs = docs.gt("updated_at", since!);
    meetings = meetings.gt("updated_at", since!);
  }
  // Private items (leadership-only) are hidden from anyone who isn't a leader.
  if (u.role !== "leader") items = items.eq("private", false);

  const [a, b, c, d, e] = await Promise.all([
    items.limit(5000),
    scores.limit(10000),
    docs,
    meetings,
    full ? db.from("gp_users").select("name,role,email,last_seen_at").eq("active", true).order("name") : Promise.resolve({ data: null }),
  ]);
  const err = a.error || b.error || c.error || d.error;
  if (err) return json({ error: err.message }, 500);
  return json({
    now,
    me: u,
    items: a.data,
    scores: b.data,
    docs: c.data,
    meetings: d.data,
    users: (e as any).data,
  });
}
