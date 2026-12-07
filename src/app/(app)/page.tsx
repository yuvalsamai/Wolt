import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export default async function HomePage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const meta = (data?.claims?.user_metadata ?? {}) as { full_name?: string; name?: string };
  const firstName = (meta.full_name ?? meta.name ?? "").split(" ")[0];

  return (
    <main className="space-y-5 px-5 pt-8">
      <header>
        <p className="text-gray-500">שלום{firstName ? ` ${firstName}` : ""} 👋</p>
        <h1 className="text-2xl font-bold">מה עושים היום?</h1>
      </header>

      <Link
        href="/shift?start=1"
        className="block rounded-3xl bg-brand p-6 text-white shadow-lg active:bg-brand-dark"
      >
        <p className="text-sm opacity-90">משמרת</p>
        <p className="mt-1 text-2xl font-bold">התחלת משמרת ▸</p>
        <p className="mt-2 text-sm opacity-90">כניסה/יציאה כמו שעון, או הזנה ידנית אחר כך</p>
      </Link>

      <div className="grid grid-cols-3 gap-3">
        <Stat label="היום" value="—" />
        <Stat label="השבוע" value="—" />
        <Stat label="₪ לק״מ" value="—" />
      </div>

      <Link
        href="/stats"
        className="flex items-center justify-between rounded-2xl bg-white p-4 shadow-sm"
      >
        <span className="font-medium">📊 לכל הסטטיסטיקה</span>
        <span className="text-gray-400">‹</span>
      </Link>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white p-3 text-center shadow-sm">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="mt-1 text-lg font-bold">{value}</p>
    </div>
  );
}
