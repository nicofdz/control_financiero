"use client";

import { useEffect, useState, useTransition } from "react";
import { AlertTriangle, Calendar, Check, Sparkles, X } from "lucide-react";
import type { Category } from "@/types/database";
import { addExpenseAction } from "@/app/actions";
import {
  formatChileDate,
  formatClp,
  getTodayChileIso,
  parseClpInput,
} from "@/lib/chile-time";
import { CategoryIcon } from "./category-icon";

interface QuickExpenseModalProps {
  onClose: () => void;
  cycleId: string;
  cycleStartDate?: string;
  cycleEndDate?: string;
  categories: Category[];
  todayIso: string;
  remainingTodayClp: number | null;
}

const QUICK_ADD_AMOUNTS = [1000, 2000, 5000, 10000];

function formatNumberLive(value: number): string {
  if (!value) return "";
  return new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 }).format(
    value,
  );
}

export function QuickExpenseModal({
  onClose,
  cycleId,
  cycleStartDate,
  cycleEndDate,
  categories,
  todayIso,
  remainingTodayClp,
}: QuickExpenseModalProps) {
  const [liveTodayIso] = useState(() => getTodayChileIso() || todayIso);
  const [amount, setAmount] = useState<number>(0);
  const [categoryId, setCategoryId] = useState<string>(
    categories[0]?.id ?? "",
  );
  const [note, setNote] = useState("");
  const [spentDate, setSpentDate] = useState(liveTodayIso);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !isPending) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPending, onClose]);

  const projectedRemainingToday =
    remainingTodayClp !== null && spentDate === todayIso
      ? remainingTodayClp - amount
      : null;

  const isOutsideCycleRange = Boolean(
    cycleStartDate &&
      cycleEndDate &&
      (spentDate < cycleStartDate || spentDate > cycleEndDate),
  );

  function handleAmountChange(raw: string) {
    setAmount(parseClpInput(raw));
    setError(null);
  }

  function handleAddChip(delta: number) {
    setAmount((prev) => prev + delta);
    setError(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (amount <= 0) {
      setError("Ingresa el monto gastado en pesos chilenos.");
      return;
    }

    const formData = new FormData();
    formData.set("cycleId", cycleId);
    formData.set("categoryId", categoryId);
    formData.set("amountClp", String(amount));
    formData.set("note", note);
    formData.set("spentDate", spentDate);

    startTransition(async () => {
      const result = await addExpenseAction(formData);
      if (!result.ok) {
        setError(result.error ?? "No se pudo guardar el gasto.");
        return;
      }
      onClose();
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isPending) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-t-3xl border border-slate-800 bg-[#0d1320] p-5 pb-7 shadow-2xl sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">Registrar gasto</h2>
            <p className="text-xs text-slate-400">
              {spentDate === liveTodayIso
                ? `Hoy · ${formatChileDate(liveTodayIso)} (hora Chile)`
                : `Fecha elegida · ${formatChileDate(spentDate)}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-400 hover:text-white disabled:opacity-40"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Monto CLP gigante */}
          <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4">
            <label
              htmlFor="quick-amount"
              className="block text-[11px] font-medium uppercase tracking-wider text-slate-400"
            >
              Monto (CLP)
            </label>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-500">$</span>
              <input
                id="quick-amount"
                type="text"
                inputMode="numeric"
                autoFocus
                value={formatNumberLive(amount)}
                onChange={(e) => handleAmountChange(e.target.value)}
                placeholder="0"
                className="tabular-nums w-full bg-transparent text-4xl font-bold tracking-tight text-white placeholder-slate-700 outline-none"
              />
              {amount > 0 && (
                <button
                  type="button"
                  onClick={() => setAmount(0)}
                  className="text-xs font-medium text-slate-500 hover:text-slate-300"
                >
                  Limpiar
                </button>
              )}
            </div>

            {/* Chips de suma rápida */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {QUICK_ADD_AMOUNTS.map((delta) => (
                <button
                  key={delta}
                  type="button"
                  onClick={() => handleAddChip(delta)}
                  className="tabular-nums rounded-xl border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-emerald-500/50 hover:text-emerald-300 active:scale-95"
                >
                  +{formatClp(delta)}
                </button>
              ))}
            </div>

            {/* Impacto inmediato en el cupo de hoy */}
            {projectedRemainingToday !== null && amount > 0 && (
              <div
                className={`mt-3 flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium ${
                  projectedRemainingToday >= 0
                    ? "bg-emerald-500/10 text-emerald-300"
                    : "bg-rose-500/15 text-rose-300"
                }`}
              >
                <span>
                  {projectedRemainingToday >= 0
                    ? "Con esto te quedarían hoy:"
                    : "Con esto te pasarías hoy por:"}
                </span>
                <span className="tabular-nums font-bold">
                  {formatClp(Math.abs(projectedRemainingToday))}
                </span>
              </div>
            )}
          </div>

          {/* Categorías en 1 toque */}
          <div>
            <p className="mb-2 text-xs font-medium text-slate-300">
              Categoría (1 toque)
            </p>
            <div className="grid grid-cols-2 gap-2">
              {categories.map((cat) => {
                const selected = cat.id === categoryId;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition active:scale-[0.98] ${
                      selected
                        ? "border-emerald-500 bg-emerald-500/15 text-white"
                        : "border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700"
                    }`}
                  >
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: `${cat.color}22`,
                        color: cat.color,
                      }}
                    >
                      <CategoryIcon name={cat.icon} className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold">
                        {cat.name}
                      </span>
                      {cat.is_ant_prone && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-400/90">
                          <Sparkles className="h-2.5 w-2.5" />
                          Hormiga
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Nota opcional + botón cambiar fecha */}
          <div className="flex gap-2">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={140}
              placeholder="Nota opcional (ej. café, Uber, completo...)"
              className="flex-1 rounded-2xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={() => setShowDatePicker((prev) => !prev)}
              className={`flex items-center gap-1.5 rounded-2xl border px-3 py-2.5 text-xs font-medium transition ${
                showDatePicker || spentDate !== liveTodayIso
                  ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-300"
                  : "border-slate-800 bg-slate-900 text-slate-400 hover:text-white"
              }`}
              title="Cambiar fecha del gasto"
            >
              <Calendar className="h-4 w-4" />
            </button>
          </div>

          {showDatePicker && (
            <div className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs">
              <label htmlFor="spent-date" className="text-slate-400">
                Fecha del gasto ({formatChileDate(spentDate)})
              </label>
              <input
                id="spent-date"
                type="date"
                value={spentDate}
                onChange={(e) => setSpentDate(e.target.value || liveTodayIso)}
                className="rounded-lg bg-slate-900 px-2 py-1 text-xs text-white outline-none"
              />
            </div>
          )}

          {isOutsideCycleRange && cycleStartDate && cycleEndDate && (
            <p className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>
                Esta fecha está fuera del ciclo seleccionado (
                {formatChileDate(cycleStartDate)} →{" "}
                {formatChileDate(cycleEndDate)}). Igual se asociará a este ciclo
                si confirmas.
              </span>
            </p>
          )}

          {error && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isPending || amount <= 0}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-950/50 transition hover:bg-emerald-400 active:scale-[0.99] disabled:opacity-40"
          >
            <Check className="h-4 w-4 stroke-[2.5]" />
            {isPending
              ? "Guardando..."
              : amount > 0
                ? `Guardar ${formatClp(amount)}`
                : "Guardar gasto"}
          </button>
        </form>
      </div>
    </div>
  );
}
