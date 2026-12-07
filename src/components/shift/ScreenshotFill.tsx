"use client";

import { useRef, useState } from "react";
import type { ScreenshotData } from "@/lib/screenshot-ocr";

/** Button on an app card: pick a screenshot, read it on the phone itself, hand the numbers back. */
export default function ScreenshotFill({ onData }: { onData: (d: ScreenshotData) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const { readScreenshot } = await import("@/lib/screenshot-ocr"); // load the OCR engine only when needed
      const d = await readScreenshot(file);
      if (d.deliveries == null && d.total == null && d.earnings == null && d.km == null) {
        throw new Error("לא מצאנו נתונים בצילום. צלמו את מסך \"הנתונים שלך\" בוולט ונסו שוב");
      }
      onData(d);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "קריאת התמונה נכשלה, נסו שוב");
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
        {busy ? "קורא את הצילום… (בפעם הראשונה זה לוקח כמה שניות)" : "📷 מילוי מצילום מסך"}
      </button>
      {error && <p className="mt-1 text-sm text-red-700">{error}</p>}
    </div>
  );
}
