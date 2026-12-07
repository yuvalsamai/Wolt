import { redirect } from "next/navigation";

// The shift button lives on the home screen now; keep old links (and installed shortcuts) working.
export default async function ShiftPage({ searchParams }: { searchParams: Promise<{ start?: string }> }) {
  const { start } = await searchParams;
  redirect(start === "1" ? "/?start=1" : "/");
}
