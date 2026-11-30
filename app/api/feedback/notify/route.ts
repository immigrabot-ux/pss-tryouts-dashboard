import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";
import { getTransport, escapeHTML } from "@/lib/email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const maxDuration = 60;

/**
 * Every 10 minutes (vercel.json): new answers to the /feedback survey are emailed to info@
 * in one email (stars, comment, name, phone). Each answer is emailed once.
 */
export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization") || "";
  const cronSecret = process.env.CRON_SECRET;
  const isCron = !!cronSecret && auth === `Bearer ${cronSecret}`;
  const isVercelCron = req.headers.get("x-vercel-cron") === "1" || (req.headers.get("user-agent") || "").startsWith("vercel-cron");
  if (!isCron && !isVercelCron) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from("family_feedback")
    .select("id, created_at, rating, comment, name, phone, wants_call, program, source")
    .is("notified_at", null)
    .order("created_at", { ascending: true })
    .limit(50);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const rows = data ?? [];
  if (!rows.length) return NextResponse.json({ sent: 0 });

  const to = process.env.FEEDBACK_ALERT_EMAIL || "info@peacesoccerschool.com";
  const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);
  const when = (iso: string) =>
    new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" });
  const via = (s: string | null) => ({ sms: "text", email: "email" } as Record<string, string>)[s || ""] || s || "link";

  const items = rows
    .map((r: any) => {
      const low = r.rating <= 3;
      return `<tr><td style="padding:14px 0;border-bottom:1px solid #e5e5e5;">
        <div style="font-size:18px;color:${low ? "#DC2626" : "#16a34a"};letter-spacing:2px;">${stars(r.rating)} <span style="font-size:14px;color:#111;letter-spacing:0;font-weight:700;">${r.rating}/5</span></div>
        <div style="font-size:15px;color:#111;margin-top:4px;font-weight:600;">${escapeHTML(r.name || "No name given")}</div>
        ${r.comment ? `<div style="font-size:15px;color:#333;margin-top:6px;line-height:1.45;">“${escapeHTML(r.comment)}”</div>` : `<div style="font-size:13px;color:#888;margin-top:6px;">No comment</div>`}
        <div style="font-size:12px;color:#888;margin-top:6px;">${escapeHTML(when(r.created_at))} · came by ${escapeHTML(via(r.source))}${r.program ? ` · ${escapeHTML(r.program)}` : ""}</div>
        ${r.phone ? `<div style="font-size:14px;margin-top:6px;color:#DC2626;font-weight:700;">Wants a call: <a href="tel:${escapeHTML(r.phone.replace(/[^\d+]/g, ""))}" style="color:#DC2626;">${escapeHTML(r.phone)}</a></div>` : ""}
      </td></tr>`;
    })
    .join("");

  const avg = (rows.reduce((a: number, r: any) => a + r.rating, 0) / rows.length).toFixed(1);
  const lows = rows.filter((r: any) => r.rating <= 3).length;
  const html = `<!doctype html><html><body style="margin:0;background:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 16px;"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:12px;overflow:hidden;">
<tr><td style="background:#111;padding:18px 24px;color:#fff;">
  <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#aaa;">PSS · Family feedback</div>
  <div style="font-size:20px;font-weight:700;margin-top:4px;">${rows.length} new answer${rows.length > 1 ? "s" : ""} · avg ${avg}/5${lows ? ` · ${lows} need${lows > 1 ? "" : "s"} attention` : ""}</div>
</td></tr>
<tr><td style="padding:4px 24px 16px;"><table width="100%" cellpadding="0" cellspacing="0">${items}</table></td></tr>
</table></td></tr></table></body></html>`;

  const subjectTop = rows.length === 1
    ? `${rows[0].rating}/5 from ${rows[0].name || "a family"}`
    : `${rows.length} new answers (avg ${avg}/5)`;
  try {
    await getTransport().sendMail({
      from: `"PSS Feedback" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`,
      to,
      subject: `${lows ? "⚠️ " : ""}Family feedback: ${subjectTop}`,
      html,
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
  await db.from("family_feedback").update({ notified_at: new Date().toISOString() }).in("id", rows.map((r: any) => r.id));
  return NextResponse.json({ sent: rows.length });
}
