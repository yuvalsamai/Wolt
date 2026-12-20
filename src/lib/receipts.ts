"use client";

// עוסק פטור: receipts and the yearly ceiling. Table public.receipts, files in the private bucket "receipts".
// Demo mode (no Supabase env vars) keeps receipts in localStorage, without files.

import { createClient } from "@/lib/supabase/client";
import { cached, invalidate } from "@/lib/cache";

export type Receipt = {
  id: string;
  issued_on: string; // YYYY-MM-DD
  amount: number;
  client: string | null;
  number: string | null;
  notes: string | null;
  file_path: string | null;
};

export type ReceiptInput = Omit<Receipt, "id" | "file_path">;

/**
 * Official turnover ceiling of עוסק פטור per calendar year (₪). Source: כל זכות / רשות המסים.
 * A year not listed uses the latest one; the courier can set their own in the screen.
 */
export const OFFICIAL_CEILING: Record<number, number> = { 2024: 120_000, 2025: 120_000, 2026: 122_833 };

export function officialCeiling(year: number): number {
  const years = Object.keys(OFFICIAL_CEILING).map(Number).sort((a, b) => a - b);
  const y = years.filter((k) => k <= year).pop() ?? years[0];
  return OFFICIAL_CEILING[y];
}

const useDemo = !process.env.NEXT_PUBLIC_SUPABASE_URL;
const LS_KEY = "wolt-tracker-demo-receipts";
const LS_CEILING = "wolt-tracker-demo-ceiling";
const BUCKET = "receipts";
const SELECT = "id, issued_on, amount, client, number, notes, file_path";

const demoRows = (): Receipt[] => {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || "[]");
  } catch {
    return [];
  }
};

export function listReceipts(year: number): Promise<Receipt[]> {
  return cached(`receipts:${year}`, 60_000, async () => {
    if (useDemo) {
      return demoRows()
        .filter((r) => r.issued_on.startsWith(`${year}-`))
        .sort((a, b) => b.issued_on.localeCompare(a.issued_on));
    }
    const { data, error } = await createClient()
      .from("receipts")
      .select(SELECT)
      .gte("issued_on", `${year}-01-01`)
      .lte("issued_on", `${year}-12-31`)
      .order("issued_on", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map((r) => ({ ...r, amount: Number(r.amount) }) as Receipt);
  });
}

async function userId(): Promise<string> {
  const { data } = await createClient().auth.getClaims();
  const id = data?.claims?.sub as string | undefined;
  if (!id) throw new Error("צריך להתחבר מחדש");
  return id;
}

/** Saves one receipt; the file (photo or PDF) is uploaded first, photos shrunk to save space. */
export async function addReceipt(input: ReceiptInput, file?: File | null): Promise<void> {
  invalidate("receipts:");
  if (useDemo) {
    localStorage.setItem(LS_KEY, JSON.stringify([...demoRows(), { ...input, id: crypto.randomUUID(), file_path: null }]));
    return;
  }
  const sb = createClient();
  let file_path: string | null = null;
  if (file) {
    const body = await shrink(file);
    const ext = ({ "application/pdf": "pdf", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif" } as Record<string, string>)[body.type] ?? "jpg";
    file_path = `${await userId()}/${input.issued_on}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
    const up = await sb.storage.from(BUCKET).upload(file_path, body, { contentType: body.type });
    if (up.error) throw up.error;
  }
  const { error } = await sb.from("receipts").insert({ ...input, file_path });
  if (error) {
    if (file_path) await sb.storage.from(BUCKET).remove([file_path]);
    throw error;
  }
  invalidate("receipts:");
}

export async function deleteReceipt(r: Receipt): Promise<void> {
  invalidate("receipts:");
  if (useDemo) {
    localStorage.setItem(LS_KEY, JSON.stringify(demoRows().filter((x) => x.id !== r.id)));
    return;
  }
  const sb = createClient();
  const { error } = await sb.from("receipts").delete().eq("id", r.id);
  if (error) throw error;
  if (r.file_path) await sb.storage.from(BUCKET).remove([r.file_path]);
  invalidate("receipts:");
}

/** Short-lived link to view the receipt file. */
export async function receiptFileUrl(path: string): Promise<string> {
  const { data, error } = await createClient().storage.from(BUCKET).createSignedUrl(path, 600);
  if (error) throw error;
  return data.signedUrl;
}

/** The courier's own ceiling, or null to use the official one. */
export function getCeiling(): Promise<number | null> {
  return cached("ceiling", 5 * 60_000, async () => {
    if (useDemo) return Number(localStorage.getItem(LS_CEILING)) || null;
    const { data, error } = await createClient().from("profiles").select("patur_ceiling").maybeSingle();
    if (error) throw error;
    return data?.patur_ceiling == null ? null : Number(data.patur_ceiling);
  });
}

export async function saveCeiling(value: number | null): Promise<void> {
  invalidate("ceiling");
  if (useDemo) {
    if (value) localStorage.setItem(LS_CEILING, String(value));
    else localStorage.removeItem(LS_CEILING);
    return;
  }
  const { error } = await createClient().from("profiles").upsert({ user_id: await userId(), patur_ceiling: value });
  if (error) throw error;
  invalidate("ceiling");
}

/** Phone photos are 3-5MB: keep receipts readable but small (longest side 1800px, JPEG). PDFs stay as they are. */
async function shrink(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 1800 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/jpeg", 0.82));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}
