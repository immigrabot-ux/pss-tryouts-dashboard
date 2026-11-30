import { NextRequest, NextResponse } from "next/server";
import { TRYOUT_LOCATION, TRYOUT_TIME_LABEL, slotByKey, slotForAge } from "@/lib/tryout-config";
import { getSupabaseAdmin } from "@/lib/supabase";
import { sendWhatsAppTemplate } from "@/lib/whatsapp";
import { sendTryoutReminderEmail, type TryoutReminderKind } from "@/lib/email";
import { logActivity } from "@/lib/activity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/whatsapp/send-reminders
 * Triggered daily by Vercel cron at 14:00 UTC.
 *
 * Buckets leads into T-3, T-1, and same-day, then sends the matching template
 * to any lead with whatsapp_confirmed = true.
 *
 * Templates expected in Meta Business Manager:
 *   - pss_reminder_3day   ({{1}}=parent, {{2}}=player, {{3}}=location)
 *   - pss_reminder_1day   ({{1}}=parent, {{2}}=player, {{3}}=time, {{4}}=location)
 *   - pss_reminder_today  ({{1}}=parent, {{2}}=player, {{3}}=time, {{4}}=location)
 */
export async function GET(req: NextRequest) {
  // Vercel cron sends an Authorization: Bearer <CRON_SECRET> header if configured.
  // We also accept a manual run for debugging via ?password=ADMIN_PASSWORD.
  const auth = req.headers.get("authorization") || "";
  const cronSecret = process.env.CRON_SECRET;
  const manual = req.nextUrl.searchParams.get("password");

  const isCron =
    cronSecret && auth === `Bearer ${cronSecret}`;
  const isAdmin =
    !!process.env.ADMIN_PASSWORD && manual === process.env.ADMIN_PASSWORD;

  // If no CRON_SECRET is set, allow Vercel's default cron header (best-effort).
  // In production you should configure CRON_SECRET.
  const isVercelCron = req.headers.get("x-vercel-cron") === "1";

  if (!isCron && !isAdmin && !isVercelCron) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const supabase = getSupabaseAdmin();
  const location = TRYOUT_LOCATION;
  // Each child's check-in time by age group (falls back to 7:00 PM when the age is unknown).
  const time = (l: any) => (slotByKey(l.tryout_slot) ?? slotForAge(l.player_age))?.short ?? TRYOUT_TIME_LABEL;

  const today = todayISO();
  const t1 = addDays(today, 1);
  const t3 = addDays(today, 3);

  const buckets: { date: string; template: string; params: (l: any) => string[] }[] = [
    {
      date: t3,
      template: "pss_reminder_3day",
      params: (l) => [l.parent_name, l.player_name, location],
    },
    {
      date: t1,
      template: "pss_reminder_1day",
      params: (l) => [l.parent_name, l.player_name, time(l), location],
    },
    {
      date: today,
      template: "pss_reminder_today",
      // Template text: "Bring {{2}} to {{3}} at {{4}}" → place first, then time.
      params: (l) => [l.parent_name, l.player_name, location, time(l)],
    },
  ];

  const results: Array<{
    bucket: string;
    template: string;
    leadId: string;
    ok: boolean;
    error?: string;
  }> = [];

  for (const bucket of buckets) {
    const { data: leads, error } = await supabase
      .from("leads")
      .select("*")
      .eq("tryout_date", bucket.date)
      // Everyone who opted in to WhatsApp on the form (they don't have to reply to the welcome first).
      .eq("whatsapp_opt_in", true)
      .or("hidden.is.null,hidden.eq.false");

    if (error) {
      console.error(
        `[reminders] query failed for ${bucket.date}:`,
        error.message
      );
      continue;
    }

    for (const lead of leads || []) {
      const r = await sendWhatsAppTemplate(
        lead.parent_phone,
        bucket.template,
        bucket.params(lead)
      );
      await logActivity(
        lead.id,
        "whatsapp",
        bucket.template,
        r.error || null,
        r.ok
      );
      results.push({
        bucket: bucket.date,
        template: bucket.template,
        leadId: lead.id,
        ok: r.ok,
        error: r.error,
      });
    }
  }

  // Email reminders to every tryout sign-up: 1 week before and the day before.
  const emailBuckets: { date: string; kind: TryoutReminderKind }[] = [
    { date: addDays(today, 7), kind: "week" },
    { date: t1, kind: "tomorrow" },
  ];
  const emailResults: { leadId: string; kind: string; ok: boolean; error?: string }[] = [];
  for (const b of emailBuckets) {
    const { data: leads } = await supabase
      .from("leads")
      .select("*")
      .eq("tryout_date", b.date)
      .not("parent_email", "is", null)
      .or("hidden.is.null,hidden.eq.false");
    for (const lead of leads || []) {
      const kind = `tryout_reminder_email_${b.kind}`;
      const { data: already } = await supabase.from("lead_activities").select("id").eq("lead_id", lead.id).eq("kind", kind).eq("success", true).limit(1);
      if (already && already.length) continue;
      const r = await sendTryoutReminderEmail(lead, b.kind);
      await logActivity(lead.id, "email", kind, r.error || null, r.ok);
      emailResults.push({ leadId: lead.id, kind: b.kind, ok: r.ok, error: r.error });
    }
  }

  const summary = {
    emails_sent: emailResults.filter((r) => r.ok).length,
    emails_failed: emailResults.filter((r) => !r.ok).length,
    ran_at: new Date().toISOString(),
    today,
    sent: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
    results,
  };
  console.log("[reminders] summary:", JSON.stringify(summary));
  return NextResponse.json(summary);
}

function todayISO(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map((x) => parseInt(x, 10));
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + n);
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

function pad(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}
