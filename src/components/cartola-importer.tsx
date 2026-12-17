"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileSpreadsheet,
  Filter,
  Sparkles,
  Upload,
} from "lucide-react";
import type { DashboardPayload } from "@/lib/data";
import {
  importCartolaMovementsAction,
  type CartolaImportItemInput,
} from "@/app/actions";
import {
  parseBankStatementMatrix,
  type CartolaImportKind,
  type DetectedSalaryInfo,
  type ParsedCartolaItem,
} from "@/lib/cartola-parser";
import {
  formatChileDate,
  formatClp,
  timestampToChileIsoDate,
} from "@/lib/chile-time";
import { OnboardingCycleCard } from "./onboarding-cycle-card";

interface CartolaImporterProps {
  data: DashboardPayload;
}

interface EditableRow extends ParsedCartolaItem {
  selected: boolean;
  kind: CartolaImportKind;
  categoryId: string;
  description: string;
}

export function CartolaImporter({ data }: CartolaImporterProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [readingFile, setReadingFile] = useState(false);

  const [rows, setRows] = useState<EditableRow[]>([]);
  const [salaryDetected, setSalaryDetected] =
    useState<DetectedSalaryInfo | null>(null);

  const [onlyCycleRange, setOnlyCycleRange] = useState(true);
  const [ignoreBeforeSalary, setIgnoreBeforeSalary] = useState(true);
  const [applyPostSalaryBalance, setApplyPostSalaryBalance] = useState(false);

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successSummary, setSuccessSummary] = useState<{
    importedExpenses: number;
    importedFixed: number;
    addedIncomeClp: number;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const categoryBySlug = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of data.categories) {
      map.set(c.slug, c.id);
    }
    return map;
  }, [data.categories]);

  const fallbackCategoryId =
    categoryBySlug.get("otros") ?? data.categories[0]?.id ?? "";

  const existingExpenses = useMemo(
    () =>
      data.expenses.map((e) => ({
        isoDate: timestampToChileIsoDate(e.spent_at),
        amountClp: e.amount_clp,
      })),
    [data.expenses],
  );

  const existingFixed = useMemo(
    () =>
      data.fixedExpenses.map((f) => ({
        name: f.name,
        amountClp: f.amount_clp,
      })),
    [data.fixedExpenses],
  );

  const visibleRows = useMemo(() => {
    return rows.filter((row) => {
      if (row.isSalary) return false;
      if (onlyCycleRange && !row.inCycleRange) return false;
      if (ignoreBeforeSalary && row.isBeforeSalary) return false;
      return true;
    });
  }, [rows, onlyCycleRange, ignoreBeforeSalary]);

  const selectedVisibleRows = useMemo(
    () => visibleRows.filter((r) => r.selected),
    [visibleRows],
  );

  const stats = useMemo(() => {
    let debitTotal = 0;
    let creditTotal = 0;
    let duplicateCount = 0;

    for (const r of visibleRows) {
      if (r.isDuplicate) duplicateCount += 1;
      if (!r.selected) continue;
      if (r.kind === "income") {
        creditTotal += r.amountClp;
      } else {
        debitTotal += r.amountClp;
      }
    }

    return {
      totalVisible: visibleRows.length,
      selectedCount: selectedVisibleRows.length,
      duplicateCount,
      debitTotal,
      creditTotal,
    };
  }, [visibleRows, selectedVisibleRows]);

  if (!data.activeCycle || !data.metrics) {
    return (
      <OnboardingCycleCard
        todayIso={data.todayIso}
        currentBounds={data.currentBounds}
        nextBounds={data.nextBounds}
      />
    );
  }

  const activeCycle = data.activeCycle;
  const cycleQuery =
    data.defaultCycleId && activeCycle.id !== data.defaultCycleId
      ? `?cycle=${activeCycle.id}`
      : "";

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setParseError(null);
    setSubmitError(null);
    setSuccessSummary(null);
    setFileName(file.name);
    setReadingFile(true);

    try {
      const buffer = await file.arrayBuffer();
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(buffer, { type: "array", cellDates: false });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setParseError("El archivo no contiene hojas de datos.");
        setRows([]);
        return;
      }

      const sheet = workbook.Sheets[firstSheetName];
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        raw: true,
        defval: null,
      });

      const parsed = parseBankStatementMatrix({
        rows: matrix,
        cycleStartDate: activeCycle.start_date,
        cycleEndDate: activeCycle.end_date,
        existingExpenses,
        existingFixed,
      });

      if (parsed.error) {
        setParseError(parsed.error);
        setRows([]);
        setSalaryDetected(null);
        return;
      }

      const editable: EditableRow[] = parsed.items.map((item) => {
        const catId =
          categoryBySlug.get(item.suggestedCategorySlug) ?? fallbackCategoryId;
        // Seleccionar por defecto: cargos dentro del ciclo, posteriores al sueldo y que NO sean duplicados
        const defaultSelected =
          !item.isSalary &&
          item.inCycleRange &&
          !item.isBeforeSalary &&
          !item.isDuplicate &&
          item.direction === "debit";

        return {
          ...item,
          selected: defaultSelected,
          kind: item.suggestedKind,
          categoryId: catId,
          description: item.cleanDescription,
        };
      });

      setRows(editable);
      setSalaryDetected(parsed.salaryDetected);
      setApplyPostSalaryBalance(false);
    } catch {
      setParseError(
        "No se pudo leer el archivo. Asegúrate de subir un .xls, .xlsx o .csv válido.",
      );
      setRows([]);
      setSalaryDetected(null);
    } finally {
      setReadingFile(false);
    }
  }

  function updateRow(id: string, patch: Partial<EditableRow>) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function selectAllNonDuplicates() {
    const visibleIds = new Set(visibleRows.map((r) => r.id));
    setRows((prev) =>
      prev.map((r) =>
        visibleIds.has(r.id) ? { ...r, selected: !r.isDuplicate } : r,
      ),
    );
  }

  function clearSelection() {
    const visibleIds = new Set(visibleRows.map((r) => r.id));
    setRows((prev) =>
      prev.map((r) => (visibleIds.has(r.id) ? { ...r, selected: false } : r)),
    );
  }

  function handleImport() {
    setSubmitError(null);
    if (selectedVisibleRows.length === 0) {
      setSubmitError("Selecciona al menos un movimiento para importar.");
      return;
    }

    const items: CartolaImportItemInput[] = selectedVisibleRows.map((r) => ({
      isoDate: r.isoDate,
      description: r.description,
      amountClp: r.amountClp,
      kind: r.kind,
      categoryId: r.kind === "variable" ? r.categoryId || null : null,
    }));

    const overrideIncome =
      applyPostSalaryBalance && salaryDetected?.balanceAfterClp
        ? salaryDetected.balanceAfterClp
        : null;

    startTransition(async () => {
      const res = await importCartolaMovementsAction({
        cycleId: activeCycle.id,
        items,
        overrideCycleIncomeClp: overrideIncome,
      });

      if (!res.ok) {
        setSubmitError(res.error ?? "No se pudieron importar los movimientos.");
        return;
      }

      setSuccessSummary({
        importedExpenses: res.importedExpenses ?? 0,
        importedFixed: res.importedFixed ?? 0,
        addedIncomeClp: res.addedIncomeClp ?? 0,
      });
      setRows([]);
      setFileName(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    });
  }

  return (
    <div className="space-y-4">
      {/* Cabecera */}
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/movimientos${cycleQuery}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a Radar
        </Link>
        <span className="text-[11px] font-semibold text-emerald-300">
          Destino: {formatChileDate(activeCycle.start_date)} →{" "}
          {formatChileDate(activeCycle.end_date)}
        </span>
      </div>

      {/* Zona de carga del Excel */}
      <section className="rounded-3xl border border-slate-800 bg-slate-900/80 p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">
              Importar cartola Excel
            </h1>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
              Sube tu cartola del Banco de Chile (`.xls`, `.xlsx` o `.csv`). Se
              lee directo en tu dispositivo, detecta duplicados con tus gastos
              manuales y te deja revisar todo antes de guardar.
            </p>
          </div>
        </div>

        <label className="mt-4 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-emerald-500/40 bg-slate-950/70 px-4 py-6 text-center transition hover:border-emerald-400 hover:bg-emerald-500/5">
          <Upload className="h-6 w-6 text-emerald-400" />
          <span className="text-sm font-semibold text-white">
            {readingFile
              ? "Leyendo archivo..."
              : fileName
                ? `Archivo cargado: ${fileName}`
                : "Toca aquí para elegir tu Excel o CSV"}
          </span>
          <span className="text-[11px] text-slate-500">
            Compatible con cartola Banco de Chile (.xls / .xlsx / .csv)
          </span>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xls,.xlsx,.csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            onChange={handleFileSelect}
            className="hidden"
          />
        </label>

        {parseError && (
          <div className="mt-3 flex items-start gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{parseError}</span>
          </div>
        )}

        {successSummary && (
          <div className="mt-4 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-300">
              <CheckCircle2 className="h-4.5 w-4.5" />
              Importación completada
            </div>
            <p className="mt-1 text-xs text-slate-200">
              Se guardaron{" "}
              <strong>{successSummary.importedExpenses} gastos variables</strong>
              {successSummary.importedFixed > 0 && (
                <>
                  , <strong>{successSummary.importedFixed} gastos fijos</strong>
                </>
              )}
              {successSummary.addedIncomeClp > 0 && (
                <>
                  {" "}
                  y se sumaron{" "}
                  <strong className="tabular-nums">
                    {formatClp(successSummary.addedIncomeClp)}
                  </strong>{" "}
                  en abonos al ingreso del ciclo
                </>
              )}
              .
            </p>
            <div className="mt-3 flex gap-2">
              <Link
                href={`/${cycleQuery}`}
                className="flex-1 rounded-xl bg-emerald-500 py-2 text-center text-xs font-bold text-slate-950 hover:bg-emerald-400"
              >
                Ir a Hoy
              </Link>
              <Link
                href={`/movimientos${cycleQuery}`}
                className="flex-1 rounded-xl border border-slate-700 bg-slate-900 py-2 text-center text-xs font-semibold text-white hover:bg-slate-800"
              >
                Ver en Radar
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* Vista previa editable cuando hay filas cargadas */}
      {rows.length > 0 && (
        <>
          {/* Filtros de cartola y detección de sueldo */}
          <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
            <div className="flex items-center gap-1.5 text-xs font-bold text-white">
              <Filter className="h-3.5 w-3.5 text-emerald-400" />
              Filtros inteligentes
            </div>

            <div className="space-y-2 text-xs text-slate-300">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={onlyCycleRange}
                  onChange={(e) => setOnlyCycleRange(e.target.checked)}
                  className="h-4 w-4 accent-emerald-500"
                />
                <span>
                  Solo movimientos dentro del ciclo (
                  {formatChileDate(activeCycle.start_date)} al{" "}
                  {formatChileDate(activeCycle.end_date)})
                </span>
              </label>

              {salaryDetected && (
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={ignoreBeforeSalary}
                    onChange={(e) => setIgnoreBeforeSalary(e.target.checked)}
                    className="h-4 w-4 accent-emerald-500"
                  />
                  <span>
                    Ignorar movimientos anteriores al pago de sueldo (
                    {formatChileDate(salaryDetected.isoDate)})
                  </span>
                </label>
              )}
            </div>

            {salaryDetected && (
              <div className="rounded-2xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs">
                <p className="font-semibold text-sky-300">
                  Sueldo detectado el {formatChileDate(salaryDetected.isoDate)}:{" "}
                  <span className="tabular-nums">
                    {formatClp(salaryDetected.amountClp)}
                  </span>
                  {salaryDetected.balanceAfterClp !== null && (
                    <>
                      {" "}
                      · Saldo tras pago:{" "}
                      <span className="tabular-nums">
                        {formatClp(salaryDetected.balanceAfterClp)}
                      </span>
                    </>
                  )}
                </p>
                {salaryDetected.balanceAfterClp !== null && (
                  <label className="mt-2 flex cursor-pointer items-center gap-2 text-[11px] text-slate-200">
                    <input
                      type="checkbox"
                      checked={applyPostSalaryBalance}
                      onChange={(e) =>
                        setApplyPostSalaryBalance(e.target.checked)
                      }
                      className="h-3.5 w-3.5 accent-sky-400"
                    />
                    <span>
                      Usar{" "}
                      <strong className="tabular-nums">
                        {formatClp(salaryDetected.balanceAfterClp)}
                      </strong>{" "}
                      como ingreso base del ciclo (además de los abonos que
                      marques abajo)
                    </span>
                  </label>
                )}
              </div>
            )}

            {/* Resumen de selección */}
            <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-950/70 p-2.5 text-center text-[11px]">
              <div>
                <p className="text-slate-400">Seleccionados</p>
                <p className="tabular-nums font-bold text-white">
                  {stats.selectedCount} / {stats.totalVisible}
                </p>
              </div>
              <div className="border-x border-slate-800">
                <p className="text-slate-400">Gastos a subir</p>
                <p className="tabular-nums font-bold text-rose-300">
                  {formatClp(stats.debitTotal)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Duplicados</p>
                <p className="tabular-nums font-bold text-amber-300">
                  {stats.duplicateCount}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={selectAllNonDuplicates}
                className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
              >
                Marcar solo nuevos
              </button>
              <button
                type="button"
                onClick={clearSelection}
                className="rounded-xl border border-slate-800 bg-slate-950 px-3 py-1.5 text-[11px] font-medium text-slate-400 hover:text-white"
              >
                Desmarcar todo
              </button>
            </div>
          </section>

          {/* Lista editable de movimientos */}
          <section className="space-y-2.5">
            {visibleRows.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 text-center text-xs text-slate-400">
                No quedaron movimientos dentro de los filtros actuales. Prueba
                desactivando &quot;Solo movimientos dentro del ciclo&quot; o
                cambia el ciclo arriba.
              </div>
            ) : (
              visibleRows.map((row) => (
                <div
                  key={row.id}
                  className={`rounded-2xl border p-3 transition ${
                    row.selected
                      ? "border-emerald-500/40 bg-slate-900/90"
                      : "border-slate-800/80 bg-slate-950/60 opacity-70"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={row.selected}
                      onChange={(e) =>
                        updateRow(row.id, { selected: e.target.checked })
                      }
                      className="mt-1 h-4 w-4 shrink-0 accent-emerald-500"
                      aria-label={`Seleccionar ${row.description}`}
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <input
                          type="text"
                          value={row.description}
                          onChange={(e) =>
                            updateRow(row.id, { description: e.target.value })
                          }
                          className="min-w-0 flex-1 truncate rounded-lg bg-transparent text-xs font-semibold text-white outline-none focus:bg-slate-950 focus:px-2 focus:py-0.5"
                        />
                        <span
                          className={`tabular-nums shrink-0 text-xs font-bold ${
                            row.kind === "income"
                              ? "text-emerald-400"
                              : "text-rose-300"
                          }`}
                        >
                          {row.kind === "income" ? "+" : "-"}
                          {formatClp(row.amountClp)}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className="text-slate-400">
                          {formatChileDate(row.isoDate)}
                        </span>
                        {row.isDuplicate && (
                          <span
                            title={row.duplicateReason ?? undefined}
                            className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-300"
                          >
                            <Sparkles className="h-2.5 w-2.5" />
                            Posible duplicado
                          </span>
                        )}
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <select
                          aria-label="Tipo de movimiento"
                          value={row.kind}
                          onChange={(e) =>
                            updateRow(row.id, {
                              kind: e.target.value as CartolaImportKind,
                            })
                          }
                          className="rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-[11px] font-medium text-slate-200 outline-none focus:border-emerald-500"
                        >
                          <option value="variable">Gasto variable</option>
                          <option value="fixed">Gasto fijo</option>
                          <option value="income">Sumar como abono (+)</option>
                        </select>

                        {row.kind === "variable" && (
                          <select
                            aria-label="Categoría del gasto"
                            value={row.categoryId}
                            onChange={(e) =>
                              updateRow(row.id, { categoryId: e.target.value })
                            }
                            className="flex-1 rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-[11px] text-slate-200 outline-none focus:border-emerald-500"
                          >
                            {data.categories.map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </section>

          {submitError && (
            <p className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
              {submitError}
            </p>
          )}

          {/* Botón final de importación */}
          <button
            type="button"
            disabled={isPending || stats.selectedCount === 0}
            onClick={handleImport}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-3.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-950/60 transition hover:bg-emerald-400 active:scale-[0.99] disabled:opacity-40"
          >
            <Upload className="h-4 w-4" />
            {isPending
              ? "Importando movimientos..."
              : `Importar ${stats.selectedCount} movimientos al ciclo`}
          </button>
        </>
      )}
    </div>
  );
}
