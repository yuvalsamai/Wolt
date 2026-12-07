// Reads an end-of-shift screenshot (Wolt "הנתונים שלך") in the browser, for free, with tesseract.js.
// Nothing is uploaded: the engine and language files are served from /tesseract on our own site.
import { createWorker, PSM, type Worker } from "tesseract.js";

/** Numbers read from the screenshot. null = not found. */
export type ScreenshotData = {
  date_from: string | null; // YYYY-MM-DD
  date_to: string | null;
  deliveries: number | null;
  km: number | null;
  total: number | null; // payment incl. tips
  earnings: number | null; // payment without tips
  tips: number | null;
};

const BASE = "/tesseract";
const workerOpts = { workerPath: `${BASE}/worker.min.js`, corePath: `${BASE}/core`, langPath: `${BASE}/lang` };

let hebWorker: Promise<Worker> | null = null;
let numWorker: Promise<Worker> | null = null;
const heb = () => (hebWorker ??= createWorker("heb", 1, workerOpts));
const nums = () =>
  (numWorker ??= createWorker("eng", 1, workerOpts).then(async (w) => {
    // No digit whitelist: then the unit (ק"מ, ₪) would be misread as a digit. We pick the number out after.
    await w.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
    return w;
  }));

/** Light text on a dark screen is hard for OCR: make it black on white, high contrast. */
function prepare(img: ImageBitmap): HTMLCanvasElement {
  const scale = Math.min(2, 1600 / img.width);
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const px = ctx.getImageData(0, 0, c.width, c.height);
  const d = px.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const dark = sum / (d.length / 4) < 128;
  for (let i = 0; i < d.length; i += 4) {
    let y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    if (dark) y = 255 - y;
    const v = y < 170 ? 0 : 255; // gray text on dark becomes black on white
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(px, 0, 0);
  return c;
}

function crop(src: HTMLCanvasElement, x: number, y: number, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  const pad = 20;
  c.width = w + pad * 2;
  c.height = h + pad * 2;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(src, x, y, w, h, pad, pad, w, h);
  return c;
}

/** The longest number in the text, e.g. "p\"n 52.3" -> 52.3, "1,250.50" -> 1250.5 */
/**
 * Left edge (in px) of the number in a row crop, skipping a unit to its left ("ק״מ 52.3", "₪ 350.25").
 * The unit and the number are split by the widest run of empty columns.
 */
function numberStart(c: HTMLCanvasElement, lineHeight: number): number {
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
  const ink: boolean[] = [];
  for (let x = 0; x < width; x++) {
    let has = false;
    for (let y = 0; y < height && !has; y++) has = data[(y * width + x) * 4] < 128;
    ink.push(has);
  }
  const first = ink.indexOf(true);
  const last = ink.lastIndexOf(true);
  let best = { start: 0, len: 0 };
  for (let x = first, run = 0; x <= last; x++) {
    if (!ink[x]) run++;
    else {
      if (run > best.len) best = { start: x, len: run };
      run = 0;
    }
  }
  return best.len > lineHeight * 0.25 ? best.start : 0;
}

const toNum = (s: string) => {
  const all = s.replace(/(\d),(\d{3})/g, "$1$2").replace(/,/g, ".").match(/\d+(?:\.\d+)?/g) ?? [];
  const best = all.sort((a, b) => b.length - a.length)[0];
  return best ? parseFloat(best) : null;
};

// Row labels on the Wolt screen. Order matters: the longer label first.
const LABELS: [keyof ScreenshotData, RegExp][] = [
  ["deliveries", /משלוחים/],
  ["km", /מרחק/],
  ["earnings", /ללא\s*טיפ/],
  ["total", /תשלום/],
  ["tips", /טיפים/],
];

const MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

function findDates(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/(\d{1,2})\.(\d{1,2})\.(\d{4})/g)) out.push(iso(+m[3], +m[2], +m[1]));
  if (out.length) return out;
  // "7 בדצמבר" on the "today" tab, no year
  for (const m of text.matchAll(/(\d{1,2})\s*ב?\S*?(ינואר|פברואר|מרץ|אפריל|מאי|יוני|יולי|אוגוסט|ספטמבר|אוקטובר|נובמבר|דצמבר)/g)) {
    out.push(iso(new Date().getFullYear(), MONTHS.indexOf(m[2]) + 1, +m[1]));
  }
  return out;
}

export async function readScreenshot(file: Blob): Promise<ScreenshotData> {
  const img = await createImageBitmap(file);
  const canvas = prepare(img);
  const { data } = await (await heb()).recognize(canvas, {}, { blocks: true });
  const lines = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines));

  const result: ScreenshotData = { date_from: null, date_to: null, deliveries: null, km: null, total: null, earnings: null, tips: null };
  const dates = findDates(data.text);
  result.date_from = dates[0] ?? null;
  result.date_to = dates[1] ?? dates[0] ?? null;

  const w = await nums();
  for (const line of lines) {
    const key = LABELS.find(([, re]) => re.test(line.text))?.[0];
    if (!key || result[key] != null) continue;
    // The number sits at the left of the same row (RTL screen). Read just that part, then keep only the number.
    const { y0, y1 } = line.bbox;
    const h = y1 - y0;
    const top = Math.max(0, y0 - h * 0.3);
    const width = Math.round(canvas.width * 0.45);
    let part = crop(canvas, 0, top, width, Math.round(h * 1.6));
    if (key !== "deliveries") {
      const x = Math.max(0, numberStart(part, h) - 20 - 4); // 20 = crop padding
      if (x > 0) part = crop(canvas, x, top, width - x, Math.round(h * 1.6));
    }
    const r = await w.recognize(part);
    const n = toNum(r.data.text);
    if (n != null) (result[key] as number | null) = n;
  }
  return result;
}
