import StatsView from "@/components/stats/StatsView";

export const metadata = { title: "סטטיסטיקה" };

export default function StatsPage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-6">
      <h1 className="mb-4 text-2xl font-bold">סטטיסטיקה</h1>
      <StatsView />
    </main>
  );
}
