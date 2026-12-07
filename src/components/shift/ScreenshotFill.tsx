"use client";

import { useRef, useState } from "react";
import type { ScreenshotData } from "@/lib/screenshot-schema";

/** Shrink a phone screenshot before upload: smaller and faster, still readable. */
async function shrink(file: File, maxSide = 1400): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob ?? file;
  } catch {
    return file; // e.g. HEIC on a browser that can't decode it: let the server reject it
  }
}

/** Button on an app card: pick a screenshot, read it on the server, hand the numbers back. */
export default function ScreenshotFill({ onData }: { onData: (d: ScreenshotData) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const body = new FormData();
      body.append("image", await shrink(file), "screenshot.jpg");
      const res = await fetch("/api/parse-screenshot", { method: "POST", body });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "קריאת התמונה נכשלה, נסו שוב");
      if (!json.is_shift_summary) throw new Error("זה לא נראה כמו מסך סיכום הכנסות. נסו צילום אחר");
      onData(json as ScreenshotData);
    } catch (e) {
      setError(e instanceof Error ? e.message : "קריאת התמונה נכשלה, נסו שוב");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="mb-2">
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-sky-400 bg-sky-50 py-2.5 text-sm font-semibold text-sky-800 active:scale-[0.98] disabled:opacity-60"
      >
        {busy ? "קורא את הצילום…" : "📷 מילוי מצילום מסך"}
      </button>
      {error && <p className="mt-1 text-sm text-red-700">{error}</p>}
    </div>
  );
}
