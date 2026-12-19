"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function AppError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error("[Control Monetario] Error en ruta:", error);
  }, [error]);

  const digest =
    error instanceof Error && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : null;

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-5 py-10">
      <div className="rounded-3xl border border-rose-500/30 bg-slate-900/90 p-6 shadow-2xl">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-xs font-semibold text-rose-300">
          <AlertTriangle className="h-3.5 w-3.5" />
          Problema de conexión
        </div>

        <h1 className="text-xl font-bold tracking-tight text-white">
          No pudimos cargar tus datos
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          Ocurrió un error temporal al consultar Supabase. Tus datos están
          seguros; intenta recargar en unos segundos.
        </p>

        {digest && (
          <p className="mt-3 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 font-mono text-[11px] text-slate-500">
            Código: {digest}
          </p>
        )}

        <button
          type="button"
          onClick={() => retry()}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 active:scale-[0.99]"
        >
          <RefreshCw className="h-4 w-4" />
          Reintentar
        </button>
      </div>
    </main>
  );
}
