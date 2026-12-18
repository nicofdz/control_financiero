export const CHILE_TIMEZONE = "America/Santiago";
export const CHILE_LOCALE = "es-CL";
export const PAYDAY_DAY = 19;

export interface ChileDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: number; // 0-23
  minute: number; // 0-59
  second: number; // 0-59
  isoDate: string; // YYYY-MM-DD
}

export interface CycleBounds {
  startDate: string; // YYYY-MM-19
  endDate: string; // YYYY-MM-18 (mes siguiente)
  nextPaydayDate: string; // YYYY-MM-19 (mes siguiente)
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function parseIsoDate(isoDate: string): {
  year: number;
  month: number;
  day: number;
} {
  const [y, m, d] = isoDate.split("-").map(Number);
  return { year: y, month: m, day: d };
}

/**
 * Obtiene fecha y hora exacta en zona horaria America/Santiago.
 */
export function getChileDateParts(date: Date = new Date()): ChileDateParts {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: CHILE_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = part.value;
    }
  }

  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const hour = Number(map.hour) % 24;
  const minute = Number(map.minute);
  const second = Number(map.second);

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    isoDate: toIsoDate(year, month, day),
  };
}

export function getTodayChileIso(now: Date = new Date()): string {
  return getChileDateParts(now).isoDate;
}

/**
 * Convierte un timestamp ISO/UTC a su fecha calendario YYYY-MM-DD en America/Santiago.
 */
export function timestampToChileIsoDate(timestamp: string): string {
  return getChileDateParts(new Date(timestamp)).isoDate;
}

/**
 * Formatea YYYY-MM-DD o timestamp a formato chileno dd-mm-yyyy (America/Santiago).
 */
export function formatChileDate(isoDateOrTimestamp: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoDateOrTimestamp)) {
    const { year, month, day } = parseIsoDate(isoDateOrTimestamp);
    return `${pad2(day)}-${pad2(month)}-${year}`;
  }
  const parts = getChileDateParts(new Date(isoDateOrTimestamp));
  return `${pad2(parts.day)}-${pad2(parts.month)}-${parts.year}`;
}

/**
 * Formatea timestamp a hora chilena 24h (HH:mm) en America/Santiago.
 */
export function formatChileTime(timestamp: string): string {
  const parts = getChileDateParts(new Date(timestamp));
  return `${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

/**
 * Formatea timestamp a dd-mm-yyyy HH:mm (24h, America/Santiago).
 */
export function formatChileDateTime(timestamp: string): string {
  return `${formatChileDate(timestamp)} ${formatChileTime(timestamp)}`;
}

/**
 * Calcula los límites del ciclo mensual (del 19 al 18 del mes siguiente)
 * que contiene la fecha indicada.
 */
export function getCycleBoundsForDate(isoDate: string): CycleBounds {
  const { year, month, day } = parseIsoDate(isoDate);

  let startYear = year;
  let startMonth = month;

  if (day < PAYDAY_DAY) {
    startMonth -= 1;
    if (startMonth < 1) {
      startMonth = 12;
      startYear -= 1;
    }
  }

  let endYear = startYear;
  let endMonth = startMonth + 1;
  if (endMonth > 12) {
    endMonth = 1;
    endYear += 1;
  }

  return {
    startDate: toIsoDate(startYear, startMonth, PAYDAY_DAY),
    endDate: toIsoDate(endYear, endMonth, PAYDAY_DAY - 1),
    nextPaydayDate: toIsoDate(endYear, endMonth, PAYDAY_DAY),
  };
}

/**
 * Calcula el próximo ciclo que comienza el siguiente día 19.
 * Si hoy es 17-12-2026, devuelve el ciclo 19-12-2026 al 18-01-2027.
 * Si hoy es 19-12-2026, devuelve el ciclo 19-01-2027 al 18-02-2027.
 */
export function getNextCycleBounds(todayIso: string): CycleBounds {
  const { year, month, day } = parseIsoDate(todayIso);
  let nextStartYear = year;
  let nextStartMonth = month;

  if (day >= PAYDAY_DAY) {
    nextStartMonth += 1;
    if (nextStartMonth > 12) {
      nextStartMonth = 1;
      nextStartYear += 1;
    }
  }

  let nextEndYear = nextStartYear;
  let nextEndMonth = nextStartMonth + 1;
  if (nextEndMonth > 12) {
    nextEndMonth = 1;
    nextEndYear += 1;
  }

  return {
    startDate: toIsoDate(nextStartYear, nextStartMonth, PAYDAY_DAY),
    endDate: toIsoDate(nextEndYear, nextEndMonth, PAYDAY_DAY - 1),
    nextPaydayDate: toIsoDate(nextEndYear, nextEndMonth, PAYDAY_DAY),
  };
}

/**
 * Calcula los límites del ciclo inmediatamente siguiente a una fecha de término dada.
 * Ej: si el ciclo activo termina el 19-01-2027, el siguiente parte el 20-01-2027 y termina el 18-02-2027.
 */
export function getFollowingCycleBounds(previousEndIso: string): CycleBounds {
  const startDate = addCalendarDays(previousEndIso, 1);
  const { year, month } = parseIsoDate(startDate);

  let endYear = year;
  let endMonth = month + 1;
  if (endMonth > 12) {
    endMonth = 1;
    endYear += 1;
  }

  const endDate = toIsoDate(endYear, endMonth, PAYDAY_DAY - 1);
  return {
    startDate,
    endDate,
    nextPaydayDate: addCalendarDays(endDate, 1),
  };
}

/**
 * Diferencia en días calendario exactos (b - a), inmune a cambios de horario DST.
 */
export function diffCalendarDays(startIso: string, endIso: string): number {
  const a = parseIsoDate(startIso);
  const b = parseIsoDate(endIso);
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msB - msA) / 86_400_000);
}

export function diffDaysInclusive(startIso: string, endIso: string): number {
  return diffCalendarDays(startIso, endIso) + 1;
}

export function addCalendarDays(isoDate: string, deltaDays: number): string {
  const { year, month, day } = parseIsoDate(isoDate);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return toIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Etiqueta amigable para agrupar gastos por día en español de Chile.
 */
export function formatChileDayHeading(isoDate: string, todayIso: string): string {
  const formatted = formatChileDate(isoDate);
  const diff = diffCalendarDays(isoDate, todayIso);
  if (diff === 0) return `Hoy · ${formatted}`;
  if (diff === 1) return `Ayer · ${formatted}`;

  const { year, month, day } = parseIsoDate(isoDate);
  const weekday = new Intl.DateTimeFormat(CHILE_LOCALE, {
    weekday: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day, 12)));

  const capitalized = weekday.charAt(0).toUpperCase() + weekday.slice(1).replace(/\.$/, "");
  return `${capitalized} · ${formatted}`;
}

/**
 * Genera un timestamp ISO válido para guardar spent_at respetando America/Santiago.
 * Si la fecha elegida es hoy en Chile, guarda el instante actual exacto.
 * Si es otra fecha, guarda las 12:00 hora local de Chile.
 */
export function buildSpentAtIso(selectedIsoDate: string | null, now: Date = new Date()): string {
  const todayIso = getTodayChileIso(now);
  if (!selectedIsoDate || selectedIsoDate === todayIso) {
    return now.toISOString();
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(selectedIsoDate)) {
    return now.toISOString();
  }

  // Determinar el offset vigente de America/Santiago para esa fecha al mediodía UTC
  const { year, month, day } = parseIsoDate(selectedIsoDate);
  const probe = new Date(Date.UTC(year, month - 1, day, 15, 0, 0));
  const tzName =
    new Intl.DateTimeFormat("en-US", {
      timeZone: CHILE_TIMEZONE,
      timeZoneName: "shortOffset",
    })
      .formatToParts(probe)
      .find((p) => p.type === "timeZoneName")?.value ?? "GMT-3";

  const match = tzName.match(/GMT([+-])(\d{1,2})(?::?(\d{2}))?/);
  if (match) {
    const sign = match[1];
    const hh = pad2(Number(match[2]));
    const mm = pad2(Number(match[3] ?? "0"));
    return new Date(`${selectedIsoDate}T12:00:00${sign}${hh}:${mm}`).toISOString();
  }

  return new Date(`${selectedIsoDate}T12:00:00-03:00`).toISOString();
}

/**
 * Formatea montos en pesos chilenos (CLP) sin decimales: $12.500 / -$4.000.
 */
export function formatClp(amount: number): string {
  const rounded = Math.round(amount);
  const absFormatted = new Intl.NumberFormat(CHILE_LOCALE, {
    maximumFractionDigits: 0,
  }).format(Math.abs(rounded));
  return rounded < 0 ? `-$${absFormatted}` : `$${absFormatted}`;
}

/**
 * Limpia un string numérico en formato chileno ("12.500", "$12.500") y retorna entero CLP.
 */
export function parseClpInput(raw: string | number | null | undefined): number {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;
  }
  if (!raw) return 0;
  const digitsOnly = String(raw).replace(/[^\d]/g, "");
  if (!digitsOnly) return 0;
  const parsed = Number.parseInt(digitsOnly, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}
