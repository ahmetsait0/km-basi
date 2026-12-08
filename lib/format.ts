const TR_LOCALE = "tr-TR";
const ISTANBUL_TZ = "Europe/Istanbul";

export function formatNumber(value: number, fractionDigits = 2): string {
  return new Intl.NumberFormat(TR_LOCALE, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value);
}

export function formatInteger(value: number): string {
  return new Intl.NumberFormat(TR_LOCALE, {
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

export function formatCurrency(value: number): string {
  return `${formatNumber(value, 2)} ₺`;
}

export function formatConsumption(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${formatNumber(value, 2)} L/100 km`;
}

export function formatCostPerKm(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${formatNumber(value, 2)} ₺/km`;
}

export function formatLiters(value: number): string {
  return `${formatNumber(value, 2)} L`;
}

export function formatUnitPrice(value: number): string {
  return `${formatNumber(value, 2)} ₺/L`;
}

export function formatKm(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${formatInteger(value)} km`;
}

export function formatDateShort(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat(TR_LOCALE, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: ISTANBUL_TZ,
  }).format(date);
}

export function formatDateCompact(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat(TR_LOCALE, {
    day: "2-digit",
    month: "short",
    timeZone: ISTANBUL_TZ,
  }).format(date);
}

export function formatDateTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat(TR_LOCALE, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: ISTANBUL_TZ,
  }).format(date);
}

export function formatMonthShort(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  if (!year || !month) return monthKey;
  const date = new Date(Date.UTC(year, month - 1, 15));
  return new Intl.DateTimeFormat(TR_LOCALE, {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

/**
 * Returns local Istanbul date (YYYY-MM-DD) and time (HH:MM) parts from an ISO timestamp.
 */
export function toIstanbulDateTimeParts(isoDate: string): {
  date: string;
  time: string;
} {
  const d = new Date(isoDate);
  const target = Number.isNaN(d.getTime()) ? new Date() : d;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: ISTANBUL_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(target);

  const lookup = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "";
  const hour = lookup("hour") === "24" ? "00" : lookup("hour");

  return {
    date: `${lookup("year")}-${lookup("month")}-${lookup("day")}`,
    time: `${hour}:${lookup("minute")}`,
  };
}

/**
 * Combines YYYY-MM-DD and HH:MM (assumed Europe/Istanbul UTC+3) into an ISO string.
 */
export function fromIstanbulDateTimeParts(date: string, time: string): string {
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? date
    : toIstanbulDateTimeParts(new Date().toISOString()).date;
  const cleanTime = /^\d{2}:\d{2}$/.test(time) ? time : "12:00";
  // Turkey permanently uses UTC+03:00 (no DST since 2016)
  const parsed = new Date(`${cleanDate}T${cleanTime}:00+03:00`);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString();
  }
  return parsed.toISOString();
}

/**
 * Parses a Turkish or international decimal input string ("42,85" or "42.85") into a number.
 */
export function parseDecimalInput(raw: string | number): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
  const cleaned = raw.trim().replace(/\s+/g, "");
  if (!cleaned) return NaN;

  // Handle Turkish format like 1.850,50 vs standard 1850.50
  if (cleaned.includes(",") && cleaned.includes(".")) {
    const lastComma = cleaned.lastIndexOf(",");
    const lastDot = cleaned.lastIndexOf(".");
    if (lastComma > lastDot) {
      return Number(cleaned.replace(/\./g, "").replace(",", "."));
    }
    return Number(cleaned.replace(/,/g, ""));
  }
  if (cleaned.includes(",")) {
    return Number(cleaned.replace(",", "."));
  }
  return Number(cleaned);
}
