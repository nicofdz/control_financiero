import type { Cycle } from "@/types/database";
import type { CycleLifecycle } from "./finance";

export interface MinimalFixedRow {
  cycle_id: string;
  amount_clp: number;
}

export interface MinimalExpenseRow {
  cycle_id: string;
  amount_clp: number;
}

export interface CycleHistoryRow {
  cycle: Cycle;
  lifecycle: CycleLifecycle;
  incomeClp: number;
  fixedSpentClp: number;
  variableSpentClp: number;
  totalSpentClp: number;
  savingsGoalClp: number;
  savingsTransferred: boolean;
  netBalanceClp: number; // Ingreso - Fijos - Variables (capacidad real de ahorro)
  savingsRatePct: number; // % real sobre el ingreso
  expenseCount: number;
}

export interface HistoricalSummary {
  rows: CycleHistoryRow[];
  sampledCount: number; // Ciclos incluidos en los promedios (excluye futuros salvo que solo haya futuros)
  excludesUpcomingInAverages: boolean;
  avgIncomeClp: number;
  avgFixedClp: number;
  avgVariableClp: number;
  avgTotalSpentClp: number;
  avgSavingsGoalClp: number;
  avgNetBalanceClp: number;
  avgSavingsRatePct: number;
  totalIncomeClp: number;
  totalSpentClp: number;
  totalSavedTransferredClp: number;
  totalNetBalanceClp: number;
  maxBarClp: number;
  bestSavingCycle: CycleHistoryRow | null;
}

export function getCycleLifecycle(
  cycle: Pick<Cycle, "start_date" | "end_date">,
  todayIso: string,
): CycleLifecycle {
  if (todayIso < cycle.start_date) return "upcoming";
  if (todayIso > cycle.end_date) return "ended";
  return "active";
}

export function calculateHistoricalSummary(params: {
  cycles: Cycle[];
  fixedExpenses: MinimalFixedRow[];
  expenses: MinimalExpenseRow[];
  todayIso: string;
}): HistoricalSummary {
  const { cycles, fixedExpenses, expenses, todayIso } = params;

  const fixedByCycle = new Map<string, number>();
  for (const f of fixedExpenses) {
    fixedByCycle.set(f.cycle_id, (fixedByCycle.get(f.cycle_id) ?? 0) + f.amount_clp);
  }

  const variableByCycle = new Map<string, { total: number; count: number }>();
  for (const e of expenses) {
    const prev = variableByCycle.get(e.cycle_id);
    if (prev) {
      prev.total += e.amount_clp;
      prev.count += 1;
    } else {
      variableByCycle.set(e.cycle_id, { total: e.amount_clp, count: 1 });
    }
  }

  const rows: CycleHistoryRow[] = cycles.map((cycle) => {
    const lifecycle = getCycleLifecycle(cycle, todayIso);
    const fixedSpentClp = fixedByCycle.get(cycle.id) ?? 0;
    const varStats = variableByCycle.get(cycle.id) ?? { total: 0, count: 0 };
    const variableSpentClp = varStats.total;
    const totalSpentClp = fixedSpentClp + variableSpentClp;
    const netBalanceClp = cycle.income_clp - totalSpentClp;
    const savingsRatePct =
      cycle.income_clp > 0
        ? Math.round((netBalanceClp / cycle.income_clp) * 100)
        : 0;

    return {
      cycle,
      lifecycle,
      incomeClp: cycle.income_clp,
      fixedSpentClp,
      variableSpentClp,
      totalSpentClp,
      savingsGoalClp: cycle.savings_goal_clp,
      savingsTransferred: cycle.savings_transferred,
      netBalanceClp,
      savingsRatePct,
      expenseCount: varStats.count,
    };
  });

  // Para que los promedios no se distorsionen con ciclos futuros recién preparados (sin gastos aún),
  // promediamos solo ciclos activos/cerrados cuando existan.
  const startedRows = rows.filter((r) => r.lifecycle !== "upcoming");
  const sampleRows = startedRows.length > 0 ? startedRows : rows;
  const excludesUpcomingInAverages =
    startedRows.length > 0 && startedRows.length < rows.length;

  const sampledCount = sampleRows.length;
  const sum = (fn: (r: CycleHistoryRow) => number) =>
    sampleRows.reduce((acc, r) => acc + fn(r), 0);

  const totalIncomeClp = sum((r) => r.incomeClp);
  const totalFixedClp = sum((r) => r.fixedSpentClp);
  const totalVariableClp = sum((r) => r.variableSpentClp);
  const totalSpentClp = totalFixedClp + totalVariableClp;
  const totalSavingsGoalClp = sum((r) => r.savingsGoalClp);
  const totalNetBalanceClp = sum((r) => r.netBalanceClp);

  const totalSavedTransferredClp = rows
    .filter((r) => r.savingsTransferred)
    .reduce((acc, r) => acc + r.savingsGoalClp, 0);

  const avg = (total: number) =>
    sampledCount > 0 ? Math.round(total / sampledCount) : 0;

  const avgIncomeClp = avg(totalIncomeClp);
  const avgFixedClp = avg(totalFixedClp);
  const avgVariableClp = avg(totalVariableClp);
  const avgTotalSpentClp = avg(totalSpentClp);
  const avgSavingsGoalClp = avg(totalSavingsGoalClp);
  const avgNetBalanceClp = avg(totalNetBalanceClp);
  const avgSavingsRatePct =
    totalIncomeClp > 0
      ? Math.round((totalNetBalanceClp / totalIncomeClp) * 100)
      : 0;

  const maxBarClp = rows.reduce(
    (max, r) => Math.max(max, r.incomeClp, r.totalSpentClp),
    1,
  );

  const bestSavingCycle =
    sampleRows.length > 0
      ? sampleRows.reduce((best, r) =>
          r.netBalanceClp > best.netBalanceClp ? r : best,
        )
      : null;

  return {
    rows,
    sampledCount,
    excludesUpcomingInAverages,
    avgIncomeClp,
    avgFixedClp,
    avgVariableClp,
    avgTotalSpentClp,
    avgSavingsGoalClp,
    avgNetBalanceClp,
    avgSavingsRatePct,
    totalIncomeClp,
    totalSpentClp,
    totalSavedTransferredClp,
    totalNetBalanceClp,
    maxBarClp,
    bestSavingCycle,
  };
}
