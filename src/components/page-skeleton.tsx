export function PageSkeleton() {
  return (
    <div className="mx-auto min-h-screen max-w-lg px-4 pt-5 pb-28">
      <div className="flex items-center justify-between pb-5">
        <div className="space-y-2">
          <div className="h-5 w-36 animate-pulse rounded-lg bg-slate-800" />
          <div className="h-3.5 w-44 animate-pulse rounded-lg bg-slate-900" />
        </div>
        <div className="h-9 w-9 animate-pulse rounded-xl bg-slate-800" />
      </div>

      <div className="h-52 w-full animate-pulse rounded-3xl border border-slate-800/80 bg-slate-900/70" />

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="h-28 animate-pulse rounded-2xl border border-slate-800/80 bg-slate-900/70" />
        <div className="h-28 animate-pulse rounded-2xl border border-slate-800/80 bg-slate-900/70" />
      </div>

      <div className="mt-4 h-36 w-full animate-pulse rounded-2xl border border-slate-800/80 bg-slate-900/70" />
    </div>
  );
}
