import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { DashboardView } from "@/components/dashboard-view";
import { PageSkeleton } from "@/components/page-skeleton";
import { SetupRequiredCard } from "@/components/setup-required";
import { getAuthenticatedDashboardData } from "@/lib/data";

interface HomePageProps {
  searchParams: Promise<{ cycle?: string }>;
}

async function DashboardContent({ searchParams }: HomePageProps) {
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
      <DashboardView data={data} />
    </AppShell>
  );
}

export default function HomePage({ searchParams }: HomePageProps) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}
