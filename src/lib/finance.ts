import type { Cycle, ExpenseWithCategory, FixedExpense } from "@/types/database";
import {
  addCalendarDays,
  diffCalendarDays,
  diffDaysInclusive,
  formatChileDate,
  timestampToChileIsoDate,
} from "./chile-time";

export const DEFAULT_ANT_THRESHOLD_CLP = 7000;

export type PaceStatus = "ok" | "warning" | "danger";
export type CycleLifecycle = "upcoming" | "active" | "ended";

export interface CategoryBreakdownItem {
  categoryId: string;
  name: string;
  icon: string;
  color: string;
  isAntProne: boolean;
  totalClp: number;
  count: number;
  pctOfSpent: number;
}

export interface AntRadarSummary {
  count: number;
  totalClp: number;
  pctOfFreeBudget: number;
  thresholdClp: number;
  expenseIds: string[];
}

export interface CycleMetrics {
  lifecycle: CycleLifecycle;
  totalFixedClp: number;
  paidFixedClp: number;
  pendingFixedClp: number;
  pendingFixedCount: number;
  freeBudgetClp: number;
  totalVariableSpentClp: number;
  remainingFreeClp: number;
  todaySpentClp: number;
  totalDays: number;
  elapsedDays: number;
  remainingDays: number;
  daysUntilStart: number;
  nextPaydayIso: string;
  dailyBaseBudgetClp: number; // Presupuesto diario ideal desde día 1
  dailyAllowanceClp: number; // Cupo disponible al iniciar el día de HOY
  remainingTodayClp: number; // Lo que queda por gastar HOY (cupo hoy - gastado hoy)
  tomorrowDailyAllowanceClp: number; // Proyección diaria desde mañana
  cycleProgressPct: number;
  budgetUsedPct: number;
  paceDiffPct: number;
  paceStatus: PaceStatus;
  paceLabel: string;
  paceMessage: string;
  antRadar: AntRadarSummary;
  categoryBreakdown: CategoryBreakdownItem[];
}

export function isAntExpense(
  expense: ExpenseWithCategory,
  thresholdClp: number,
): boolean {
  return (
    expense.amount_clp <= thresholdClp || Boolean(expense.category?.is_ant_prone)
  );
}

export function calculateCycleMetrics(params: {
  cycle: Cycle;
  fixedExpenses: FixedExpense[];
  expenses: ExpenseWithCategory[];
  todayIso: string;
}): CycleMetrics {
  const { cycle, fixedExpenses, expenses, todayIso } = params;

  const totalFixedClp = fixedExpenses.reduce((acc, f) => acc + f.amount_clp, 0);
  const paidFixedClp = fixedExpenses
    .filter((f) => f.is_paid)
    .reduce((acc, f) => acc + f.amount_clp, 0);
  const pendingFixedClp = totalFixedClp - paidFixedClp;
  const pendingFixedCount = fixedExpenses.filter((f) => !f.is_paid).length;

  const freeBudgetClp =
    cycle.income_clp - totalFixedClp - cycle.savings_goal_clp;

  const totalVariableSpentClp = expenses.reduce(
    (acc, e) => acc + e.amount_clp,
    0,
  );
  const remainingFreeClp = freeBudgetClp - totalVariableSpentClp;

  const todaySpentClp = expenses
    .filter((e) => timestampToChileIsoDate(e.spent_at) === todayIso)
    .reduce((acc, e) => acc + e.amount_clp, 0);

  const totalDays = Math.max(1, diffDaysInclusive(cycle.start_date, cycle.end_date));
  const nextPaydayIso = addCalendarDays(cycle.end_date, 1);

  let lifecycle: CycleLifecycle = "active";
  let elapsedDays = 1;
  let remainingDays = totalDays;
  let daysUntilStart = 0;

  if (todayIso < cycle.start_date) {
    lifecycle = "upcoming";
    daysUntilStart = diffCalendarDays(todayIso, cycle.start_date);
    elapsedDays = 0;
    remainingDays = totalDays;
  } else if (todayIso > cycle.end_date) {
    lifecycle = "ended";
    elapsedDays = totalDays;
    remainingDays = 0;
  } else {
    lifecycle = "active";
    elapsedDays = Math.min(
      totalDays,
      Math.max(1, diffDaysInclusive(cycle.start_date, todayIso)),
    );
    remainingDays = Math.max(1, diffDaysInclusive(todayIso, cycle.end_date));
  }

  const dailyBaseBudgetClp = Math.floor(freeBudgetClp / totalDays);

  // Cupo al iniciar el día de hoy = (saldo libre que había antes de gastar hoy) / días restantes incluyendo hoy
  const startOfDayRemainingFree = remainingFreeClp + todaySpentClp;
  const dailyAllowanceClp =
    remainingDays > 0
      ? Math.floor(startOfDayRemainingFree / remainingDays)
      : 0;

  const remainingTodayClp = dailyAllowanceClp - todaySpentClp;

  const daysAfterToday = Math.max(1, remainingDays - 1);
  const tomorrowDailyAllowanceClp =
    remainingDays > 1
      ? Math.floor(remainingFreeClp / daysAfterToday)
      : remainingFreeClp;

  const cycleProgressPct =
    lifecycle === "upcoming"
      ? 0
      : Math.min(100, Math.round((elapsedDays / totalDays) * 100));

  const budgetUsedPct =
    freeBudgetClp > 0
      ? Math.round((totalVariableSpentClp / freeBudgetClp) * 100)
      : totalVariableSpentClp > 0
        ? 100
        : 0;

  const paceDiffPct = budgetUsedPct - cycleProgressPct;

  let paceStatus: PaceStatus = "ok";
  let paceLabel = "Bajo control";
  let paceMessage =
    "Vas a buen ritmo. Mantenerte dentro de tu cupo diario protege tu ahorro del mes.";

  if (lifecycle === "upcoming") {
    paceStatus = "ok";
    paceLabel = "Ciclo preparado";
    paceMessage = `Este ciclo parte el ${formatChileDate(cycle.start_date)}. Apenas recibas el pago, aparta tu ahorro primero.`;
  } else if (freeBudgetClp <= 0) {
    paceStatus = "danger";
    paceLabel = "Presupuesto negativo";
    paceMessage =
      "Tus gastos fijos + meta de ahorro superan el sueldo del ciclo. Revisa los montos en la pestaña Ciclo.";
  } else if (remainingFreeClp <= 0 || paceDiffPct > 15) {
    paceStatus = "danger";
    paceLabel = "Modo supervivencia";
    paceMessage =
      remainingFreeClp <= 0
        ? "Agotaste tu saldo libre del ciclo. Evita cualquier gasto no esencial para no tocar el ahorro."
        : `Has gastado ${budgetUsedPct}% de tu saldo libre y recién va el ${cycleProgressPct}% del ciclo. Frena los gastos variables unos días.`;
  } else if (paceDiffPct > 5) {
    paceStatus = "warning";
    paceLabel = "Ritmo acelerado";
    paceMessage = `Estás gastando un poco más rápido que el avance del mes (${budgetUsedPct}% gastado vs. ${cycleProgressPct}% del ciclo).`;
  }

  // Radar de gastos hormiga
  const thresholdClp = cycle.ant_threshold_clp || DEFAULT_ANT_THRESHOLD_CLP;
  const antExpenses = expenses.filter((e) => isAntExpense(e, thresholdClp));
  const antTotalClp = antExpenses.reduce((acc, e) => acc + e.amount_clp, 0);
  const antRadar: AntRadarSummary = {
    count: antExpenses.length,
    totalClp: antTotalClp,
    pctOfFreeBudget:
      freeBudgetClp > 0 ? Math.round((antTotalClp / freeBudgetClp) * 100) : 0,
    thresholdClp,
    expenseIds: antExpenses.map((e) => e.id),
  };

  // Top categorías (culpables del ciclo)
  const categoryMap = new Map<string, CategoryBreakdownItem>();
  for (const exp of expenses) {
    const key = exp.category?.id ?? "sin-categoria";
    const existing = categoryMap.get(key);
    if (existing) {
      existing.totalClp += exp.amount_clp;
      existing.count += 1;
    } else {
      categoryMap.set(key, {
        categoryId: key,
        name: exp.category?.name ?? "Sin categoría",
        icon: exp.category?.icon ?? "tag",
        color: exp.category?.color ?? "#64748b",
        isAntProne: exp.category?.is_ant_prone ?? false,
        totalClp: exp.amount_clp,
        count: 1,
        pctOfSpent: 0,
      });
    }
  }

  const categoryBreakdown = Array.from(categoryMap.values())
    .map((item) => ({
      ...item,
      pctOfSpent:
        totalVariableSpentClp > 0
          ? Math.round((item.totalClp / totalVariableSpentClp) * 100)
          : 0,
    }))
    .sort((a, b) => b.totalClp - a.totalClp);

  return {
    lifecycle,
    totalFixedClp,
    paidFixedClp,
    pendingFixedClp,
    pendingFixedCount,
    freeBudgetClp,
    totalVariableSpentClp,
    remainingFreeClp,
    todaySpentClp,
    totalDays,
    elapsedDays,
    remainingDays,
    daysUntilStart,
    nextPaydayIso,
    dailyBaseBudgetClp,
    dailyAllowanceClp,
    remainingTodayClp,
    tomorrowDailyAllowanceClp,
    cycleProgressPct,
    budgetUsedPct,
    paceDiffPct,
    paceStatus,
    paceLabel,
    paceMessage,
    antRadar,
    categoryBreakdown,
  };
}
