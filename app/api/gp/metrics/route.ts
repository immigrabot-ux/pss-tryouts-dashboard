import { NextRequest } from "next/server";
import { currentUser, json } from "@/lib/gameplan/auth";
import { refreshAutoScores } from "@/lib/gameplan/metrics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const maxDuration = 60;

/** Cron (every 15 min, vercel.json) and the "Refresh numbers" button both fill automatic scorecard numbers. */
export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization") || "";
  const cronSecret = process.env.CRON_SECRET;
  const isCron = !!cronSecret && auth === `Bearer ${cronSecret}`;
  const isVercelCron = req.headers.get("x-vercel-cron") === "1" || (req.headers.get("user-agent") || "").startsWith("vercel-cron");
  if (!isCron && !isVercelCron && !(await currentUser(req))) return json({ error: "unauthorized" }, 401);
  return json(await refreshAutoScores());
}

export const POST = GET;
