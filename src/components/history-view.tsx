"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  Award,
  BarChart3,
  CheckCircle2,
  PiggyBank,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import type { HistoryPayload } from "@/lib/data";
import { formatChileDate, formatClp } from "@/lib/chile-time";
import { OnboardingCycleCard } from "./onboarding-cycle-card";

interface HistoryViewProps {
  data: HistoryPayload;
}

export function HistoryView({ data }: HistoryViewProps) {
  const { summary } = data;

  if (summary.rows.length === 0) {
    return (
      <OnboardingCycleCard
        todayIso={data.todayIso}
        currentBounds={data.currentBounds}
        nextBounds={data.nextBounds}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Encabezado */}
      <section className="rounded-3xl border border-emerald-500/25 bg-gradient-to-b from-emerald-950/25 via-slate-900 to-slate-950 p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
            <BarChart3 className="h-3.5 w-3.5" />
            Histórico y promedios
          </span>
          <span className="text-[11px] text-slate-400">
            {summary.rows.length}{" "}
            {summary.rows.length === 1 ? "ciclo registrado" : "ciclos registrados"}
          </span>
        </div>

        <div className="mt-3 flex items-baseline justify-between gap-2">
          <div>
            <p className="text-xs text-slate-400">
              Tasa promedio de ahorro real
            </p>
            <p
              className={`tabular-nums mt-0.5 text-3xl font-extrabold ${
                summary.avgSavingsRatePct >= 15
                  ? "text-emerald-400"
                  : summary.avgSavingsRatePct > 0
                    ? "text-amber-300"
                    : "text-rose-400"
              }`}
            >
              {summary.avgSavingsRatePct}%
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-400">Ahorro apartado acumulado</p>
            <p className="tabular-nums mt-0.5 text-xl font-bold text-white">
              {formatClp(summary.totalSavedTransferredClp)}
            </p>
          </div>
        </div>

        {summary.excludesUpcomingInAverages && (
          <p className="mt-2.5 rounded-xl bg-slate-950/60 px-3 py-2 text-[11px] text-slate-400">
            Los promedios se calculan sobre {summary.sampledCount}{" "}
            {summary.sampledCount === 1
              ? "ciclo iniciado"
              : "ciclos iniciados"}{" "}
            (excluyen ciclos futuros recién preparados para no distorsionar tus
            gastos).
          </p>
        )}
      </section>

      {/* Promedios por ciclo (2x2 KPIs) */}
      <section className="grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5">
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <Wallet className="h-3.5 w-3.5 text-sky-400" />
            Ingreso promedio
          </p>
          <p className="tabular-nums mt-1.5 text-lg font-bold text-white">
            {formatClp(summary.avgIncomeClp)}
          </p>
          <p className="tabular-nums mt-0.5 text-[10px] text-slate-500">
            Total: {formatClp(summary.totalIncomeClp)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5">
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <TrendingDown className="h-3.5 w-3.5 text-rose-400" />
            Gasto promedio
          </p>
          <p className="tabular-nums mt-1.5 text-lg font-bold text-rose-300">
            {formatClp(summary.avgTotalSpentClp)}
          </p>
          <p className="tabular-nums mt-0.5 text-[10px] text-slate-500">
            Fijos {formatClp(summary.avgFixedClp)} · Var.{" "}
            {formatClp(summary.avgVariableClp)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5">
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
            Ahorro real prom.
          </p>
          <p
            className={`tabular-nums mt-1.5 text-lg font-bold ${
              summary.avgNetBalanceClp >= 0
                ? "text-emerald-400"
                : "text-rose-400"
            }`}
          >
            {formatClp(summary.avgNetBalanceClp)}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500">
            Ingreso − fijos − variables
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-3.5">
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <PiggyBank className="h-3.5 w-3.5 text-amber-400" />
            Meta ahorro prom.
          </p>
          <p className="tabular-nums mt-1.5 text-lg font-bold text-amber-300">
            {formatClp(summary.avgSavingsGoalClp)}
          </p>
          <p className="tabular-nums mt-0.5 text-[10px] text-slate-500">
            Balance neto acum.: {formatClp(summary.totalNetBalanceClp)}
          </p>
        </div>
      </section>

      {/* Mejor ciclo (cuando hay 2 o más ciclos muestreados) */}
      {summary.sampledCount >= 2 && summary.bestSavingCycle && (
        <section className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <Award className="h-4.5 w-4.5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-emerald-300">
                Tu mejor ciclo de ahorro
              </p>
              <p className="text-xs text-slate-300">
                {formatChileDate(summary.bestSavingCycle.cycle.start_date)} →{" "}
                {formatChileDate(summary.bestSavingCycle.cycle.end_date)}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="tabular-nums text-sm font-bold text-emerald-400">
              {formatClp(summary.bestSavingCycle.netBalanceClp)}
            </p>
            <p className="tabular-nums text-[11px] text-slate-400">
              {summary.bestSavingCycle.savingsRatePct}% del ingreso
            </p>
          </div>
        </section>
      )}

      {/* Comparativa visual ciclo por ciclo */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">
            Evolución por ciclo (19 al 18)
          </h2>
          <span className="text-[11px] text-slate-500">
            Toca un ciclo para abrirlo
          </span>
        </div>

        <div className="space-y-3">
          {summary.rows.map((row) => {
            const incomePct = Math.max(
              4,
              Math.round((row.incomeClp / summary.maxBarClp) * 100),
            );
            const fixedPct = Math.round(
              (row.fixedSpentClp / summary.maxBarClp) * 100,
            );
            const variablePct = Math.round(
              (row.variableSpentClp / summary.maxBarClp) * 100,
            );

            const statusBadge =
              row.lifecycle === "active"
                ? {
                    label: "Actual",
                    cls: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
                  }
                : row.lifecycle === "upcoming"
                  ? {
                      label: "Próximo",
                      cls: "border-sky-500/40 bg-sky-500/15 text-sky-300",
                    }
                  : {
                      label: "Cerrado",
                      cls: "border-slate-700 bg-slate-800 text-slate-300",
                    };

            return (
              <Link
                key={row.cycle.id}
                href={`/?cycle=${row.cycle.id}`}
                className="block rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5 transition hover:border-emerald-500/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white">
                      {formatChileDate(row.cycle.start_date)} →{" "}
                      {formatChileDate(row.cycle.end_date)}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusBadge.cls}`}
                    >
                      {statusBadge.label}
                    </span>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-slate-500" />
                </div>

                {/* Barras comparativas: Ingreso vs Gasto total (Fijos + Variables) */}
                <div className="mt-3 space-y-2">
                  <div>
                    <div className="mb-1 flex justify-between text-[11px]">
                      <span className="text-slate-400">Ingreso</span>
                      <span className="tabular-nums font-semibold text-sky-300">
                        {formatClp(row.incomeClp)}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-sky-500/80"
                        style={{ width: `${incomePct}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-[11px]">
                      <span className="text-slate-400">
                        Gastos (Fijos {formatClp(row.fixedSpentClp)} + Var.{" "}
                        {formatClp(row.variableSpentClp)})
                      </span>
                      <span className="tabular-nums font-semibold text-rose-300">
                        {formatClp(row.totalSpentClp)}
                      </span>
                    </div>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      {fixedPct > 0 && (
                        <div
                          className="h-full bg-amber-500/80"
                          style={{ width: `${Math.min(100, fixedPct)}%` }}
                        />
                      )}
                      {variablePct > 0 && (
                        <div
                          className="h-full bg-rose-500/85"
                          style={{
                            width: `${Math.min(100 - fixedPct, variablePct)}%`,
                          }}
                        />
                      )}
                    </div>
                  </div>
                </div>

                {/* Pie de tarjeta: Ahorro real + estado de meta apartada */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5 text-[11px]">
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    {row.savingsTransferred ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                        Meta apartada:{" "}
                        <strong className="tabular-nums text-emerald-300">
                          {formatClp(row.savingsGoalClp)}
                        </strong>
                      </>
                    ) : (
                      <>
                        Meta ahorro:{" "}
                        <strong className="tabular-nums text-slate-200">
                          {formatClp(row.savingsGoalClp)}
                        </strong>
                      </>
                    )}
                  </span>

                  <span
                    className={`tabular-nums font-bold ${
                      row.netBalanceClp >= 0
                        ? "text-emerald-400"
                        : "text-rose-400"
                    }`}
                  >
                    Balance: {formatClp(row.netBalanceClp)} (
                    {row.savingsRatePct}%)
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
