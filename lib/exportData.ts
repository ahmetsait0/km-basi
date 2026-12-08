import { formatDateTime, formatNumber } from "./format";
import type { EnrichedFuelRecord, Vehicle } from "./types";

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Excel (Türkçe) uyumlu UTF-8 BOM + noktalı virgül (;) ayırıcılı CSV dışa aktarımı.
 */
export function exportRecordsAsCsv(
  records: EnrichedFuelRecord[],
  vehicles: Vehicle[]
): void {
  const vehicleMap = new Map(vehicles.map((v) => [v.id, v.name]));

  const headers = [
    "Araç",
    "Tarih / Saat",
    "İstasyon",
    "Yakıt Tipi",
    "Kilometre (km)",
    "Litre (L)",
    "Birim Fiyat (₺/L)",
    "Toplam Tutar (₺)",
    "Depo Durumu",
    "Gidilen Mesafe (km)",
    "Tüketim (L/100 km)",
    "Maliyet (₺/km)",
    "Fiş No",
    "Notlar",
  ];

  const rows = [...records]
    .sort(
      (a, b) =>
        new Date(b.filledAt).getTime() - new Date(a.filledAt).getTime()
    )
    .map((r) => [
      vehicleMap.get(r.vehicleId) ?? "Araç",
      formatDateTime(r.filledAt),
      r.stationName,
      r.fuelType,
      String(r.odometer),
      formatNumber(r.liters, 2),
      formatNumber(r.unitPrice, 2),
      formatNumber(r.totalAmount, 2),
      r.isFullTank ? "Tam Depo" : "Kısmi Dolum",
      r.distanceKm !== null ? String(r.distanceKm) : "",
      r.consumptionPer100Km !== null
        ? formatNumber(r.consumptionPer100Km, 2)
        : "",
      r.costPerKm !== null ? formatNumber(r.costPerKm, 2) : "",
      r.receiptNo ?? "",
      r.notes ?? "",
    ]);

  const csvBody = [
    headers.map(escapeCsvCell).join(";"),
    ...rows.map((row) => row.map(escapeCsvCell).join(";")),
  ].join("\r\n");

  // UTF-8 BOM Excel'de Türkçe karakterlerin doğru açılmasını sağlar
  const blob = new Blob(["\uFEFF" + csvBody], {
    type: "text/csv;charset=utf-8;",
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  triggerDownload(blob, `km-basi-yakit-kayitlari-${dateStamp}.csv`);
}

export function exportBackupAsJson(
  displayName: string,
  vehicles: Vehicle[],
  records: EnrichedFuelRecord[]
): void {
  const payload = {
    app: "Km Başı",
    exportedAt: new Date().toISOString(),
    user: displayName,
    vehicles,
    records,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8;",
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  triggerDownload(blob, `km-basi-yedek-${dateStamp}.json`);
}
