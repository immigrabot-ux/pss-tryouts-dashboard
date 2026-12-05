import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Submits the Spring 2027 tryouts WhatsApp template to Meta for approval (once).
 * Runs from Vercel cron; if the template already exists it just reports its status.
 * Nothing is sent to any family here.
 */
const NAME = "pss_spring_tryouts_v1";
const BODY =
  "Hi {{1}}! Jennifer from Peace Soccer School here ⚽ Our Spring 2027 tryouts are Saturday, Feb 13, 7–9 PM at Teamworks in Seekonk. They're free, ages 6–15, every level welcome. Sign up here: peacesoccerschool.com/tryouts\n\nReply STOP to opt out.";

export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization") || "";
  const cronSecret = process.env.CRON_SECRET;
  const isCron = !!cronSecret && auth === `Bearer ${cronSecret}`;
  const isVercelCron = req.headers.get("x-vercel-cron") === "1" || (req.headers.get("user-agent") || "").startsWith("vercel-cron");
  if (!isCron && !isVercelCron) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const waba = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;
  if (!token || !waba) { console.log("[spring-template] missing WhatsApp credentials"); }
  if (!token || !waba) return NextResponse.json({ error: "missing WhatsApp credentials" }, { status: 500 });

  const list = await fetch(`https://graph.facebook.com/v18.0/${waba}/message_templates?name=${NAME}&fields=name,status,language`, {
    headers: { Authorization: `Bearer ${token}` },
  }).then((r) => r.json()).catch(() => null);
  const existing = (list?.data || []).find((t: any) => t.name === NAME);
  if (existing) { console.log("[spring-template] exists, status", existing.status); return NextResponse.json({ exists: true, status: existing.status }); }
  if (list?.error) console.log("[spring-template] list error", JSON.stringify(list.error));

  const res = await fetch(`https://graph.facebook.com/v18.0/${waba}/message_templates`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      name: NAME,
      language: "en",
      category: "MARKETING",
      components: [{ type: "BODY", text: BODY, example: { body_text: [["Sarah"]] } }],
    }),
  });
  const j = await res.json().catch(() => ({}));
  console.log("[spring-template] submit", res.status, JSON.stringify(j));
  return NextResponse.json({ submitted: res.ok, status: res.status, result: j }, { status: res.ok ? 200 : 502 });
}
