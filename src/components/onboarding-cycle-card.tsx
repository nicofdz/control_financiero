"use client";

import { useState, useTransition } from "react";
import { CalendarCheck2, PiggyBank, Rocket } from "lucide-react";
import { saveCycleAction } from "@/app/actions";
import {
  diffCalendarDays,
  diffDaysInclusive,
  formatChileDate,
  formatClp,
  parseClpInput,
  type CycleBounds,
} from "@/lib/chile-time";
import { DEFAULT_ANT_THRESHOLD_CLP } from "@/lib/finance";

interface OnboardingCycleCardProps {
  todayIso: string;
  currentBounds: CycleBounds;
  nextBounds: CycleBounds;
}

const SAVINGS_PRESETS = [10, 15, 20];

function formatNumber(n: number): string {
  if (!n) return "";
  return new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 }).format(n);
}

export function OnboardingCycleCard({
  todayIso,
  currentBounds,
  nextBounds,
}: OnboardingCycleCardProps) {
  const daysToNext = diffCalendarDays(todayIso, nextBounds.startDate);
  // Si faltan 4 días o menos para el día 19, sugerir preparar directamente el ciclo del 19
  const [targetMode, setTargetMode] = useState<"current" | "next">(
    daysToNext > 0 && daysToNext <= 4 ? "next" : "current",
  );
  const [income, setIncome] = useState<number>(0);
  const [savingsGoal, setSavingsGoal] = useState<number>(0);
  const [savingsTransferred, setSavingsTransferred] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const selectedBounds = targetMode === "next" ? nextBounds : currentBounds;
  const totalDays = diffDaysInclusive(
    selectedBounds.startDate,
    selectedBounds.endDate,
  );
  const estimatedFree = Math.max(0, income - savingsGoal);
  const estimatedDaily = Math.floor(estimatedFree / Math.max(1, totalDays));

  function applyPercent(pct: number) {
    if (income <= 0) return;
    setSavingsGoal(Math.round((income * pct) / 100 / 1000) * 1000);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (income <= 0) {
      setError("Ingresa tu sueldo líquido en CLP para calcular tu cupo diario.");
      return;
    }

    const formData = new FormData();
    formData.set("targetMode", targetMode);
    formData.set("incomeClp", String(income));
    formData.set("savingsGoalClp", String(savingsGoal));
    formData.set("antThresholdClp", String(DEFAULT_ANT_THRESHOLD_CLP));
    formData.set("savingsTransferred", String(savingsTransferred));

    startTransition(async () => {
      const res = await saveCycleAction(formData);
      if (!res.ok) {
        setError(res.error ?? "No se pudo crear el ciclo.");
      }
    });
  }

  return (
    <div className="rounded-3xl border border-emerald-500/30 bg-gradient-to-b from-slate-900 to-slate-950 p-5 shadow-2xl">
      <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
        <Rocket className="h-3.5 w-3.5" />
        Configura tu primer ciclo del 19
      </div>

      <h1 className="text-xl font-bold text-white">
        Partamos ordenando tu sueldo
      </h1>
      <p className="mt-1 text-xs leading-relaxed text-slate-400">
        Regla #1: primero apartamos tu meta de ahorro y luego agregas tus gastos
        fijos. Lo que sobre se divide en un cupo diario claro para que nunca
        llegues raspando al día 19.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        {/* Selector: ciclo del 19 actual o próximo 19 */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTargetMode("next")}
            className={`rounded-2xl border p-3 text-left transition ${
              targetMode === "next"
                ? "border-emerald-500 bg-emerald-500/15"
                : "border-slate-800 bg-slate-900/60"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-emerald-300">
                Próximo pago (19)
              </span>
              {daysToNext > 0 && daysToNext <= 4 && (
                <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                  En {daysToNext}d
                </span>
              )}
            </div>
            <p className="mt-1 text-xs font-medium text-white">
              {formatChileDate(nextBounds.startDate)}
            </p>
            <p className="text-[11px] text-slate-400">
              al {formatChileDate(nextBounds.endDate)}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setTargetMode("current")}
            className={`rounded-2xl border p-3 text-left transition ${
              targetMode === "current"
                ? "border-emerald-500 bg-emerald-500/15"
                : "border-slate-800 bg-slate-900/60"
            }`}
          >
            <span className="text-[11px] font-bold text-slate-300">
              Ciclo actual
            </span>
            <p className="mt-1 text-xs font-medium text-white">
              {formatChileDate(currentBounds.startDate)}
            </p>
            <p className="text-[11px] text-slate-400">
              al {formatChileDate(currentBounds.endDate)}
            </p>
          </button>
        </div>

        {/* Sueldo líquido */}
        <div>
          <label
            htmlFor="onboarding-income"
            className="mb-1.5 block text-xs font-medium text-slate-300"
          >
            Sueldo líquido del ciclo (CLP)
          </label>
          <div className="flex items-center gap-2 rounded-2xl border border-slate-800 bg-slate-950 px-3.5 py-3 focus-within:border-emerald-500">
            <span className="text-lg font-bold text-slate-500">$</span>
            <input
              id="onboarding-income"
              type="text"
              inputMode="numeric"
              value={formatNumber(income)}
              onChange={(e) => setIncome(parseClpInput(e.target.value))}
              placeholder="Ej. 950.000"
              className="tabular-nums w-full bg-transparent text-xl font-bold text-white placeholder-slate-600 outline-none"
            />
          </div>
        </div>

        {/* Meta de ahorro */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="onboarding-savings"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-300"
            >
              <PiggyBank className="h-3.5 w-3.5 text-emerald-400" />
              Meta de ahorro intocable (CLP)
            </label>
            {income > 0 && (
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
            )}
          </div>
          <div className="flex items-center gap-2 rounded-2xl border border-slate-800 bg-slate-950 px-3.5 py-3 focus-within:border-emerald-500">
            <span className="text-lg font-bold text-slate-500">$</span>
            <input
              id="onboarding-savings"
              type="text"
              inputMode="numeric"
              value={formatNumber(savingsGoal)}
              onChange={(e) => setSavingsGoal(parseClpInput(e.target.value))}
              placeholder="Ej. 150.000"
              className="tabular-nums w-full bg-transparent text-xl font-bold text-emerald-300 placeholder-slate-600 outline-none"
            />
          </div>
        </div>

        {/* Checkbox ahorro ya transferido */}
        <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-slate-800 bg-slate-900/60 px-3.5 py-3 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={savingsTransferred}
            onChange={(e) => setSavingsTransferred(e.target.checked)}
            className="h-4 w-4 accent-emerald-500"
          />
          <span>Ya aparté este ahorro en otra cuenta / bolsillo del banco</span>
        </label>

        {income > 0 && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3.5 text-xs">
            <div className="flex justify-between text-slate-400">
              <span>Saldo antes de fijos ({totalDays} días)</span>
              <span className="tabular-nums font-semibold text-white">
                {formatClp(estimatedFree)}
              </span>
            </div>
            <div className="mt-1 flex justify-between text-slate-400">
              <span>Referencia diaria inicial</span>
              <span className="tabular-nums font-semibold text-emerald-400">
                {formatClp(estimatedDaily)} / día
              </span>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              En el siguiente paso podrás agregar tus gastos fijos (arriendo,
              cuentas, suscripciones) en la pestaña Ciclo y fijos.
            </p>
          </div>
        )}

        {error && (
          <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={isPending || income <= 0}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40"
        >
          <CalendarCheck2 className="h-4 w-4" />
          {isPending ? "Creando ciclo..." : "Crear ciclo y ver mi cupo diario"}
        </button>
      </form>
    </div>
  );
}
