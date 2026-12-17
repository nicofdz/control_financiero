import "server-only";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  getCycleBoundsForDate,
  getNextCycleBounds,
  getTodayChileIso,
  type CycleBounds,
} from "@/lib/chile-time";
import { calculateCycleMetrics, type CycleMetrics } from "@/lib/finance";
import {
  DEFAULT_CATEGORIES_SEED,
  type Category,
  type Cycle,
  type ExpenseWithCategory,
  type FixedExpense,
} from "@/types/database";

export interface DashboardPayload {
  user: {
    id: string;
    email: string;
  };
  todayIso: string;
  currentBounds: CycleBounds;
  nextBounds: CycleBounds;
  cycles: Cycle[];
  activeCycle: Cycle | null;
  hasPreviousCycleFixed: boolean;
  categories: Category[];
  fixedExpenses: FixedExpense[];
  expenses: ExpenseWithCategory[];
  metrics: CycleMetrics | null;
  totalSavedHistoricalClp: number;
}

export async function getAuthenticatedDashboardData(
  requestedCycleId?: string | null,
): Promise<DashboardPayload | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }

  await io();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const todayIso = getTodayChileIso();
  const currentBounds = getCycleBoundsForDate(todayIso);
  const nextBounds = getNextCycleBounds(todayIso);

  // Cargar ciclos y categorías en paralelo
  const [cyclesResult, categoriesResult] = await Promise.all([
    supabase
      .from("cycles")
      .select("*")
      .eq("user_id", user.id)
      .order("start_date", { ascending: false }),
    supabase
      .from("categories")
      .select("*")
      .eq("user_id", user.id)
      .order("sort_order", { ascending: true }),
  ]);

  const cycles: Cycle[] = (cyclesResult.data ?? []) as Cycle[];
  let categories: Category[] = (categoriesResult.data ?? []) as Category[];

  // Fallback: si el usuario no tiene categorías (ej. cuenta creada antes de correr trigger)
  if (categories.length === 0) {
    const seedRows = DEFAULT_CATEGORIES_SEED.map((c) => ({
      ...c,
      user_id: user.id,
    }));
    const { data: inserted } = await supabase
      .from("categories")
      .upsert(seedRows, { onConflict: "user_id,slug" })
      .select("*")
      .order("sort_order", { ascending: true });
    if (inserted) {
      categories = inserted as Category[];
    }
  }

  // Seleccionar ciclo activo: pedido explícito -> ciclo actual (19 al 18) -> próximo ciclo -> el más reciente
  let activeCycle: Cycle | null = null;
  if (requestedCycleId) {
    activeCycle = cycles.find((c) => c.id === requestedCycleId) ?? null;
  }
  if (!activeCycle) {
    activeCycle =
      cycles.find(
        (c) => c.start_date <= todayIso && c.end_date >= todayIso,
      ) ??
      cycles.find((c) => c.start_date === nextBounds.startDate) ??
      cycles[0] ??
      null;
  }

  const totalSavedHistoricalClp = cycles
    .filter((c) => c.savings_transferred)
    .reduce((acc, c) => acc + c.savings_goal_clp, 0);

  if (!activeCycle) {
    return {
      user: { id: user.id, email: user.email ?? "" },
      todayIso,
      currentBounds,
      nextBounds,
      cycles,
      activeCycle: null,
      hasPreviousCycleFixed: false,
      categories,
      fixedExpenses: [],
      expenses: [],
      metrics: null,
      totalSavedHistoricalClp,
    };
  }

  // Cargar gastos fijos y variables del ciclo seleccionado en paralelo
  const [fixedResult, expensesResult] = await Promise.all([
    supabase
      .from("fixed_expenses")
      .select("*")
      .eq("cycle_id", activeCycle.id)
      .order("is_paid", { ascending: true })
      .order("due_day", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: true }),
    supabase
      .from("expenses")
      .select("*")
      .eq("cycle_id", activeCycle.id)
      .order("spent_at", { ascending: false }),
  ]);

  const fixedExpenses: FixedExpense[] = (fixedResult.data ?? []) as FixedExpense[];
  const categoryById = new Map(categories.map((c) => [c.id, c]));

  const expenses: ExpenseWithCategory[] = (expensesResult.data ?? []).map(
    (row) => ({
      ...(row as ExpenseWithCategory),
      category: row.category_id ? (categoryById.get(row.category_id) ?? null) : null,
    }),
  );

  // Verificar si existe algún ciclo previo con fijos recurrentes (para ofrecer botón clonar)
  const previousCycle = cycles.find(
    (c) => c.start_date < activeCycle.start_date,
  );
  let hasPreviousCycleFixed = false;
  if (previousCycle) {
    const { count } = await supabase
      .from("fixed_expenses")
      .select("id", { count: "exact", head: true })
      .eq("cycle_id", previousCycle.id)
      .eq("is_recurring", true);
    hasPreviousCycleFixed = (count ?? 0) > 0;
  }

  const metrics = calculateCycleMetrics({
    cycle: activeCycle,
    fixedExpenses,
    expenses,
    todayIso,
  });

  return {
    user: { id: user.id, email: user.email ?? "" },
    todayIso,
    currentBounds,
    nextBounds,
    cycles,
    activeCycle,
    hasPreviousCycleFixed,
    categories,
    fixedExpenses,
    expenses,
    metrics,
    totalSavedHistoricalClp,
  };
}
