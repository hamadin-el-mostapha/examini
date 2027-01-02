/* Vercel Blob upload (REST, server-side only).
   Uses BLOB_READ_WRITE_TOKEN injected by Vercel when the Blob store is
   linked to the project. No secret in code. Uploaded PDFs get a random
   suffix so pending (unpublished) files are not guessable; only PDFs
   whose URL is published by the admin are linked publicly. */

export function assertBlobConfigured(): string {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) {
    throw new Error(
      "Vercel Blob ما مهيأش: خاص ربط Blob store بالمشروع في Vercel (BLOB_READ_WRITE_TOKEN) — بلا بيه ما يمكنش نخزنو PDF."
    );
  }
  return token;
}

export async function uploadPdfToBlob(
  pdf: Buffer,
  fileName: string,
  prefix: "pending" | "published" = "pending"
): Promise<string> {
  const token = assertBlobConfigured();
  const safe = fileName.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "exam.pdf";
  const pathname = `${prefix}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}-${safe}`;
  const res = await fetch(`https://blob.vercel-storage.com/${pathname}`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "x-api-version": "7",
      "x-content-type": "application/pdf",
      "x-add-random-suffix": "0",
      "x-allow-overwrite": "0",
      "x-vercel-blob-access": "private",
    },
    body: new Uint8Array(pdf),
  });
  if (!res.ok) {
    throw new Error(`فشل الرفع إلى Vercel Blob (${res.status}).`);
  }
  const data = (await res.json().catch(() => ({}))) as { url?: string; pathname?: string };
  const savedPath = data.pathname || pathname;
  return `/api/pdf?path=${encodeURIComponent(savedPath)}`;
}
