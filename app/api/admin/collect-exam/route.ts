import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/auth";
import { CollectorError, type ExamMetadata } from "@/lib/collector";
import { collectToPending, previewCollect } from "@/lib/collect-pipeline";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

/* Admin-only manual-URL exam collector.
   POST { url, dryRun?, metadata? }
   - dryRun: extract + classify only; returns image count/URLs and suggested
     metadata for admin review. Nothing is uploaded or saved.
   - otherwise: full pipeline (lib/collect-pipeline) -> PDF in Vercel Blob
     Storage bucket "exams" + PENDING submission awaiting approval. */

const TYPES = ["controle", "efm", "eff", "concours"];

function sanitizeOverrides(raw: unknown): Partial<ExamMetadata> {
  if (!raw || typeof raw !== "object") return {};
  const b = raw as Record<string, unknown>;
  const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : undefined);
  const year = b.year === null || b.year === "" ? null : Number(b.year);
  return {
    title: str(b.title) || undefined,
    institution: str(b.institution, 80),
    specialty: str(b.specialty, 120),
    type: TYPES.includes(String(b.type)) ? String(b.type) : undefined,
    module: str(b.module, 40),
    year: year === null ? null : Number.isFinite(year) && year >= 1990 && year <= 2100 ? year : undefined,
    session: str(b.session, 40),
    variant: str(b.variant, 20),
    hasCorrection: typeof b.hasCorrection === "boolean" ? b.hasCorrection : undefined,
    sourceName: str(b.sourceName, 80) || undefined,
  };
}

export async function POST(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "خاص تسجيل دخول الأدمين" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const url = typeof body.url === "string" ? body.url.trim() : "";
  const dryRun = body.dryRun === true;
  if (!url || url.length > 2048) {
    return NextResponse.json({ error: "خاص رابط صحيح" }, { status: 400 });
  }
  const overrides = sanitizeOverrides(body.metadata);
  try {
    if (dryRun) {
      const { preview } = await previewCollect(url, overrides);
      return NextResponse.json({ ok: true, dryRun: true, ...preview });
    }
    const result = await collectToPending(url, overrides);
    return NextResponse.json(
      { ok: true, dryRun: false, ...result.preview, pdfUrl: result.pdfUrl, pdfBytes: result.pdfBytes, submission: result.submission },
      { status: 201 }
    );
  } catch (e) {
    if (e instanceof CollectorError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "وقع مشكل في الجمع" },
      { status: 502 }
    );
  }
}
