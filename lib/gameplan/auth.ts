import crypto from "crypto";
import { NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

/**
 * Game Plan logins. Each person sets their own password from a one-time setup link.
 * Session = signed cookie "gp_session" (user id + expiry, HMAC'd with a key derived from the
 * server's Supabase service key, so no extra secret is needed).
 */
export const COOKIE = "gp_session";
const DAYS = 60;

function key(): Buffer {
  const base = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!base) throw new Error("missing server key");
  return crypto.createHash("sha256").update("pss-gameplan:" + base).digest();
}

export function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(pw, salt, 32);
  return `s1$${salt.toString("hex")}$${h.toString("hex")}`;
}

export function checkPassword(pw: string, stored: string | null | undefined): boolean {
  if (!stored) return false;
  const [v, saltHex, hHex] = stored.split("$");
  if (v !== "s1" || !saltHex || !hHex) return false;
  const h = crypto.scryptSync(pw, Buffer.from(saltHex, "hex"), 32);
  const want = Buffer.from(hHex, "hex");
  return want.length === h.length && crypto.timingSafeEqual(want, h);
}

export function makeSession(userId: string): { value: string; maxAge: number } {
  const exp = Date.now() + DAYS * 864e5;
  const body = `${userId}.${exp}`;
  const sig = crypto.createHmac("sha256", key()).update(body).digest("base64url");
  return { value: `${body}.${sig}`, maxAge: DAYS * 86400 };
}

function readSession(v: string | undefined): string | null {
  if (!v) return null;
  const parts = v.split(".");
  if (parts.length !== 3) return null;
  const [id, exp, sig] = parts;
  const want = crypto.createHmac("sha256", key()).update(`${id}.${exp}`).digest("base64url");
  if (want.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(sig))) return null;
  if (Date.now() > +exp) return null;
  return id;
}

export type GpUser = { id: string; name: string; email: string | null; role: string };

export async function currentUser(req: NextRequest): Promise<GpUser | null> {
  const id = readSession(req.cookies.get(COOKIE)?.value);
  if (!id) return null;
  const { data } = await getSupabaseAdmin()
    .from("gp_users")
    .select("id,name,email,role,active")
    .eq("id", id)
    .maybeSingle();
  if (!data || !data.active) return null;
  return { id: data.id, name: data.name, email: data.email, role: data.role };
}

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
