"use client";

import { useMemo, useOptimistic, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  Circle,
  Flame,
  PiggyBank,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Trash2,
  TrendingDown,
} from "lucide-react";
import type { DashboardPayload } from "@/lib/data";
import {
  deleteExpenseAction,
  saveCycleAction,
  toggleSavingsTransferredAction,
} from "@/app/actions";
import {
  diffCalendarDays,
  formatChileDate,
  formatChileTime,
  formatClp,
  timestampToChileIsoDate,
} from "@/lib/chile-time";
import { calculateCycleMetrics } from "@/lib/finance";
import { CategoryIcon } from "./category-icon";
import { OnboardingCycleCard } from "./onboarding-cycle-card";

interface DashboardViewProps {
  data: DashboardPayload;
}

const PAYDAY_REMINDER_WINDOW_DAYS = 4;

export function DashboardView({ data }: DashboardViewProps) {
  if (!data.activeCycle || !data.metrics) {
    return (
      <OnboardingCycleCard
        todayIso={data.todayIso}
        currentBounds={data.currentBounds}
        nextBounds={data.nextBounds}
      />
    );
  }

  return <DashboardActiveView data={data} />;
}

function DashboardActiveView({ data }: DashboardViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const activeCycle = data.activeCycle!;
  const { todayIso } = data;

  const [optimisticSavingsTransferred, setOptimisticSavingsTransferred] =
    useOptimistic(
      activeCycle.savings_transferred,
      (_current: boolean, next: boolean) => next,
    );

  const [optimisticExpenses, removeOptimisticExpense] = useOptimistic(
    data.expenses,
    (current, deletedId: string) => current.filter((e) => e.id !== deletedId),
  );

  // Recalcular métricas al instante (0 ms) si se borró un gasto de forma optimista
  const metrics = useMemo(() => {
    if (optimisticExpenses.length === data.expenses.length && data.metrics) {
      return data.metrics;
    }
    return calculateCycleMetrics({
      cycle: activeCycle,
      fixedExpenses: data.fixedExpenses,
      expenses: optimisticExpenses,
      todayIso,
    });
  }, [
    optimisticExpenses,
    data.expenses.length,
    data.metrics,
    activeCycle,
    data.fixedExpenses,
    todayIso,
  ]);

  const savingsDelta =
    optimisticSavingsTransferred === activeCycle.savings_transferred
      ? 0
      : optimisticSavingsTransferred
        ? activeCycle.savings_goal_clp
        : -activeCycle.savings_goal_clp;
  const totalSavedHistoricalClp = data.totalSavedHistoricalClp + savingsDelta;

  const isOverToday = metrics.remainingTodayClp < 0;
  const isUpcoming = metrics.lifecycle === "upcoming";
  const isEnded = metrics.lifecycle === "ended";
  const isViewingOtherCycle =
    data.defaultCycleId !== null && activeCycle.id !== data.defaultCycleId;
  const cycleQuery = isViewingOtherCycle ? `?cycle=${activeCycle.id}` : "";
  const recentExpenses = optimisticExpenses.slice(0, 6);

  const daysToNextPayday = diffCalendarDays(todayIso, data.nextBounds.startDate);
  const showStartCurrentBanner = !data.hasCurrentCycle;
  const showPrepareNextBanner =
    data.hasCurrentCycle &&
    !data.hasNextCycle &&
    daysToNextPayday > 0 &&
    daysToNextPayday <= PAYDAY_REMINDER_WINDOW_DAYS;

  const heroAccent = isUpcoming
    ? "border-sky-500/30 from-sky-950/40 via-slate-900 to-slate-950"
    : isEnded
      ? "border-slate-700 from-slate-900 to-slate-950"
      : isOverToday || metrics.paceStatus === "danger"
        ? "border-rose-500/35 from-rose-950/35 via-slate-900 to-slate-950"
        : metrics.paceStatus === "warning"
          ? "border-amber-500/35 from-amber-950/30 via-slate-900 to-slate-950"
          : "border-emerald-500/30 from-emerald-950/35 via-slate-900 to-slate-950";

  const paceBadgeStyle =
    metrics.paceStatus === "danger"
      ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
      : metrics.paceStatus === "warning"
        ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
        : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300";

  function handleQuickCreateCycle(targetMode: "current" | "next") {
    const bounds =
      targetMode === "next" ? data.nextBounds : data.currentBounds;
    const formData = new FormData();
    formData.set("targetMode", targetMode);
    formData.set("startDate", bounds.startDate);
    formData.set("endDate", bounds.endDate);
    formData.set("incomeClp", String(activeCycle.income_clp));
    formData.set("savingsGoalClp", String(activeCycle.savings_goal_clp));
    formData.set("antThresholdClp", String(activeCycle.ant_threshold_clp));
    formData.set("savingsTransferred", "false");
    formData.set("clonePreviousFixed", "true");

    startTransition(async () => {
      const res = await saveCycleAction(formData);
      if (res.ok && res.cycleId) {
        router.push(
          targetMode === "next" ? `/ciclo?cycle=${res.cycleId}` : "/",
        );
      }
    });
  }

  function handleToggleSavings() {
    const nextValue = !optimisticSavingsTransferred;
    startTransition(async () => {
      setOptimisticSavingsTransferred(nextValue);
      await toggleSavingsTransferredAction(activeCycle.id, nextValue);
    });
  }

  function handleDeleteExpense(id: string) {
    startTransition(async () => {
      removeOptimisticExpense(id);
      await deleteExpenseAction(id);
    });
  }

  return (
    <div className="space-y-4">
      {/* Aviso si estás mirando un ciclo distinto al actual */}
      {isViewingOtherCycle && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-700/80 bg-slate-900/90 px-3.5 py-2.5 text-xs">
          <span className="text-slate-300">
            Viendo ciclo{" "}
            <strong className="text-white">
              {formatChileDate(activeCycle.start_date)} →{" "}
              {formatChileDate(activeCycle.end_date)}
            </strong>
          </span>
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-emerald-400 hover:text-emerald-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Ir al actual
          </Link>
        </div>
      )}

      {/* Banner automático: llegó el día 19 y aún no se crea el ciclo vigente */}
      {showStartCurrentBanner && (
        <section className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-emerald-300">
                ¡Nuevo ciclo disponible ({formatChileDate(data.currentBounds.startDate)} →{" "}
                {formatChileDate(data.currentBounds.endDate)})!
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                Inicia tu ciclo de este mes en 1 toque. Se copiarán tu sueldo,
                meta de ahorro y todos tus gastos fijos mensuales.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isPending}
            onClick={() => handleQuickCreateCycle("current")}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <CalendarPlus className="h-4 w-4" />
            {isPending
              ? "Creando ciclo..."
              : `Iniciar ciclo ${formatChileDate(data.currentBounds.startDate)}`}
          </button>
        </section>
      )}

      {/* Banner previo al pago: faltan <= 4 días para el término del ciclo vigente */}
      {showPrepareNextBanner && (
        <section className="rounded-2xl border border-sky-500/35 bg-sky-500/10 p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-sky-300">
                {daysToNextPayday === 1
                  ? "Mañana comienza tu próximo ciclo"
                  : `Faltan ${daysToNextPayday} días para tu próximo ciclo`}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-300">
                Prepara el ciclo {formatChileDate(data.nextBounds.startDate)} →{" "}
                {formatChileDate(data.nextBounds.endDate)} clonando tus fijos.
              </p>
            </div>
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleQuickCreateCycle("next")}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-sky-400 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-sky-300 disabled:opacity-50"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              Preparar
            </button>
          </div>
        </section>
      )}

      {/* HERO: ¿Cuánto puedo gastar HOY? */}
      <section
        className={`rounded-3xl border bg-gradient-to-b p-5 shadow-2xl ${heroAccent}`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-300">
            {isUpcoming
              ? `Cupo diario proyectado (parte el ${formatChileDate(activeCycle.start_date)})`
              : isEnded
                ? "Saldo libre al cierre del ciclo"
                : isOverToday
                  ? "Te pasaste del cupo de HOY por"
                  : "¿Cuánto puedes gastar HOY?"}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${paceBadgeStyle}`}
          >
            {metrics.paceStatus === "danger" ? (
              <AlertTriangle className="h-3 w-3" />
            ) : metrics.paceStatus === "warning" ? (
              <TrendingDown className="h-3 w-3" />
            ) : (
              <ShieldCheck className="h-3 w-3" />
            )}
            {isEnded ? "Ciclo cerrado" : metrics.paceLabel}
          </span>
        </div>

        <div className="mt-2 flex items-baseline gap-2">
          <p
            className={`tabular-nums text-4xl font-extrabold tracking-tight sm:text-5xl ${
              isUpcoming
                ? "text-sky-300"
                : isEnded
                  ? metrics.remainingFreeClp >= 0
                    ? "text-emerald-400"
                    : "text-rose-400"
                  : isOverToday
                    ? "text-rose-400"
                    : metrics.paceStatus === "warning"
                      ? "text-amber-300"
                      : "text-emerald-400"
            }`}
          >
            {isUpcoming
              ? formatClp(metrics.dailyBaseBudgetClp)
              : isEnded
                ? formatClp(metrics.remainingFreeClp)
                : formatClp(
                    isOverToday
                      ? Math.abs(metrics.remainingTodayClp)
                      : metrics.remainingTodayClp,
                  )}
          </p>
          {isUpcoming && (
            <span className="text-sm font-medium text-slate-400">/ día</span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-white/5 bg-slate-950/60 p-3 text-center">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-400">
              {isEnded ? "Cupo base" : "Cupo hoy"}
            </p>
            <p className="tabular-nums mt-0.5 text-sm font-bold text-white">
              {formatClp(
                isEnded ? metrics.dailyBaseBudgetClp : metrics.dailyAllowanceClp,
              )}
            </p>
          </div>
          <div className="border-x border-slate-800/80">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">
              {isEnded ? "Total var." : "Gastado hoy"}
            </p>
            <p className="tabular-nums mt-0.5 text-sm font-bold text-rose-300">
              {formatClp(
                isEnded ? metrics.totalVariableSpentClp : metrics.todaySpentClp,
              )}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-400">
              {isEnded ? "Días ciclo" : "Desde mañana"}
            </p>
            <p className="tabular-nums mt-0.5 text-sm font-bold text-slate-200">
              {isEnded
                ? `${metrics.totalDays} d`
                : formatClp(metrics.tomorrowDailyAllowanceClp)}
            </p>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <CalendarClock className="h-3.5 w-3.5 text-slate-500" />
            {isUpcoming
              ? `Faltan ${metrics.daysUntilStart} días para el inicio del ciclo`
              : isEnded
                ? `Finalizó el ${formatChileDate(activeCycle.end_date)}`
                : metrics.remainingDays === 1
                  ? "Último día del ciclo"
                  : `Quedan ${metrics.remainingDays} días (hasta ${formatChileDate(activeCycle.end_date)})`}
          </span>
          <span className="tabular-nums font-medium text-slate-300">
            Pago: {formatChileDate(metrics.nextPaydayIso)}
          </span>
        </div>
      </section>

      {/* Tarjeta de Ahorro "Págate primero" */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                optimisticSavingsTransferred
                  ? "bg-emerald-500/20 text-emerald-400"
                  : "bg-amber-500/15 text-amber-400"
              }`}
            >
              <PiggyBank className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-400">
                Ahorro intocable del ciclo
              </p>
              <p className="tabular-nums text-xl font-bold text-white">
                {formatClp(activeCycle.savings_goal_clp)}
              </p>
              {totalSavedHistoricalClp > 0 && (
                <p className="mt-0.5 text-[11px] text-emerald-400">
                  Acumulado apartado:{" "}
                  <span className="tabular-nums font-semibold">
                    {formatClp(totalSavedHistoricalClp)}
                  </span>
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={activeCycle.savings_goal_clp <= 0}
            onClick={handleToggleSavings}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition active:scale-95 disabled:opacity-50 ${
              optimisticSavingsTransferred
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : "border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
            }`}
          >
            {optimisticSavingsTransferred ? (
              <>
                <CheckCircle2 className="h-4 w-4" />
                Apartado
              </>
            ) : (
              <>
                <Circle className="h-4 w-4" />
                Marcar apartado
              </>
            )}
          </button>
        </div>
      </section>

      {/* KPIs rápidos: Saldo libre, Fijos pendientes, Hormiga */}
      <section className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3">
          <p className="text-[11px] text-slate-400">Saldo libre</p>
          <p
            className={`tabular-nums mt-1 text-base font-bold ${
              metrics.remainingFreeClp < 0 ? "text-rose-400" : "text-white"
            }`}
          >
            {formatClp(metrics.remainingFreeClp)}
          </p>
          <p className="tabular-nums mt-0.5 text-[10px] text-slate-500">
            de {formatClp(metrics.freeBudgetClp)}
          </p>
        </div>

        <Link
          href={`/ciclo${cycleQuery}`}
          className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3 transition hover:border-slate-700"
        >
          <p className="flex items-center gap-1 text-[11px] text-slate-400">
            <Receipt className="h-3 w-3 text-slate-500" />
            Fijos pend.
          </p>
          <p className="tabular-nums mt-1 text-base font-bold text-white">
            {formatClp(metrics.pendingFixedClp)}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500">
            {metrics.pendingFixedCount === 0
              ? "Todo al día"
              : `${metrics.pendingFixedCount} por pagar`}
          </p>
        </Link>

        <Link
          href={`/movimientos${cycleQuery}`}
          className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3 transition hover:border-slate-700"
        >
          <p className="flex items-center gap-1 text-[11px] text-amber-400/90">
            <Flame className="h-3 w-3" />
            Hormiga
          </p>
          <p className="tabular-nums mt-1 text-base font-bold text-amber-300">
            {formatClp(metrics.antRadar.totalClp)}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500">
            {metrics.antRadar.count} compras
          </p>
        </Link>
      </section>

      {/* Semáforo de ritmo: % ciclo vs % gastado */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">Semáforo de ritmo</h2>
          <span className="tabular-nums text-xs text-slate-400">
            Día {metrics.elapsedDays} de {metrics.totalDays}
          </span>
        </div>

        <div className="space-y-3">
          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="text-slate-400">Avance del ciclo</span>
              <span className="tabular-nums font-semibold text-slate-200">
                {metrics.cycleProgressPct}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-slate-400 transition-all"
                style={{ width: `${Math.min(100, metrics.cycleProgressPct)}%` }}
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="text-slate-400">Saldo libre gastado</span>
              <span
                className={`tabular-nums font-semibold ${
                  metrics.paceStatus === "danger"
                    ? "text-rose-400"
                    : metrics.paceStatus === "warning"
                      ? "text-amber-300"
                      : "text-emerald-400"
                }`}
              >
                {metrics.budgetUsedPct}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-all ${
                  metrics.paceStatus === "danger"
                    ? "bg-rose-500"
                    : metrics.paceStatus === "warning"
                      ? "bg-amber-400"
                      : "bg-emerald-500"
                }`}
                style={{
                  width: `${Math.min(100, Math.max(0, metrics.budgetUsedPct))}%`,
                }}
              />
            </div>
          </div>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-slate-400">
          {metrics.paceMessage}
        </p>
      </section>

      {/* Alerta si aún no carga gastos fijos */}
      {data.fixedExpenses.length === 0 && (
        <Link
          href={`/ciclo${cycleQuery}`}
          className="flex items-center justify-between rounded-2xl border border-dashed border-emerald-500/40 bg-emerald-500/5 px-4 py-3.5 text-xs transition hover:bg-emerald-500/10"
        >
          <div>
            <p className="font-semibold text-emerald-300">
              Agrega tus gastos fijos del ciclo
            </p>
            <p className="mt-0.5 text-slate-400">
              Arriendo, cuentas, internet o suscripciones para que el cupo
              diario sea 100% real.
            </p>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-emerald-400" />
        </Link>
      )}

      {/* Últimos gastos */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">Últimos gastos</h2>
          <Link
            href={`/movimientos${cycleQuery}`}
            className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
          >
            Ver todo
          </Link>
        </div>

        {recentExpenses.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-500">
            Aún no registras gastos variables en este ciclo. Usa el botón{" "}
            <span className="font-semibold text-emerald-400">+ Gasto</span>{" "}
            abajo cuando compres algo.
          </p>
        ) : (
          <ul className="divide-y divide-slate-800/80">
            {recentExpenses.map((exp) => {
              const expIso = timestampToChileIsoDate(exp.spent_at);
              const dateLabel =
                expIso === todayIso
                  ? `Hoy ${formatChileTime(exp.spent_at)}`
                  : `${formatChileDate(expIso)} · ${formatChileTime(exp.spent_at)}`;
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
                      <p className="truncate text-sm font-semibold text-slate-100">
                        {exp.note || exp.category?.name || "Gasto"}
                      </p>
                      <p className="truncate text-[11px] text-slate-400">
                        {exp.category?.name ?? "Sin categoría"} · {dateLabel}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="tabular-nums text-sm font-bold text-rose-300">
                      -{formatClp(exp.amount_clp)}
                    </span>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleDeleteExpense(exp.id)}
                      className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-400"
                      aria-label="Eliminar gasto"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
