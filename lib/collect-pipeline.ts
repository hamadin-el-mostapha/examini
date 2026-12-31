import {
  CollectorError, classifyMetadata, downloadImages, downloadPdf,
  extractFromUrl, type ExamMetadata, type ExtractResult,
} from "@/lib/collector";
import { buildPdfFromImages } from "@/lib/pdf";
import { addSubmission, type Submission } from "@/lib/store";

/* Shared collect pipeline used by the manual-URL flow and the batch
   search/collect flow: extract -> classify -> (review overrides) ->
   download pages -> assemble PDF -> Supabase Storage bucket "exams" ->
   save as PENDING submission for admin approval. Nothing is published
   automatically. Wadifa Info content is CC BY 4.0: sourceName/sourceUrl
   carry the required "Source: Wadifa Info" attribution + link, and the PDF
   gets a final attribution page. */

export type CollectPreview = {
  kind: ExtractResult["kind"];
  sourceUrl: string;
  pageTitle: string;
  imageCount: number;
  imageUrls: string[];
  directPdf: boolean;
  metadata: ExamMetadata;
  classification: "groq" | "gemini" | "heuristics";
  attribution: ExtractResult["attribution"];
  warnings: string[];
};

export async function previewCollect(
  url: string,
  overrides: Partial<ExamMetadata> = {}
): Promise<{ extract: ExtractResult; preview: CollectPreview }> {
  const extract = await extractFromUrl(url);
  const { metadata: suggested, classification } = await classifyMetadata(extract);
  const metadata: ExamMetadata = { ...suggested };
  for (const [k, v] of Object.entries(overrides)) {
    if (v !== undefined && v !== "") (metadata as Record<string, unknown>)[k] = v;
  }
  // Attribution is not editable away for CC BY sources
  if (extract.attribution.license) metadata.sourceName = extract.attribution.sourceName;
  return {
    extract,
    preview: {
      kind: extract.kind,
      sourceUrl: extract.sourceUrl,
      pageTitle: extract.pageTitle,
      imageCount: extract.imageUrls.length,
      imageUrls: extract.imageUrls,
      directPdf: Boolean(extract.pdfUrl),
      metadata,
      classification,
      attribution: extract.attribution,
      warnings: extract.warnings,
    },
  };
}

const slugify = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "exam";

export function assertSupabaseConfigured() {
  const base = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) {
    throw new CollectorError(
      "Supabase ما مهيأش: خاص SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY في Vercel، و bucket عمومي سميتو exams في Supabase Storage — بلا بيهم ما يمكنش نخزنو PDF المجموع.",
      501
    );
  }
  return { base, key };
}

async function uploadToSupabase(pdf: Buffer, fileName: string): Promise<string> {
  const { base, key } = assertSupabaseConfigured();
  const objectPath = `${Date.now()}-collected-${fileName}`;
  const res = await fetch(`${base}/storage/v1/object/exams/${encodeURIComponent(objectPath)}`, {
    method: "POST",
    headers: {
      apikey: key,
      ...(key.startsWith("sb_") ? {} : { Authorization: `Bearer ${key}` }),
      "Content-Type": "application/pdf",
      "x-upsert": "false",
    },
    body: new Uint8Array(pdf),
  });
  if (!res.ok) {
    throw new CollectorError(
      `فشل الرفع إلى Supabase Storage (${res.status}). تأكد بلي bucket "exams" موجود وعمومي.`,
      502
    );
  }
  return `${base}/storage/v1/object/public/exams/${objectPath}`;
}

export async function collectToPending(
  url: string,
  overrides: Partial<ExamMetadata> = {}
): Promise<{ preview: CollectPreview; pdfUrl: string; pdfBytes: number; submission: Submission }> {
  assertSupabaseConfigured(); // fail fast before downloading anything
  const { extract, preview } = await previewCollect(url, overrides);
  const { metadata } = preview;

  if (extract.imageUrls.length === 0 && !extract.pdfUrl) {
    throw new CollectorError("ما كاينة حتى صفحة ولا PDF باش نجمعوه", 422);
  }

  let pdf: Buffer;
  if (extract.pdfUrl && extract.imageUrls.length === 0) {
    pdf = await downloadPdf(extract.pdfUrl);
  } else {
    const images = await downloadImages(extract.imageUrls);
    const attributionLines = [
      `Source: ${extract.attribution.sourceName}`,
      extract.attribution.url,
      ...(extract.attribution.license
        ? [`License: ${extract.attribution.license} (https://creativecommons.org/licenses/by/4.0/)`,
           "Collected with Examini admin collector. Original exam paper by its institution."]
        : ["Collected with Examini admin collector. Original exam paper by its institution."]),
    ];
    pdf = buildPdfFromImages(
      images.map((bytes, i) => ({ bytes, label: String(i + 1) })),
      { title: metadata.title, attributionLines }
    );
  }

  const pdfUrl = await uploadToSupabase(pdf, `${slugify(metadata.title)}.pdf`);

  const submission: Submission = {
    id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: metadata.title,
    url: extract.sourceUrl,
    institution: metadata.institution,
    specialty: metadata.specialty,
    type: metadata.type,
    module: metadata.module,
    at: new Date().toISOString(),
    status: "pending",
    pdfUrl,
    year: metadata.year,
    session: metadata.session,
    variant: metadata.variant,
    hasCorrection: metadata.hasCorrection,
    sourceName: metadata.sourceName,
    collected: true,
  };
  await addSubmission(submission);
  return { preview, pdfUrl, pdfBytes: pdf.length, submission };
}
