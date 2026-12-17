import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { CartolaImporter } from "@/components/cartola-importer";
import { PageSkeleton } from "@/components/page-skeleton";
import { SetupRequiredCard } from "@/components/setup-required";
import { getAuthenticatedDashboardData } from "@/lib/data";

interface ImportarPageProps {
  searchParams: Promise<{ cycle?: string }>;
}

async function ImportarContent({ searchParams }: ImportarPageProps) {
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
      <CartolaImporter data={data} />
    </AppShell>
  );
}

export default function ImportarPage({ searchParams }: ImportarPageProps) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ImportarContent searchParams={searchParams} />
    </Suspense>
  );
}
