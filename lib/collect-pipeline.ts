import {
  CollectorError, classifyMetadata, downloadImages, downloadPdf,
  extractFromUrl, type ExamMetadata, type ExtractResult,
} from "@/lib/collector";
import { buildPdfFromImages } from "@/lib/pdf";
import { addSubmission, type Submission } from "@/lib/store";
import { assertBlobConfigured, uploadPdfToBlob } from "@/lib/blob";

/* Shared collect pipeline used by the manual-URL flow and the batch
   search/collect flow: extract -> classify -> (review overrides) ->
   download pages -> assemble PDF -> Vercel Blob (pending/) ->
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

export function assertBlobStorageConfigured() {
  try { assertBlobConfigured(); } catch (e) {
    throw new CollectorError(e instanceof Error ? e.message : "Vercel Blob ما مهيأش", 501);
  }
}

async function uploadToBlob(pdf: Buffer, fileName: string): Promise<string> {
  try { return await uploadPdfToBlob(pdf, fileName, "pending"); } catch (e) {
    throw new CollectorError(e instanceof Error ? e.message : "فشل الرفع إلى Vercel Blob", 502);
  }
}

export async function collectToPending(
  url: string,
  overrides: Partial<ExamMetadata> = {}
): Promise<{ preview: CollectPreview; pdfUrl: string; pdfBytes: number; submission: Submission }> {
  assertBlobStorageConfigured(); // fail fast before downloading anything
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

  const pdfUrl = await uploadToBlob(pdf, `${slugify(metadata.title)}.pdf`);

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
