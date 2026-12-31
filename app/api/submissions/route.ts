import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { addSubmission, listSubmissions, type Submission } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdmin())) return NextResponse.json({ error: "خاص تسجيل دخول الأدمين" }, { status: 401 });
  const submissions = await listSubmissions();
  return NextResponse.json({ submissions: submissions.filter((s) => s.status === "pending") });
}

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const title = String(b.title ?? "").trim();
  const url = String(b.url ?? "").trim();
  if (!title || !/^https?:\/\//.test(url)) {
    return NextResponse.json({ error: "العنوان ورابط صحيح ضروريين" }, { status: 400 });
  }
  const sub: Submission = {
    id: `sub-${Date.now()}`,
    title, url,
    institution: String(b.institution ?? ""),
    specialty: String(b.specialty ?? "").trim(),
    type: ["controle", "efm", "eff", "concours"].includes(b.type) ? b.type : "efm",
    module: String(b.module ?? "").trim(),
    at: new Date().toISOString(),
    status: "pending",
  };
  await addSubmission(sub);
  return NextResponse.json({ ok: true, id: sub.id }, { status: 201 });
}
