import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildStationComparison,
  calculateFuelChain,
  calculateSummaryKPI,
  filterEnrichedByPeriod,
  findDuplicateRecord,
  hasMathMismatch,
  validateOdometer,
} from "./fuelStats";
import type { FuelRecord } from "./types";

function makeRecord(overrides: Partial<FuelRecord>): FuelRecord {
  return {
    id: overrides.id ?? "rec-1",
    userId: "user-1",
    vehicleId: "veh-1",
    stationName: overrides.stationName ?? "Opet",
    fuelType: overrides.fuelType ?? "Motorin",
    odometer: overrides.odometer ?? 10000,
    liters: overrides.liters ?? 40,
    unitPrice: overrides.unitPrice ?? 45,
    totalAmount: overrides.totalAmount ?? 1800,
    isFullTank: overrides.isFullTank ?? true,
    receiptNo: overrides.receiptNo ?? null,
    hasReceipt: overrides.hasReceipt ?? false,
    filledAt: overrides.filledAt ?? "2026-01-10T10:00:00.000Z",
    notes: overrides.notes ?? null,
    createdAt: overrides.createdAt ?? "2026-01-10T10:05:00.000Z",
  };
}

describe("fuelStats calculation engine", () => {
  it("marks lowest odometer record as initial and calculates full-to-full", () => {
    // Passed intentionally out of order (retroactive receipt insertion)
    const records: FuelRecord[] = [
      makeRecord({
        id: "r2",
        odometer: 10800,
        liters: 44,
        unitPrice: 45,
        totalAmount: 1980,
        isFullTank: true,
        filledAt: "2026-01-20T10:00:00.000Z",
      }),
      makeRecord({
        id: "r1",
        odometer: 10000,
        liters: 50,
        unitPrice: 44,
        totalAmount: 2200,
        isFullTank: true,
        filledAt: "2026-01-10T10:00:00.000Z",
      }),
    ];

    const chain = calculateFuelChain(records);
    assert.equal(chain[0].id, "r1");
    assert.equal(chain[0].status, "initial");
    assert.equal(chain[0].statusLabel, "Başlangıç Kilometresi");
    assert.equal(chain[0].consumptionPer100Km, null);

    assert.equal(chain[1].id, "r2");
    assert.equal(chain[1].status, "calculated");
    assert.equal(chain[1].distanceKm, 800);
    assert.equal(chain[1].consumptionPer100Km, 5.5);
    assert.equal(chain[1].costPerKm, 2.48);
  });

  it("accumulates partial fills until next full tank", () => {
    const records: FuelRecord[] = [
      makeRecord({
        id: "r1",
        odometer: 20000,
        liters: 45,
        unitPrice: 40,
        totalAmount: 1800,
        isFullTank: true,
        filledAt: "2026-02-01T10:00:00.000Z",
      }),
      makeRecord({
        id: "r2",
        odometer: 20300,
        liters: 15,
        unitPrice: 42,
        totalAmount: 630,
        isFullTank: false,
        filledAt: "2026-02-08T10:00:00.000Z",
      }),
      makeRecord({
        id: "r3",
        odometer: 20600,
        liters: 10,
        unitPrice: 43,
        totalAmount: 430,
        isFullTank: false,
        filledAt: "2026-02-14T10:00:00.000Z",
      }),
      makeRecord({
        id: "r4",
        odometer: 21000,
        liters: 35,
        unitPrice: 44,
        totalAmount: 1540,
        isFullTank: true,
        filledAt: "2026-02-20T10:00:00.000Z",
      }),
    ];

    const chain = calculateFuelChain(records);
    assert.equal(chain[1].status, "partial");
    assert.equal(chain[1].statusLabel, "Kısmi Dolum (Beklemede)");
    assert.equal(chain[2].status, "partial");

    // Period: 21000 - 20000 = 1000 km, total liters = 15 + 10 + 35 = 60 L, total amount = 630 + 430 + 1540 = 2600 TL
    assert.equal(chain[3].status, "calculated");
    assert.equal(chain[3].distanceKm, 1000);
    assert.equal(chain[3].periodLiters, 60);
    assert.equal(chain[3].periodAmount, 2600);
    assert.equal(chain[3].consumptionPer100Km, 6);
    assert.equal(chain[3].costPerKm, 2.6);
    assert.equal(chain[3].partialCountIncluded, 2);
  });

  it("preserves cross-period consumption calculation when filtering last 30d", () => {
    const now = new Date("2026-03-10T12:00:00.000Z");
    const chain = calculateFuelChain([
      makeRecord({
        id: "old",
        odometer: 50000,
        liters: 40,
        unitPrice: 45,
        totalAmount: 1800,
        isFullTank: true,
        filledAt: "2026-01-15T10:00:00.000Z",
      }),
      makeRecord({
        id: "recent",
        odometer: 50500,
        liters: 30,
        unitPrice: 46,
        totalAmount: 1380,
        isFullTank: true,
        filledAt: "2026-03-01T10:00:00.000Z",
      }),
    ]);

    const last30 = filterEnrichedByPeriod(chain, "30d", now);
    assert.equal(last30.length, 1);
    assert.equal(last30[0].consumptionPer100Km, 6);

    const kpi = calculateSummaryKPI(last30, now);
    assert.equal(kpi.avgConsumptionPer100Km, 6);
    assert.equal(kpi.thisMonthSpent, 1380);
  });

  it("detects odometer duplicates and chronological conflicts", () => {
    const existing = [
      makeRecord({
        id: "a",
        odometer: 10000,
        filledAt: "2026-01-10T10:00:00.000Z",
      }),
      makeRecord({
        id: "b",
        odometer: 10500,
        filledAt: "2026-01-20T10:00:00.000Z",
      }),
    ];

    const dup = validateOdometer(existing, {
      odometer: 10500,
      filledAt: "2026-01-25T10:00:00.000Z",
    });
    assert.equal(dup.valid, false);
    assert.equal(dup.severity, "warning");

    const lowerLater = validateOdometer(existing, {
      odometer: 10200,
      filledAt: "2026-01-25T10:00:00.000Z",
    });
    assert.equal(lowerLater.valid, false);

    const validRetro = validateOdometer(existing, {
      odometer: 10250,
      filledAt: "2026-01-15T10:00:00.000Z",
    });
    assert.equal(validRetro.valid, true);
  });

  it("flags math mismatches > 2% and detects duplicates", () => {
    assert.equal(hasMathMismatch(40, 45, 1800).mismatch, false);
    assert.equal(hasMathMismatch(40, 45, 1820).mismatch, false); // ~1.1%
    assert.equal(hasMathMismatch(40, 45, 1900).mismatch, true); // >5%

    const existing = [
      makeRecord({
        id: "dup-1",
        filledAt: "2026-02-10T14:30:00.000Z",
        totalAmount: 1850,
      }),
    ];
    const found = findDuplicateRecord(existing, {
      vehicleId: "veh-1",
      filledAt: "2026-02-10T14:34:00.000Z",
      totalAmount: 1850,
    });
    assert.equal(found?.id, "dup-1");

    const stations = buildStationComparison(calculateFuelChain(existing));
    assert.equal(stations.length, 1);
    assert.equal(stations[0].stationName, "Opet");
  });
});
