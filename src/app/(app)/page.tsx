import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import ShiftClock from "@/components/shift/ShiftClock";
import GoalProgress from "@/components/shift/GoalProgress";
import { ClockSkeleton } from "@/components/skeleton";
import { Logo } from "@/components/logo";

export default async function HomePage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const meta = (data?.claims?.user_metadata ?? {}) as { full_name?: string; name?: string };
  const firstName = (meta.full_name ?? meta.name ?? "").split(" ")[0];

  return (
    <main className="mx-auto w-full max-w-md px-4 pb-6 pt-7">
      <header className="flex items-center justify-between px-1">
        <p className="text-sm text-ink-3">
          {greeting()}
          {firstName ? `, ${firstName}` : ""}
        </p>
        <Logo size={36} priority />
      </header>
      <GoalProgress />
      <Suspense fallback={<ClockSkeleton />}>
        <ShiftClock />
      </Suspense>
    </main>
  );
}

function greeting() {
  const h = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "Asia/Jerusalem" }));
  if (h >= 5 && h < 12) return "בוקר טוב";
  if (h >= 12 && h < 17) return "צהריים טובים";
  if (h >= 17 && h < 22) return "ערב טוב";
  return "לילה טוב";
}
