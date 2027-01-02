import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { addSubmission, listSubmissions, type Submission } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "خاص تسجيل دخول الأدمين" }, { status: 401 });
  const submissions = await listSubmissions();
  return NextResponse.json({ submissions: submissions.filter((s) => s.status === "pending") });
}

const subAttempts = new Map<string, { count: number; until: number }>();
export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const cur = subAttempts.get(ip);
  if (cur && cur.until > now && cur.count >= 5) {
    return NextResponse.json({ error: "اقتراحات كثيرة، تسنى شوية وعاود" }, { status: 429 });
  }
  if (!cur || cur.until <= now) subAttempts.set(ip, { count: 1, until: now + 60 * 60 * 1000 });
  else cur.count++;
  const b = await req.json().catch(() => ({}));
  const title = String(b.title ?? "").trim().slice(0, 300);
  const url = String(b.url ?? "").trim().slice(0, 1000);
  if (!title || !/^https?:\/\//.test(url)) {
    return NextResponse.json({ error: "العنوان ورابط صحيح ضروريين" }, { status: 400 });
  }
  const sub: Submission = {
    id: `sub-${Date.now()}`,
    title, url,
    institution: String(b.institution ?? "").slice(0, 120),
    specialty: String(b.specialty ?? "").trim().slice(0, 160),
    type: ["controle", "efm", "eff", "concours"].includes(b.type) ? b.type : "efm",
    module: String(b.module ?? "").trim().slice(0, 80),
    at: new Date().toISOString(),
    status: "pending",
  };
  await addSubmission(sub);
  return NextResponse.json({ ok: true, id: sub.id }, { status: 201 });
}
