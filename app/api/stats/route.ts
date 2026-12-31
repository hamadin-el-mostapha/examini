import { createHmac } from "crypto";
import { NextResponse } from "next/server";
import { incrementStat, listStats } from "@/lib/store";

export const dynamic = "force-dynamic";

/* Compteurs agrégés vues/téléchargements par examen.
   GET  /api/stats -> { stats: { [examId]: { views, downloads } } }
   POST /api/stats { examId, kind: "view" | "download" }
        -> { ok: true, deduped: boolean, stat: { views, downloads } }
   Anti-double-comptage basique : même examId+kind+IP (hashée, jamais
   stockée en clair) ignoré pendant 30 minutes, en mémoire process. */

const DEDUPE_MS = 30 * 60 * 1000;
const seen = new Map<string, number>();

function ipHash(req: Request): string {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  return createHmac("sha256", process.env.ADMIN_SECRET || "examini-stats")
    .update(ip)
    .digest("hex")
    .slice(0, 32);
}

export async function GET() {
  try {
    return NextResponse.json({ stats: await listStats() });
  } catch {
    return NextResponse.json({ stats: {} });
  }
}

export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const examId = typeof b.examId === "string" ? b.examId.trim() : "";
  const kind = b.kind;
  if (!/^[A-Za-z0-9._-]{1,200}$/.test(examId) || (kind !== "view" && kind !== "download")) {
    return NextResponse.json(
      { error: "examId و kind (view|download) ضروريين" },
      { status: 400 }
    );
  }

  const now = Date.now();
  const key = `${ipHash(req)}:${examId}:${kind}`;
  const last = seen.get(key);
  if (last && now - last < DEDUPE_MS) {
    const stats = await listStats().catch(() => ({} as Awaited<ReturnType<typeof listStats>>));
    return NextResponse.json({
      ok: true,
      deduped: true,
      stat: stats[examId] ?? { views: 0, downloads: 0 },
    });
  }
  // Purge occasionnelle pour borner la mémoire.
  if (seen.size > 5000) {
    for (const [k, t] of seen) if (now - t >= DEDUPE_MS) seen.delete(k);
  }
  seen.set(key, now);

  const stat = await incrementStat(examId, kind);
  return NextResponse.json({ ok: true, deduped: false, stat });
}
