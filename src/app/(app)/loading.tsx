import { PageSkeleton } from "@/components/skeleton";

/** Shown at once on every tap in the bottom nav, while the next screen loads. */
export default function Loading() {
  return <PageSkeleton />;
}
