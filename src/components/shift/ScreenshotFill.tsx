"use client";

import { useEffect, useRef, useState } from "react";
import type { ScreenshotData } from "@/lib/screenshot-ocr";

/** Button on an app card: pick a screenshot, read it on the phone itself, hand the numbers back. */
export default function ScreenshotFill({
  onData,
  onError,
}: {
  onData: (d: ScreenshotData) => void;
  onError?: (message: string) => void; // shown by the parent; falls back to a line under the button
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<false | "loading" | "reading">(false);
  const [error, setError] = useState<string | null>(null);

  // Couriers who used it before get the engine started in the background (files are cached on the phone by now).
  useEffect(() => {
    if (localStorage.getItem(USED_KEY)) warm();
  }, []);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy("reading");
    setError(null);
    try {
      const { readScreenshot } = await import("@/lib/screenshot-ocr"); // load the OCR engine only when needed
      const d = await readScreenshot(file, setBusy);
      localStorage.setItem(USED_KEY, "1");
      if (d.deliveries == null && d.total == null && d.earnings == null && d.km == null) {
        throw new Error("לא מצאנו נתונים בצילום. צלמו את מסך סיכום ההכנסות (וולט או תן ביס) ונסו שוב");
      }
      onData(d);
    } catch (e) {
      const m = e instanceof Error && e.message ? e.message : "קריאת התמונה נכשלה, נסו שוב";
      if (onError) onError(m);
      else setError(m);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
      <button
        type="button"
        disabled={!!busy}
        onClick={() => {
          warm(); // start loading while the photo picker is open
          input.current?.click();
        }}
        aria-label="מילוי מצילום מסך"
        className="flex h-7 items-center gap-1 rounded-full bg-brand/10 px-2.5 text-xs font-medium text-brand-dark transition active:scale-95 disabled:opacity-70"
      >
        {busy ? (
          <>
            <span className="size-3 animate-spin rounded-full border-2 border-brand/30 border-t-brand" aria-hidden />
            {busy === "loading" ? "מכין קורא…" : "קורא…"}
          </>
        ) : (
          <>
            <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4 8h3l1.5-2h7L17 8h3v11H4z" />
              <circle cx="12" cy="13" r="3.2" />
            </svg>
            מצילום מסך
          </>
        )}
      </button>
      {error && <p className="basis-full text-xs text-red-700">{error}</p>}
    </>
  );
}

const USED_KEY = "ocr-used";

function warm() {
  import("@/lib/screenshot-ocr").then((m) => m.warmUp()).catch(() => {});
}
