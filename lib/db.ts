import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import type { FuelRecord, FuelType, Vehicle } from "./types";

let cachedSql: NeonQueryFunction<false, false> | null = null;

/**
 * Returns a memoized Neon serverless tagged-template SQL client.
 * All queries must use parameterized template literals: sql`SELECT ... WHERE id = ${id}`.
 */
export function getDb(): NeonQueryFunction<false, false> {
  if (cachedSql) return cachedSql;
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL ortam değişkeni tanımlı değil. Lütfen .env.local veya Vercel ortam değişkenlerini kontrol edin."
    );
  }
  cachedSql = neon(databaseUrl);
  return cachedSql;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value);
}

const VALID_FUEL_TYPES = new Set<FuelType>([
  "Motorin",
  "Benzin",
  "LPG",
  "Diğer",
]);

export function normalizeFuelType(value: unknown): FuelType {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (VALID_FUEL_TYPES.has(trimmed as FuelType)) {
      return trimmed as FuelType;
    }
    const lower = trimmed.toLocaleLowerCase("tr-TR");
    if (
      lower.includes("motorin") ||
      lower.includes("diesel") ||
      lower.includes("dizel") ||
      lower.includes("mazot")
    ) {
      return "Motorin";
    }
    if (
      lower.includes("benzin") ||
      lower.includes("kurşunsuz") ||
      lower.includes("kursunsuz") ||
      lower.includes("95") ||
      lower.includes("v-power")
    ) {
      return "Benzin";
    }
    if (
      lower.includes("lpg") ||
      lower.includes("otogaz") ||
      lower.includes("aygaz") ||
      lower.includes("mogaz")
    ) {
      return "LPG";
    }
  }
  return "Diğer";
}

export interface VehicleRow {
  id: string;
  user_id: string;
  name: string;
  brand_model: string | null;
  fuel_type: string;
  tank_capacity: string | number | null;
  is_default: boolean;
  created_at: string | Date;
}

export function mapVehicleRow(row: VehicleRow): Vehicle {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    brandModel: row.brand_model ?? null,
    fuelType: normalizeFuelType(row.fuel_type),
    tankCapacity:
      row.tank_capacity !== null && row.tank_capacity !== undefined
        ? Number(row.tank_capacity)
        : null,
    isDefault: Boolean(row.is_default),
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
  };
}

export interface FuelRecordRow {
  id: string;
  user_id: string;
  vehicle_id: string;
  station_name: string;
  fuel_type: string;
  odometer: number | string;
  liters: string | number;
  unit_price: string | number;
  total_amount: string | number;
  is_full_tank: boolean;
  receipt_no: string | null;
  receipt_blob_url: string | null;
  filled_at: string | Date;
  notes: string | null;
  created_at: string | Date;
}

export function mapFuelRecordRow(row: FuelRecordRow): FuelRecord {
  return {
    id: row.id,
    userId: row.user_id,
    vehicleId: row.vehicle_id,
    stationName: row.station_name,
    fuelType: normalizeFuelType(row.fuel_type),
    odometer: Number(row.odometer),
    liters: Number(row.liters),
    unitPrice: Number(row.unit_price),
    totalAmount: Number(row.total_amount),
    isFullTank: Boolean(row.is_full_tank),
    receiptNo: row.receipt_no ?? null,
    hasReceipt: Boolean(row.receipt_blob_url),
    filledAt:
      row.filled_at instanceof Date
        ? row.filled_at.toISOString()
        : String(row.filled_at),
    notes: row.notes ?? null,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
  };
}
