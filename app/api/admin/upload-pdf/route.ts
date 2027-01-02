import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { uploadPdfToBlob } from "@/lib/blob";

export const dynamic = "force-dynamic";

/* Admin PDF upload -> Vercel Blob (pending/ prefix, random suffix).
   Admin-only (ADMIN_PASSWORD session). Server-side BLOB_READ_WRITE_TOKEN.
   Returns the URL to store as pdfUrl; it becomes public only when the
   admin publishes the exam. */
export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "خاص تسجيل دخول الأدمين" }, { status: 401 });
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json(
      { error: "Vercel Blob ما مهيأش: خاص ربط Blob store بالمشروع في Vercel (BLOB_READ_WRITE_TOKEN)." },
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
  try {
    const pdfUrl = await uploadPdfToBlob(Buffer.from(await file.arrayBuffer()), file.name, "pending");
    return NextResponse.json({ pdfUrl }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "فشل الرفع إلى Vercel Blob" },
      { status: 502 }
    );
  }
}
