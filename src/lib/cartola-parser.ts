import { parseIsoDate, toIsoDate } from "./chile-time";

export type CartolaImportKind = "variable" | "fixed" | "income";

export interface ExistingExpenseSignature {
  isoDate: string;
  amountClp: number;
}

export interface ExistingFixedSignature {
  name: string;
  amountClp: number;
}

export interface ParsedCartolaItem {
  id: string;
  isoDate: string; // YYYY-MM-DD
  rawDescription: string;
  cleanDescription: string;
  amountClp: number;
  direction: "debit" | "credit";
  balanceAfterClp: number | null;
  isSalary: boolean;
  isBeforeSalary: boolean;
  inCycleRange: boolean;
  isDuplicate: boolean;
  duplicateReason: string | null;
  suggestedKind: CartolaImportKind;
  suggestedCategorySlug: string;
}

export interface DetectedSalaryInfo {
  isoDate: string;
  amountClp: number;
  balanceAfterClp: number | null;
  description: string;
}

export interface CartolaParseResult {
  items: ParsedCartolaItem[];
  detectedHeaderRow: number;
  salaryDetected: DetectedSalaryInfo | null;
  error?: string;
}

function normalizeText(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Parsea fechas en formato chileno dd/mm/yyyy, dd-mm-yyyy, yyyy-mm-dd,
 * serial numérico de Excel o instancia Date -> siempre retorna ISO YYYY-MM-DD.
 */
export function parseCartolaDate(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === "") return null;

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return toIsoDate(raw.getUTCFullYear(), raw.getUTCMonth() + 1, raw.getUTCDate());
  }

  if (typeof raw === "number" && raw > 25000 && raw < 80000) {
    // Fecha serial de Excel (base 1899-12-30 UTC)
    const utcMs = Date.UTC(1899, 11, 30) + Math.round(raw) * 86_400_000;
    const dt = new Date(utcMs);
    return toIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }

  const text = String(raw).trim();

  // Formato chileno dd/mm/yyyy o dd-mm-yyyy
  const clMatch = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (clMatch) {
    const day = Number(clMatch[1]);
    const month = Number(clMatch[2]);
    let year = Number(clMatch[3]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return toIsoDate(year, month, day);
    }
  }

  // Formato ISO yyyy-mm-dd
  const isoMatch = text.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return toIsoDate(year, month, day);
    }
  }

  return null;
}

/**
 * Parsea montos CLP desde celdas numéricas o strings ("3,150.00", "3.150", "$14.036,00").
 */
export function parseCartolaAmount(raw: unknown): number {
  if (raw === null || raw === undefined || raw === "") return 0;

  if (typeof raw === "number") {
    return Number.isFinite(raw) ? Math.round(Math.abs(raw)) : 0;
  }

  let text = String(raw).trim();
  if (!text) return 0;

  // Quitar decimales .00 o ,00 al final (ej: Banco de Chile exporta "3,150.00")
  text = text.replace(/[.,]\d{2}$/, "");
  const digits = text.replace(/[^\d]/g, "");
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function cleanCartolaDescription(raw: string): string {
  let text = raw.trim().replace(/\s+/g, " ");
  text = text.replace(/^Pago:/i, "");
  text = text.replace(/^Traspaso A:/i, "Traspaso a ");
  text = text.replace(/^Traspaso De:/i, "Abono de ");
  text = text.replace(/^merpago\*/i, "Merpago ");
  text = text.replace(/^tuu\*/i, "TUU ");
  text = text.replace(/^dl\*/i, "");
  text = text.replace(/^mp\s*\*/i, "Mercado Pago ");
  text = text.replace(/\s+\*$/, "");
  text = text.trim();

  if (!text) return raw.trim() || "Movimiento bancario";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const FIXED_PATTERNS =
  /arriendo|tognarelli|saesa|recaudacion|pago.*servicio|netflix|spotify|google play|gemini|icloud|apple\.com|melimas|pedidosya\*plus|entel|wom|movistar|claro|vtr|mundo|essal|suralis|gasco|lipigas|abastible/i;

const SALARY_PATTERNS = /pago:?\s*de\s*sueldos|remuneraci|sueldo/i;

export function guessCategorySlug(
  description: string,
  amountClp: number,
): string {
  const norm = normalizeText(description);

  if (
    /jumbo|lider|unimarc|sta isabel|santa isabel|tottus|acuenta|alvi|mayorista|yogui|superm|express/.test(
      norm,
    )
  ) {
    return "supermercado";
  }

  if (
    /aramco|shell|copec|petrobras|bencin|uber|didi|cabify|bici|peaje|autopista|bip|estacionam/.test(
      norm,
    )
  ) {
    return "transporte";
  }

  if (
    /kfc|subway|pedidosya|ubereats|rappi|mcdonald|burger|pizza|deprizza|sushi|domino|starbucks|papa john|tarragona|doggis|juan maestro/.test(
      norm,
    )
  ) {
    return "delivery";
  }

  if (
    /ahum|cruz verde|salcobrand|simi|farmacia|clinica|medic|dental|isapre|fonasa|integramedica/.test(
      norm,
    )
  ) {
    return "salud";
  }

  if (
    /mall portal|paris|falabella|ripley|hites|easy|sodimac|homecenter|ferreteria|mercadoli|mercado libre|pillin|mall chino|ikea|casaideas|amazon|aliexpress/.test(
      norm,
    )
  ) {
    return "hogar";
  }

  if (
    /elysium|twitch|cine|cineplanet|cinemark|hoyts|tatuaj|puntoticket|steam|playstation|xbox/.test(
      norm,
    )
  ) {
    return "salidas";
  }

  if (
    /estupan|la estrella|mrbot|panader|pastel|cafe|helad|kiosko|minimarket|almacen|alim|carlita|lago ranco|don koke|mariajose|fredy|minerva|globalservice|la villa/.test(
      norm,
    )
  ) {
    return "antojos";
  }

  if (/traspaso|giro/.test(norm)) {
    return "otros";
  }

  return amountClp <= 7000 ? "antojos" : "otros";
}

interface DetectedColumns {
  headerRowIndex: number;
  dateCol: number;
  descCol: number;
  debitCol: number;
  creditCol: number;
  balanceCol: number;
}

function detectColumns(rows: unknown[][]): DetectedColumns | null {
  for (let i = 0; i < Math.min(rows.length, 60); i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;

    let dateCol = -1;
    let descCol = -1;
    let debitCol = -1;
    let creditCol = -1;
    let balanceCol = -1;

    row.forEach((cell, colIdx) => {
      const text = normalizeText(cell);
      if (!text) return;
      if (dateCol === -1 && (text === "fecha" || text.startsWith("fecha"))) {
        dateCol = colIdx;
      } else if (
        descCol === -1 &&
        (text.includes("descrip") ||
          text.includes("detalle") ||
          text.includes("glosa") ||
          text.includes("movimiento"))
      ) {
        descCol = colIdx;
      } else if (
        debitCol === -1 &&
        (text.includes("cargo") || text.includes("egreso") || text.includes("debito"))
      ) {
        debitCol = colIdx;
      } else if (
        creditCol === -1 &&
        (text.includes("abono") || text.includes("ingreso") || text.includes("credito"))
      ) {
        creditCol = colIdx;
      } else if (balanceCol === -1 && text.includes("saldo")) {
        balanceCol = colIdx;
      }
    });

    if (dateCol !== -1 && descCol !== -1 && (debitCol !== -1 || creditCol !== -1)) {
      return {
        headerRowIndex: i,
        dateCol,
        descCol,
        debitCol,
        creditCol,
        balanceCol,
      };
    }
  }

  return null;
}

export function parseBankStatementMatrix(params: {
  rows: unknown[][];
  cycleStartDate: string;
  cycleEndDate: string;
  existingExpenses: ExistingExpenseSignature[];
  existingFixed: ExistingFixedSignature[];
}): CartolaParseResult {
  const {
    rows,
    cycleStartDate,
    cycleEndDate,
    existingExpenses,
    existingFixed,
  } = params;

  const cols = detectColumns(rows);
  if (!cols) {
    return {
      items: [],
      detectedHeaderRow: -1,
      salaryDetected: null,
      error:
        "No se encontraron las columnas de cartola (Fecha, Descripción, Cargos/Abonos). Verifica que subiste la cartola de movimientos del banco.",
    };
  }

  interface RawParsedRow {
    rowIndex: number;
    isoDate: string;
    rawDescription: string;
    debitClp: number;
    creditClp: number;
    balanceAfterClp: number | null;
  }

  const rawRows: RawParsedRow[] = [];

  for (let i = cols.headerRowIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;

    const isoDate = parseCartolaDate(row[cols.dateCol]);
    if (!isoDate) continue;

    const rawDescription = String(row[cols.descCol] ?? "").trim();
    if (!rawDescription) continue;

    const debitClp =
      cols.debitCol !== -1 ? parseCartolaAmount(row[cols.debitCol]) : 0;
    const creditClp =
      cols.creditCol !== -1 ? parseCartolaAmount(row[cols.creditCol]) : 0;
    const balanceAfterClp =
      cols.balanceCol !== -1 &&
      row[cols.balanceCol] !== null &&
      row[cols.balanceCol] !== undefined &&
      String(row[cols.balanceCol]).trim() !== ""
        ? parseCartolaAmount(row[cols.balanceCol])
        : null;

    if (debitClp <= 0 && creditClp <= 0) continue;

    rawRows.push({
      rowIndex: i,
      isoDate,
      rawDescription,
      debitClp,
      creditClp,
      balanceAfterClp,
    });
  }

  if (rawRows.length === 0) {
    return {
      items: [],
      detectedHeaderRow: cols.headerRowIndex,
      salaryDetected: null,
      error: "El archivo no contiene movimientos con fecha y monto válidos.",
    };
  }

  // Detectar orden cronológico de la cartola (descendente = más reciente arriba, típico Banco de Chile)
  let detectedOrder: "desc" | "asc" | "unknown" = "unknown";
  if (rawRows.length > 1) {
    const firstDate = rawRows[0].isoDate;
    const lastDate = rawRows[rawRows.length - 1].isoDate;
    if (firstDate > lastDate) {
      detectedOrder = "desc";
    } else if (firstDate < lastDate) {
      detectedOrder = "asc";
    } else {
      // Mismo día en todas las filas: inferir por progresión de saldo si existe columna Saldo
      let descMatches = 0;
      let ascMatches = 0;
      for (let i = 0; i < rawRows.length - 1; i++) {
        const curr = rawRows[i];
        const next = rawRows[i + 1];
        if (curr.balanceAfterClp === null || next.balanceAfterClp === null) {
          continue;
        }
        const currDelta = curr.creditClp - curr.debitClp;
        const nextDelta = next.creditClp - next.debitClp;
        if (next.balanceAfterClp + currDelta === curr.balanceAfterClp) {
          descMatches += 1;
        }
        if (curr.balanceAfterClp + nextDelta === next.balanceAfterClp) {
          ascMatches += 1;
        }
      }
      if (descMatches > ascMatches) {
        detectedOrder = "desc";
      } else if (ascMatches > descMatches) {
        detectedOrder = "asc";
      }
    }
  }

  // Buscar fila de pago de sueldo dentro del ciclo (o en la fecha de inicio)
  const salaryRowIndex = rawRows.findIndex(
    (r) =>
      r.creditClp > 0 &&
      r.isoDate >= cycleStartDate &&
      r.isoDate <= cycleEndDate &&
      SALARY_PATTERNS.test(r.rawDescription),
  );

  const salaryRow = salaryRowIndex !== -1 ? rawRows[salaryRowIndex] : null;
  const salaryDetected: DetectedSalaryInfo | null = salaryRow
    ? {
        isoDate: salaryRow.isoDate,
        amountClp: salaryRow.creditClp,
        balanceAfterClp: salaryRow.balanceAfterClp,
        description: salaryRow.rawDescription,
      }
    : null;

  // Contadores de firmas existentes para detectar duplicados sin falsos positivos múltiples
  const existingExpenseCounts = new Map<string, number>();
  for (const exp of existingExpenses) {
    const key = `${exp.isoDate}|${exp.amountClp}`;
    existingExpenseCounts.set(key, (existingExpenseCounts.get(key) ?? 0) + 1);
  }

  const existingFixedAmounts = new Map<number, number>();
  for (const f of existingFixed) {
    existingFixedAmounts.set(
      f.amountClp,
      (existingFixedAmounts.get(f.amountClp) ?? 0) + 1,
    );
  }

  const items: ParsedCartolaItem[] = rawRows.map((row, idx) => {
    const direction: "debit" | "credit" =
      row.debitClp > 0 ? "debit" : "credit";
    const amountClp = direction === "debit" ? row.debitClp : row.creditClp;
    const isSalary = idx === salaryRowIndex;

    let isBeforeSalary = false;
    if (salaryRow && salaryRowIndex !== -1 && idx !== salaryRowIndex) {
      if (row.isoDate < salaryRow.isoDate) {
        isBeforeSalary = true;
      } else if (row.isoDate > salaryRow.isoDate) {
        isBeforeSalary = false;
      } else if (detectedOrder === "desc") {
        isBeforeSalary = idx > salaryRowIndex;
      } else if (detectedOrder === "asc") {
        isBeforeSalary = idx < salaryRowIndex;
      }
    }

    const inCycleRange =
      row.isoDate >= cycleStartDate && row.isoDate <= cycleEndDate;

    const likelyFixed =
      direction === "debit" && FIXED_PATTERNS.test(row.rawDescription);

    const suggestedKind: CartolaImportKind =
      direction === "credit"
        ? "income"
        : likelyFixed
          ? "fixed"
          : "variable";

    const suggestedCategorySlug =
      direction === "debit"
        ? guessCategorySlug(row.rawDescription, amountClp)
        : "otros";

    // Detección de duplicados contra gastos existentes del ciclo
    let isDuplicate = false;
    let duplicateReason: string | null = null;

    if (direction === "debit" && inCycleRange && !isBeforeSalary) {
      const expKey = `${row.isoDate}|${amountClp}`;
      const expCount = existingExpenseCounts.get(expKey) ?? 0;
      if (expCount > 0) {
        isDuplicate = true;
        duplicateReason = "Ya existe un gasto por este monto en esa fecha";
        existingExpenseCounts.set(expKey, expCount - 1);
      } else {
        const fixedCount = existingFixedAmounts.get(amountClp) ?? 0;
        if (fixedCount > 0 && likelyFixed) {
          isDuplicate = true;
          duplicateReason = "Ya existe un gasto fijo con este monto";
          existingFixedAmounts.set(amountClp, fixedCount - 1);
        }
      }
    }

    // Validar fecha parseable
    parseIsoDate(row.isoDate);

    return {
      id: `row-${row.rowIndex}-${idx}`,
      isoDate: row.isoDate,
      rawDescription: row.rawDescription,
      cleanDescription: cleanCartolaDescription(row.rawDescription),
      amountClp,
      direction,
      balanceAfterClp: row.balanceAfterClp,
      isSalary,
      isBeforeSalary,
      inCycleRange,
      isDuplicate,
      duplicateReason,
      suggestedKind,
      suggestedCategorySlug,
    };
  });

  return {
    items,
    detectedHeaderRow: cols.headerRowIndex,
    salaryDetected,
  };
}
