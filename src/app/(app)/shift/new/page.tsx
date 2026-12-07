import { Suspense } from "react";
import ManualShift from "@/components/shift/ManualShift";

export const metadata = { title: "הוספת משמרת" };

export default function NewShiftPage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-6">
      <h1 className="mb-4 text-2xl font-bold">משמרת ידנית</h1>
      <Suspense fallback={<p className="py-20 text-center text-gray-400">טוען…</p>}>
        <ManualShift />
      </Suspense>
    </main>
  );
}
