import ShiftClock from "@/components/shift/ShiftClock";

export const metadata = { title: "משמרת" };

export default function ShiftPage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-6">
      <ShiftClock />
    </main>
  );
}
