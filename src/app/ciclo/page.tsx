import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { CycleManager } from "@/components/cycle-manager";
import { PageSkeleton } from "@/components/page-skeleton";
import { SetupRequiredCard } from "@/components/setup-required";
import { getAuthenticatedDashboardData } from "@/lib/data";

interface CicloPageProps {
  searchParams: Promise<{ cycle?: string }>;
}

async function CicloContent({ searchParams }: CicloPageProps) {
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
      <CycleManager data={data} />
    </AppShell>
  );
}

export default function CicloPage({ searchParams }: CicloPageProps) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CicloContent searchParams={searchParams} />
    </Suspense>
  );
}
