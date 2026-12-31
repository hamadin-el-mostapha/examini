import { deflateSync, inflateSync } from "zlib";

/* Minimal server-side PDF builder (no dependencies).
   - JPEG pages are embedded as-is (DCTDecode passthrough).
   - PNG pages are decoded (zlib + unfilter) and re-embedded FlateDecode,
     with an SMask when the PNG has real transparency.
   - Other formats (WebP/GIF/…) throw a clear error: convert to JPG/PNG first.
   Pages are fitted onto A4 keeping aspect ratio. An optional final
   attribution page (plain text) is appended when lines are provided. */

export type PdfPageInput = { bytes: Buffer; label: string };

const A4 = { w: 595.28, h: 841.89 };
const MARGIN = 24;
const MAX_DIM = 12000;
const MAX_PIXELS = 60_000_000;

type ImageXObject = {
  width: number;
  height: number;
  colorSpace: "DeviceGray" | "DeviceRGB" | "DeviceCMYK";
  filter: "DCTDecode" | "FlateDecode";
  data: Buffer;
  decodeArray?: string;
  alpha?: { width: number; height: number; data: Buffer };
};

function checkDims(width: number, height: number, label: string) {
  if (!width || !height || width > MAX_DIM || height > MAX_DIM || width * height > MAX_PIXELS) {
    throw new Error(`أبعاد الصورة غير صالحة أو كبيرة بزاف (${label}: ${width}x${height})`);
  }
}

/* ---------- JPEG ---------- */
function parseJpeg(bytes: Buffer, label: string): ImageXObject {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error(`الملف ماشي JPEG صالح (${label})`);
  }
  let off = 2;
  while (off + 4 <= bytes.length) {
    if (bytes[off] !== 0xff) break;
    const marker = bytes[off + 1];
    if (marker === 0xd9 || marker === 0xda) break; // EOI / SOS: no SOF found
    const len = bytes.readUInt16BE(off + 2);
    if (len < 2) break;
    // SOF0/1/2 (baseline, extended, progressive) — not DHT(C4)/JPG(C8)/DAC(CC)
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      const height = bytes.readUInt16BE(off + 5);
      const width = bytes.readUInt16BE(off + 7);
      const components = bytes[off + 9];
      checkDims(width, height, label);
      if (components === 1) return { width, height, colorSpace: "DeviceGray", filter: "DCTDecode", data: bytes };
      if (components === 3) return { width, height, colorSpace: "DeviceRGB", filter: "DCTDecode", data: bytes };
      if (components === 4) {
        // Adobe CMYK JPEGs are inverted
        return { width, height, colorSpace: "DeviceCMYK", filter: "DCTDecode", data: bytes, decodeArray: "[1 0 1 0 1 0 1 0]" };
      }
      throw new Error(`JPEG بعدد مكوّنات غير مدعوم (${label}: ${components})`);
    }
    off += 2 + len;
  }
  throw new Error(`ما قدرناش نقراو أبعاد JPEG (${label})`);
}

/* ---------- PNG ---------- */
function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

function parsePng(bytes: Buffer, label: string): ImageXObject {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 8 || sig.some((b, i) => bytes[i] !== b)) {
    throw new Error(`الملف ماشي PNG صالح (${label})`);
  }
  let width = 0, height = 0, bitDepth = 8, colorType = 2, interlace = 0;
  let palette: Buffer | null = null;
  let trns: Buffer | null = null;
  const idat: Buffer[] = [];
  let off = 8;
  while (off + 12 <= bytes.length) {
    const len = bytes.readUInt32BE(off);
    const type = bytes.toString("ascii", off + 4, off + 8);
    const data = bytes.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      bitDepth = data[8]; colorType = data[9]; interlace = data[12];
    } else if (type === "PLTE") palette = Buffer.from(data);
    else if (type === "tRNS") trns = Buffer.from(data);
    else if (type === "IDAT") idat.push(Buffer.from(data));
    else if (type === "IEND") break;
    off += 12 + len;
  }
  checkDims(width, height, label);
  if (interlace === 1) throw new Error(`PNG متداخل (interlaced) غير مدعوم، حوّلو لـ JPEG (${label})`);
  const channels = colorType === 0 || colorType === 3 ? 1 : colorType === 2 ? 3 : colorType === 4 ? 2 : colorType === 6 ? 4 : 0;
  if (!channels) throw new Error(`نوع ألوان PNG غير مدعوم (${label}: ${colorType})`);
  if (![1, 2, 4, 8, 16].includes(bitDepth) || (bitDepth < 8 && colorType !== 0 && colorType !== 3)) {
    throw new Error(`عمق ألوان PNG غير مدعوم (${label}: ${bitDepth} bits)`);
  }
  if (colorType === 3 && !palette) throw new Error(`PNG بلا لوحة ألوان (${label})`);

  const raw = inflateSync(Buffer.concat(idat), { maxOutputLength: MAX_PIXELS * 4 + height * 2 });
  const rowBytes = Math.ceil((width * channels * bitDepth) / 8);
  const bpp = Math.max(1, Math.ceil((channels * bitDepth) / 8));
  if (raw.length < height * (rowBytes + 1)) throw new Error(`بيانات PNG ناقصة (${label})`);

  // Unfilter scanlines
  const rows: Buffer[] = [];
  let prev = Buffer.alloc(rowBytes);
  for (let y = 0; y < height; y++) {
    const start = y * (rowBytes + 1);
    const filter = raw[start];
    const row = Buffer.from(raw.subarray(start + 1, start + 1 + rowBytes));
    for (let x = 0; x < rowBytes; x++) {
      const a = x >= bpp ? row[x - bpp] : 0;
      const b = prev[x];
      const c = x >= bpp ? prev[x - bpp] : 0;
      if (filter === 1) row[x] = (row[x] + a) & 0xff;
      else if (filter === 2) row[x] = (row[x] + b) & 0xff;
      else if (filter === 3) row[x] = (row[x] + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) row[x] = (row[x] + paeth(a, b, c)) & 0xff;
      else if (filter !== 0) throw new Error(`فلتر PNG غير معروف (${label})`);
    }
    rows.push(row);
    prev = row;
  }

  // Expand samples to 8-bit per channel
  const sample = (row: Buffer, index: number): number => {
    if (bitDepth === 8) return row[index];
    if (bitDepth === 16) return row[index * 2];
    const bitPos = index * bitDepth;
    const byte = row[Math.floor(bitPos / 8)];
    const shift = 8 - bitDepth - (bitPos % 8);
    const v = (byte >> shift) & ((1 << bitDepth) - 1);
    return Math.round((v / ((1 << bitDepth) - 1)) * 255);
  };

  const isGray = colorType === 0 || colorType === 4;
  const outChannels = isGray ? 1 : 3;
  const pixels = Buffer.alloc(width * height * outChannels);
  const alpha = Buffer.alloc(width * height, 255);
  let hasAlpha = false;
  for (let y = 0; y < height; y++) {
    const row = rows[y];
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      if (colorType === 0) {
        pixels[p] = sample(row, x);
      } else if (colorType === 4) {
        pixels[p] = sample(row, x * 2);
        alpha[p] = sample(row, x * 2 + 1);
        if (alpha[p] !== 255) hasAlpha = true;
      } else if (colorType === 2 || colorType === 6) {
        pixels[p * 3] = sample(row, x * channels);
        pixels[p * 3 + 1] = sample(row, x * channels + 1);
        pixels[p * 3 + 2] = sample(row, x * channels + 2);
        if (colorType === 6) {
          alpha[p] = sample(row, x * 4 + 3);
          if (alpha[p] !== 255) hasAlpha = true;
        }
      } else {
        // palette (index is not scaled: read raw index)
        let idx: number;
        if (bitDepth === 8) idx = row[x];
        else {
          const bitPos = x * bitDepth;
          idx = (row[Math.floor(bitPos / 8)] >> (8 - bitDepth - (bitPos % 8))) & ((1 << bitDepth) - 1);
        }
        const pal = palette as Buffer;
        pixels[p * 3] = pal[idx * 3] ?? 0;
        pixels[p * 3 + 1] = pal[idx * 3 + 1] ?? 0;
        pixels[p * 3 + 2] = pal[idx * 3 + 2] ?? 0;
        if (trns && idx < trns.length) {
          alpha[p] = trns[idx];
          if (alpha[p] !== 255) hasAlpha = true;
        }
      }
    }
  }
  return {
    width, height,
    colorSpace: isGray ? "DeviceGray" : "DeviceRGB",
    filter: "FlateDecode",
    data: deflateSync(pixels, { level: 6 }),
    alpha: hasAlpha ? { width, height, data: deflateSync(alpha, { level: 6 }) } : undefined,
  };
}

export function sniffImageKind(bytes: Buffer): "jpeg" | "png" | "webp" | "gif" | "pdf" | "unknown" {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "webp";
  if (bytes.length >= 6 && bytes.toString("ascii", 0, 3) === "GIF") return "gif";
  if (bytes.length >= 5 && bytes.toString("ascii", 0, 5) === "%PDF-") return "pdf";
  return "unknown";
}

function toXObject(page: PdfPageInput): ImageXObject {
  const kind = sniffImageKind(page.bytes);
  if (kind === "jpeg") return parseJpeg(page.bytes, page.label);
  if (kind === "png") return parsePng(page.bytes, page.label);
  throw new Error(
    `صيغة صورة غير مدعومة في الصفحة ${page.label} (${kind}). المدعوم: JPEG وPNG — حوّل الصور أو رفع PDF يدوياً من لوحة التحكم.`
  );
}

/* ---------- PDF assembly ---------- */
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
const asciiOnly = (s: string) => s.replace(/[^\x20-\x7e]/g, "?");
const utf16beHex = (s: string) => {
  const buf = Buffer.alloc(2 + s.length * 2);
  buf[0] = 0xfe; buf[1] = 0xff;
  for (let i = 0; i < s.length; i++) buf.writeUInt16BE(s.charCodeAt(i), 2 + i * 2);
  return `<${buf.toString("hex")}>`;
};

export function buildPdfFromImages(
  pages: PdfPageInput[],
  opts: { title?: string; attributionLines?: string[] } = {}
): Buffer {
  if (pages.length === 0) throw new Error("ما كاينة حتى صفحة باش يتصايب PDF");
  const images = pages.map(toXObject);
  const attribution = (opts.attributionLines ?? []).map(asciiOnly).filter(Boolean);

  const objects: Buffer[] = [];
  const addObject = (body: Buffer | string): number => {
    objects.push(typeof body === "string" ? Buffer.from(body, "latin1") : body);
    return objects.length; // 1-based object number
  };
  const streamObject = (dict: string, data: Buffer): Buffer =>
    Buffer.concat([
      Buffer.from(`<< ${dict} /Length ${data.length} >>\nstream\n`, "latin1"),
      data,
      Buffer.from("\nendstream", "latin1"),
    ]);

  // Reserve: 1 Catalog, 2 Pages, 3 Font — filled after page objects are known.
  objects.push(Buffer.alloc(0), Buffer.alloc(0), Buffer.alloc(0));
  const pageObjectNumbers: number[] = [];

  for (const img of images) {
    let smaskRef = "";
    if (img.alpha) {
      const n = addObject(streamObject(
        `/Type /XObject /Subtype /Image /Width ${img.alpha.width} /Height ${img.alpha.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode`,
        img.alpha.data
      ));
      smaskRef = ` /SMask ${n} 0 R`;
    }
    const imageRef = addObject(streamObject(
      `/Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /${img.colorSpace} /BitsPerComponent 8 /Filter /${img.filter}` +
        (img.decodeArray ? ` /Decode ${img.decodeArray}` : "") + smaskRef,
      img.data
    ));
    const availW = A4.w - MARGIN * 2;
    const availH = A4.h - MARGIN * 2;
    const scale = Math.min(availW / img.width, availH / img.height);
    const w = img.width * scale;
    const h = img.height * scale;
    const x = (A4.w - w) / 2;
    const y = (A4.h - h) / 2;
    const content = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /Im0 Do Q`;
    const contentRef = addObject(streamObject("", Buffer.from(content, "latin1")));
    const pageRef = addObject(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] ` +
      `/Resources << /XObject << /Im0 ${imageRef} 0 R >> >> /Contents ${contentRef} 0 R >>`
    );
    pageObjectNumbers.push(pageRef);
  }

  if (attribution.length > 0) {
    const wrapped: string[] = [];
    for (const line of attribution) {
      let rest = line;
      while (rest.length > 92) {
        let cut = rest.lastIndexOf(" ", 92);
        if (cut < 40) cut = 92;
        wrapped.push(rest.slice(0, cut));
        rest = rest.slice(cut).trimStart();
      }
      wrapped.push(rest);
    }
    const textOps = wrapped
      .map((line, i) => `BT /F1 ${i === 0 ? 16 : 11} Tf 48 ${A4.h - 90 - i * 20} Td (${esc(line)}) Tj ET`)
      .join("\n");
    const contentRef = addObject(streamObject("", Buffer.from(textOps, "latin1")));
    const pageRef = addObject(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.w} ${A4.h}] ` +
      `/Resources << /Font << /F1 3 0 R >> >> /Contents ${contentRef} 0 R >>`
    );
    pageObjectNumbers.push(pageRef);
  }

  objects[0] = Buffer.from("<< /Type /Catalog /Pages 2 0 R >>", "latin1");
  objects[1] = Buffer.from(
    `<< /Type /Pages /Kids [${pageObjectNumbers.map((n) => `${n} 0 R`).join(" ")}] /Count ${pageObjectNumbers.length} >>`,
    "latin1"
  );
  objects[2] = Buffer.from("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>", "latin1");

  const infoRef = addObject(
    `<< /Title ${utf16beHex(opts.title ?? "Examini")} /Producer (Examini collector) >>`
  );

  const chunks: Buffer[] = [Buffer.from("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n", "latin1")];
  let offset = chunks[0].length;
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(offset);
    const chunk = Buffer.concat([
      Buffer.from(`${i + 1} 0 obj\n`, "latin1"),
      body,
      Buffer.from("\nendobj\n", "latin1"),
    ]);
    chunks.push(chunk);
    offset += chunk.length;
  });
  const xrefPos = offset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) xref += `${String(o).padStart(10, "0")} 00000 n \n`;
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${infoRef} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  chunks.push(Buffer.from(xref, "latin1"));
  return Buffer.concat(chunks);
}
