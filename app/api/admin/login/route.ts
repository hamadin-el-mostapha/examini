import { NextResponse } from "next/server";
import { checkPassword, createAdminSession, isAdmin } from "@/lib/auth";

export async function GET() {
  return NextResponse.json({ authenticated: await isAdmin(), configured: Boolean(process.env.ADMIN_PASSWORD) });
}

export async function POST(req: Request) {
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
