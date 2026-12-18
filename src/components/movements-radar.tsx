"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { FileSpreadsheet, Flame, Sparkles, Trash2, TrendingUp } from "lucide-react";
import type { DashboardPayload } from "@/lib/data";
import type { ExpenseWithCategory } from "@/types/database";
import { deleteExpenseAction } from "@/app/actions";
import {
  formatChileDayHeading,
  formatChileTime,
  formatClp,
  timestampToChileIsoDate,
} from "@/lib/chile-time";
import { calculateCycleMetrics, isAntExpense } from "@/lib/finance";
import { CategoryIcon } from "./category-icon";
import { OnboardingCycleCard } from "./onboarding-cycle-card";

interface MovementsRadarProps {
  data: DashboardPayload;
}

export function MovementsRadar({ data }: MovementsRadarProps) {
  const [filterMode, setFilterMode] = useState<string>("all"); // 'all' | 'ant' | categoryId
  const [, startTransition] = useTransition();

  const [optimisticExpenses, removeOptimisticExpense] = useOptimistic(
    data.expenses,
    (current, deletedId: string) => current.filter((e) => e.id !== deletedId),
  );

  const metrics = useMemo(() => {
    if (!data.activeCycle) return null;
    if (optimisticExpenses.length === data.expenses.length && data.metrics) {
      return data.metrics;
    }
    return calculateCycleMetrics({
      cycle: data.activeCycle,
      fixedExpenses: data.fixedExpenses,
      expenses: optimisticExpenses,
      todayIso: data.todayIso,
    });
  }, [
    data.activeCycle,
    data.expenses.length,
    data.metrics,
    data.fixedExpenses,
    data.todayIso,
    optimisticExpenses,
  ]);

  const thresholdClp = metrics?.antRadar.thresholdClp ?? 7000;

  const filteredExpenses = useMemo(() => {
    if (filterMode === "all") return optimisticExpenses;
    if (filterMode === "ant") {
      return optimisticExpenses.filter((e) => isAntExpense(e, thresholdClp));
    }
    return optimisticExpenses.filter((e) => e.category_id === filterMode);
  }, [optimisticExpenses, filterMode, thresholdClp]);

  const groupedByDate = useMemo(() => {
    const groups = new Map<
      string,
      { isoDate: string; totalClp: number; items: ExpenseWithCategory[] }
    >();

    for (const exp of filteredExpenses) {
      const isoDate = timestampToChileIsoDate(exp.spent_at);
      const existing = groups.get(isoDate);
      if (existing) {
        existing.totalClp += exp.amount_clp;
        existing.items.push(exp);
      } else {
        groups.set(isoDate, {
          isoDate,
          totalClp: exp.amount_clp,
          items: [exp],
        });
      }
    }

    return Array.from(groups.values());
  }, [filteredExpenses]);

  if (!data.activeCycle || !metrics) {
    return (
      <OnboardingCycleCard
        todayIso={data.todayIso}
        currentBounds={data.currentBounds}
        nextBounds={data.nextBounds}
      />
    );
  }

  const { todayIso, categories, activeCycle } = data;
  const cycleQuery =
    data.defaultCycleId && activeCycle.id !== data.defaultCycleId
      ? `?cycle=${activeCycle.id}`
      : "";

  return (
    <div className="space-y-4">
      {/* Acceso rápido para importar cartola Excel sin perder el registro manual */}
      <Link
        href={`/importar${cycleQuery}`}
        className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs transition hover:bg-emerald-500/15"
      >
        <div className="flex items-center gap-2.5">
          <FileSpreadsheet className="h-4.5 w-4.5 shrink-0 text-emerald-400" />
          <div>
            <p className="font-bold text-emerald-300">
              Importar cartola Excel (.xls / .xlsx)
            </p>
            <p className="text-[11px] text-slate-300">
              Sube tu cartola bancaria sin duplicar los gastos manuales
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-xl bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-slate-950">
          Subir
        </span>
      </Link>

      {/* Radar de Gastos Hormiga */}
      <section className="rounded-3xl border border-amber-500/30 bg-gradient-to-b from-amber-950/30 via-slate-900 to-slate-950 p-5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
            <Flame className="h-3.5 w-3.5" />
            Radar de gastos hormiga
          </span>
          <span className="tabular-nums text-[11px] text-slate-400">
            Umbral ≤ {formatClp(metrics.antRadar.thresholdClp)}
          </span>
        </div>

        <div className="mt-3 flex items-baseline justify-between gap-2">
          <p className="tabular-nums text-3xl font-extrabold text-amber-300">
            {formatClp(metrics.antRadar.totalClp)}
          </p>
          <span className="tabular-nums text-xs font-semibold text-slate-300">
            {metrics.antRadar.pctOfFreeBudget}% de tu saldo libre
          </span>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          {metrics.antRadar.count === 0
            ? "Cero gastos hormiga detectados en este ciclo. ¡Excelente control!"
            : `Llevas ${metrics.antRadar.count} compras pequeñas o impulsivas (delivery, antojos, salidas o montos ≤ ${formatClp(metrics.antRadar.thresholdClp)}). Reducir esto a la mitad va directo a tu ahorro.`}
        </p>
      </section>

      {/* Top Culpables del ciclo */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-bold text-white">
            <TrendingUp className="h-4 w-4 text-emerald-400" />
            Dónde se fue tu plata
          </h2>
          <span className="tabular-nums text-xs text-slate-400">
            Total: {formatClp(metrics.totalVariableSpentClp)}
          </span>
        </div>

        {metrics.categoryBreakdown.length === 0 ? (
          <p className="py-3 text-center text-xs text-slate-500">
            Todavía no hay gastos registrados en este ciclo.
          </p>
        ) : (
          <div className="space-y-3">
            {metrics.categoryBreakdown.map((cat) => (
              <div key={cat.categoryId}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 font-medium text-slate-200">
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-lg"
                      style={{
                        backgroundColor: `${cat.color}22`,
                        color: cat.color,
                      }}
                    >
                      <CategoryIcon name={cat.icon} className="h-3.5 w-3.5" />
                    </span>
                    {cat.name}
                    <span className="text-[11px] text-slate-500">
                      ({cat.count})
                    </span>
                  </span>
                  <span className="tabular-nums font-bold text-white">
                    {formatClp(cat.totalClp)}{" "}
                    <span className="font-normal text-slate-400">
                      ({cat.pctOfSpent}%)
                    </span>
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.max(4, cat.pctOfSpent)}%`,
                      backgroundColor: cat.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Filtros de movimientos */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setFilterMode("all")}
          className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
            filterMode === "all"
              ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
              : "border-slate-800 bg-slate-900 text-slate-400"
          }`}
        >
          Todos ({optimisticExpenses.length})
        </button>
        <button
          type="button"
          onClick={() => setFilterMode("ant")}
          className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
            filterMode === "ant"
              ? "border-amber-500 bg-amber-500/15 text-amber-300"
              : "border-slate-800 bg-slate-900 text-slate-400"
          }`}
        >
          <Sparkles className="h-3 w-3" />
          Solo Hormiga ({metrics.antRadar.count})
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setFilterMode(cat.id)}
            className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              filterMode === cat.id
                ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                : "border-slate-800 bg-slate-900 text-slate-400"
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {/* Historial agrupado por día (formato chileno dd-mm-yyyy y hora 24h) */}
      {groupedByDate.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 text-center text-xs text-slate-500">
          No hay movimientos para el filtro seleccionado.
        </div>
      ) : (
        <div className="space-y-3">
          {groupedByDate.map((group) => (
            <section
              key={group.isoDate}
              className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4"
            >
              <div className="mb-2.5 flex items-center justify-between border-b border-slate-800/80 pb-2 text-xs">
                <span className="font-bold text-slate-200">
                  {formatChileDayHeading(group.isoDate, todayIso)}
                </span>
                <span className="tabular-nums font-bold text-rose-300">
                  -{formatClp(group.totalClp)}
                </span>
              </div>

              <ul className="divide-y divide-slate-800/70">
                {group.items.map((exp) => {
                  const ant = isAntExpense(exp, thresholdClp);
                  return (
                    <li
                      key={exp.id}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                          style={{
                            backgroundColor: `${exp.category?.color ?? "#64748b"}22`,
                            color: exp.category?.color ?? "#94a3b8",
                          }}
                        >
                          <CategoryIcon
                            name={exp.category?.icon ?? "tag"}
                            className="h-4 w-4"
                          />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-white">
                              {exp.note || exp.category?.name || "Gasto"}
                            </p>
                            {ant && (
                              <span className="shrink-0 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                Hormiga
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400">
                            {exp.category?.name ?? "Sin categoría"} ·{" "}
                            {formatChileTime(exp.spent_at)} hrs
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className="tabular-nums text-sm font-bold text-rose-300">
                          -{formatClp(exp.amount_clp)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            startTransition(async () => {
                              removeOptimisticExpense(exp.id);
                              await deleteExpenseAction(exp.id);
                            })
                          }
                          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-400 active:scale-90"
                          aria-label="Eliminar gasto"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
