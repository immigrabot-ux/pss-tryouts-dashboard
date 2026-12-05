import { getSupabaseAdmin } from "@/lib/supabase";
import { getTransport, escapeHTML } from "@/lib/email";

import { APP_URL } from "@/lib/reports";
const APP = `${APP_URL}/gameplan`;

/** Meeting recap: new to-dos, solved issues, messages to pass on, rating. Sent to everyone who attended. */
export async function sendRecap(meetingId: string): Promise<{ ok: boolean; sent?: number; error?: string }> {
  const db = getSupabaseAdmin();
  const { data: m } = await db.from("gp_meetings").select("*").eq("id", meetingId).maybeSingle();
  if (!m) return { ok: false, error: "no meeting" };
  if (m.data?.recap_sent_at) return { ok: true, sent: 0 };
  const start = m.started_at || m.date;
  const end = m.ended_at || new Date().toISOString();

  const { data: items } = await db.from("gp_items").select("id,kind,owner,data,created_at").eq("deleted", false).in("kind", ["todo", "issue"]);
  const all = items || [];
  const newTodos = all.filter((i: any) => i.kind === "todo" && i.created_at >= start && i.created_at <= end && !i.data?.private);
  const solved = all.filter((i: any) => i.kind === "issue" && i.data?.solved_at && i.data.solved_at >= start && i.data.solved_at <= end);
  const openTodos = all.filter((i: any) => i.kind === "todo" && !i.data?.done && !i.data?.private);

  const attendees: string[] = m.data?.attendees || [];
  const { data: users } = await db.from("gp_users").select("name,email").eq("active", true);
  const to = (users || []).filter((u) => u.email && (attendees.length ? attendees.includes(u.name) : true)).map((u) => u.email as string);
  if (!to.length) return { ok: false, error: "No email on file. Add yours on the Game Plan login setup." };

  const ratings: Record<string, string> = m.data?.ratings || {};
  const nums = Object.values(ratings).map(Number).filter((n) => n > 0);
  const avg = nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1) : "—";
  const dateStr = new Date(m.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const li = (arr: any[], f: (x: any) => string) =>
    arr.length ? `<ul style="margin:6px 0 14px;padding-left:18px">${arr.map((x) => `<li style="margin:3px 0">${f(x)}</li>`).join("")}</ul>` : `<p style="color:#667;margin:6px 0 14px">None</p>`;
  const due = (d?: string) => (d ? ` · due ${new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : "");

  const html = `<div style="font-family:system-ui,Segoe UI,sans-serif;max-width:600px;color:#0f1c28">
  <h2 style="margin:0 0 4px">L10 recap · ${escapeHTML(dateStr)}</h2>
  <p style="margin:0 0 18px;color:#566676">Meeting rating ${avg} ${Object.entries(ratings).map(([k, v]) => `· ${escapeHTML(k)} ${escapeHTML(String(v))}`).join(" ")}</p>
  <h3 style="margin:0">New to-dos (${newTodos.length})</h3>
  ${li(newTodos, (t) => `${escapeHTML(t.data?.title || "")} <span style="color:#667">· ${escapeHTML(t.owner || "")}${due(t.data?.due)}</span>`)}
  <h3 style="margin:0">Issues solved (${solved.length})</h3>
  ${li(solved, (t) => escapeHTML(t.data?.title || ""))}
  <h3 style="margin:0">Messages to pass on</h3>
  <p style="white-space:pre-wrap;margin:6px 0 14px">${escapeHTML(m.data?.cascade || "None")}</p>
  <h3 style="margin:0">All open to-dos (${openTodos.length})</h3>
  ${li(openTodos, (t) => `${escapeHTML(t.data?.title || "")} <span style="color:#667">· ${escapeHTML(t.owner || "")}${due(t.data?.due)}</span>`)}
  <p><a href="${APP}" style="color:#05497b">Open the Game Plan</a></p></div>`;

  const from = process.env.SMTP_FROM || process.env.SMTP_USER || "info@peacesoccerschool.com";
  await getTransport().sendMail({ from: `PSS Game Plan <${from}>`, to: to.join(", "), subject: `L10 recap · ${dateStr}`, html });
  await db.rpc("gp_patch_meeting", { p_id: meetingId, p_date: null, p_patch: { recap_sent_at: new Date().toISOString(), recap_to: to }, p_started: null, p_ended: null });
  return { ok: true, sent: to.length };
}
