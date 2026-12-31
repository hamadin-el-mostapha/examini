import { lookup } from "dns/promises";
import { isIP } from "net";
import { data } from "@/components/exam-data";
import { aiChatJson, type AiProvider } from "@/lib/ai";

/* In-site exam collector (admin only, server-side).
   - Wadifa Info URLs (…/modele-concours/<id> or …/نموذج-مباراة/<id>) use the
     official public MCP API: POST https://www.wadifa-info.com/mcp
     JSON-RPC tools/call get_exam_paper {id} -> item.images[] + metadata.
     CC BY 4.0: attribution "Source: Wadifa Info" + item URL is required and
     is carried through to the pending exam (sourceName/sourceUrl) and to a
     final attribution page inside the assembled PDF.
   - Any other URL: generic HTML extraction of page images / a direct PDF.
     Some sites (e.g. Med Learning) expose no PDF/images in HTML — that is
     reported clearly instead of failing silently.
   - Metadata classification: Groq first, Gemini fallback (lib/ai.ts,
     GROQ_API_KEY / GEMINI_API_KEY) when configured, heuristics otherwise.
   SSRF: http/https only, no credentials, default ports only, private /
   loopback / link-local / reserved IPs blocked both as literals and after
   DNS resolution, redirects re-validated, timeouts and size caps everywhere.
   (Residual risk: DNS rebinding between check and connect — fetch resolves
   again; acceptable for an admin-only tool, noted for future hardening.) */

export const MAX_PAGES = 60;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_TOTAL_IMAGE_BYTES = 48 * 1024 * 1024;
export const MAX_PDF_BYTES = 20 * 1024 * 1024;
const MAX_HTML_BYTES = 2 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 20_000;

export class CollectorError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export type ExamMetadata = {
  title: string;
  institution: string;
  specialty: string;
  type: string; // controle | efm | eff | concours
  module: string;
  year: number | null;
  session: string;
  variant: string;
  hasCorrection: boolean;
  sourceName: string;
};

export type ExtractResult = {
  kind: "wadifa" | "generic" | "pdf" | "image";
  sourceUrl: string; // canonical page URL (attribution target)
  pageTitle: string;
  text: string; // title + description sample for classification
  imageUrls: string[];
  pdfUrl?: string; // direct PDF to re-host instead of assembling images
  attribution: { sourceName: string; url: string; license?: string };
  structured: Partial<ExamMetadata>; // trustworthy fields from the source API
  warnings: string[];
};

/* ---------------- SSRF-safe fetching ---------------- */

function isPrivateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19 || b === 51)) ||
      (a === 203 && b === 0) ||
      (a === 100 && b >= 64 && b <= 127) ||
      a >= 224
    );
  }
  const lower = ip.toLowerCase();
  if (lower === "::1" || lower === "::") return true;
  if (lower.startsWith("::ffff:")) {
    const mapped = lower.slice(7);
    return isIP(mapped) === 4 ? isPrivateIp(mapped) : true;
  }
  const first = parseInt(lower.split(":")[0] || "0", 16);
  if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 unique-local
  if ((first & 0xff00) === 0xff00) return true; // multicast
  if (lower.startsWith("2001:db8:")) return true; // documentation
  return false;
}

export async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new CollectorError("الرابط غير صالح");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new CollectorError("خاص الرابط يبدا بـ http:// ولا https://");
  }
  if (url.username || url.password) throw new CollectorError("الرابط فيه معلومات دخول — ما مقبولش");
  if (url.port && url.port !== "80" && url.port !== "443") {
    throw new CollectorError("منفذ (port) غير مسموح في الرابط");
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
    host.endsWith(".internal") || host.endsWith(".home.arpa") || !host.includes(".") && isIP(host) === 0
  ) {
    throw new CollectorError("هاد المضيف (host) ما مسموحش به");
  }
  if (isIP(host)) {
    if (isPrivateIp(host)) throw new CollectorError("عنوان IP خاص/محلي ما مسموحش به");
    return url;
  }
  let addresses: { address: string }[];
  try {
    addresses = await lookup(host, { all: true, verbatim: true });
  } catch {
    throw new CollectorError(`ما قدرناش نلقاو المضيف ${host} (DNS)`, 502);
  }
  if (addresses.length === 0 || addresses.some((a) => isPrivateIp(a.address))) {
    throw new CollectorError("المضيف كيتحل لعنوان IP خاص/محلي — مرفوض");
  }
  return url;
}

type FetchResult = { status: number; contentType: string; body: Buffer; finalUrl: string };

export async function safeFetch(
  rawUrl: string,
  opts: { maxBytes: number; timeoutMs?: number; accept?: string; method?: string; jsonBody?: unknown }
): Promise<FetchResult> {
  let current = rawUrl;
  for (let hop = 0; hop <= 5; hop++) {
    const url = await assertPublicUrl(current);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? FETCH_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(url, {
        method: hop === 0 ? opts.method ?? "GET" : "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; ExaminiCollector/1.0)",
          Accept: opts.accept ?? "*/*",
          ...(opts.jsonBody !== undefined && hop === 0 ? { "Content-Type": "application/json" } : {}),
        },
        body: opts.jsonBody !== undefined && hop === 0 ? JSON.stringify(opts.jsonBody) : undefined,
        cache: "no-store",
      });
    } catch (e) {
      clearTimeout(timer);
      const aborted = e instanceof Error && e.name === "AbortError";
      throw new CollectorError(
        aborted ? "الموقع خدا وقت طويل بزاف وما جاوبش" : "ما قدرناش نتواصلو مع الموقع",
        502
      );
    }
    if ([301, 302, 303, 307, 308].includes(res.status)) {
      clearTimeout(timer);
      const location = res.headers.get("location");
      if (!location) throw new CollectorError("الموقع رجّع إعادة توجيه بلا عنوان", 502);
      current = new URL(location, url).toString();
      continue;
    }
    try {
      const declared = Number(res.headers.get("content-length") ?? 0);
      if (declared > opts.maxBytes) {
        throw new CollectorError(`الملف كبير بزاف (الحد ${Math.round(opts.maxBytes / 1024 / 1024)}MB)`);
      }
      const chunks: Buffer[] = [];
      let total = 0;
      const reader = res.body?.getReader();
      if (reader) {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > opts.maxBytes) {
            await reader.cancel().catch(() => undefined);
            throw new CollectorError(`الملف كبير بزاف (الحد ${Math.round(opts.maxBytes / 1024 / 1024)}MB)`);
          }
          chunks.push(Buffer.from(value));
        }
      }
      return {
        status: res.status,
        contentType: (res.headers.get("content-type") ?? "").toLowerCase(),
        body: Buffer.concat(chunks),
        finalUrl: url.toString(),
      };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new CollectorError("بزاف ديال إعادة التوجيه (redirects)", 502);
}

/* ---------------- Wadifa Info MCP ---------------- */

export function wadifaIdFromUrl(url: URL): number | null {
  if (!/(^|\.)wadifa-info\.com$/i.test(url.hostname)) return null;
  let path = url.pathname;
  try { path = decodeURIComponent(path); } catch { /* keep raw */ }
  const m = path.match(/\/(?:modele-concours|نموذج-مباراة)\/(\d{1,10})(?:\/|$)/);
  return m ? Number(m[1]) : null;
}

type WadifaItem = {
  id?: number; title?: string; employer?: string; specialty?: string;
  year?: number; session?: string; has_correction?: boolean; pages?: number;
  url?: string; pdf?: string; description?: string; images?: string[];
};

async function extractWadifa(id: number, fallbackUrl: string): Promise<ExtractResult> {
  const res = await safeFetch("https://www.wadifa-info.com/mcp", {
    method: "POST",
    maxBytes: MAX_HTML_BYTES,
    accept: "application/json",
    jsonBody: {
      jsonrpc: "2.0", id: 1, method: "tools/call",
      params: { name: "get_exam_paper", arguments: { id } },
    },
  });
  if (res.status !== 200) throw new CollectorError(`Wadifa Info API رجّع خطأ (${res.status})`, 502);
  let payload: { item?: WadifaItem; error?: string };
  try {
    const rpc = JSON.parse(res.body.toString("utf8")) as {
      result?: { content?: { type: string; text?: string }[]; isError?: boolean };
      error?: { message?: string };
    };
    if (rpc.error) throw new Error(rpc.error.message ?? "rpc error");
    const text = rpc.result?.content?.find((c) => c.type === "text")?.text ?? "";
    payload = JSON.parse(text) as typeof payload;
  } catch {
    throw new CollectorError("جواب Wadifa Info API ما تقراش مزيان", 502);
  }
  if (payload.error === "not_found" || !payload.item) {
    throw new CollectorError(`ما لقينا حتى امتحان برقم ${id} في Wadifa Info`, 404);
  }
  const item = payload.item;
  const imageUrls = (item.images ?? []).filter((u) => typeof u === "string" && /^https:\/\//.test(u));
  const warnings: string[] = [];
  if (imageUrls.length > MAX_PAGES) warnings.push(`الامتحان فيه ${imageUrls.length} صفحة — غادي ناخدو أول ${MAX_PAGES} فقط.`);
  const title = item.title ?? "";
  const structured: Partial<ExamMetadata> = {
    year: typeof item.year === "number" ? item.year : undefined,
    session: sessionFromText(item.session ?? "") || undefined,
    hasCorrection: Boolean(item.has_correction) || /corrig|تصحيح|éléments de correction/i.test(`${title} ${item.description ?? ""}`),
    variant: variantFromText(title) || undefined,
    specialty: matchSpecialty(`${item.specialty ?? ""} ${title}`) || undefined,
    institution: /ofppt/i.test(`${item.employer ?? ""} ${title}`) ? "OFPPT / ISTA" : undefined,
    sourceName: "Wadifa Info",
  };
  return {
    kind: "wadifa",
    sourceUrl: item.url ?? fallbackUrl,
    pageTitle: title,
    text: [title, item.specialty ?? "", item.description ?? "", item.session ?? ""].join("\n"),
    imageUrls: imageUrls.slice(0, MAX_PAGES),
    pdfUrl: imageUrls.length === 0 && item.pdf ? item.pdf : undefined,
    attribution: { sourceName: "Wadifa Info", url: item.url ?? fallbackUrl, license: "CC BY 4.0" },
    structured,
    warnings,
  };
}

export type WadifaCandidate = {
  id: number; title: string; url: string; specialty: string;
  year: number | null; pages: number | null; hasCorrection: boolean;
};

/* Official Wadifa Info MCP search (search_exam_papers). CC BY 4.0 attribution
   is carried by the collect pipeline for every collected item. */
export async function searchWadifaPapers(
  query: string,
  page = 1,
  size = 50
): Promise<{ total: number; items: WadifaCandidate[] }> {
  const res = await safeFetch("https://www.wadifa-info.com/mcp", {
    method: "POST",
    maxBytes: MAX_HTML_BYTES,
    accept: "application/json",
    jsonBody: {
      jsonrpc: "2.0", id: 1, method: "tools/call",
      params: { name: "search_exam_papers", arguments: { q: query, page, size } },
    },
  });
  if (res.status !== 200) throw new CollectorError(`Wadifa Info API رجّع خطأ (${res.status})`, 502);
  let payload: { total?: number; items?: Record<string, unknown>[]; error?: string };
  try {
    const rpc = JSON.parse(res.body.toString("utf8")) as {
      result?: { content?: { type: string; text?: string }[] };
      error?: { message?: string };
    };
    if (rpc.error) throw new Error(rpc.error.message ?? "rpc error");
    payload = JSON.parse(rpc.result?.content?.find((c) => c.type === "text")?.text ?? "{}");
  } catch {
    throw new CollectorError("جواب بحث Wadifa Info ما تقراش مزيان", 502);
  }
  const items = (payload.items ?? [])
    .filter((i) => typeof i.id === "number" && typeof i.url === "string")
    .map((i) => ({
      id: i.id as number,
      title: String(i.title ?? ""),
      url: i.url as string,
      specialty: String(i.specialty ?? ""),
      year: typeof i.year === "number" ? i.year : null,
      pages: typeof i.pages === "number" ? i.pages : null,
      hasCorrection: Boolean(i.has_correction),
    }));
  return { total: typeof payload.total === "number" ? payload.total : items.length, items };
}

/* ---------------- Generic HTML extraction ---------------- */

const decodeEntities = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
   .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ")
   .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));

function metaContent(html: string, key: string): string {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*>`, "i");
  const tag = html.match(re)?.[0] ?? "";
  return decodeEntities(tag.match(/content=["']([^"']*)["']/i)?.[1] ?? "").trim();
}

const JUNK_IMAGE = /logo|icon|sprite|avatar|banner|placeholder|loading|spinner|facebook|twitter|instagram|whatsapp|youtube|pixel|tracking|ads?[-_/]|favicon|badge|thumb(?:nail)?[-_]?small/i;

function extractGenericImages(html: string, base: URL): string[] {
  const found: string[] = [];
  const push = (raw: string | undefined, w?: number, h?: number) => {
    if (!raw) return;
    const clean = decodeEntities(raw.trim());
    if (!clean || clean.startsWith("data:") || /\.svg(\?|$)/i.test(clean) || /\.gif(\?|$)/i.test(clean)) return;
    if (!/\.(jpe?g|png|webp)(\?|#|$)/i.test(clean)) return;
    if (JUNK_IMAGE.test(clean)) return;
    if ((w && w < 200) || (h && h < 200)) return;
    try {
      const abs = new URL(clean, base).toString();
      if (!found.includes(abs)) found.push(abs);
    } catch { /* ignore bad URL */ }
  };
  for (const tag of html.match(/<img\b[^>]*>/gi) ?? []) {
    const attr = (name: string) => tag.match(new RegExp(`${name}=["']([^"']*)["']`, "i"))?.[1];
    const w = Number(attr("width")) || undefined;
    const h = Number(attr("height")) || undefined;
    const srcset = attr("srcset") ?? attr("data-srcset");
    if (srcset) {
      const candidates = srcset.split(",").map((part) => {
        const [u, size] = part.trim().split(/\s+/);
        return { u, n: parseInt(size ?? "0", 10) || 0 };
      }).sort((a, b) => b.n - a.n);
      push(candidates[0]?.u, w, h);
    }
    push(attr("src") ?? attr("data-src") ?? attr("data-lazy-src") ?? attr("data-original"), w, h);
  }
  // Linked full-size page images
  for (const m of html.matchAll(/<a\b[^>]+href=["']([^"']+\.(?:jpe?g|png|webp)(?:\?[^"']*)?)["']/gi)) {
    push(m[1]);
  }
  // Order by trailing page number when most URLs carry one
  const numbered = found.map((u) => {
    const m = u.match(/(\d{1,4})(?:\.[a-z]+)?(?:\?|#|$)/i) ?? u.match(/(\d{1,4})\.[a-z]+/i);
    return { u, n: m ? Number(m[1]) : null };
  });
  if (numbered.filter((x) => x.n !== null).length >= Math.max(2, found.length * 0.6)) {
    numbered.sort((a, b) => (a.n ?? 0) - (b.n ?? 0));
    return numbered.map((x) => x.u);
  }
  return found;
}

function extractPdfLink(html: string, base: URL): string | undefined {
  for (const m of html.matchAll(/<a\b[^>]+href=["']([^"']+\.pdf(?:\?[^"']*)?)["']/gi)) {
    try { return new URL(decodeEntities(m[1]), base).toString(); } catch { /* next */ }
  }
  return undefined;
}

async function extractGeneric(url: URL): Promise<ExtractResult> {
  const res = await safeFetch(url.toString(), {
    maxBytes: MAX_PDF_BYTES,
    accept: "text/html,application/xhtml+xml,application/pdf,image/*",
  });
  if (res.status !== 200) throw new CollectorError(`الموقع رجّع خطأ (${res.status})`, 502);
  const host = new URL(res.finalUrl).hostname.replace(/^www\./, "");
  const sourceName = host;
  const attribution = { sourceName, url: res.finalUrl };

  if (res.contentType.includes("application/pdf") || res.body.subarray(0, 5).toString("ascii") === "%PDF-") {
    return { kind: "pdf", sourceUrl: res.finalUrl, pageTitle: "", text: decodeURIComponent(url.pathname),
      imageUrls: [], pdfUrl: res.finalUrl, attribution, structured: { sourceName }, warnings: [] };
  }
  if (res.contentType.startsWith("image/")) {
    return { kind: "image", sourceUrl: res.finalUrl, pageTitle: "", text: decodeURIComponent(url.pathname),
      imageUrls: [res.finalUrl], attribution, structured: { sourceName }, warnings: [] };
  }
  if (!res.contentType.includes("html") && !res.contentType.includes("text")) {
    throw new CollectorError(`نوع محتوى غير مدعوم من الموقع (${res.contentType || "غير معروف"})`, 502);
  }
  if (res.body.length > MAX_HTML_BYTES) throw new CollectorError("صفحة HTML كبيرة بزاف");

  const charset = res.contentType.match(/charset=([\w-]+)/)?.[1] ?? "utf-8";
  let html: string;
  try { html = new TextDecoder(charset).decode(res.body); }
  catch { html = res.body.toString("utf8"); }

  const pageTitle = metaContent(html, "og:title") ||
    decodeEntities(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? "").trim();
  const description = metaContent(html, "og:description") || metaContent(html, "description");
  const textSample = decodeEntities(
    html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")
  ).slice(0, 3000);
  const base = new URL(res.finalUrl);
  const images = extractGenericImages(html, base);
  const warnings: string[] = [];
  if (images.length > MAX_PAGES) warnings.push(`لقينا ${images.length} صورة — غادي ناخدو أول ${MAX_PAGES} فقط. راجع الترتيب قبل النشر.`);

  if (images.length === 0) {
    const pdf = extractPdfLink(html, base);
    if (pdf) {
      return { kind: "pdf", sourceUrl: res.finalUrl, pageTitle,
        text: [pageTitle, description, textSample].join("\n"), imageUrls: [], pdfUrl: pdf,
        attribution, structured: { sourceName }, warnings };
    }
    if (/med[- ]?learning|medecine|medical/i.test(host)) {
      throw new CollectorError(
        "هاد الموقع (Med Learning) ما كيعرض حتى PDF ولا صور مباشرة في HTML — العارض محمي/كيخدم بـ JavaScript، فالجمع التلقائي ما ممكنش من هنا. الحل: نزّل PDF بنفسك ورفعو من «رفع ملف PDF» في لوحة التحكم، أو عطي رابط مباشر لملف PDF/صورة.",
        422
      );
    }
    throw new CollectorError(
      "ما لقينا حتى صورة صفحة ولا رابط PDF في هاد الصفحة (يمكن المحتوى كيتحمّل بـ JavaScript ولا محمي). جرّب رابط مباشر لـ PDF/صورة، أو رفع PDF يدوياً من لوحة التحكم.",
      422
    );
  }
  return { kind: "generic", sourceUrl: res.finalUrl, pageTitle,
    text: [pageTitle, description, textSample].join("\n"),
    imageUrls: images.slice(0, MAX_PAGES), attribution,
    structured: { sourceName }, warnings };
}

export async function extractFromUrl(rawUrl: string): Promise<ExtractResult> {
  const url = await assertPublicUrl(rawUrl.trim());
  const wadifaId = wadifaIdFromUrl(url);
  if (wadifaId !== null) return extractWadifa(wadifaId, url.toString());
  return extractGeneric(url);
}

/* ---------------- Classification ---------------- */

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[-_/]+/g, " ").replace(/\s+/g, " ").trim();

export function sessionFromText(text: string): string {
  const months: [RegExp, string][] = [
    [/janvier|يناير/i, "يناير"], [/février|fevrier|فبراير/i, "فبراير"],
    [/mars|مارس/i, "مارس"], [/avril|أبريل|ابريل/i, "أبريل"],
    [/\bmai\b|ماي/i, "ماي"], [/juin|يونيو/i, "يونيو"],
    [/juillet|يوليوز/i, "يوليوز"], [/septembre|شتنبر/i, "شتنبر"],
    [/octobre|أكتوبر|اكتوبر/i, "أكتوبر"], [/novembre|نونبر/i, "نونبر"],
    [/décembre|decembre|دجنبر/i, "دجنبر"],
  ];
  for (const [re, label] of months) if (re.test(text)) return label;
  return "";
}

export function variantFromText(text: string): string {
  const m = text.match(/variante?\s*[:#]?\s*(\d{1,2})/i) ?? text.match(/\bV\s?(\d{1,2})\b/);
  return m ? `V${m[1]}` : "";
}

const SPECIALTY_KEYWORDS: [RegExp, string][] = [
  [/developpement digital.*(web|full stack)|digital.*web/i, "Développement Digital — Web Full Stack"],
  [/developpement digital.*(mobile|applications mobiles)|digital.*mobile/i, "Développement Digital — Applications Mobiles"],
  [/developpement digital/i, "Développement Digital"],
  [/reseaux informatiques|techniques des reseaux/i, "Techniques des Réseaux Informatiques"],
  [/infrastructure digitale/i, "Infrastructure Digitale"],
  [/commerce et marketing|gestion.*commerce/i, "Gestion — Commerce et Marketing"],
  [/comptabilite|comptable/i, "Gestion — Comptabilité et Finance"],
  [/electronique|automatisme|robotique/i, "Génie Électrique — Électronique, Automatisme et Robotique"],
  [/electromecanique/i, "Génie Électrique — Électromécanique des Systèmes Automatisés"],
  [/batiment|travaux publics|genie civil/i, "Bâtiment et Travaux Publics"],
  [/mecanique|fabrication/i, "Mécanique / Fabrication"],
  [/hotellerie|tourisme/i, "Hôtellerie et Tourisme"],
  [/sante|infirmier|aide soignant/i, "Santé et Action Sociale"],
  [/agriculture|agroalimentaire/i, "Agriculture et Agroalimentaire"],
  [/textile|habillement/i, "Textile et Habillement"],
];

export function matchSpecialty(text: string): string {
  const n = norm(text);
  // Specific keyword patterns first (e.g. "Développement Digital option Web"
  // -> "Développement Digital — Web Full Stack", not the shorter parent name)
  for (const [re, specialty] of SPECIALTY_KEYWORDS) if (re.test(n)) return specialty;
  const known = [...data.specialties, ...data.cmcSpecialties.map((c) => c.name)];
  // Longest known specialty contained in the text wins
  return known.filter((s) => n.includes(norm(s))).sort((a, b) => b.length - a.length)[0] ?? "";
}

export function typeFromText(text: string): string {
  const n = norm(text);
  if (/examen de fin de formation|\beff\b|امتحان نهاية التكوين/.test(n)) return "eff";
  if (/examen de fin de module|\befm\b|امتحان نهاية الوحدة/.test(n)) return "efm";
  if (/controle|فرض|فروض/.test(n)) return "controle";
  if (/concours|مباراة|ولوج/.test(n)) return "concours";
  return "efm";
}

function institutionFromText(text: string): string {
  const n = norm(text);
  if (/\bensa\b|ecole nationale des sciences appliquees/.test(n)) return "ENSA";
  if (/\bcmc\b|cite des metiers/.test(n)) return "CMC";
  if (/universite|faculte|fsjes|fst\b|الجامعة|كلية/.test(n)) return "الجامعة / الكليات";
  if (/ofppt|\bista\b|formation professionnelle/.test(n)) return "OFPPT / ISTA";
  return "";
}

const TYPE_PREFIX: Record<string, string> = {
  eff: "EFF", efm: "EFM", controle: "Contrôle", concours: "Concours",
};

export function heuristicMetadata(extract: ExtractResult): ExamMetadata {
  const text = extract.text;
  const type = typeFromText(text);
  const specialty = matchSpecialty(text);
  const module = text.match(/\bM\s?(\d{3})\b/i)?.[0].replace(/\s/g, "").toUpperCase() ?? "";
  const yearMatch = text.match(/\b(20\d{2})\b/);
  const cleanTitle = extract.pageTitle.replace(/\s+/g, " ").trim().slice(0, 160);
  const builtTitle = specialty
    ? `${TYPE_PREFIX[type]} ${specialty}${module ? ` ${module}` : ""}`
    : "";
  return {
    title: builtTitle || cleanTitle || "امتحان مجموع من رابط",
    institution: institutionFromText(text),
    specialty,
    type,
    module,
    year: yearMatch ? Number(yearMatch[1]) : null,
    session: sessionFromText(text),
    variant: variantFromText(text),
    hasCorrection: /corrig|تصحيح|correction/i.test(text),
    sourceName: extract.attribution.sourceName,
  };
}

async function aiMetadata(
  extract: ExtractResult
): Promise<{ data: Partial<ExamMetadata>; provider: AiProvider } | null> {
  const specialties = [...new Set([...data.specialties, ...data.cmcSpecialties.map((c) => c.name)])];
  try {
    const { content, provider } = await aiChatJson(
      [
        "Tu classes des examens marocains (OFPPT/ISTA, CMC, université, ENSA) pour le site Examini.",
        "Réponds UNIQUEMENT avec un objet JSON valide :",
        '{"title":"titre court ex: EFF Développement Digital — Web Full Stack","institution":"OFPPT / ISTA|CMC|الجامعة / الكليات|ENSA|","specialty":"une valeur EXACTE de la liste ou \"\"","type":"controle|efm|eff|concours","module":"ex M204 ou \"\"","year":2025,"session":"mois en arabe ex يونيو ou \"\"","variant":"V1 ou \"\"","hasCorrection":true}',
        `Spécialités autorisées : ${specialties.join(" | ")}`,
        "N'invente rien : champ inconnu = chaîne vide (year = null).",
      ].join("\n"),
      `URL : ${extract.sourceUrl}\nTitre de la page : ${extract.pageTitle}\nTexte :\n${extract.text.slice(0, 4000)}`,
      { maxTokens: 500, temperature: 0.1, timeoutMs: 15_000 }
    );
    const parsed = JSON.parse(content) as Record<string, unknown>;
    const str = (v: unknown, max = 160) => (typeof v === "string" ? v.trim().slice(0, max) : "");
    const specialty = str(parsed.specialty);
    const year = Number(parsed.year);
    return {
      provider,
      data: {
        title: str(parsed.title) || undefined,
        institution: ["OFPPT / ISTA", "CMC", "الجامعة / الكليات", "ENSA"].includes(str(parsed.institution))
          ? str(parsed.institution) : undefined,
        specialty: specialties.includes(specialty) ? specialty : undefined,
        type: ["controle", "efm", "eff", "concours"].includes(str(parsed.type)) ? str(parsed.type) : undefined,
        module: /^M\d{3}$/i.test(str(parsed.module)) ? str(parsed.module).toUpperCase() : undefined,
        year: Number.isFinite(year) && year >= 1990 && year <= 2100 ? year : undefined,
        session: str(parsed.session, 30) || undefined,
        variant: /^V\d{1,2}$/i.test(str(parsed.variant)) ? str(parsed.variant).toUpperCase() : undefined,
        hasCorrection: typeof parsed.hasCorrection === "boolean" ? parsed.hasCorrection : undefined,
      },
    };
  } catch {
    return null;
  }
}

export async function classifyMetadata(
  extract: ExtractResult
): Promise<{ metadata: ExamMetadata; classification: AiProvider | "heuristics" }> {
  const base = heuristicMetadata(extract);
  const ai = await aiMetadata(extract);
  const merged: ExamMetadata = { ...base };
  if (ai) {
    for (const [k, v] of Object.entries(ai.data)) {
      if (v !== undefined && v !== "") (merged as Record<string, unknown>)[k] = v;
    }
  }
  // Structured source fields (Wadifa API) are the most trustworthy
  for (const [k, v] of Object.entries(extract.structured)) {
    if (v !== undefined && v !== "") (merged as Record<string, unknown>)[k] = v;
  }
  if (!merged.title) merged.title = base.title;
  return { metadata: merged, classification: ai ? ai.provider : "heuristics" };
}

/* ---------------- Downloading pages ---------------- */

export async function downloadImages(urls: string[]): Promise<Buffer[]> {
  const results: Buffer[] = new Array(urls.length);
  let total = 0;
  let next = 0;
  async function worker() {
    while (next < urls.length) {
      const i = next++;
      const res = await safeFetch(urls[i], { maxBytes: MAX_IMAGE_BYTES, accept: "image/*" });
      if (res.status !== 200) throw new CollectorError(`فشل تحميل الصفحة ${i + 1} (${res.status})`, 502);
      total += res.body.length;
      if (total > MAX_TOTAL_IMAGE_BYTES) throw new CollectorError("حجم الصور كامل كبير بزاف (الحد 48MB)");
      results[i] = res.body;
    }
  }
  await Promise.all(Array.from({ length: Math.min(5, urls.length) }, worker));
  return results;
}

export async function downloadPdf(url: string): Promise<Buffer> {
  const res = await safeFetch(url, { maxBytes: MAX_PDF_BYTES, accept: "application/pdf" });
  if (res.status !== 200) throw new CollectorError(`فشل تحميل PDF (${res.status})`, 502);
  if (res.body.subarray(0, 5).toString("ascii") !== "%PDF-") {
    throw new CollectorError("الملف اللي تحمّل ماشي PDF صالح", 502);
  }
  return res.body;
}
