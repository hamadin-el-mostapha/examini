import { NextResponse } from "next/server";
import { data } from "@/components/exam-data";
import { isAdmin } from "@/lib/auth";
import {
  CollectorError, MAX_PAGES, matchSpecialty, safeFetch, searchWadifaPapers,
  typeFromText, wadifaIdFromUrl, type WadifaCandidate,
} from "@/lib/collector";
import { assertBlobStorageConfigured, collectToPending } from "@/lib/collect-pipeline";
import { listPublishedExams, listSubmissions } from "@/lib/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

/* Admin-only "search & collect new exams" (hybrid design).
   POST { institution?, specialty?, type?, limit? (1-5), dryRun? }
   - Wadifa Info: official MCP search_exam_papers, dedupe against seed +
     published + pending/rejected submissions (sourceUrl / Wadifa id / title),
     then each new candidate (max 5/run) goes through the same pipeline as
     the manual flow -> PDF in Vercel Blob -> PENDING queue.
   - Med Learning (medlearning.ma): exam PDFs live in an account-gated
     "Coffre" and public pages expose no direct PDF/page images, so batch
     collection is not possible without bypassing protections — reported as
     a per-source status instead. Manual URL/upload remains the backup.
   - dryRun: search + dedupe preview only, nothing downloaded or saved.
   If a run hits the server timeout mid-batch, exams already added stay in
   the pending queue and a re-run dedupes them. */

const MAX_BATCH = 5;
const TYPE_QUERY: Record<string, string> = {
  eff: "examen de fin de formation",
  efm: "examen de fin de module",
  controle: "contrôle",
  concours: "concours",
};

const normKey = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ").trim();

async function existingKeys(): Promise<{ urls: Set<string>; wadifaIds: Set<number>; titles: Set<string> }> {
  const urls = new Set<string>();
  const wadifaIds = new Set<number>();
  const titles = new Set<string>();
  const add = (url: string, title: string) => {
    if (url) {
      urls.add(url.replace(/\/+$/, "").toLowerCase());
      try {
        const id = wadifaIdFromUrl(new URL(url));
        if (id !== null) wadifaIds.add(id);
      } catch { /* ignore */ }
    }
    if (title) titles.add(normKey(title));
  };
  for (const e of data.exams) add(e.sourceUrl, e.title);
  try {
    for (const e of await listPublishedExams()) add(e.sourceUrl, e.title);
  } catch { /* seed dedupe still applies */ }
  try {
    for (const s of await listSubmissions()) add(s.url, s.title);
  } catch { /* seed dedupe still applies */ }
  return { urls, wadifaIds, titles };
}

async function medLearningStatus(): Promise<{ source: string; status: string; detail: string }> {
  try {
    const res = await safeFetch("https://medlearning.ma/", {
      maxBytes: 2 * 1024 * 1024, timeoutMs: 10_000, accept: "text/html",
    });
    const html = res.body.toString("utf8");
    const pdfLinks = (html.match(/href=["'][^"']+\.pdf/gi) ?? []).length;
    return {
      source: "Med Learning",
      status: "unavailable",
      detail: pdfLinks > 0
        ? "الصفحة العمومية فيها روابط PDF عامة ولكن الامتحانات نفسها في «Coffre» محمي بحساب — الجمع التلقائي ما ممكنش بلا تجاوز الحماية. استعمل الجمع برابط يدوي ولا رفع PDF."
        : "الامتحانات في «Coffre» محمي بحساب والصفحات العمومية ما فيهاش PDF/صور مباشرة — الجمع التلقائي ما ممكنش بلا تجاوز الحماية. استعمل الجمع برابط يدوي ولا رفع PDF.",
    };
  } catch {
    return {
      source: "Med Learning",
      status: "unreachable",
      detail: "ما قدرناش نوصلو لـ medlearning.ma دابا. الامتحانات أصلاً في «Coffre» محمي بحساب — استعمل الجمع برابط يدوي ولا رفع PDF.",
    };
  }
}

export async function POST(req: Request) {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "خاص تسجيل دخول الأدمين" }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const institution = typeof body.institution === "string" ? body.institution.trim() : "";
  const specialty = typeof body.specialty === "string" ? body.specialty.trim().slice(0, 120) : "";
  const type = ["controle", "efm", "eff", "concours"].includes(String(body.type)) ? String(body.type) : "";
  const limit = Math.min(MAX_BATCH, Math.max(1, Math.round(Number(body.limit) || MAX_BATCH)));
  const dryRun = body.dryRun === true;
  const allSpecialties = body.allSpecialties === true;

  // Wadifa papers are OFPPT papers; CMC shares the same specialties, so the
  // search stays OFPPT-based and the chosen institution is applied as an
  // override for the admin to confirm in the pending queue.
  const queryParts = ["OFPPT"];
  if (type) queryParts.push(TYPE_QUERY[type]);
  if (specialty) queryParts.push(specialty.split("—")[0].trim());
  const query = queryParts.join(" ");

  try {
    if (!dryRun) assertBlobStorageConfigured();

    const [medLearning, keys] = await Promise.all([medLearningStatus(), existingKeys()]);

    let total = 0;
    const found: WadifaCandidate[] = [];
    for (let page = 1; page <= 2 && found.length < 100; page++) {
      const res = await searchWadifaPapers(query, page, 50);
      total = res.total;
      found.push(...res.items);
      if (res.items.length < 50) break;
    }

    let duplicates = 0;
    let filtered = 0;
    const candidates: WadifaCandidate[] = [];
    const seenIds = new Set<number>();
    for (const item of found) {
      if (seenIds.has(item.id)) continue;
      seenIds.add(item.id);
      if (type && typeFromText(item.title) !== type) { filtered++; continue; }
      if (specialty) {
        const matched = matchSpecialty(`${item.specialty} ${item.title}`);
        const wanted = normKey(specialty.split("—")[0]);
        if (matched !== specialty && !normKey(`${item.specialty} ${item.title}`).includes(wanted)) {
          filtered++; continue;
        }
      }
      if (item.pages !== null && item.pages > MAX_PAGES) { filtered++; continue; }
      if (
        keys.wadifaIds.has(item.id) ||
        keys.urls.has(item.url.replace(/\/+$/, "").toLowerCase()) ||
        keys.titles.has(normKey(item.title))
      ) { duplicates++; continue; }
      candidates.push(item);
    }

    let batch = candidates.slice(0, limit);
    if (allSpecialties) {
      const shuffled = [...candidates].sort(() => Math.random() - 0.5);
      const bySpecialty = new Map<string, WadifaCandidate[]>();
      for (const c of shuffled) {
        const key = matchSpecialty(`${c.specialty} ${c.title}`) || c.specialty || c.title;
        bySpecialty.set(key, [...(bySpecialty.get(key) ?? []), c]);
      }
      batch = [];
      while (batch.length < limit) {
        let progressed = false;
        for (const list of bySpecialty.values()) {
          const next = list.shift();
          if (next) { batch.push(next); progressed = true; }
          if (batch.length >= limit) break;
        }
        if (!progressed) break;
      }
    }
    const sources = [
      {
        source: "Wadifa Info",
        status: "ok",
        detail: `بحث «${query}»: ${total} نتيجة، ${duplicates} موجودة من قبل، ${filtered} خارج الفلاتر، ${candidates.length} جديدة.`,
      },
      medLearning,
    ];

    if (dryRun) {
      return NextResponse.json({
        ok: true, dryRun: true, query, total, duplicates, filtered,
        newCount: candidates.length, sources,
        candidates: batch.map((c) => ({
          id: c.id, title: c.title, url: c.url, specialty: c.specialty,
          year: c.year, pages: c.pages, hasCorrection: c.hasCorrection,
          type: typeFromText(c.title),
        })),
      });
    }

    const overrides = {
      ...(institution && institution !== "الكل" ? { institution } : {}),
      ...(specialty ? { specialty } : {}),
      ...(type ? { type } : {}),
    };
    const results: Record<string, unknown>[] = [];
    for (const candidate of batch) {
      try {
        const r = await collectToPending(candidate.url, overrides);
        results.push({
          id: candidate.id, title: r.submission.title, url: candidate.url,
          status: "added", pages: r.preview.imageCount, pdfUrl: r.pdfUrl,
          submissionId: r.submission.id,
        });
      } catch (e) {
        results.push({
          id: candidate.id, title: candidate.title, url: candidate.url,
          status: "error",
          error: e instanceof Error ? e.message : "وقع مشكل",
        });
      }
    }
    return NextResponse.json({
      ok: true, dryRun: false, query, total, duplicates, filtered,
      newCount: candidates.length, sources, results,
      added: results.filter((r) => r.status === "added").length,
    });
  } catch (e) {
    if (e instanceof CollectorError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "وقع مشكل في البحث والجمع" },
      { status: 502 }
    );
  }
}
