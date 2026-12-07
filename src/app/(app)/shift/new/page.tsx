import { Suspense } from "react";
import ManualShift from "@/components/shift/ManualShift";

export const metadata = { title: "הוספת משמרת" };

export default function NewShiftPage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 pb-6 pt-7">
      <h1 className="mb-4 px-1 font-display text-2xl font-semibold">משמרת שכבר עשיתם</h1>
      <Suspense fallback={<p className="py-20 text-center text-ink-3">טוען…</p>}>
        <ManualShift />
      </Suspense>
    </main>
  );
}
