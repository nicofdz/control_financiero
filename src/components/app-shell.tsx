"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarRange,
  Flame,
  Home,
  LogOut,
  Plus,
  Wallet,
} from "lucide-react";
import type { Category, Cycle } from "@/types/database";
import { formatChileDate } from "@/lib/chile-time";
import { signOutAction } from "@/app/actions";
import { QuickExpenseModal } from "./quick-expense-modal";

interface AppShellProps {
  children: React.ReactNode;
  activeCycle: Cycle | null;
  categories: Category[];
  todayIso: string;
  remainingTodayClp: number | null;
  userEmail: string;
}

export function AppShell({
  children,
  activeCycle,
  categories,
  todayIso,
  remainingTodayClp,
  userEmail,
}: AppShellProps) {
  const pathname = usePathname();
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col bg-[#090d16]">
      {/* Barra superior compacta */}
      <header className="sticky top-0 z-30 border-b border-slate-800/70 bg-[#090d16]/90 px-4 py-3.5 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
              <Wallet className="h-4.5 w-4.5" />
            </div>
            <div>
              <p className="text-sm font-bold leading-tight text-white">
                Control Monetario
              </p>
              <p className="text-[11px] text-slate-400">
                {activeCycle
                  ? `Ciclo ${formatChileDate(activeCycle.start_date)} → ${formatChileDate(activeCycle.end_date)}`
                  : `Hoy · ${formatChileDate(todayIso)}`}
              </p>
            </div>
          </div>

          <form action={signOutAction}>
            <button
              type="submit"
              title={`Cerrar sesión (${userEmail})`}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/80 text-slate-400 transition hover:border-slate-700 hover:text-white"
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
        <div className="mx-auto grid max-w-lg grid-cols-4 items-center px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <Link
            href="/"
            className={`flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition ${
              pathname === "/"
                ? "text-emerald-400"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Home className="h-5 w-5" />
            <span>Hoy</span>
          </Link>

          <Link
            href="/ciclo"
            className={`flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition ${
              pathname === "/ciclo"
                ? "text-emerald-400"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <CalendarRange className="h-5 w-5" />
            <span>Ciclo y fijos</span>
          </Link>

          <Link
            href="/movimientos"
            className={`flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition ${
              pathname === "/movimientos"
                ? "text-emerald-400"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Flame className="h-5 w-5" />
            <span>Radar</span>
          </Link>

          <div className="flex justify-center">
            <button
              type="button"
              disabled={!activeCycle}
              onClick={() => setModalOpen(true)}
              className="flex items-center gap-1.5 rounded-2xl bg-emerald-500 px-3.5 py-2.5 text-xs font-bold text-slate-950 shadow-lg shadow-emerald-950/60 transition hover:bg-emerald-400 active:scale-95 disabled:opacity-35"
            >
              <Plus className="h-4 w-4 stroke-[2.75]" />
              <span>Gasto</span>
            </button>
          </div>
        </div>
      </nav>

      {/* Modal ultra rápido de gasto */}
      {activeCycle && (
        <QuickExpenseModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          cycleId={activeCycle.id}
          categories={categories}
          todayIso={todayIso}
          remainingTodayClp={remainingTodayClp}
        />
      )}
    </div>
  );
}
