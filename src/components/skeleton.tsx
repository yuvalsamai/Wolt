// Grey placeholders in the shape of what is loading, so screens don't jump when data arrives.

export function Bone({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`block animate-pulse rounded-lg bg-ink/[0.07] ${className}`} />;
}

/** Home: the round shift button and the app chips. */
export function ClockSkeleton() {
  return (
    <div className="flex flex-col items-center gap-6 pt-2" aria-busy="true" aria-label="טוען">
      <div className="flex flex-col items-center gap-2">
        <Bone className="h-7 w-44" />
        <Bone className="h-4 w-28" />
      </div>
      <Bone className="size-40 rounded-full" />
      <div className="flex gap-2">
        <Bone className="h-6 w-16 rounded-full" />
        <Bone className="h-6 w-16 rounded-full" />
      </div>
      <Bone className="h-14 w-full rounded-2xl" />
    </div>
  );
}

/** Stats: hero card, breakdown and chart. */
export function StatsSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="טוען">
      <div className="card p-4">
        <Bone className="h-3 w-12" />
        <Bone className="mt-2 h-10 w-36" />
        <Bone className="mt-3 h-3 w-56" />
        <div className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-3">
          <Bone className="h-9" />
          <Bone className="h-9" />
          <Bone className="h-9" />
        </div>
      </div>
      <div className="card space-y-2.5 p-4">
        <Bone className="h-3 w-14" />
        <Bone className="h-4" />
        <Bone className="h-4" />
        <Bone className="h-4" />
      </div>
      <div className="card p-4">
        <Bone className="h-28" />
      </div>
    </div>
  );
}

/** Generic page: title and a few cards (account, forms). */
export function PageSkeleton() {
  return (
    <main className="mx-auto w-full max-w-md space-y-3 px-4 pb-6 pt-7" aria-busy="true" aria-label="טוען">
      <Bone className="mb-4 h-8 w-32" />
      <Bone className="h-20 rounded-2xl" />
      <Bone className="h-40 rounded-2xl" />
      <Bone className="h-32 rounded-2xl" />
    </main>
  );
}

/** Shift form placeholder. */
export function FormSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="טוען">
      <Bone className="h-44 rounded-2xl" />
      <Bone className="h-32 rounded-2xl" />
      <Bone className="h-32 rounded-2xl" />
    </div>
  );
}
