/**
 * Single source of truth for the tryout schedule (Spring 2027 tryouts: Feb 13, Teamworks Seekonk).
 *
 * Update only this file when dates/times change — everything else (homepage,
 * email, .ics, AI prompt, reminders) reads from here.
 */

export type TryoutDay = {
  label: string;
  date: string; // YYYY-MM-DD, ET-anchored
  startHour: number; // 24h
  startMinute: number;
  endHour: number;
  endMinute: number;
  displayDate: string; // human-readable
  displayTime: string; // human-readable
};

export const TRYOUT_DAYS: TryoutDay[] = [
  {
    label: "Spring 2027 tryouts",
    date: "2027-02-13",
    startHour: 19,
    startMinute: 0,
    endHour: 21,
    endMinute: 0,
    displayDate: "Saturday, February 13, 2027",
    displayTime: "7:00 PM – 9:00 PM",
  },
];

export const TRYOUT_LOCATION =
  "Teamworks, 1314 Fall River Ave, Seekonk, MA";

/** First tryout day — used as the canonical "tryout_date" anchor for reminders. */
export const TRYOUT_ANCHOR_DATE = TRYOUT_DAYS[0].date;

/** Short summary for one-line contexts (e.g. WhatsApp blasts). */
export const TRYOUT_SHORT_SUMMARY = TRYOUT_DAYS.map(
  (d) => `${d.label}: ${d.displayDate.replace(/, \d{4}$/, "")} ${d.displayTime}`
).join(" · ");

/**
 * Given a parent's day selection ("day1" | "day2" | "both" | null),
 * return only the days they're attending. Defaults to BOTH if unspecified.
 */
export function daysForSelection(
  selection: string | null | undefined
): TryoutDay[] {
  const sel = (selection || "both").toLowerCase();
  if (sel === "day1") return [TRYOUT_DAYS[0]];
  if (sel === "day2") return [TRYOUT_DAYS[1] ?? TRYOUT_DAYS[0]];
  return TRYOUT_DAYS;
}

export function selectionLabel(
  selection: string | null | undefined
): string {
  const sel = (selection || "both").toLowerCase();
  if (TRYOUT_DAYS.length === 1) return TRYOUT_DAYS[0].displayDate;
  if (sel === "day1") return "Day 1 only";
  if (sel === "day2") return "Day 2 only";
  return "Both days";
}

/** Display time used in WhatsApp reminders. */
export const TRYOUT_TIME_LABEL = "7:00 PM";

/**
 * Tryout night is split into 3 check-in times by age, so Teamworks never holds more than one group.
 * Age = the age the parent picked on the form (years).
 */
export type TryoutSlot = {
  key: "a" | "b" | "c";
  ages: string;
  minAge: number;
  maxAge: number;
  start: [number, number];
  end: [number, number];
  display: string; // "7:00–7:40 PM"
  short: string; // "7:00 PM"
};

export const TRYOUT_SLOTS: TryoutSlot[] = [
  { key: "a", ages: "ages 6–8", minAge: 0, maxAge: 8, start: [19, 0], end: [19, 40], display: "7:00–7:40 PM", short: "7:00 PM" },
  { key: "b", ages: "ages 9–10", minAge: 9, maxAge: 10, start: [19, 40], end: [20, 20], display: "7:40–8:20 PM", short: "7:40 PM" },
  { key: "c", ages: "ages 11–15", minAge: 11, maxAge: 99, start: [20, 20], end: [21, 0], display: "8:20–9:00 PM", short: "8:20 PM" },
];

/** The slot for a child's age, or null when the age is unknown (0 / blank). */
export function slotForAge(age: number | string | null | undefined): TryoutSlot | null {
  const n = Number(age);
  if (!Number.isFinite(n) || n < 3) return null;
  return TRYOUT_SLOTS.find((s) => n >= s.minAge && n <= s.maxAge) ?? null;
}

export function slotByKey(key: string | null | undefined): TryoutSlot | null {
  return TRYOUT_SLOTS.find((s) => s.key === key) ?? null;
}

/** "7:40–8:20 PM (ages 9–10)", or the whole window when the age is unknown. */
export function slotLine(lead: { tryout_slot?: string | null; player_age?: number | string | null }): string {
  const s = slotByKey(lead.tryout_slot) ?? slotForAge(lead.player_age);
  return s ? `${s.display} (${s.ages})` : "7–9 PM (check-in time by age group)";
}
