import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addCalendarDays,
  diffCalendarDays,
  diffDaysInclusive,
  formatChileDate,
  formatClp,
  getCycleBoundsForDate,
  getFollowingCycleBounds,
  getNextCycleBounds,
  parseClpInput,
} from "../src/lib/chile-time";
import { calculateCycleMetrics, isAntExpense } from "../src/lib/finance";
import { calculateHistoricalSummary } from "../src/lib/history";
import {
  cleanCartolaDescription,
  guessCategorySlug,
  parseBankStatementMatrix,
  parseCartolaAmount,
  parseCartolaDate,
} from "../src/lib/cartola-parser";
import type { Cycle, ExpenseWithCategory, FixedExpense } from "../src/types/database";

const BASE_CYCLE: Cycle = {
  id: "cycle-1",
  user_id: "user-1",
  start_date: "2026-11-19",
  end_date: "2026-12-18",
  income_clp: 1_000_000,
  savings_goal_clp: 200_000,
  savings_transferred: true,
  ant_threshold_clp: 7_000,
  notes: null,
  created_at: "2026-11-19T12:00:00Z",
  updated_at: "2026-11-19T12:00:00Z",
};

describe("chile-time", () => {
  it("calculates 19-to-18 cycle bounds across year boundaries", () => {
    assert.deepEqual(getCycleBoundsForDate("2026-12-19"), {
      startDate: "2026-12-19",
      endDate: "2027-01-18",
      nextPaydayDate: "2027-01-19",
    });

    assert.deepEqual(getCycleBoundsForDate("2027-01-05"), {
      startDate: "2026-12-19",
      endDate: "2027-01-18",
      nextPaydayDate: "2027-01-19",
    });
  });

  it("calculates next cycle and following custom cycle bounds", () => {
    assert.deepEqual(getNextCycleBounds("2026-12-17"), {
      startDate: "2026-12-19",
      endDate: "2027-01-18",
      nextPaydayDate: "2027-01-19",
    });

    assert.deepEqual(getFollowingCycleBounds("2027-01-19"), {
      startDate: "2027-01-20",
      endDate: "2027-02-18",
      nextPaydayDate: "2027-02-19",
    });
  });

  it("formats and parses CLP and Chilean dates cleanly", () => {
    assert.equal(formatChileDate("2026-12-18"), "18-12-2026");
    assert.equal(formatClp(12500), "$12.500");
    assert.equal(formatClp(-4000), "-$4.000");
    assert.equal(parseClpInput("$14.036"), 14036);
    assert.equal(diffCalendarDays("2026-11-19", "2026-12-18"), 29);
    assert.equal(diffDaysInclusive("2026-11-19", "2026-12-18"), 30);
    assert.equal(addCalendarDays("2026-12-31", 1), "2027-01-01");
  });
});

describe("finance metrics", () => {
  it("computes daily allowance, remaining today, and ant radar accurately", () => {
    const fixed: FixedExpense[] = [
      {
        id: "f-1",
        user_id: "user-1",
        cycle_id: "cycle-1",
        name: "Arriendo",
        amount_clp: 200_000,
        is_paid: true,
        is_recurring: true,
        due_day: 20,
        created_at: "2026-11-19T12:00:00Z",
      },
    ];

    const expenses: ExpenseWithCategory[] = [
      {
        id: "e-1",
        user_id: "user-1",
        cycle_id: "cycle-1",
        category_id: "cat-1",
        amount_clp: 5_000,
        note: "Café",
        spent_at: "2026-11-19T15:00:00Z",
        created_at: "2026-11-19T15:00:00Z",
        category: {
          id: "cat-1",
          user_id: "user-1",
          name: "Antojos / Hormiga",
          slug: "antojos",
          icon: "coffee",
          color: "#ec4899",
          is_ant_prone: true,
          sort_order: 2,
          created_at: "2026-11-19T12:00:00Z",
        },
      },
    ];

    // Free budget = 1,000,000 - 200,000 - 200,000 = 600,000 across 30 days = 20,000/day
    const metrics = calculateCycleMetrics({
      cycle: BASE_CYCLE,
      fixedExpenses: fixed,
      expenses,
      todayIso: "2026-11-19",
    });

    assert.equal(metrics.freeBudgetClp, 600_000);
    assert.equal(metrics.dailyBaseBudgetClp, 20_000);
    assert.equal(metrics.dailyAllowanceClp, 20_000);
    assert.equal(metrics.todaySpentClp, 5_000);
    assert.equal(metrics.remainingTodayClp, 15_000);
    assert.equal(metrics.antRadar.count, 1);
    assert.equal(metrics.antRadar.totalClp, 5_000);
    assert.equal(isAntExpense(expenses[0], 7_000), true);
  });
});

describe("history summary", () => {
  it("excludes upcoming cycles from averages when active/ended cycles exist", () => {
    const upcomingCycle: Cycle = {
      ...BASE_CYCLE,
      id: "cycle-2",
      start_date: "2026-12-19",
      end_date: "2027-01-18",
      savings_transferred: false,
    };

    const summary = calculateHistoricalSummary({
      cycles: [upcomingCycle, BASE_CYCLE],
      fixedExpenses: [{ cycle_id: "cycle-1", amount_clp: 300_000 }],
      expenses: [{ cycle_id: "cycle-1", amount_clp: 200_000 }],
      todayIso: "2026-12-18",
    });

    assert.equal(summary.sampledCount, 1);
    assert.equal(summary.excludesUpcomingInAverages, true);
    assert.equal(summary.avgIncomeClp, 1_000_000);
    assert.equal(summary.avgTotalSpentClp, 500_000);
    assert.equal(summary.avgNetBalanceClp, 500_000);
    assert.equal(summary.avgSavingsRatePct, 50);
  });
});

describe("cartola-parser", () => {
  it("parses Chilean dates, amounts, descriptions, and categories", () => {
    assert.equal(parseCartolaDate("19/11/2026"), "2026-11-19");
    assert.equal(parseCartolaDate("2026-11-19"), "2026-11-19");
    assert.equal(parseCartolaAmount("3,150.00"), 3150);
    assert.equal(parseCartolaAmount("$14.036,00"), 14036);
    assert.equal(cleanCartolaDescription("Pago:NETFLIX *"), "NETFLIX");
    assert.equal(guessCategorySlug("COMPRA JUMBO VALDIVIA", 35000), "supermercado");
    assert.equal(guessCategorySlug("COPEC ESTACION", 25000), "transporte");
  });

  it("correctly flags pre-salary movements even when all rows share the same day using balance progression", () => {
    // Descendente (más reciente arriba), todos el 19/11/2026:
    // 1) Compra café $3.000 (después del sueldo) -> Saldo: 1.007.000
    // 2) Pago de sueldos +$1.000.000 -> Saldo: 1.010.000
    // 3) Compra previa $5.000 (antes del sueldo) -> Saldo: 10.000
    const rows = [
      ["Fecha", "Descripción", "Cargos", "Abonos", "Saldo"],
      ["19/11/2026", "CAFE CENTRO", "3,000.00", "", "1,007,000.00"],
      ["19/11/2026", "PAGO: DE SUELDOS", "", "1,000,000.00", "1,010,000.00"],
      ["19/11/2026", "KIOSKO MAÑANA", "5,000.00", "", "10,000.00"],
    ];

    const parsed = parseBankStatementMatrix({
      rows,
      cycleStartDate: "2026-11-19",
      cycleEndDate: "2026-12-18",
      existingExpenses: [{ isoDate: "2026-11-19", amountClp: 3000 }],
      existingFixed: [],
    });

    assert.equal(parsed.error, undefined);
    assert.equal(parsed.salaryDetected?.amountClp, 1_000_000);
    assert.equal(parsed.items[0].isBeforeSalary, false);
    assert.equal(parsed.items[0].isDuplicate, true);
    assert.equal(parsed.items[1].isSalary, true);
    assert.equal(parsed.items[2].isBeforeSalary, true);
  });
});
