export type FuelType = "Motorin" | "Benzin" | "LPG" | "Diğer";

export const FUEL_TYPES: FuelType[] = ["Motorin", "Benzin", "LPG", "Diğer"];

export interface AuthUser {
  userId: string;
  displayName: string;
}

export interface Vehicle {
  id: string;
  userId: string;
  name: string;
  brandModel: string | null;
  fuelType: FuelType;
  tankCapacity: number | null;
  isDefault: boolean;
  createdAt: string;
}

export interface FuelRecord {
  id: string;
  userId: string;
  vehicleId: string;
  stationName: string;
  fuelType: FuelType;
  odometer: number;
  liters: number;
  unitPrice: number;
  totalAmount: number;
  isFullTank: boolean;
  receiptNo: string | null;
  hasReceipt: boolean;
  filledAt: string;
  notes: string | null;
  createdAt: string;
}

export interface OcrResult {
  stationName: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  fuelType: FuelType;
  liters: number;
  unitPrice: number;
  totalAmount: number;
  receiptNo: string;
  confidence: number; // 0..1
}

export type RecordCalcStatus =
  | "initial"
  | "partial"
  | "calculated"
  | "baseline_full";

export interface EnrichedFuelRecord extends FuelRecord {
  status: RecordCalcStatus;
  statusLabel: string;
  distanceKm: number | null;
  periodLiters: number | null;
  periodAmount: number | null;
  consumptionPer100Km: number | null;
  costPerKm: number | null;
  partialCountIncluded: number;
}

export type StatsPeriod = "30d" | "90d" | "year" | "all";

export interface FuelSummaryKPI {
  avgConsumptionPer100Km: number | null;
  avgCostPerKm: number | null;
  thisMonthSpent: number;
  thisMonthLiters: number;
  latestConsumptionPer100Km: number | null;
  previousConsumptionPer100Km: number | null;
  latestConsumptionDelta: number | null;
  totalDistanceKm: number;
  totalLiters: number;
  totalSpent: number;
  recordCount: number;
}

export interface ConsumptionPoint {
  id: string;
  dateLabel: string;
  isoDate: string;
  odometer: number;
  stationName: string;
  consumptionPer100Km: number;
  costPerKm: number;
}

export interface MonthlySpendPoint {
  monthKey: string; // YYYY-MM
  monthLabel: string; // Oca 26
  totalAmount: number;
  totalLiters: number;
  fillCount: number;
}

export interface UnitPricePoint {
  id: string;
  dateLabel: string;
  isoDate: string;
  stationName: string;
  unitPrice: number;
  fuelType: FuelType;
}

export interface StationComparisonRow {
  stationName: string;
  fillCount: number;
  avgUnitPrice: number;
  avgConsumptionPer100Km: number | null;
  totalSpent: number;
  totalLiters: number;
}

export interface OdometerValidationResult {
  valid: boolean;
  severity: "none" | "warning" | "error";
  message: string | null;
}

export interface AdminUserSummary {
  id: string;
  displayName: string;
  isActive: boolean;
  createdAt: string;
  vehicleCount: number;
  recordCount: number;
}
