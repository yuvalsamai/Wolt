import { Suspense } from "react";
import ShiftClock from "@/components/shift/ShiftClock";

export const metadata = { title: "משמרת" };

export default function ShiftPage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-6">
      <Suspense fallback={<p className="py-20 text-center text-gray-400">טוען…</p>}>
        <ShiftClock />
      </Suspense>
    </main>
  );
}
