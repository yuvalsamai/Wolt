import PaturView from "@/components/patur/PaturView";

export const metadata = { title: "עוסק פטור" };

export default function PaturPage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 pb-6 pt-7">
      <h1 className="mb-2 px-1 font-display text-2xl font-semibold">עוסק פטור</h1>
      <PaturView />
    </main>
  );
}
