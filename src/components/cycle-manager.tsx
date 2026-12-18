"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarPlus,
  CheckCircle2,
  Circle,
  Copy,
  FileSpreadsheet,
  PiggyBank,
  Plus,
  Receipt,
  Save,
  Trash2,
} from "lucide-react";
import type { DashboardPayload } from "@/lib/data";
import type { FixedExpense } from "@/types/database";
import {
  addFixedExpenseAction,
  clonePreviousFixedExpensesAction,
  deleteFixedExpenseAction,
  saveCycleAction,
  toggleFixedExpensePaidAction,
} from "@/app/actions";
import {
  diffDaysInclusive,
  formatChileDate,
  formatClp,
  parseClpInput,
} from "@/lib/chile-time";
import { OnboardingCycleCard } from "./onboarding-cycle-card";

interface CycleManagerProps {
  data: DashboardPayload;
}

const SAVINGS_PRESETS = [10, 15, 20];

function formatNumber(n: number): string {
  if (!n) return "";
  return new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 }).format(n);
}

export function CycleManager({ data }: CycleManagerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  if (!data.activeCycle || !data.metrics) {
    return (
      <OnboardingCycleCard
        todayIso={data.todayIso}
        currentBounds={data.currentBounds}
        nextBounds={data.nextBounds}
      />
    );
  }

  return (
    <CycleManagerActive
      key={data.activeCycle.id}
      data={data}
      isPending={isPending}
      startTransition={startTransition}
      onSelectCycle={(id) => router.push(`/ciclo?cycle=${id}`)}
    />
  );
}

interface CycleManagerActiveProps {
  data: DashboardPayload;
  isPending: boolean;
  startTransition: React.TransitionStartFunction;
  onSelectCycle: (cycleId: string) => void;
}

function CycleManagerActive({
  data,
  isPending,
  startTransition,
  onSelectCycle,
}: CycleManagerActiveProps) {
  const cycle = data.activeCycle!;
  const metrics = data.metrics!;

  type FixedOptimisticAction =
    | { type: "toggle"; id: string; isPaid: boolean }
    | { type: "delete"; id: string }
    | { type: "add"; item: FixedExpense };

  const [optimisticFixed, dispatchOptimisticFixed] = useOptimistic(
    data.fixedExpenses,
    (current: FixedExpense[], action: FixedOptimisticAction) => {
      if (action.type === "toggle") {
        return current.map((f) =>
          f.id === action.id ? { ...f, is_paid: action.isPaid } : f,
        );
      }
      if (action.type === "delete") {
        return current.filter((f) => f.id !== action.id);
      }
      return [...current, action.item];
    },
  );

  const optimisticTotalFixedClp = optimisticFixed.reduce(
    (acc, f) => acc + f.amount_clp,
    0,
  );
  const optimisticPaidFixedClp = optimisticFixed
    .filter((f) => f.is_paid)
    .reduce((acc, f) => acc + f.amount_clp, 0);
  const optimisticPendingFixedClp =
    optimisticTotalFixedClp - optimisticPaidFixedClp;

  const [startDate, setStartDate] = useState(cycle.start_date);
  const [endDate, setEndDate] = useState(cycle.end_date);
  const [income, setIncome] = useState(cycle.income_clp);
  const [savingsGoal, setSavingsGoal] = useState(cycle.savings_goal_clp);
  const [antThreshold, setAntThreshold] = useState(cycle.ant_threshold_clp);
  const [savingsTransferred, setSavingsTransferred] = useState(
    cycle.savings_transferred,
  );
  const [cycleMessage, setCycleMessage] = useState<string | null>(null);
  const [cycleError, setCycleError] = useState<string | null>(null);

  // Nuevo gasto fijo
  const [fixedName, setFixedName] = useState("");
  const [fixedAmount, setFixedAmount] = useState(0);
  const [fixedDueDay, setFixedDueDay] = useState("");
  const [fixedRecurring, setFixedRecurring] = useState(true);
  const [fixedError, setFixedError] = useState<string | null>(null);

  const hasNextCycle = data.hasNextCycle;

  const isDateRangeValid =
    Boolean(startDate) && Boolean(endDate) && endDate >= startDate;
  const previewTotalDays = isDateRangeValid
    ? Math.max(1, diffDaysInclusive(startDate, endDate))
    : metrics.totalDays;
  const previewFreeBudget = income - optimisticTotalFixedClp - savingsGoal;
  const previewDailyBase = Math.floor(previewFreeBudget / previewTotalDays);

  function applyPercent(pct: number) {
    if (income <= 0) return;
    setSavingsGoal(Math.round((income * pct) / 100 / 1000) * 1000);
  }

  function handleSaveCycle(e: React.FormEvent) {
    e.preventDefault();
    setCycleError(null);
    setCycleMessage(null);

    if (!isDateRangeValid) {
      setCycleError(
        "La fecha de término no puede ser anterior a la fecha de inicio.",
      );
      return;
    }

    const formData = new FormData();
    formData.set("cycleId", cycle.id);
    formData.set("startDate", startDate);
    formData.set("endDate", endDate);
    formData.set("incomeClp", String(income));
    formData.set("savingsGoalClp", String(savingsGoal));
    formData.set("antThresholdClp", String(antThreshold));
    formData.set("savingsTransferred", String(savingsTransferred));

    startTransition(async () => {
      const res = await saveCycleAction(formData);
      if (!res.ok) {
        setCycleError(res.error ?? "No se pudo guardar el ciclo.");
      } else {
        setCycleMessage("Ciclo actualizado correctamente.");
      }
    });
  }

  function handlePrepareNextCycle() {
    setCycleError(null);
    setCycleMessage(null);
    const formData = new FormData();
    formData.set("targetMode", "next");
    formData.set("startDate", data.nextBounds.startDate);
    formData.set("endDate", data.nextBounds.endDate);
    formData.set("incomeClp", String(income || cycle.income_clp));
    formData.set("savingsGoalClp", String(savingsGoal));
    formData.set("antThresholdClp", String(antThreshold));
    formData.set("savingsTransferred", "false");
    formData.set("clonePreviousFixed", "true");

    startTransition(async () => {
      const res = await saveCycleAction(formData);
      if (!res.ok) {
        setCycleError(res.error ?? "No se pudo crear el próximo ciclo.");
      } else if (res.cycleId) {
        onSelectCycle(res.cycleId);
      }
    });
  }

  function handleAddFixed(e: React.FormEvent) {
    e.preventDefault();
    setFixedError(null);

    if (!fixedName.trim() || fixedAmount <= 0) {
      setFixedError("Completa el nombre y un monto mayor a $0.");
      return;
    }

    const cleanName = fixedName.trim();
    const parsedDueDay = fixedDueDay ? Number.parseInt(fixedDueDay, 10) : null;
    const validDueDay =
      parsedDueDay && parsedDueDay >= 1 && parsedDueDay <= 31
        ? parsedDueDay
        : null;

    const formData = new FormData();
    formData.set("cycleId", cycle.id);
    formData.set("name", cleanName);
    formData.set("amountClp", String(fixedAmount));
    formData.set("dueDay", fixedDueDay);
    formData.set("isRecurring", String(fixedRecurring));

    const tempItem: FixedExpense = {
      id: `temp-${Date.now()}`,
      user_id: cycle.user_id,
      cycle_id: cycle.id,
      name: cleanName,
      amount_clp: fixedAmount,
      is_paid: false,
      is_recurring: fixedRecurring,
      due_day: validDueDay,
      created_at: new Date().toISOString(),
    };

    setFixedName("");
    setFixedAmount(0);
    setFixedDueDay("");
    setFixedRecurring(true);

    startTransition(async () => {
      dispatchOptimisticFixed({ type: "add", item: tempItem });
      const res = await addFixedExpenseAction(formData);
      if (!res.ok) {
        setFixedError(res.error ?? "No se pudo agregar el gasto fijo.");
      }
    });
  }

  function handleCloneFixed() {
    setFixedError(null);
    startTransition(async () => {
      const res = await clonePreviousFixedExpensesAction(cycle.id);
      if (!res.ok) {
        setFixedError(res.error ?? "No se pudieron copiar los fijos.");
      }
    });
  }

  return (
    <div className="space-y-4">
      {/* Selector de ciclos + botón preparar próximo ciclo del 19 */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-slate-400">
              Ciclo seleccionado (19 al 18)
            </p>
            <p className="text-sm font-bold text-white">
              {formatChileDate(cycle.start_date)} →{" "}
              {formatChileDate(cycle.end_date)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href={
                data.defaultCycleId && cycle.id !== data.defaultCycleId
                  ? `/importar?cycle=${cycle.id}`
                  : "/importar"
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
              Importar Excel
            </Link>

            {!hasNextCycle && (
              <button
                type="button"
                disabled={isPending}
                onClick={handlePrepareNextCycle}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                Crear ciclo {formatChileDate(data.nextBounds.startDate)}
              </button>
            )}
          </div>
        </div>

        {data.cycles.length > 1 && (
          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
            {data.cycles.map((c) => {
              const active = c.id === cycle.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectCycle(c.id)}
                  className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                      : "border-slate-800 bg-slate-950 text-slate-400 hover:text-white"
                  }`}
                >
                  {formatChileDate(c.start_date)}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Ecuación del mes: Sueldo - Fijos - Ahorro = Libre */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
          <PiggyBank className="h-4 w-4 text-emerald-400" />
          Distribución del sueldo
        </h2>

        <form onSubmit={handleSaveCycle} className="space-y-3.5">
          {/* Fechas editables de inicio y término del ciclo (visualizadas en formato chileno dd-mm-yyyy) */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="cycle-start-date"
                className="mb-1 flex items-center justify-between text-xs font-medium text-slate-300"
              >
                <span>Inicio</span>
                <span className="tabular-nums text-[10px] text-emerald-400">
                  {startDate ? formatChileDate(startDate) : "--"}
                </span>
              </label>
              <input
                id="cycle-start-date"
                type="date"
                required
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setCycleError(null);
                  setCycleMessage(null);
                }}
                className="w-full rounded-2xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-xs font-semibold text-white outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label
                htmlFor="cycle-end-date"
                className="mb-1 flex items-center justify-between text-xs font-medium text-slate-300"
              >
                <span>Término</span>
                <span className="tabular-nums text-[10px] text-emerald-400">
                  {endDate ? formatChileDate(endDate) : "--"}
                </span>
              </label>
              <input
                id="cycle-end-date"
                type="date"
                required
                min={startDate || undefined}
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setCycleError(null);
                  setCycleMessage(null);
                }}
                className="w-full rounded-2xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-xs font-semibold text-white outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="cycle-income"
              className="mb-1 block text-xs font-medium text-slate-300"
            >
              Sueldo líquido recibido (CLP)
            </label>
            <div className="flex items-center gap-2 rounded-2xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 focus-within:border-emerald-500">
              <span className="text-base font-bold text-slate-500">$</span>
              <input
                id="cycle-income"
                type="text"
                inputMode="numeric"
                value={formatNumber(income)}
                onChange={(e) => setIncome(parseClpInput(e.target.value))}
                className="tabular-nums w-full bg-transparent text-lg font-bold text-white outline-none"
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="cycle-savings"
                className="text-xs font-medium text-slate-300"
              >
                Meta de ahorro intocable (CLP)
              </label>
              <div className="flex gap-1">
                {SAVINGS_PRESETS.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => applyPercent(pct)}
                    className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-2xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 focus-within:border-emerald-500">
              <span className="text-base font-bold text-slate-500">$</span>
              <input
                id="cycle-savings"
                type="text"
                inputMode="numeric"
                value={formatNumber(savingsGoal)}
                onChange={(e) => setSavingsGoal(parseClpInput(e.target.value))}
                className="tabular-nums w-full bg-transparent text-lg font-bold text-emerald-300 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="ant-threshold"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Umbral hormiga (≤ CLP)
              </label>
              <div className="flex items-center gap-1.5 rounded-2xl border border-slate-800 bg-slate-950 px-3 py-2.5 focus-within:border-emerald-500">
                <span className="text-sm font-bold text-slate-500">$</span>
                <input
                  id="ant-threshold"
                  type="text"
                  inputMode="numeric"
                  value={formatNumber(antThreshold)}
                  onChange={(e) =>
                    setAntThreshold(parseClpInput(e.target.value))
                  }
                  className="tabular-nums w-full bg-transparent text-sm font-bold text-amber-300 outline-none"
                />
              </div>
            </div>

            <label className="flex cursor-pointer flex-col justify-center rounded-2xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-300">
              <span className="mb-1 text-[11px] text-slate-400">
                Estado ahorro
              </span>
              <span className="flex items-center gap-2 font-semibold">
                <input
                  type="checkbox"
                  checked={savingsTransferred}
                  onChange={(e) => setSavingsTransferred(e.target.checked)}
                  className="h-4 w-4 accent-emerald-500"
                />
                {savingsTransferred ? "Ya apartado" : "Pendiente"}
              </span>
            </label>
          </div>

          {/* Resumen de fórmula en vivo */}
          <div className="space-y-1.5 rounded-2xl border border-slate-800 bg-slate-950/80 p-3.5 text-xs">
            <div className="flex justify-between text-slate-400">
              <span>Sueldo</span>
              <span className="tabular-nums font-medium text-white">
                {formatClp(income)}
              </span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>− Gastos fijos ({optimisticFixed.length})</span>
              <span className="tabular-nums font-medium text-rose-300">
                -{formatClp(optimisticTotalFixedClp)}
              </span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>− Ahorro protegido</span>
              <span className="tabular-nums font-medium text-emerald-400">
                -{formatClp(savingsGoal)}
              </span>
            </div>
            <div className="mt-1.5 flex justify-between border-t border-slate-800 pt-2 text-sm font-bold">
              <span className="text-slate-200">= Saldo libre del ciclo</span>
              <span
                className={`tabular-nums ${
                  previewFreeBudget < 0 ? "text-rose-400" : "text-emerald-400"
                }`}
              >
                {formatClp(previewFreeBudget)}
              </span>
            </div>
            <p className="text-right text-[11px] text-slate-500">
              Equivale a{" "}
              <span className="tabular-nums font-semibold text-slate-300">
                {formatClp(previewDailyBase)}/día
              </span>{" "}
              en {previewTotalDays}{" "}
              {previewTotalDays === 1 ? "día" : "días"}
            </p>
          </div>

          {!isDateRangeValid && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              La fecha de término debe ser igual o posterior a la fecha de
              inicio.
            </p>
          )}
          {cycleError && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {cycleError}
            </p>
          )}
          {cycleMessage && (
            <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
              {cycleMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={isPending || !isDateRangeValid}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {isPending ? "Guardando..." : "Guardar cambios del ciclo"}
          </button>
        </form>
      </section>

      {/* Gestor de gastos fijos */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <Receipt className="h-4 w-4 text-emerald-400" />
              Gastos fijos del ciclo
            </h2>
            <p className="text-[11px] text-slate-400">
              Pagados {formatClp(optimisticPaidFixedClp)} · Pendientes{" "}
              {formatClp(optimisticPendingFixedClp)}
            </p>
          </div>

          {data.hasPreviousCycleFixed && optimisticFixed.length === 0 && (
            <button
              type="button"
              disabled={isPending}
              onClick={handleCloneFixed}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
            >
              <Copy className="h-3 w-3" />
              Copiar del anterior
            </button>
          )}
        </div>

        {/* Formulario agregar gasto fijo */}
        <form
          onSubmit={handleAddFixed}
          className="mb-4 space-y-2.5 rounded-2xl border border-slate-800 bg-slate-950/70 p-3"
        >
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              value={fixedName}
              onChange={(e) => setFixedName(e.target.value)}
              maxLength={80}
              placeholder="Ej. Arriendo, Luz, Internet, Spotify"
              className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-emerald-500"
            />
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 focus-within:border-emerald-500">
              <span className="text-sm font-bold text-slate-500">$</span>
              <input
                type="text"
                inputMode="numeric"
                value={formatNumber(fixedAmount)}
                onChange={(e) => setFixedAmount(parseClpInput(e.target.value))}
                placeholder="Monto CLP"
                className="tabular-nums w-full bg-transparent text-sm font-semibold text-white placeholder-slate-500 outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <input
                type="number"
                min={1}
                max={31}
                value={fixedDueDay}
                onChange={(e) => setFixedDueDay(e.target.value)}
                placeholder="Día pago (opc.)"
                className="w-32 rounded-xl border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-500"
              />
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-400">
                <input
                  type="checkbox"
                  checked={fixedRecurring}
                  onChange={(e) => setFixedRecurring(e.target.checked)}
                  className="h-3.5 w-3.5 accent-emerald-500"
                />
                Mensual
              </label>
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-white disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Agregar fijo
            </button>
          </div>

          {fixedError && (
            <p className="text-xs text-rose-300">{fixedError}</p>
          )}
        </form>

        {/* Lista de gastos fijos */}
        {optimisticFixed.length === 0 ? (
          <p className="py-3 text-center text-xs text-slate-500">
            No has cargado gastos fijos aún. Todo lo que agregues aquí se
            descuenta de inmediato de tu saldo libre.
          </p>
        ) : (
          <ul className="divide-y divide-slate-800/80">
            {optimisticFixed.map((item) => {
              const isTemp = item.id.startsWith("temp-");
              return (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                >
                  <button
                    type="button"
                    disabled={isTemp}
                    onClick={() => {
                      const nextPaid = !item.is_paid;
                      startTransition(async () => {
                        dispatchOptimisticFixed({
                          type: "toggle",
                          id: item.id,
                          isPaid: nextPaid,
                        });
                        await toggleFixedExpensePaidAction(item.id, nextPaid);
                      });
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left active:opacity-75"
                  >
                    {item.is_paid ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                    ) : (
                      <Circle className="h-5 w-5 shrink-0 text-slate-500" />
                    )}
                    <div className="min-w-0">
                      <p
                        className={`truncate text-sm font-medium ${
                          item.is_paid
                            ? "text-slate-500 line-through"
                            : "text-slate-100"
                        }`}
                      >
                        {item.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {item.due_day ? `Vence día ${item.due_day}` : "Sin día fijo"}
                        {item.is_recurring ? " · Recurrente" : ""}
                      </p>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`tabular-nums text-sm font-bold ${
                        item.is_paid ? "text-slate-500" : "text-white"
                      }`}
                    >
                      {formatClp(item.amount_clp)}
                    </span>
                    <button
                      type="button"
                      disabled={isTemp}
                      onClick={() =>
                        startTransition(async () => {
                          dispatchOptimisticFixed({
                            type: "delete",
                            id: item.id,
                          });
                          await deleteFixedExpenseAction(item.id);
                        })
                      }
                      className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-400 disabled:opacity-40"
                      aria-label="Eliminar gasto fijo"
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
