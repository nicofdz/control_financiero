import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { DashboardView } from "@/components/dashboard-view";
import { PageSkeleton } from "@/components/page-skeleton";
import { SetupRequiredCard } from "@/components/setup-required";
import { getAuthenticatedDashboardData } from "@/lib/data";

async function DashboardContent() {
  const data = await getAuthenticatedDashboardData();

  if (!data) {
    return <SetupRequiredCard />;
  }

  return (
    <AppShell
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

export default function HomePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
