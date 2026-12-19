import "server-only";
import { cache } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getVerifiedAuthUser } from "@/lib/supabase/auth-fast";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  getCycleBoundsForDate,
  getFollowingCycleBounds,
  getNextCycleBounds,
  getTodayChileIso,
  type CycleBounds,
} from "@/lib/chile-time";
import { calculateCycleMetrics, type CycleMetrics } from "@/lib/finance";
import {
  calculateHistoricalSummary,
  type HistoricalSummary,
  type MinimalExpenseRow,
  type MinimalFixedRow,
} from "@/lib/history";
import {
  DEFAULT_CATEGORIES_SEED,
  type Category,
  type Cycle,
  type Expense,
  type ExpenseWithCategory,
  type FixedExpense,
} from "@/types/database";

const PAGE_SIZE = 1000;

export interface DashboardPayload {
  user: {
    id: string;
    email: string;
  };
  todayIso: string;
  currentBounds: CycleBounds;
  nextBounds: CycleBounds;
  cycles: Cycle[];
  defaultCycleId: string | null;
  activeCycle: Cycle | null;
  hasCurrentCycle: boolean;
  hasNextCycle: boolean;
  hasPreviousCycleFixed: boolean;
  categories: Category[];
  fixedExpenses: FixedExpense[];
  expenses: ExpenseWithCategory[];
  metrics: CycleMetrics | null;
  totalSavedHistoricalClp: number;
}

export interface HistoryPayload {
  user: {
    id: string;
    email: string;
  };
  todayIso: string;
  currentBounds: CycleBounds;
  nextBounds: CycleBounds;
  cycles: Cycle[];
  defaultCycleId: string | null;
  activeCycle: Cycle | null;
  categories: Category[];
  summary: HistoricalSummary;
}

function resolveDefaultCycle(
  cycles: Cycle[],
  todayIso: string,
  nextBounds: CycleBounds,
): Cycle | null {
  return (
    cycles.find((c) => c.start_date <= todayIso && c.end_date >= todayIso) ??
    cycles.find((c) => c.start_date === nextBounds.startDate) ??
    cycles[0] ??
    null
  );
}

/**
 * Pagina automáticamente consultas a PostgREST para no truncar silenciosamente
 * en el límite por defecto de 1.000 filas.
 */
async function fetchAllRows<T>(
  buildQuery: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  label: string,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const to = from + PAGE_SIZE - 1;
    const { data, error } = await buildQuery(from, to);
    if (error) {
      throw new Error(`No se pudo cargar ${label}: ${error.message}`);
    }
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
  }
  return rows;
}

/**
 * Carga ciclos y categorías del usuario en paralelo, deduplicado por request con React cache()
 * y autenticado localmente con getClaims(). Propaga errores reales en vez de ocultarlos como vacíos.
 */
const loadCoreUserContext = cache(async () => {
  if (!isSupabaseConfigured()) {
    return null;
  }

  await io();

  const supabase = await createClient();
  const user = await getVerifiedAuthUser(supabase);

  if (!user) {
    redirect("/login");
  }

  const todayIso = getTodayChileIso();
  const currentBounds = getCycleBoundsForDate(todayIso);
  const nextBounds = getNextCycleBounds(todayIso);

  const [cyclesResult, categoriesResult] = await Promise.all([
    supabase
      .from("cycles")
      .select(
        "id, user_id, start_date, end_date, income_clp, savings_goal_clp, savings_transferred, ant_threshold_clp, notes, created_at, updated_at",
      )
      .eq("user_id", user.id)
      .order("start_date", { ascending: false }),
    supabase
      .from("categories")
      .select(
        "id, user_id, name, slug, icon, color, is_ant_prone, sort_order, created_at",
      )
      .eq("user_id", user.id)
      .order("sort_order", { ascending: true }),
  ]);

  if (cyclesResult.error) {
    throw new Error(
      `No se pudieron cargar tus ciclos: ${cyclesResult.error.message}`,
    );
  }
  if (categoriesResult.error) {
    throw new Error(
      `No se pudieron cargar tus categorías: ${categoriesResult.error.message}`,
    );
  }

  const cycles: Cycle[] = (cyclesResult.data ?? []) as Cycle[];
  let categories: Category[] = (categoriesResult.data ?? []) as Category[];

  // Semilla de respaldo solo si el usuario nunca tuvo categorías
  if (categories.length === 0) {
    const seedRows = DEFAULT_CATEGORIES_SEED.map((c) => ({
      ...c,
      user_id: user.id,
    }));
    const { data: inserted, error: seedError } = await supabase
      .from("categories")
      .upsert(seedRows, { onConflict: "user_id,slug" })
      .select(
        "id, user_id, name, slug, icon, color, is_ant_prone, sort_order, created_at",
      )
      .order("sort_order", { ascending: true });
    if (seedError) {
      throw new Error(
        `No se pudieron inicializar tus categorías: ${seedError.message}`,
      );
    }
    if (inserted) {
      categories = inserted as Category[];
    }
  }

  return {
    supabase,
    user,
    todayIso,
    currentBounds,
    nextBounds,
    cycles,
    categories,
  };
});

export async function getAuthenticatedDashboardData(
  requestedCycleId?: string | null,
): Promise<DashboardPayload | null> {
  const ctx = await loadCoreUserContext();
  if (!ctx) return null;

  const {
    supabase,
    user,
    todayIso,
    currentBounds,
    nextBounds,
    cycles,
    categories,
  } = ctx;

  const defaultCycle = resolveDefaultCycle(cycles, todayIso, nextBounds);
  const activeCycle =
    (requestedCycleId
      ? (cycles.find((c) => c.id === requestedCycleId) ?? null)
      : null) ?? defaultCycle;

  const currentCoveringCycle =
    cycles.find((c) => c.start_date <= todayIso && c.end_date >= todayIso) ??
    null;
  const hasCurrentCycle = Boolean(currentCoveringCycle);

  // Si ya hay un ciclo cubriendo hoy (incluso con fechas personalizadas), el próximo parte el día siguiente a su término
  const effectiveNextBounds = currentCoveringCycle
    ? getFollowingCycleBounds(currentCoveringCycle.end_date)
    : nextBounds;

  const hasNextCycle = currentCoveringCycle
    ? cycles.some((c) => c.start_date > currentCoveringCycle.end_date)
    : cycles.some(
        (c) =>
          c.start_date <= effectiveNextBounds.startDate &&
          c.end_date >= effectiveNextBounds.startDate,
      );

  const totalSavedHistoricalClp = cycles
    .filter((c) => c.savings_transferred)
    .reduce((acc, c) => acc + c.savings_goal_clp, 0);

  if (!activeCycle) {
    return {
      user,
      todayIso,
      currentBounds,
      nextBounds: effectiveNextBounds,
      cycles,
      defaultCycleId: null,
      activeCycle: null,
      hasCurrentCycle,
      hasNextCycle,
      hasPreviousCycleFixed: false,
      categories,
      fixedExpenses: [],
      expenses: [],
      metrics: null,
      totalSavedHistoricalClp,
    };
  }

  const previousCycle = cycles.find(
    (c) => c.start_date < activeCycle.start_date,
  );

  // Cargar SOLO los fijos y gastos del ciclo activo (+ verificación ligera de fijos del ciclo anterior)
  const [fixedExpenses, rawExpenses, prevFixedCheck] = await Promise.all([
    fetchAllRows<FixedExpense>(
      (from, to) =>
        supabase
          .from("fixed_expenses")
          .select(
            "id, user_id, cycle_id, name, amount_clp, is_paid, is_recurring, due_day, created_at",
          )
          .eq("user_id", user.id)
          .eq("cycle_id", activeCycle.id)
          .order("is_paid", { ascending: true })
          .order("due_day", { ascending: true, nullsFirst: false })
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .range(from, to),
      "gastos fijos",
    ),
    fetchAllRows<Expense>(
      (from, to) =>
        supabase
          .from("expenses")
          .select(
            "id, user_id, cycle_id, category_id, amount_clp, note, spent_at, created_at",
          )
          .eq("user_id", user.id)
          .eq("cycle_id", activeCycle.id)
          .order("spent_at", { ascending: false })
          .order("id", { ascending: false })
          .range(from, to),
      "gastos del ciclo",
    ),
    previousCycle
      ? supabase
          .from("fixed_expenses")
          .select("id")
          .eq("user_id", user.id)
          .eq("cycle_id", previousCycle.id)
          .eq("is_recurring", true)
          .limit(1)
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (prevFixedCheck.error) {
    throw new Error(
      `No se pudieron revisar los gastos fijos previos: ${prevFixedCheck.error.message}`,
    );
  }

  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const expenses: ExpenseWithCategory[] = rawExpenses.map((row) => ({
    ...row,
    category: row.category_id
      ? (categoryById.get(row.category_id) ?? null)
      : null,
  }));

  const hasPreviousCycleFixed = Boolean(
    prevFixedCheck.data && prevFixedCheck.data.length > 0,
  );

  const metrics = calculateCycleMetrics({
    cycle: activeCycle,
    fixedExpenses,
    expenses,
    todayIso,
  });

  return {
    user,
    todayIso,
    currentBounds,
    nextBounds: effectiveNextBounds,
    cycles,
    defaultCycleId: defaultCycle?.id ?? null,
    activeCycle,
    hasCurrentCycle,
    hasNextCycle,
    hasPreviousCycleFixed,
    categories,
    fixedExpenses,
    expenses,
    metrics,
    totalSavedHistoricalClp,
  };
}

export async function getAuthenticatedHistoryData(
  requestedCycleId?: string | null,
): Promise<HistoryPayload | null> {
  const ctx = await loadCoreUserContext();
  if (!ctx) return null;

  const {
    supabase,
    user,
    todayIso,
    currentBounds,
    nextBounds,
    cycles,
    categories,
  } = ctx;

  const defaultCycle = resolveDefaultCycle(cycles, todayIso, nextBounds);
  const activeCycle =
    (requestedCycleId
      ? (cycles.find((c) => c.id === requestedCycleId) ?? null)
      : null) ?? defaultCycle;

  // En histórico solo necesitamos cycle_id y amount_clp, paginados sin límite de 1.000 filas
  const [allFixedExpenses, allExpenses] = await Promise.all([
    fetchAllRows<MinimalFixedRow>(
      (from, to) =>
        supabase
          .from("fixed_expenses")
          .select("cycle_id, amount_clp")
          .eq("user_id", user.id)
          .order("id", { ascending: true })
          .range(from, to),
      "histórico de gastos fijos",
    ),
    fetchAllRows<MinimalExpenseRow>(
      (from, to) =>
        supabase
          .from("expenses")
          .select("cycle_id, amount_clp")
          .eq("user_id", user.id)
          .order("id", { ascending: true })
          .range(from, to),
      "histórico de gastos",
    ),
  ]);

  const summary = calculateHistoricalSummary({
    cycles,
    fixedExpenses: allFixedExpenses,
    expenses: allExpenses,
    todayIso,
  });

  return {
    user,
    todayIso,
    currentBounds,
    nextBounds,
    cycles,
    defaultCycleId: defaultCycle?.id ?? null,
    activeCycle,
    categories,
    summary,
  };
}
