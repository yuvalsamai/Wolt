import StatsView from "@/components/stats/StatsView";

export const metadata = { title: "סטטיסטיקה" };

export default function StatsPage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 pb-6 pt-7">
      <h1 className="mb-4 px-1 font-display text-2xl font-semibold">סטטיסטיקה</h1>
      <StatsView />
    </main>
  );
}
