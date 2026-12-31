import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

/* Admin PDF upload -> Supabase Storage bucket "exams" (public).
   Server-side only: uses SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL)
   + SUPABASE_SERVICE_ROLE_KEY. Returns the public URL to store as pdfUrl.
   If Supabase is not configured, returns a clear 501 message. */
export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "خاص تسجيل دخول الأدمين" }, { status: 401 });
  const base = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) {
    return NextResponse.json(
      { error: "Supabase ما مهيأش: خاص SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY في Vercel، و bucket عمومي سميتو exams في Supabase Storage." },
      { status: 501 }
    );
  }
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.type !== "application/pdf") {
    return NextResponse.json({ error: "خاص ملف PDF" }, { status: 400 });
  }
  if (file.size > 20 * 1024 * 1024) {
    return NextResponse.json({ error: "الملف كبير بزاف (الحد 20MB)" }, { status: 400 });
  }
  const safe = file.name.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "exam.pdf";
  const objectPath = `${Date.now()}-${safe}`;
  const res = await fetch(`${base}/storage/v1/object/exams/${encodeURIComponent(objectPath)}`, {
    method: "POST",
    headers: {
      apikey: key,
      ...(key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` }),
      "Content-Type": "application/pdf",
      "x-upsert": "false",
    },
    body: Buffer.from(await file.arrayBuffer()),
  });
  if (!res.ok) {
    return NextResponse.json(
      { error: `فشل الرفع إلى Supabase Storage (${res.status}). تأكد بلي bucket "exams" موجود وعمومي.` },
      { status: 502 }
    );
  }
  return NextResponse.json({ pdfUrl: `${base}/storage/v1/object/public/exams/${objectPath}` }, { status: 201 });
}
