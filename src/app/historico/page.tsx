import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { HistoryView } from "@/components/history-view";
import { PageSkeleton } from "@/components/page-skeleton";
import { SetupRequiredCard } from "@/components/setup-required";
import { getAuthenticatedHistoryData } from "@/lib/data";

interface HistoricoPageProps {
  searchParams: Promise<{ cycle?: string }>;
}

async function HistoricoContent({ searchParams }: HistoricoPageProps) {
  const resolved = await searchParams;
  const data = await getAuthenticatedHistoryData(resolved.cycle ?? null);

  if (!data) {
    return <SetupRequiredCard />;
  }

  return (
    <AppShell
      cycles={data.cycles}
      defaultCycleId={data.defaultCycleId}
      activeCycle={data.activeCycle}
      categories={data.categories}
      todayIso={data.todayIso}
      remainingTodayClp={null}
      userEmail={data.user.email}
    >
      <HistoryView data={data} />
    </AppShell>
  );
}

export default function HistoricoPage({ searchParams }: HistoricoPageProps) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <HistoricoContent searchParams={searchParams} />
    </Suspense>
  );
}
