import { getSupabaseAdmin } from "@/lib/supabase";
import { TRYOUT_DAYS } from "@/lib/tryout-config";
import { AUTO_SOURCES } from "@/lib/gameplan/sources";

const TRYOUT_DATE = TRYOUT_DAYS[0].date;

/**
 * Automatic scorecard numbers. A scorecard week is named by its Friday meeting date and covers
 * the 7 days before that meeting: previous Friday 12:00am to Thursday 11:59pm (Boston time).
 */
const CC_URL = process.env.CC_SUPABASE_URL || "https://lssmjtlptzhonlzknpiz.supabase.co";
// Publishable (public) key. The only thing it can call here is the counts-only gameplan_metrics function.
const CC_KEY = process.env.CC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_TXxYn0D3rwx26w7QsCcmjg_DQxdqJG1";

/** UTC instant of 12:00am America/New_York on a yyyy-mm-dd date. */
export function etMidnight(d: string): Date {
  const [y, m, day] = d.split("-").map(Number);
  for (const off of [5, 4]) {
    const t = new Date(Date.UTC(y, m - 1, day, off));
    const hour = +new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" }).format(t);
    if (hour === 0) return t;
  }
  return new Date(Date.UTC(y, m - 1, day, 5));
}

function addDays(d: string, n: number): string {
  const [y, m, day] = d.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, day + n));
  return t.toISOString().slice(0, 10);
}

/** Today's date in Boston, yyyy-mm-dd. */
export function todayET(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
}

/** The Friday meeting this week's numbers belong to (today if it's Friday). */
export function currentFriday(): string {
  const t = todayET();
  const [y, m, d] = t.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return addDays(t, (5 - dow + 7) % 7);
}



async function ccCounts(start: Date, end: Date): Promise<{ new_leads: number; google_reviews: number } | null> {
  try {
    const r = await fetch(`${CC_URL}/rest/v1/rpc/gameplan_metrics`, {
      method: "POST",
      headers: { apikey: CC_KEY, Authorization: `Bearer ${CC_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ start_ts: start.toISOString(), end_ts: end.toISOString() }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) {
      console.error("[gp-metrics] CC", r.status, await r.text().catch(() => ""));
      return null;
    }
    return await r.json();
  } catch (e) {
    console.error("[gp-metrics] CC failed", e);
    return null;
  }
}

async function compute(source: string, week: string): Promise<number | null> {
  const db = getSupabaseAdmin();
  const end = etMidnight(week);
  const start = etMidnight(addDays(week, -7));
  switch (source) {
    case "new_leads":
    case "google_reviews": {
      const c = await ccCounts(start, end);
      return c ? Number((c as any)[source]) : null;
    }
    case "tryout_signups_week":
    case "tryout_signups_total": {
      let q = db
        .from("leads")
        .select("id", { count: "exact", head: true })
        .eq("tryout_date", TRYOUT_DATE)
        .or("hidden.is.null,hidden.eq.false")
        .lt("created_at", end.toISOString());
      if (source === "tryout_signups_week") q = q.gte("created_at", start.toISOString());
      const { count, error } = await q;
      return error ? null : count ?? 0;
    }
    case "spring_registrations": {
      const { count, error } = await db
        .from("registrations_2027")
        .select("id", { count: "exact", head: true })
        .ilike("program_id", "spring%")
        .or("waitlisted.is.null,waitlisted.eq.false")
        .is("duplicate_of", null)
        .lt("created_at", end.toISOString());
      return error ? null : count ?? 0;
    }
    case "winter_paid": {
      // Paid Winter players: paid, not on the waitlist, not a duplicate sign-up.
      const { count, error } = await db
        .from("winter_2026_registrations")
        .select("id", { count: "exact", head: true })
        .eq("payment_status", "paid")
        .or("waitlisted.is.null,waitlisted.eq.false")
        .is("duplicate_of", null);
      return error ? null : count ?? 0;
    }
    case "money_owed": {
      const { data, error } = await db
        .from("registration_invoices")
        .select("amount,balance,status")
        .in("status", ["open", "partial", "overdue"]);
      if (error) return null;
      const sum = (data || []).reduce((s, r: any) => s + Number(r.balance ?? r.amount ?? 0), 0);
      return Math.round(sum * 100) / 100;
    }
  }
  return null;
}

/**
 * Fill auto numbers for the last 13 weeks. Never overwrites a number someone typed in by hand:
 * clear the cell and the automatic number comes back. Snapshot numbers (money owed, families paid)
 * only fill the current week, since their history can't be rebuilt.
 */
export async function refreshAutoScores(): Promise<{ written: number; checked: number }> {
  const db = getSupabaseAdmin();
  const { data: ms } = await db.from("gp_items").select("id,data").eq("kind", "measurable").eq("deleted", false);
  const autos = (ms || []).filter((m: any) => m.data?.auto && AUTO_SOURCES[m.data.auto] && !m.data.archived);
  if (!autos.length) return { written: 0, checked: 0 };
  const cur = currentFriday();
  const weeks = Array.from({ length: 13 }, (_, i) => addDays(cur, -7 * (12 - i)));
  const { data: existing } = await db
    .from("gp_scores")
    .select("measurable_id,week,value,auto")
    .in("measurable_id", autos.map((m) => m.id))
    .gte("week", weeks[0]);
  const ex = new Map((existing || []).map((r: any) => [`${r.measurable_id}|${r.week}`, r]));
  const cache = new Map<string, number | null>();
  let written = 0,
    checked = 0;
  for (const m of autos as any[]) {
    const src = m.data.auto as string;
    const ws = AUTO_SOURCES[src].snapshot ? [cur] : weeks;
    for (const w of ws) {
      const prev: any = ex.get(`${m.id}|${w}`);
      if (prev && !prev.auto && prev.value != null && String(prev.value).trim() !== "") continue; // typed by hand
      const k = `${src}|${w}`;
      if (!cache.has(k)) cache.set(k, await compute(src, w));
      const v = cache.get(k);
      checked++;
      if (v == null) continue;
      const val = String(v);
      if (prev && prev.auto && prev.value === val) continue;
      const { error } = await db
        .from("gp_scores")
        .upsert({ measurable_id: m.id, week: w, value: val, auto: true }, { onConflict: "measurable_id,week" });
      if (!error) written++;
    }
  }
  return { written, checked };
}
