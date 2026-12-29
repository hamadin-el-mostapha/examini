import { NextResponse } from "next/server";
import { data, type Exam } from "@/components/exam-data";
import { isAdmin } from "@/lib/auth";
import { addExam, listPublishedExams, storageMode } from "@/lib/store";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const published = await listPublishedExams();
    const ids = new Set(data.exams.map((e) => e.id));
    const exams = [...published.filter((e) => !ids.has(e.id)), ...data.exams];
    return NextResponse.json({ exams, publishedCount: published.length, storage: storageMode() });
  } catch { return NextResponse.json({ exams: data.exams, publishedCount: 0, storage: "seed-fallback" }); }
}
const TYPES = ["controle", "efm", "eff", "concours"];
export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "خاص تسجيل دخول الأدمين" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const title = String(b.title ?? "").trim();
  const sourceUrl = String(b.sourceUrl ?? "").trim();
  if (!title || !/^https?:\/\//.test(sourceUrl)) return NextResponse.json({ error: "العنوان ورابط صحيح ضروريين" }, { status: 400 });
  const year = b.year ? Number(b.year) : null;
  const exam: Exam = { id: `admin-${Date.now()}`, title, institution: String(b.institution ?? "OFPPT / ISTA"), specialty: String(b.specialty ?? "").trim() || "—", year: Number.isFinite(year) ? year : null, session: String(b.session ?? "").trim(), variant: String(b.variant ?? "").trim(), type: TYPES.includes(b.type) ? b.type : "efm", hasCorrection: Boolean(b.hasCorrection), sourceUrl, sourceName: String(b.sourceName ?? "").trim() || "إدارة Examini", region: "بني ملال-خنيفرة", module: String(b.module ?? "").trim(), level: Number(b.level) || 0 };
  await addExam(exam);
  return NextResponse.json({ exam }, { status: 201 });
}
