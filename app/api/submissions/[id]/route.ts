import { NextResponse } from "next/server";
import type { Exam } from "@/components/exam-data";
import { isAdmin } from "@/lib/auth";
import { addExam, listSubmissions, updateSubmission } from "@/lib/store";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) return NextResponse.json({ error: "خاص تسجيل دخول الأدمين" }, { status: 401 });
  const { id } = await params;
  const { action } = await req.json().catch(() => ({}));
  if (action !== "approve" && action !== "reject") {
    return NextResponse.json({ error: "action خاصها تكون approve ولا reject" }, { status: 400 });
  }
  const sub = (await listSubmissions()).find((s) => s.id === decodeURIComponent(id));
  if (!sub) return NextResponse.json({ error: "ما لقيناش الاقتراح" }, { status: 404 });

  await updateSubmission(sub.id, action === "approve" ? "approved" : "rejected");
  let exam: (Exam & { correctionUrl?: string; createdAt: string }) | null = null;
  if (action === "approve") {
    const correctionUrlRaw = String(
      (sub as { correctionUrl?: unknown }).correctionUrl ?? ""
    ).trim();
    const correctionUrl =
      /^https?:\/\//.test(correctionUrlRaw) || correctionUrlRaw.startsWith("/")
        ? correctionUrlRaw
        : undefined;
    exam = {
      id: `sub-${Date.now()}`, title: sub.title, institution: sub.institution,
      specialty: sub.specialty || "—", year: sub.year ?? null,
      session: sub.session ?? "", variant: sub.variant ?? "",
      type: sub.type ?? "efm",
      hasCorrection: Boolean(sub.hasCorrection) || Boolean(correctionUrl),
      correctionUrl,
      createdAt: new Date().toISOString(),
      sourceUrl: sub.url,
      sourceName: sub.sourceName || "اقتراح طالب", region: "بني ملال-خنيفرة",
      module: sub.module ?? "", level: 0,
      // PDF assemblé par le collecteur admin (déjà dans Vercel Blob)
      pdfUrl: sub.pdfUrl && /^(https?:\/\/|\/api\/pdf\?)/.test(sub.pdfUrl) ? sub.pdfUrl : undefined,
    };
    await addExam(exam);
  }
  return NextResponse.json({ ok: true, exam });
}
