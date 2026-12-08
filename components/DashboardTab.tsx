"use client";

import {
  ArrowDownRight,
  ArrowUpRight,
  Camera,
  Car,
  ChevronRight,
  Droplets,
  Fuel,
  Gauge,
  Plus,
  Receipt,
  Wallet,
} from "lucide-react";
import {
  formatConsumption,
  formatCostPerKm,
  formatCurrency,
  formatDateShort,
  formatKm,
  formatLiters,
  formatNumber,
} from "@/lib/format";
import type {
  AuthUser,
  EnrichedFuelRecord,
  FuelSummaryKPI,
  Vehicle,
} from "@/lib/types";

interface DashboardTabProps {
  user: AuthUser;
  vehicles: Vehicle[];
  activeVehicle: Vehicle | null;
  onSelectVehicle: (vehicleId: string) => void;
  onAddVehicle: () => void;
  onOpenScan: () => void;
  onOpenManual: () => void;
  onViewAllHistory: () => void;
  onSelectRecord: (record: EnrichedFuelRecord) => void;
  enrichedRecords: EnrichedFuelRecord[];
  kpi: FuelSummaryKPI;
}

export function DashboardTab({
  user,
  vehicles,
  activeVehicle,
  onSelectVehicle,
  onAddVehicle,
  onOpenScan,
  onOpenManual,
  onViewAllHistory,
  onSelectRecord,
  enrichedRecords,
  kpi,
}: DashboardTabProps) {
  const recentRecords = [...enrichedRecords]
    .sort(
      (a, b) =>
        new Date(b.filledAt).getTime() - new Date(a.filledAt).getTime() ||
        b.odometer - a.odometer
    )
    .slice(0, 3);

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Üst Başlık ve Araç Seçici */}
      <header className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">
              Hoş geldin,
            </p>
            <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
              {user.displayName}
            </h1>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-teal-600/12 text-teal-600 dark:text-teal-400 flex items-center justify-center">
            <Fuel className="w-5 h-5" />
          </div>
        </div>

        {vehicles.length > 0 && (
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Car className="w-4 h-4 text-teal-600 dark:text-teal-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="dashboard-vehicle-selector"
                aria-label="Aktif araç seçin"
                value={activeVehicle?.id ?? ""}
                onChange={(e) => onSelectVehicle(e.target.value)}
                className="w-full h-11 pl-10 pr-8 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-sm font-semibold text-[var(--text-primary)] shadow-2xs focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.fuelType})
                  </option>
                ))}
              </select>
            </div>
            <button
              id="dashboard-quick-add-vehicle"
              type="button"
              onClick={onAddVehicle}
              aria-label="Hızlı araç ekle"
              title="Yeni araç ekle"
              className="w-11 h-11 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-teal-500/60 text-[var(--text-primary)] flex items-center justify-center shrink-0 transition shadow-2xs"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>
        )}
      </header>

      {/* Araç Yoksa Boş Durum */}
      {vehicles.length === 0 ? (
        <section className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-7 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-teal-600/12 text-teal-600 dark:text-teal-400 mx-auto flex items-center justify-center">
            <Car className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-[var(--text-primary)]">
              İlk Aracını Ekle
            </h2>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              Yakıt tüketimini ve kilometre başı maliyetini hesaplamak için önce aracını tanımla, ardından ilk fişini kamerayla tara.
            </p>
          </div>
          <button
            id="empty-add-vehicle-btn"
            type="button"
            onClick={onAddVehicle}
            className="w-full h-12 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition shadow-sm"
          >
            <Plus className="w-4 h-4" />
            İlk Aracını Ekle
          </button>
        </section>
      ) : (
        <>
          {/* 4 KPI Kartı */}
          <section aria-label="Temel göstergeler" className="grid grid-cols-2 gap-3">
            {/* 1. Ortalama Tüketim */}
            <div className="rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-800 text-white p-4 shadow-sm flex flex-col justify-between min-h-[116px]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-teal-100">
                  Ort. Tüketim
                </span>
                <Gauge className="w-4 h-4 text-teal-200" />
              </div>
              <div className="mt-3">
                <p className="text-xl font-bold font-mono tabular-nums tracking-tight leading-tight">
                  {kpi.avgConsumptionPer100Km !== null
                    ? formatNumber(kpi.avgConsumptionPer100Km, 2)
                    : "—"}
                </p>
                <p className="text-[11px] text-teal-100/90 font-medium mt-0.5">
                  L/100 km
                </p>
              </div>
            </div>

            {/* 2. Km Başı Maliyet */}
            <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 flex flex-col justify-between min-h-[116px]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Km Başı Maliyet
                </span>
                <Wallet className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              </div>
              <div className="mt-3">
                <p className="text-xl font-bold font-mono tabular-nums tracking-tight text-[var(--text-primary)] leading-tight">
                  {kpi.avgCostPerKm !== null
                    ? `${formatNumber(kpi.avgCostPerKm, 2)} ₺`
                    : "—"}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] font-medium mt-0.5">
                  {kpi.totalDistanceKm > 0
                    ? `${formatKm(kpi.totalDistanceKm)} ölçüldü`
                    : "₺ / km"}
                </p>
              </div>
            </div>

            {/* 3. Bu Ayki Harcama */}
            <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 flex flex-col justify-between min-h-[116px]">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Bu Ay Harcama
                </span>
                <Droplets className="w-4 h-4 text-amber-500" />
              </div>
              <div className="mt-3">
                <p className="text-lg font-bold font-mono tabular-nums tracking-tight text-[var(--text-primary)] leading-tight">
                  {formatCurrency(kpi.thisMonthSpent)}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] font-medium mt-0.5 font-mono tabular-nums">
                  {formatLiters(kpi.thisMonthLiters)} yakıt
                </p>
              </div>
            </div>

            {/* 4. Son Dolum Tüketimi + Değişim Rozeti */}
            <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 flex flex-col justify-between min-h-[116px]">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Son Dolum
                </span>
                {kpi.latestConsumptionDelta !== null && (
                  <span
                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold tabular-nums ${
                      kpi.latestConsumptionDelta <= 0
                        ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                        : "bg-rose-500/12 text-rose-700 dark:text-rose-300"
                    }`}
                  >
                    {kpi.latestConsumptionDelta <= 0 ? (
                      <ArrowDownRight className="w-3 h-3" />
                    ) : (
                      <ArrowUpRight className="w-3 h-3" />
                    )}
                    {formatNumber(Math.abs(kpi.latestConsumptionDelta), 2)}
                  </span>
                )}
              </div>
              <div className="mt-3">
                <p className="text-xl font-bold font-mono tabular-nums tracking-tight text-[var(--text-primary)] leading-tight">
                  {kpi.latestConsumptionPer100Km !== null
                    ? formatNumber(kpi.latestConsumptionPer100Km, 2)
                    : "—"}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] font-medium mt-0.5">
                  L/100 km
                </p>
              </div>
            </div>
          </section>

          {/* Son 3 Dolum veya Boş Durum */}
          {recentRecords.length === 0 ? (
            <section className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-6 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-teal-600/12 text-teal-600 dark:text-teal-400 mx-auto flex items-center justify-center">
                <Camera className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  İlk Fişi Tara
                </h2>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed max-w-xs mx-auto">
                  {activeVehicle?.name} için henüz yakıt kaydı yok. İlk tam depo dolumunu kaydederek tüketim takibini başlat.
                </p>
              </div>
              <div className="flex gap-2.5">
                <button
                  id="empty-scan-receipt-btn"
                  type="button"
                  onClick={onOpenScan}
                  className="flex-1 h-11 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition"
                >
                  <Camera className="w-4 h-4" />
                  Fiş Tara
                </button>
                <button
                  type="button"
                  onClick={onOpenManual}
                  className="flex-1 h-11 rounded-xl bg-[var(--bg-subtle)] hover:bg-[var(--border-subtle)] text-[var(--text-primary)] font-semibold text-sm transition"
                >
                  Manuel Ekle
                </button>
              </div>
            </section>
          ) : (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <h2 className="text-sm font-bold text-[var(--text-primary)]">
                  Son Dolumlar
                </h2>
                <button
                  type="button"
                  onClick={onViewAllHistory}
                  className="text-xs font-semibold text-teal-600 dark:text-teal-400 inline-flex items-center gap-0.5 hover:underline"
                >
                  Tümünü Gör
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-2.5">
                {recentRecords.map((rec) => (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => onSelectRecord(rec)}
                    className="w-full text-left rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-teal-500/40 p-3.5 transition active:scale-[0.995]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-[var(--text-primary)] truncate">
                            {rec.stationName}
                          </span>
                          {rec.hasReceipt && (
                            <Receipt
                              className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0"
                              aria-label="Fiş görseli mevcut"
                            />
                          )}
                        </div>
                        <p className="text-xs text-[var(--text-muted)] mt-0.5">
                          {formatDateShort(rec.filledAt)} · {rec.fuelType} ·{" "}
                          <span className="font-mono tabular-nums">
                            {formatKm(rec.odometer)}
                          </span>
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold font-mono tabular-nums text-[var(--text-primary)]">
                          {formatCurrency(rec.totalAmount)}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-[var(--text-muted)] mt-0.5">
                          {formatLiters(rec.liters)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-2.5 pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs">
                      {rec.status === "calculated" ? (
                        <>
                          <span className="inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums text-teal-700 dark:text-teal-300">
                            {formatConsumption(rec.consumptionPer100Km)}
                          </span>
                          <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                            {formatCostPerKm(rec.costPerKm)}
                          </span>
                        </>
                      ) : (
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium ${
                            rec.status === "partial"
                              ? "bg-amber-500/12 text-amber-700 dark:text-amber-300"
                              : "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                          }`}
                        >
                          {rec.statusLabel}
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
