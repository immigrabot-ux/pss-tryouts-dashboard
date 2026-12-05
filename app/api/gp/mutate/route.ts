import { NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { currentUser, json } from "@/lib/gameplan/auth";
import { sendRecap } from "@/lib/gameplan/recap";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const KINDS = new Set(["issue", "todo", "rock", "milestone", "headline", "measurable"]);
const DOCS = new Set(["vto", "chart", "live", "settings"]);

/**
 * A batch of small changes from one screen. Each change touches one row, and item fields are
 * merged (not replaced), so Mina and Michael editing different things never overwrite each other.
 */
export async function POST(req: NextRequest) {
  const u = await currentUser(req);
  if (!u) return json({ error: "login" }, 401);
  const db = getSupabaseAdmin();
  const body = await req.json().catch(() => null);
  const ops: any[] = Array.isArray(body?.ops) ? body.ops.slice(0, 200) : [];
  const leader = u.role === "leader";
  const results: any[] = [];

  for (const op of ops) {
    try {
      if (op.t === "item") {
        if (!KINDS.has(op.kind) || typeof op.id !== "string" || op.id.length > 64) throw new Error("bad item");
        if (!leader) {
          // Coaches: only their own to-dos/issues/headlines, never private, never the plan.
          const { data: cur } = await db.from("gp_items").select("owner,private,created_by").eq("id", op.id).maybeSingle();
          const ownerOk = (cur ? cur.owner : op.owner) === u.name;
          if (!["todo", "issue", "headline"].includes(op.kind) || !ownerOk || cur?.private || op.private) throw new Error("not allowed");
        }
        const { error } = await db.rpc("gp_upsert_item", {
          p_id: op.id,
          p_kind: op.kind,
          p_owner: op.owner ?? null,
          p_patch: op.data ?? {},
          p_sort: typeof op.sort === "number" ? op.sort : null,
          p_private: typeof op.private === "boolean" ? op.private : null,
          p_by: u.name,
          p_set_owner: "owner" in op,
        });
        if (error) throw error;
      } else if (op.t === "del") {
        if (!leader) {
          const { data: cur } = await db.from("gp_items").select("owner,private").eq("id", op.id).maybeSingle();
          if (!cur || cur.owner !== u.name || cur.private) throw new Error("not allowed");
        }
        const { error } = await db.from("gp_items").update({ deleted: true }).eq("id", op.id);
        if (error) throw error;
      } else if (op.t === "score") {
        if (!leader) throw new Error("not allowed");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(op.week)) throw new Error("bad week");
        const v = op.value == null ? null : String(op.value).slice(0, 40);
        const row: any = { measurable_id: op.mid, week: op.week, value: v, auto: false };
        if ("note" in op) row.note = op.note ? String(op.note).slice(0, 2000) : null;
        const { error } = await db.from("gp_scores").upsert(row, { onConflict: "measurable_id,week" });
        if (error) throw error;
      } else if (op.t === "doc") {
        if (!DOCS.has(op.key) || (!leader && op.key !== "live")) throw new Error("not allowed");
        const { error } = await db.rpc("gp_patch_doc", { p_key: op.key, p_patch: op.patch ?? {} });
        if (error) throw error;
      } else if (op.t === "meeting") {
        if (!leader) throw new Error("not allowed");
        const { error } = await db.rpc("gp_patch_meeting", {
          p_id: op.id,
          p_date: op.date ?? null,
          p_patch: op.patch ?? {},
          p_started: op.started_at ?? null,
          p_ended: op.ended_at ?? null,
        });
        if (error) throw error;
      } else if (op.t === "recap") {
        if (!leader) throw new Error("not allowed");
        results.push(await sendRecap(op.id));
        continue;
      } else throw new Error("unknown op");
      results.push({ ok: true });
    } catch (e: any) {
      console.error("[gp-mutate]", op?.t, e?.message || e);
      results.push({ ok: false, error: e?.message || "failed" });
    }
  }
  return json({ results, now: new Date().toISOString() });
}
