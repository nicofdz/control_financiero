"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  CalendarRange,
  ChevronDown,
  Flame,
  Home,
  LogOut,
  Plus,
  Wallet,
} from "lucide-react";
import type { Category, Cycle } from "@/types/database";
import { formatChileDate } from "@/lib/chile-time";
import { getCycleLifecycle } from "@/lib/history";
import { signOutAction } from "@/app/actions";
import { QuickExpenseModal } from "./quick-expense-modal";

interface AppShellProps {
  children: React.ReactNode;
  cycles: Cycle[];
  defaultCycleId: string | null;
  activeCycle: Cycle | null;
  categories: Category[];
  todayIso: string;
  remainingTodayClp: number | null;
  userEmail: string;
}

function getLifecycleTag(cycle: Cycle, todayIso: string): string {
  const state = getCycleLifecycle(cycle, todayIso);
  if (state === "active") return "Actual";
  if (state === "upcoming") return "Próximo";
  return "Cerrado";
}

export function AppShell({
  children,
  cycles,
  defaultCycleId,
  activeCycle,
  categories,
  todayIso,
  remainingTodayClp,
  userEmail,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [isSwitchingCycle, startCycleTransition] = useTransition();

  const cycleQuery =
    activeCycle && activeCycle.id !== defaultCycleId
      ? `?cycle=${activeCycle.id}`
      : "";

  function handleCycleSwitch(newCycleId: string) {
    const targetPath = pathname === "/historico" ? "/" : pathname;
    const nextUrl =
      newCycleId === defaultCycleId
        ? targetPath
        : `${targetPath}?cycle=${newCycleId}`;
    startCycleTransition(() => {
      router.push(nextUrl);
    });
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col bg-[#090d16]">
      {/* Indicador sutil superior cuando se cambia de ciclo */}
      {isSwitchingCycle && (
        <div className="fixed top-0 right-0 left-0 z-50 h-0.5 overflow-hidden bg-emerald-500/20">
          <div className="h-full w-1/2 animate-pulse bg-emerald-400" />
        </div>
      )}
      {/* Barra superior compacta con selector global de ciclos */}
      <header className="sticky top-0 z-30 border-b border-slate-800/70 bg-[#090d16]/90 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
              <Wallet className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold leading-tight text-white">
                Control Monetario
              </p>

              {activeCycle && cycles.length > 0 ? (
                <div className="relative mt-0.5 inline-flex max-w-full items-center">
                  <select
                    aria-label="Seleccionar ciclo de pago"
                    value={activeCycle.id}
                    onChange={(e) => handleCycleSwitch(e.target.value)}
                    className="max-w-full cursor-pointer appearance-none rounded-lg border border-slate-800 bg-slate-900/90 py-0.5 pr-6 pl-2 text-[11px] font-medium text-emerald-300 outline-none transition hover:border-emerald-500/50 focus:border-emerald-500"
                  >
                    {cycles.map((c) => (
                      <option
                        key={c.id}
                        value={c.id}
                        className="bg-slate-950 text-slate-100"
                      >
                        {formatChileDate(c.start_date)} →{" "}
                        {formatChileDate(c.end_date)} (
                        {getLifecycleTag(c, todayIso)})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-1.5 h-3 w-3 text-emerald-400" />
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Hoy · {formatChileDate(todayIso)}
                </p>
              )}
            </div>
          </div>

          <form action={signOutAction}>
            <button
              type="submit"
              title={`Cerrar sesión (${userEmail})`}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/80 text-slate-400 transition hover:border-slate-700 hover:text-white"
              aria-label="Cerrar sesión"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </form>
        </div>
      </header>

      {/* Contenido principal */}
      <main className="flex-1 px-4 pt-4 pb-28">{children}</main>

      {/* Barra de navegación inferior mobile-first */}
      <nav className="fixed right-0 bottom-0 left-0 z-40 border-t border-slate-800/80 bg-[#0b101d]/95 backdrop-blur-lg">
        <div className="mx-auto grid max-w-lg grid-cols-5 items-center px-1.5 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <Link
            href={`/${cycleQuery}`}
            prefetch={true}
            className={`flex flex-col items-center gap-1 rounded-xl py-1.5 text-[10px] font-medium transition active:scale-95 ${
              pathname === "/"
                ? "text-emerald-400"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Home className="h-5 w-5" />
            <span>Hoy</span>
          </Link>

          <Link
            href={`/ciclo${cycleQuery}`}
            prefetch={true}
            className={`flex flex-col items-center gap-1 rounded-xl py-1.5 text-[10px] font-medium transition active:scale-95 ${
              pathname === "/ciclo"
                ? "text-emerald-400"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <CalendarRange className="h-5 w-5" />
            <span>Ciclo</span>
          </Link>

          <Link
            href={`/movimientos${cycleQuery}`}
            prefetch={true}
            className={`flex flex-col items-center gap-1 rounded-xl py-1.5 text-[10px] font-medium transition active:scale-95 ${
              pathname === "/movimientos"
                ? "text-emerald-400"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Flame className="h-5 w-5" />
            <span>Radar</span>
          </Link>

          <Link
            href={`/historico${cycleQuery}`}
            prefetch={true}
            className={`flex flex-col items-center gap-1 rounded-xl py-1.5 text-[10px] font-medium transition active:scale-95 ${
              pathname === "/historico"
                ? "text-emerald-400"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <BarChart3 className="h-5 w-5" />
            <span>Histórico</span>
          </Link>

          <div className="flex justify-center">
            <button
              type="button"
              disabled={!activeCycle}
              onClick={() => setModalOpen(true)}
              className="flex items-center gap-1 rounded-2xl bg-emerald-500 px-3 py-2.5 text-[11px] font-bold text-slate-950 shadow-lg shadow-emerald-950/60 transition hover:bg-emerald-400 active:scale-95 disabled:opacity-35"
            >
              <Plus className="h-4 w-4 stroke-[2.75]" />
              <span>Gasto</span>
            </button>
          </div>
        </div>
      </nav>

      {/* Modal ultra rápido de gasto (se monta fresco al abrir para evitar fechas obsoletas tras medianoche) */}
      {activeCycle && modalOpen && (
        <QuickExpenseModal
          onClose={() => setModalOpen(false)}
          cycleId={activeCycle.id}
          cycleStartDate={activeCycle.start_date}
          cycleEndDate={activeCycle.end_date}
          categories={categories}
          todayIso={todayIso}
          remainingTodayClp={remainingTodayClp}
        />
      )}
    </div>
  );
}
