import { NextResponse } from "next/server";
import { checkPassword, createAdminSession, isAdmin } from "@/lib/auth";

export async function GET() {
  return NextResponse.json({ authenticated: await isAdmin(), configured: Boolean(process.env.ADMIN_PASSWORD) });
}

const attempts = new Map<string, { count: number; until: number }>();
function loginRateLimited(req: Request): boolean {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const cur = attempts.get(ip);
  if (cur && cur.until > now && cur.count >= 5) return true;
  if (!cur || cur.until <= now) attempts.set(ip, { count: 1, until: now + 15 * 60 * 1000 });
  else cur.count++;
  return false;
}

export async function POST(req: Request) {
  if (loginRateLimited(req)) {
    return NextResponse.json({ error: "محاولات كثيرة، تسنى 15 دقيقة وعاود" }, { status: 429 });
  }
  if (!process.env.ADMIN_PASSWORD) {
    return NextResponse.json({ error: "ADMIN_PASSWORD ما مضبوطش في السيرفر" }, { status: 503 });
  }
  const { password } = await req.json().catch(() => ({}));
  if (!checkPassword(String(password ?? ""))) {
    return NextResponse.json({ error: "كلمة السر غلاطة" }, { status: 401 });
  }
  await createAdminSession();
  return NextResponse.json({ ok: true });
}
