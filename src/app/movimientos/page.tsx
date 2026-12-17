import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { MovementsRadar } from "@/components/movements-radar";
import { PageSkeleton } from "@/components/page-skeleton";
import { SetupRequiredCard } from "@/components/setup-required";
import { getAuthenticatedDashboardData } from "@/lib/data";

interface MovimientosPageProps {
  searchParams: Promise<{ cycle?: string }>;
}

async function MovimientosContent({ searchParams }: MovimientosPageProps) {
  const resolved = await searchParams;
  const data = await getAuthenticatedDashboardData(resolved.cycle ?? null);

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
      remainingTodayClp={data.metrics?.remainingTodayClp ?? null}
      userEmail={data.user.email}
    >
      <MovementsRadar data={data} />
    </AppShell>
  );
}

export default function MovimientosPage({
  searchParams,
}: MovimientosPageProps) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MovimientosContent searchParams={searchParams} />
    </Suspense>
  );
}
