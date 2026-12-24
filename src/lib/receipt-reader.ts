// Reads a receipt (PDF or photo) on the phone itself, for free, and pulls out amount, date, number and client.
// PDFs from receipt apps (חשבונית ירוקה, iCount, ...) carry their text, so pdf.js reads it directly.
// Photos and scanned PDFs go through tesseract.js (the same free engine as the screenshot reader).
// Nothing is sent anywhere for reading.

import { createWorker, type Worker } from "tesseract.js";

export type ReceiptData = {
  amount: number | null;
  issued_on: string | null; // YYYY-MM-DD
  number: string | null;
  client: string | null;
};

const TESS = `/tesseract/${process.env.NEXT_PUBLIC_TESSERACT_VERSION}`;
const PDFJS = `/pdfjs/${process.env.NEXT_PUBLIC_PDFJS_VERSION}`;

let ocrWorker: Promise<Worker> | null = null;
const ocr = () =>
  (ocrWorker ??= createWorker(["heb", "eng"], 1, {
    workerPath: `${TESS}/worker.min.js`,
    corePath: `${TESS}/core`,
    langPath: `${TESS}/lang`,
  }));

async function pdfjs() {
  const lib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  lib.GlobalWorkerOptions.workerSrc = `${PDFJS}/pdf.worker.min.mjs`;
  return lib;
}

export async function readReceipt(file: File): Promise<ReceiptData> {
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  const text = isPdf ? await pdfText(file) : await imageText(await createImageBitmap(file));
  return parseReceipt(text);
}

/** Text of every page, one line per row. A PDF with no text (a scan) is rendered and read with OCR. */
async function pdfText(file: File): Promise<string> {
  const lib = await pdfjs();
  const doc = await lib.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: `${PDFJS}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${PDFJS}/standard_fonts/`,
  }).promise;
  try {
    const out: string[] = [];
    for (let p = 1; p <= Math.min(doc.numPages, 3); p++) {
      const page = await doc.getPage(p);
      const content = await page.getTextContent();
      // group text pieces into rows by their height on the page
      const rows = new Map<number, { x: number; s: string }[]>();
      for (const it of content.items) {
        if (!("str" in it) || !it.str.trim()) continue;
        const y = Math.round(it.transform[5] / 3);
        const row = rows.get(y) ?? [];
        row.push({ x: it.transform[4], s: it.str });
        rows.set(y, row);
      }
      const lines = [...rows.entries()]
        .sort((a, b) => b[0] - a[0])
        .map(([, row]) => {
          const rtl = row.some((r) => /[\u0590-\u05FF]/.test(r.s));
          return row
            .sort((a, b) => (rtl ? b.x - a.x : a.x - b.x))
            .map((r) => r.s)
            .join(" ");
        });
      out.push(...lines);
    }
    const text = out.join("\n");
    if (/\d/.test(text)) return text;
    // scanned PDF: draw the first page and read it like a photo
    const page = await doc.getPage(1);
    const vp = page.getViewport({ scale: 2 });
    const c = document.createElement("canvas");
    c.width = vp.width;
    c.height = vp.height;
    await page.render({ canvas: c, canvasContext: c.getContext("2d")!, viewport: vp }).promise;
    return imageText(c);
  } finally {
    doc.destroy();
  }
}

async function imageText(img: ImageBitmap | HTMLCanvasElement): Promise<string> {
  const scale = Math.min(2, 2000 / img.width);
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  // grayscale; a dark screenshot becomes dark text on light
  const px = ctx.getImageData(0, 0, c.width, c.height);
  const d = px.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const dark = sum / (d.length / 4) < 110;
  for (let i = 0; i < d.length; i += 4) {
    let y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    if (dark) y = 255 - y;
    d[i] = d[i + 1] = d[i + 2] = y;
  }
  ctx.putImageData(px, 0, 0);
  const w = await ocr().catch((e) => {
    ocrWorker = null;
    throw e;
  });
  const { data } = await w.recognize(c);
  return data.text;
}

/** Start loading the OCR engine (when the picker opens), so a photo is read sooner. */
export function warmUpReceipts(): void {
  ocr().catch(() => (ocrWorker = null));
}

// ---------- parsing ----------

const rev = (s: string) => [...s].reverse().join("");
/** Hebrew in some PDFs comes out in reverse order: test a pattern both ways. */
const has = (line: string, re: RegExp) => re.test(line) || re.test(rev(line));

const TOTAL = /סה["״'׳]?\s?כ|סך\s*ה?כו?ל|לתשלום|total/i;
const SUM = /סכום|שולם|תקבול/;
const DATE_LABEL = /תאריך|date/i;

/** Money amounts in a line: "1,250.50" -> 1250.5. Dates, phone numbers and long ids are skipped. */
function amounts(line: string): number[] {
  const clean = line
    .replace(/\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/g, " ") // dates
    .replace(/\d+(?:\.\d+)?\s*%/g, " "); // percents
  const out: number[] = [];
  for (const m of clean.matchAll(/(?<![\d.,])\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?(?![\d,])|(?<![\d.,])\d{1,6}(?:\.\d{1,2})?(?![\d.,])/g)) {
    const n = parseFloat(m[0].replace(/,/g, ""));
    if (n > 0 && n < 1_000_000) out.push(n);
  }
  return out;
}

function parseAmount(lines: string[]): number | null {
  // 1) lines that say total (סה"כ / לתשלום), then 2) sum (סכום / שולם): the biggest amount on them
  for (const re of [TOTAL, SUM]) {
    const found: number[] = [];
    lines.forEach((l, i) => {
      if (!has(l, re)) return;
      let a = amounts(l);
      if (!a.length && lines[i + 1]) a = amounts(lines[i + 1]); // number on the next row
      found.push(...a);
    });
    if (found.length) return Math.max(...found);
  }
  // 3) any amount next to ₪, then 4) any amount with agorot
  const shekel = lines.filter((l) => /₪|ש["״]?ח|nis|ils/i.test(l)).flatMap(amounts);
  if (shekel.length) return Math.max(...shekel);
  const cents = lines.flatMap((l) => [...l.matchAll(/\d[\d,]*\.\d{2}(?!\d)/g)].map((m) => parseFloat(m[0].replace(/,/g, ""))));
  return cents.length ? Math.max(...cents) : null;
}

function parseDate(lines: string[]): string | null {
  const pick = (l: string) => {
    for (const m of l.matchAll(/(?<!\d)(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})(?!\d)/g)) {
      const d = +m[1];
      const mo = +m[2];
      let y = +m[3];
      if (y < 100) y += 2000;
      if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12 && y >= 2015 && y <= 2100) {
        return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      }
    }
    return null;
  };
  for (const l of lines) if (has(l, DATE_LABEL)) {
    const d = pick(l);
    if (d) return d;
  }
  for (const l of lines) {
    const d = pick(l);
    if (d) return d;
  }
  return null;
}

function parseNumber(lines: string[]): string | null {
  for (const l of lines) {
    for (const s of [l, rev(l)]) {
      const m = s.match(/(?:קבלה|מסמך)[^\d\n]{0,12}?(\d{3,10})/);
      if (m) return s === l ? m[1] : rev(m[1]);
    }
  }
  return null;
}

const CLIENTS: [RegExp, string][] = [
  [/וולט|wolt/i, "וולט"],
  [/תן\s*ביס|10\s*bis|tenbis/i, "תן ביס"],
  [/משלוחה|mishloha/i, "משלוחה"],
];

function parseClient(text: string, lines: string[]): string | null {
  const flipped = rev(text);
  for (const [re, name] of CLIENTS) if (re.test(text) || re.test(flipped)) return name;
  for (const l of lines) {
    const m = l.match(/(?:לכבוד|שם\s*הלקוח|לקוח)\s*:?\s*(.{2,40})/);
    if (m) return m[1].replace(/\s+/g, " ").trim();
  }
  return null;
}

export function parseReceipt(text: string): ReceiptData {
  const lines = text
    .split(/\n+/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  return {
    amount: parseAmount(lines),
    issued_on: parseDate(lines),
    number: parseNumber(lines),
    client: parseClient(text, lines),
  };
}
