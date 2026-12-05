export const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function pd(s?: string | null): Date | null {
  if (!s) return null;
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  if (!y) return null;
  return new Date(y, m - 1, d);
}
export function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function today(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}
export function todayIso(): string {
  return iso(today());
}
export function addDays(s: string, n: number): string {
  const d = pd(s)!;
  d.setDate(d.getDate() + n);
  return iso(d);
}
export function short(s?: string | null): string {
  const d = pd(s);
  return d ? `${MON[d.getMonth()]} ${d.getDate()}` : "";
}
/** The Friday meeting a week's numbers belong to (today if Friday). */
export function currentFriday(): string {
  const d = today();
  d.setDate(d.getDate() + ((5 - d.getDay() + 7) % 7));
  return iso(d);
}
export function nextWeek(): string {
  return addDays(todayIso(), 7);
}
export function lastWeeks(n: number): string[] {
  const cur = currentFriday();
  return Array.from({ length: n }, (_, i) => addDays(cur, -7 * (n - 1 - i)));
}
export function quarterOf(d = today()): { label: string; start: string; end: string; weeksLeft: number } {
  const q = Math.floor(d.getMonth() / 3);
  const start = new Date(d.getFullYear(), q * 3, 1);
  const end = new Date(d.getFullYear(), q * 3 + 3, 0);
  return { label: `Q${q + 1} ${d.getFullYear()}`, start: iso(start), end: iso(end), weeksLeft: Math.max(0, Math.ceil((+end - +d) / 6048e5)) };
}
export function num(v: any): number | null {
  if (v == null || v === "") return null;
  const s = String(v).trim().toLowerCase();
  if (s === "yes" || s === "y" || s === "done") return 1;
  if (s === "no" || s === "n") return 0;
  const n = parseFloat(s.replace(/[$,%\s]/g, ""));
  return isNaN(n) ? null : n;
}
export function hit(m: any, v: any): boolean | null {
  const n = num(v);
  const g = num(m?.goal);
  if (n == null || g == null) return null;
  if (m.cmp === "<=") return n <= g;
  if (m.cmp === "=") return n === g;
  return n >= g;
}
export function fmtVal(m: any, v: any): string {
  if (v == null || v === "") return "";
  const n = num(v);
  if (m?.unit === "$" && n != null) return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (m?.unit === "%" && n != null) return n + "%";
  return String(v);
}
export function fmtGoal(m: any): string {
  if (m?.goal == null || m.goal === "") return "—";
  const sym = m.cmp === "<=" ? "≤" : m.cmp === "=" ? "=" : "≥";
  return `${sym} ${fmtVal(m, m.goal)}`;
}
export function clock(ms: number): string {
  const neg = ms < 0;
  const s = Math.floor(Math.abs(ms) / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return (neg ? "+" : "") + (h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`);
}
/** A sort value between two neighbours (for drag-to-reorder). */
export function between(a?: number, b?: number): number {
  if (a == null && b == null) return Date.now() / 1000;
  if (a == null) return (b as number) - 1;
  if (b == null) return a + 1;
  return (a + b) / 2;
}

export const STEPS = [
  { k: "segue", l: "Segue", m: 5, hint: "Each person: one personal and one PSS best from the week." },
  { k: "score", l: "Scorecard", m: 5, hint: "Read each number: on or off. Off? Drop it to Issues. No discussing here." },
  { k: "rocks", l: "Rock review", m: 5, hint: "Each rock: on track or off track. Off track drops to Issues." },
  { k: "head", l: "Headlines", m: 5, hint: "Quick parent, coach, player and league news. One line each." },
  { k: "todos", l: "To-do list", m: 5, hint: "Done or not done. Goal: 90% done every week." },
  { k: "ids", l: "IDS", m: 60, hint: "Rank the top 3. Identify the real problem, Discuss once, Solve with a to-do." },
  { k: "end", l: "Conclude", m: 5, hint: "Recap new to-dos, agree what to tell coaches and parents, rate the meeting 1–10." },
] as const;
