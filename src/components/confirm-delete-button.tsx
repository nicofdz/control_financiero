"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";

interface ConfirmDeleteButtonProps {
  onConfirm: () => void;
  disabled?: boolean;
  ariaLabel: string;
}

/**
 * Botón de eliminación en 2 toques para evitar borrados accidentales en móvil.
 * Primer toque muestra "¿Borrar?" por 4 segundos; segundo toque ejecuta la acción.
 */
export function ConfirmDeleteButton({
  onConfirm,
  disabled = false,
  ariaLabel,
}: ConfirmDeleteButtonProps) {
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!confirming) return;
    const timer = window.setTimeout(() => setConfirming(false), 4000);
    return () => window.clearTimeout(timer);
  }, [confirming]);

  if (confirming) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setConfirming(false);
          onConfirm();
        }}
        onBlur={() => setConfirming(false)}
        className="rounded-lg border border-rose-500/50 bg-rose-500/20 px-2 py-1 text-[11px] font-bold text-rose-200 transition hover:bg-rose-500/30 active:scale-95 disabled:opacity-40"
        aria-label={`Confirmar: ${ariaLabel}`}
      >
        ¿Borrar?
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => setConfirming(true)}
      className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-400 active:scale-90 disabled:opacity-40"
      aria-label={ariaLabel}
    >
      <Trash2 className="h-3.5 w-3.5" />
    </button>
  );
}
