import { formatDateCompact, formatMonthShort } from "./format";
import type {
  ConsumptionPoint,
  EnrichedFuelRecord,
  FuelRecord,
  FuelSummaryKPI,
  MonthlySpendPoint,
  OdometerValidationResult,
  StationComparisonRow,
  StatsPeriod,
  UnitPricePoint,
} from "./types";

const ISTANBUL_TZ = "Europe/Istanbul";

function getIstanbulYearMonth(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "0000-00";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: ISTANBUL_TZ,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(d);
  const year = parts.find((p) => p.type === "year")?.value ?? "0000";
  const month = parts.find((p) => p.type === "month")?.value ?? "00";
  return `${year}-${month}`;
}

function getIstanbulYear(isoDate: string): number {
  return Number(getIstanbulYearMonth(isoDate).slice(0, 4));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Kayıtları her zaman kilometre (odometer) artan sırasına göre dizer.
 * Aynı kilometredeki kenar durumlarda tarih ve oluşturulma sırasını kullanır.
 */
export function sortRecordsByOdometer(records: FuelRecord[]): FuelRecord[] {
  return [...records].sort((a, b) => {
    if (a.odometer !== b.odometer) return a.odometer - b.odometer;
    const tA = new Date(a.filledAt).getTime();
    const tB = new Date(b.filledAt).getTime();
    if (tA !== tB) return tA - tB;
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });
}

/**
 * Seçili araca ait tüm kayıtlar üzerinden yakıt tüketimi zincirini hesaplar.
 * - En düşük kilometreli kayıt "Başlangıç Kilometresi" olur.
 * - Kısmi dolumların litre ve tutarları biriktirilir, bir sonraki tam depoda
 *   son tam depodan beri gidilen mesafeye bölünerek gerçek ortalama hesaplanır.
 */
export function calculateFuelChain(records: FuelRecord[]): EnrichedFuelRecord[] {
  const sorted = sortRecordsByOdometer(records);
  const result: EnrichedFuelRecord[] = [];

  let lastFullOdometer: number | null = null;
  let pendingLiters = 0;
  let pendingAmount = 0;
  let pendingPartialCount = 0;

  for (let index = 0; index < sorted.length; index += 1) {
    const rec = sorted[index];

    if (index === 0) {
      if (rec.isFullTank) {
        lastFullOdometer = rec.odometer;
      }
      result.push({
        ...rec,
        status: "initial",
        statusLabel: "Başlangıç Kilometresi",
        distanceKm: null,
        periodLiters: null,
        periodAmount: null,
        consumptionPer100Km: null,
        costPerKm: null,
        partialCountIncluded: 0,
      });
      continue;
    }

    if (!rec.isFullTank) {
      if (lastFullOdometer !== null) {
        pendingLiters += rec.liters;
        pendingAmount += rec.totalAmount;
        pendingPartialCount += 1;
      }
      result.push({
        ...rec,
        status: "partial",
        statusLabel: "Kısmi Dolum (Beklemede)",
        distanceKm: null,
        periodLiters: null,
        periodAmount: null,
        consumptionPer100Km: null,
        costPerKm: null,
        partialCountIncluded: 0,
      });
      continue;
    }

    // Tam depo (isFullTank === true)
    if (lastFullOdometer === null) {
      // İlk kayıt kısmi idiyse, ilk tam depo referans başlangıç noktası olur.
      lastFullOdometer = rec.odometer;
      pendingLiters = 0;
      pendingAmount = 0;
      pendingPartialCount = 0;
      result.push({
        ...rec,
        status: "baseline_full",
        statusLabel: "İlk Tam Depo Referansı",
        distanceKm: null,
        periodLiters: null,
        periodAmount: null,
        consumptionPer100Km: null,
        costPerKm: null,
        partialCountIncluded: 0,
      });
      continue;
    }

    const distanceKm = rec.odometer - lastFullOdometer;
    const periodLiters = round2(pendingLiters + rec.liters);
    const periodAmount = round2(pendingAmount + rec.totalAmount);
    const includedPartials = pendingPartialCount;

    let consumptionPer100Km: number | null = null;
    let costPerKm: number | null = null;
    if (distanceKm > 0) {
      consumptionPer100Km = round2((periodLiters / distanceKm) * 100);
      costPerKm = round2(periodAmount / distanceKm);
    }

    lastFullOdometer = rec.odometer;
    pendingLiters = 0;
    pendingAmount = 0;
    pendingPartialCount = 0;

    result.push({
      ...rec,
      status: "calculated",
      statusLabel:
        includedPartials > 0
          ? `Tam Depo (+${includedPartials} kısmi)`
          : "Tam Depo",
      distanceKm: distanceKm > 0 ? distanceKm : null,
      periodLiters: distanceKm > 0 ? periodLiters : null,
      periodAmount: distanceKm > 0 ? periodAmount : null,
      consumptionPer100Km,
      costPerKm,
      partialCountIncluded: includedPartials,
    });
  }

  return result;
}

/**
 * Zinciri önce tüm kayıtlar üzerinde hesapladıktan sonra seçilen döneme göre filtreler.
 * Böylece dönem içindeki ilk tam depo bile dönem dışındaki önceki tam depoyu baz alabilir.
 */
export function filterEnrichedByPeriod(
  enriched: EnrichedFuelRecord[],
  period: StatsPeriod,
  now = new Date()
): EnrichedFuelRecord[] {
  if (period === "all") return enriched;

  if (period === "year") {
    const currentYear = getIstanbulYear(now.toISOString());
    return enriched.filter((r) => getIstanbulYear(r.filledAt) === currentYear);
  }

  const days = period === "30d" ? 30 : 90;
  const cutoffMs = now.getTime() - days * 24 * 60 * 60 * 1000;
  return enriched.filter((r) => new Date(r.filledAt).getTime() >= cutoffMs);
}

export function calculateSummaryKPI(
  enriched: EnrichedFuelRecord[],
  now = new Date()
): FuelSummaryKPI {
  const currentMonthKey = getIstanbulYearMonth(now.toISOString());

  let measuredDistance = 0;
  let measuredLiters = 0;
  let measuredAmount = 0;
  let thisMonthSpent = 0;
  let thisMonthLiters = 0;
  let totalLiters = 0;
  let totalSpent = 0;

  const calculatedRecords: EnrichedFuelRecord[] = [];

  for (const r of enriched) {
    totalLiters += r.liters;
    totalSpent += r.totalAmount;

    if (getIstanbulYearMonth(r.filledAt) === currentMonthKey) {
      thisMonthSpent += r.totalAmount;
      thisMonthLiters += r.liters;
    }

    if (
      r.status === "calculated" &&
      r.distanceKm !== null &&
      r.distanceKm > 0 &&
      r.periodLiters !== null &&
      r.periodAmount !== null &&
      r.consumptionPer100Km !== null
    ) {
      measuredDistance += r.distanceKm;
      measuredLiters += r.periodLiters;
      measuredAmount += r.periodAmount;
      calculatedRecords.push(r);
    }
  }

  const avgConsumptionPer100Km =
    measuredDistance > 0 ? round2((measuredLiters / measuredDistance) * 100) : null;
  const avgCostPerKm =
    measuredDistance > 0 ? round2(measuredAmount / measuredDistance) : null;

  const latest =
    calculatedRecords.length > 0
      ? calculatedRecords[calculatedRecords.length - 1]
      : null;
  const previous =
    calculatedRecords.length > 1
      ? calculatedRecords[calculatedRecords.length - 2]
      : null;

  const latestConsumptionPer100Km = latest?.consumptionPer100Km ?? null;
  const previousConsumptionPer100Km = previous?.consumptionPer100Km ?? null;
  const latestConsumptionDelta =
    latestConsumptionPer100Km !== null && previousConsumptionPer100Km !== null
      ? round2(latestConsumptionPer100Km - previousConsumptionPer100Km)
      : null;

  return {
    avgConsumptionPer100Km,
    avgCostPerKm,
    thisMonthSpent: round2(thisMonthSpent),
    thisMonthLiters: round2(thisMonthLiters),
    latestConsumptionPer100Km,
    previousConsumptionPer100Km,
    latestConsumptionDelta,
    totalDistanceKm: measuredDistance,
    totalLiters: round2(totalLiters),
    totalSpent: round2(totalSpent),
    recordCount: enriched.length,
  };
}

export function buildConsumptionSeries(
  enriched: EnrichedFuelRecord[]
): ConsumptionPoint[] {
  return enriched
    .filter(
      (r) =>
        r.status === "calculated" &&
        r.consumptionPer100Km !== null &&
        r.costPerKm !== null
    )
    .map((r) => ({
      id: r.id,
      dateLabel: formatDateCompact(r.filledAt),
      isoDate: r.filledAt,
      odometer: r.odometer,
      stationName: r.stationName,
      consumptionPer100Km: r.consumptionPer100Km as number,
      costPerKm: r.costPerKm as number,
    }));
}

export function buildMonthlySpendSeries(
  enriched: EnrichedFuelRecord[]
): MonthlySpendPoint[] {
  const map = new Map<
    string,
    { totalAmount: number; totalLiters: number; fillCount: number }
  >();

  for (const r of enriched) {
    const key = getIstanbulYearMonth(r.filledAt);
    const current = map.get(key) ?? {
      totalAmount: 0,
      totalLiters: 0,
      fillCount: 0,
    };
    current.totalAmount += r.totalAmount;
    current.totalLiters += r.liters;
    current.fillCount += 1;
    map.set(key, current);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, val]) => ({
      monthKey,
      monthLabel: formatMonthShort(monthKey),
      totalAmount: round2(val.totalAmount),
      totalLiters: round2(val.totalLiters),
      fillCount: val.fillCount,
    }));
}

export function buildUnitPriceSeries(
  enriched: EnrichedFuelRecord[]
): UnitPricePoint[] {
  return [...enriched]
    .sort(
      (a, b) =>
        new Date(a.filledAt).getTime() - new Date(b.filledAt).getTime()
    )
    .map((r) => ({
      id: r.id,
      dateLabel: formatDateCompact(r.filledAt),
      isoDate: r.filledAt,
      stationName: r.stationName,
      unitPrice: round2(r.unitPrice),
      fuelType: r.fuelType,
    }));
}

export function buildStationComparison(
  enriched: EnrichedFuelRecord[]
): StationComparisonRow[] {
  const map = new Map<
    string,
    {
      displayName: string;
      fillCount: number;
      priceSum: number;
      totalSpent: number;
      totalLiters: number;
      measuredDistance: number;
      measuredLiters: number;
    }
  >();

  for (const r of enriched) {
    const cleanName = r.stationName.trim() || "Bilinmeyen İstasyon";
    const key = cleanName.toLocaleLowerCase("tr-TR");
    const entry = map.get(key) ?? {
      displayName: cleanName,
      fillCount: 0,
      priceSum: 0,
      totalSpent: 0,
      totalLiters: 0,
      measuredDistance: 0,
      measuredLiters: 0,
    };

    entry.fillCount += 1;
    entry.priceSum += r.unitPrice;
    entry.totalSpent += r.totalAmount;
    entry.totalLiters += r.liters;

    if (
      r.status === "calculated" &&
      r.distanceKm !== null &&
      r.distanceKm > 0 &&
      r.periodLiters !== null
    ) {
      entry.measuredDistance += r.distanceKm;
      entry.measuredLiters += r.periodLiters;
    }

    map.set(key, entry);
  }

  return Array.from(map.values())
    .map((e) => ({
      stationName: e.displayName,
      fillCount: e.fillCount,
      avgUnitPrice: round2(e.priceSum / e.fillCount),
      avgConsumptionPer100Km:
        e.measuredDistance > 0
          ? round2((e.measuredLiters / e.measuredDistance) * 100)
          : null,
      totalSpent: round2(e.totalSpent),
      totalLiters: round2(e.totalLiters),
    }))
    .sort((a, b) => b.fillCount - a.fillCount || a.avgUnitPrice - b.avgUnitPrice);
}

/**
 * Odometre doğrulaması:
 * - Mevcut bir kayıtla birebir aynı kilometre girilmişse uyarır.
 * - Girilen tarih, daha yüksek veya daha düşük kilometreli kayıtlarla kronolojik çelişki yaratıyorsa uyarır.
 */
export function validateOdometer(
  existingRecords: FuelRecord[],
  candidate: { odometer: number; filledAt: string },
  excludeRecordId?: string
): OdometerValidationResult {
  if (!Number.isFinite(candidate.odometer) || candidate.odometer <= 0) {
    return {
      valid: false,
      severity: "error",
      message: "Kilometre değeri sıfırdan büyük bir tam sayı olmalıdır.",
    };
  }

  const others = existingRecords.filter((r) => r.id !== excludeRecordId);
  const exactMatch = others.find((r) => r.odometer === candidate.odometer);
  if (exactMatch) {
    return {
      valid: false,
      severity: "warning",
      message: `Bu araçta ${candidate.odometer.toLocaleString("tr-TR")} km değerinde zaten bir kayıt bulunuyor (${exactMatch.stationName}). Kilometreyi kontrol edin.`,
    };
  }

  const candidateTime = new Date(candidate.filledAt).getTime();
  if (!Number.isNaN(candidateTime)) {
    const byDate = [...others].sort(
      (a, b) =>
        new Date(a.filledAt).getTime() - new Date(b.filledAt).getTime()
    );

    let prevByDate: FuelRecord | null = null;
    let nextByDate: FuelRecord | null = null;

    for (const r of byDate) {
      const t = new Date(r.filledAt).getTime();
      if (t <= candidateTime) {
        prevByDate = r;
      } else if (nextByDate === null) {
        nextByDate = r;
      }
    }

    if (prevByDate && candidate.odometer < prevByDate.odometer) {
      return {
        valid: false,
        severity: "warning",
        message: `Girilen kilometre (${candidate.odometer.toLocaleString("tr-TR")} km), daha eski tarihli kayıttaki kilometreden (${prevByDate.odometer.toLocaleString("tr-TR")} km) düşük görünüyor. Tarih veya kilometreyi kontrol edin.`,
      };
    }

    if (nextByDate && candidate.odometer > nextByDate.odometer) {
      return {
        valid: false,
        severity: "warning",
        message: `Girilen kilometre (${candidate.odometer.toLocaleString("tr-TR")} km), daha yeni tarihli kayıttaki kilometreden (${nextByDate.odometer.toLocaleString("tr-TR")} km) yüksek görünüyor. Tarih veya kilometreyi kontrol edin.`,
      };
    }
  }

  return { valid: true, severity: "none", message: null };
}

/**
 * Matematik tutarlılık kontrolü:
 * liters * unitPrice ile totalAmount arasında %2'den fazla sapma varsa true döner.
 */
export function hasMathMismatch(
  liters: number,
  unitPrice: number,
  totalAmount: number
): { mismatch: boolean; expectedTotal: number; diffPercent: number } {
  if (
    !Number.isFinite(liters) ||
    !Number.isFinite(unitPrice) ||
    !Number.isFinite(totalAmount) ||
    liters <= 0 ||
    unitPrice <= 0 ||
    totalAmount <= 0
  ) {
    return { mismatch: false, expectedTotal: 0, diffPercent: 0 };
  }
  const expectedTotal = round2(liters * unitPrice);
  const diffPercent =
    (Math.abs(expectedTotal - totalAmount) / totalAmount) * 100;
  return {
    mismatch: diffPercent > 2,
    expectedTotal,
    diffPercent: round2(diffPercent),
  };
}

/**
 * Mükerrer kayıt kontrolü:
 * Aynı araçta aynı tarih/saat (10 dk tolerans) ve aynı tutarda (0,05 ₺ tolerans) kayıt varsa döndürür.
 */
export function findDuplicateRecord(
  existingRecords: FuelRecord[],
  candidate: { vehicleId: string; filledAt: string; totalAmount: number },
  excludeRecordId?: string
): FuelRecord | null {
  const candidateMs = new Date(candidate.filledAt).getTime();
  if (Number.isNaN(candidateMs) || !Number.isFinite(candidate.totalAmount)) {
    return null;
  }

  const TEN_MINUTES_MS = 10 * 60 * 1000;
  for (const r of existingRecords) {
    if (r.id === excludeRecordId) continue;
    if (r.vehicleId !== candidate.vehicleId) continue;
    const recordMs = new Date(r.filledAt).getTime();
    const sameTimeWindow = Math.abs(recordMs - candidateMs) <= TEN_MINUTES_MS;
    const sameAmount = Math.abs(r.totalAmount - candidate.totalAmount) <= 0.05;
    if (sameTimeWindow && sameAmount) {
      return r;
    }
  }
  return null;
}
