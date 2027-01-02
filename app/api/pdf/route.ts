import { NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { listPublishedExams } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Serve private Blob PDFs: published exams are public, pending admin-only. */
export async function GET(req: NextRequest) {
  const pathname = req.nextUrl.searchParams.get("path") || "";
  if (!/^(pending|published)\/[a-zA-Z0-9._/-]+$/.test(pathname) || pathname.includes("..")) {
    return NextResponse.json({ error: "مسار غير صالح" }, { status: 400 });
  }
  const proxyUrl = `/api/pdf?path=${encodeURIComponent(pathname)}`;
  const published = await listPublishedExams().catch(() => []);
  const isPublished = published.some((e) => e.pdfUrl === proxyUrl);
  if (!isPublished && !(await isAdmin())) {
    return NextResponse.json({ error: "خاص تسجيل دخول الأدمين" }, { status: 401 });
  }
  const token = process.env.BLOB_READ_WRITE_TOKEN || "";
  const storeId = (process.env.BLOB_STORE_ID || token.split("_")[3] || "").replace(/^store_/, "");
  if (!token || !storeId) {
    return NextResponse.json({ error: "Vercel Blob ما مهيأش" }, { status: 501 });
  }
  const res = await fetch(`https://${storeId}.private.blob.vercel-storage.com/${pathname}?cache=0`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok || !res.body) {
    return NextResponse.json({ error: `فشل جلب PDF (${res.status})` }, { status: 502 });
  }
  return new NextResponse(res.body, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": "inline",
      "Cache-Control": isPublished ? "public, max-age=3600" : "private, no-store",
    },
  });
}
