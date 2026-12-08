"use client";

import { BarChart3, Building2, Flame, TrendingUp } from "lucide-react";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  formatConsumption,
  formatCurrency,
  formatKm,
  formatLiters,
  formatNumber,
  formatUnitPrice,
} from "@/lib/format";
import {
  buildConsumptionSeries,
  buildMonthlySpendSeries,
  buildStationComparison,
  buildUnitPriceSeries,
  calculateSummaryKPI,
  filterEnrichedByPeriod,
} from "@/lib/fuelStats";
import type { EnrichedFuelRecord, StatsPeriod, Vehicle } from "@/lib/types";

interface StatsTabProps {
  activeVehicle: Vehicle | null;
  enrichedRecords: EnrichedFuelRecord[];
}

const PERIOD_OPTIONS: Array<{ id: StatsPeriod; label: string }> = [
  { id: "30d", label: "Son 30 Gün" },
  { id: "90d", label: "Son 3 Ay" },
  { id: "year", label: "Bu Yıl" },
  { id: "all", label: "Tümü" },
];

export function StatsTab({ activeVehicle, enrichedRecords }: StatsTabProps) {
  const [period, setPeriod] = useState<StatsPeriod>("all");

  const filtered = useMemo(
    () => filterEnrichedByPeriod(enrichedRecords, period),
    [enrichedRecords, period]
  );

  const periodKpi = useMemo(() => calculateSummaryKPI(filtered), [filtered]);
  const consumptionSeries = useMemo(
    () => buildConsumptionSeries(filtered),
    [filtered]
  );
  const monthlySpendSeries = useMemo(
    () => buildMonthlySpendSeries(filtered),
    [filtered]
  );
  const unitPriceSeries = useMemo(
    () => buildUnitPriceSeries(filtered),
    [filtered]
  );
  const stationRows = useMemo(
    () => buildStationComparison(filtered),
    [filtered]
  );

  const bestPrice = useMemo(
    () =>
      stationRows.length > 1
        ? Math.min(...stationRows.map((s) => s.avgUnitPrice))
        : null,
    [stationRows]
  );

  return (
    <div className="space-y-5 animate-fade-in">
      <header className="space-y-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
            İstatistikler
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            {activeVehicle
              ? `${activeVehicle.name} tüketim ve maliyet analizi`
              : "Analiz için araç seçin"}
          </p>
        </div>

        {/* Dönem Filtresi */}
        <div
          role="tablist"
          aria-label="Dönem filtresi"
          className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)]"
        >
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={period === opt.id}
              onClick={() => setPeriod(opt.id)}
              className={`h-9 rounded-xl text-[11px] font-semibold transition ${
                period === opt.id
                  ? "bg-teal-600 text-white shadow-2xs"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </header>

      {/* Dönem Özeti Şeridi */}
      <section className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Toplam Harcama
          </p>
          <p className="text-sm font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1">
            {formatCurrency(periodKpi.totalSpent)}
          </p>
        </div>
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Toplam Yakıt
          </p>
          <p className="text-sm font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1">
            {formatLiters(periodKpi.totalLiters)}
          </p>
        </div>
        <div className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Ölçülen Mesafe
          </p>
          <p className="text-sm font-bold font-mono tabular-nums text-[var(--text-primary)] mt-1">
            {periodKpi.totalDistanceKm > 0
              ? formatKm(periodKpi.totalDistanceKm)
              : "—"}
          </p>
        </div>
      </section>

      {/* 1. Tüketim Trendi (AreaChart) */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Tüketim Trendi
            </h2>
          </div>
          <span className="text-[11px] font-mono text-[var(--text-muted)]">
            L/100 km
          </span>
        </div>

        {consumptionSeries.length < 1 ? (
          <div className="h-44 flex items-center justify-center text-center px-4 text-xs text-[var(--text-muted)] bg-[var(--bg-subtle)]/50 rounded-xl">
            Tüketim grafiği için bu dönemde en az 2 tam depo kaydı gereklidir.
          </div>
        ) : (
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={consumptionSeries}
                margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="consumptionGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0d9488" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#0d9488" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-800"
                  vertical={false}
                />
                <XAxis
                  dataKey="dateLabel"
                  tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                  tickLine={false}
                  axisLine={false}
                  domain={["auto", "auto"]}
                  tickFormatter={(v: number) => formatNumber(v, 1)}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-subtle)",
                    borderRadius: "12px",
                    fontSize: "12px",
                    color: "var(--text-primary)",
                  }}
                  formatter={(value) => [
                    `${formatNumber(Number(value), 2)} L/100 km`,
                    "Tüketim",
                  ]}
                  labelFormatter={(label, payload) => {
                    const item = payload?.[0]?.payload as
                      | { stationName?: string }
                      | undefined;
                    return item?.stationName
                      ? `${label} · ${item.stationName}`
                      : String(label);
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="consumptionPer100Km"
                  stroke="#0d9488"
                  strokeWidth={2.5}
                  fill="url(#consumptionGrad)"
                  dot={{ r: 3.5, fill: "#0d9488", strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* 2. Aylık Yakıt Harcaması (BarChart) */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Aylık Yakıt Harcaması
            </h2>
          </div>
          <span className="text-[11px] font-mono text-[var(--text-muted)]">
            TL (₺)
          </span>
        </div>

        {monthlySpendSeries.length < 1 ? (
          <div className="h-44 flex items-center justify-center text-center px-4 text-xs text-[var(--text-muted)] bg-[var(--bg-subtle)]/50 rounded-xl">
            Seçili dönemde harcama kaydı bulunmuyor.
          </div>
        ) : (
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlySpendSeries}
                margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-800"
                  vertical={false}
                />
                <XAxis
                  dataKey="monthLabel"
                  tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) =>
                    v >= 1000 ? `${formatNumber(v / 1000, 1)}B` : String(v)
                  }
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-subtle)",
                    borderRadius: "12px",
                    fontSize: "12px",
                    color: "var(--text-primary)",
                  }}
                  formatter={(value) => [
                    formatCurrency(Number(value)),
                    "Harcama",
                  ]}
                />
                <Bar
                  dataKey="totalAmount"
                  fill="#0d9488"
                  radius={[8, 8, 2, 2]}
                  maxBarSize={42}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* 3. Litre Birim Fiyatı Trendi (LineChart) */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Litre Birim Fiyatı Trendi
            </h2>
          </div>
          <span className="text-[11px] font-mono text-[var(--text-muted)]">
            ₺/L
          </span>
        </div>

        {unitPriceSeries.length < 1 ? (
          <div className="h-44 flex items-center justify-center text-center px-4 text-xs text-[var(--text-muted)] bg-[var(--bg-subtle)]/50 rounded-xl">
            Birim fiyat grafiği için kayıt bulunmuyor.
          </div>
        ) : (
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={unitPriceSeries}
                margin={{ top: 8, right: 8, left: -14, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-800"
                  vertical={false}
                />
                <XAxis
                  dataKey="dateLabel"
                  tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                  tickLine={false}
                  axisLine={false}
                  domain={["auto", "auto"]}
                  tickFormatter={(v: number) => formatNumber(v, 1)}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-subtle)",
                    borderRadius: "12px",
                    fontSize: "12px",
                    color: "var(--text-primary)",
                  }}
                  formatter={(value) => [
                    formatUnitPrice(Number(value)),
                    "Birim Fiyat",
                  ]}
                  labelFormatter={(label, payload) => {
                    const item = payload?.[0]?.payload as
                      | { stationName?: string }
                      | undefined;
                    return item?.stationName
                      ? `${label} · ${item.stationName}`
                      : String(label);
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="unitPrice"
                  stroke="#d97706"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: "#d97706", strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* 4. İstasyon Karşılaştırma Tablosu */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Building2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            İstasyon Karşılaştırması
          </h2>
        </div>

        {stationRows.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-4 text-center">
            Karşılaştırma için yeterli istasyon verisi bulunmuyor.
          </p>
        ) : (
          <div className="overflow-x-auto -mx-4 px-4">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="pb-2 pr-2">İstasyon</th>
                  <th className="pb-2 px-2 text-center">Dolum</th>
                  <th className="pb-2 px-2 text-right">Ort. Fiyat</th>
                  <th className="pb-2 pl-2 text-right">Ort. Tüketim</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {stationRows.map((row) => {
                  const isCheapest =
                    bestPrice !== null && row.avgUnitPrice === bestPrice;
                  return (
                    <tr key={row.stationName}>
                      <td className="py-2.5 pr-2 font-semibold text-[var(--text-primary)]">
                        <span className="truncate block max-w-[115px]">
                          {row.stationName}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono tabular-nums text-[var(--text-secondary)]">
                        {row.fillCount}
                      </td>
                      <td
                        className={`py-2.5 px-2 text-right font-mono tabular-nums ${
                          isCheapest
                            ? "font-semibold text-emerald-700 dark:text-emerald-400"
                            : "text-[var(--text-primary)]"
                        }`}
                      >
                        {formatUnitPrice(row.avgUnitPrice)}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                        {row.avgConsumptionPer100Km !== null
                          ? formatConsumption(row.avgConsumptionPer100Km)
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
