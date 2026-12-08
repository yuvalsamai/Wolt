import { BottomNav } from "@/components/bottom-nav";
import { InstallGuide } from "@/components/install-guide";

/** Shell for every logged-in screen: content + fixed bottom navigation. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto min-h-dvh max-w-md pb-nav">
      {children}
      <BottomNav />
      <InstallGuide />
    </div>
  );
}
