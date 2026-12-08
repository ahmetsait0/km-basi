"use client";

import {
  Calendar,
  FileText,
  Loader2,
  Pencil,
  Receipt,
  Search,
  Trash2,
  X,
  ZoomIn,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  formatConsumption,
  formatCostPerKm,
  formatCurrency,
  formatDateShort,
  formatDateTime,
  formatKm,
  formatLiters,
  formatMonthShort,
  formatUnitPrice,
} from "@/lib/format";
import type { EnrichedFuelRecord, Vehicle } from "@/lib/types";
import { ReceiptLightbox } from "./ReceiptLightbox";

interface RecordDetailModalProps {
  record: EnrichedFuelRecord | null;
  vehicleName: string;
  onClose: () => void;
  onEdit: (record: EnrichedFuelRecord) => void;
  onDeleted: (recordId: string) => void;
}

export function RecordDetailModal({
  record,
  vehicleName,
  onClose,
  onEdit,
  onDeleted,
}: RecordDetailModalProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  if (!record) return null;

  const receiptSrc = record.hasReceipt ? `/api/receipt/${record.id}` : null;

  async function handleDelete() {
    if (!record) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/records/${record.id}`, {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Kayıt silinemedi.");
      }
      onDeleted(record.id);
      onClose();
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : "Silme işlemi başarısız."
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-[2px]"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-labelledby="record-detail-title"
      >
        <div
          className="w-full max-w-md max-h-[92dvh] rounded-t-3xl sm:rounded-3xl bg-[var(--bg-card)] border border-[var(--border-subtle)] flex flex-col overflow-hidden animate-slide-up shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
            <div className="min-w-0">
              <h2
                id="record-detail-title"
                className="text-base font-bold text-[var(--text-primary)] truncate"
              >
                {record.stationName}
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {vehicleName} · {formatDateTime(record.filledAt)}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="p-2 rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {/* Fiş Görseli Önizleme + Lightbox */}
            {receiptSrc && (
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="relative w-full h-44 rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-slate-950 group"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={receiptSrc}
                  alt={`${record.stationName} yakıt fişi`}
                  className="w-full h-full object-cover opacity-90 group-hover:scale-[1.02] transition-transform"
                />
                <span className="absolute bottom-2.5 right-2.5 px-3 py-1.5 rounded-xl bg-slate-950/80 text-white text-xs font-semibold flex items-center gap-1.5 backdrop-blur-md">
                  <ZoomIn className="w-3.5 h-3.5" />
                  Fişi Büyüt
                </span>
              </button>
            )}

            {/* Tüketim & Maliyet Vurgu Kutusu */}
            <div className="rounded-2xl bg-[var(--bg-subtle)] p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Tüketim
                </p>
                <p className="text-lg font-bold font-mono tabular-nums text-teal-700 dark:text-teal-300 mt-0.5">
                  {record.status === "calculated"
                    ? formatConsumption(record.consumptionPer100Km)
                    : record.statusLabel}
                </p>
              </div>
              {record.status === "calculated" && (
                <div className="text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Km Başı
                  </p>
                  <p className="text-lg font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
                    {formatCostPerKm(record.costPerKm)}
                  </p>
                </div>
              )}
            </div>

            {/* Detay Grid */}
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl border border-[var(--border-subtle)] p-3">
                <dt className="text-[11px] text-[var(--text-muted)]">Toplam Tutar</dt>
                <dd className="font-mono font-bold tabular-nums text-[var(--text-primary)] mt-0.5">
                  {formatCurrency(record.totalAmount)}
                </dd>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] p-3">
                <dt className="text-[11px] text-[var(--text-muted)]">Alınan Yakıt</dt>
                <dd className="font-mono font-bold tabular-nums text-[var(--text-primary)] mt-0.5">
                  {formatLiters(record.liters)}
                </dd>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] p-3">
                <dt className="text-[11px] text-[var(--text-muted)]">Birim Fiyat</dt>
                <dd className="font-mono font-semibold tabular-nums text-[var(--text-primary)] mt-0.5">
                  {formatUnitPrice(record.unitPrice)}
                </dd>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] p-3">
                <dt className="text-[11px] text-[var(--text-muted)]">Kilometre</dt>
                <dd className="font-mono font-semibold tabular-nums text-[var(--text-primary)] mt-0.5">
                  {formatKm(record.odometer)}
                </dd>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] p-3">
                <dt className="text-[11px] text-[var(--text-muted)]">Gidilen Mesafe</dt>
                <dd className="font-mono font-semibold tabular-nums text-[var(--text-primary)] mt-0.5">
                  {record.distanceKm !== null ? `+${formatKm(record.distanceKm)}` : "—"}
                </dd>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] p-3">
                <dt className="text-[11px] text-[var(--text-muted)]">Yakıt / Depo</dt>
                <dd className="font-semibold text-[var(--text-primary)] mt-0.5">
                  {record.fuelType} · {record.isFullTank ? "Tam Depo" : "Kısmi"}
                </dd>
              </div>
            </dl>

            {(record.receiptNo || record.notes) && (
              <div className="rounded-2xl border border-[var(--border-subtle)] p-3.5 space-y-2 text-xs">
                {record.receiptNo && (
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--text-muted)]">Fiş No</span>
                    <span className="font-mono font-semibold text-[var(--text-primary)]">
                      {record.receiptNo}
                    </span>
                  </div>
                )}
                {record.notes && (
                  <div className="flex items-start gap-2 pt-1 text-[var(--text-secondary)]">
                    <FileText className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 mt-0.5" />
                    <p className="leading-relaxed">{record.notes}</p>
                  </div>
                )}
              </div>
            )}

            {record.partialCountIncluded > 0 && record.periodLiters !== null && (
              <p className="text-xs text-[var(--text-muted)] bg-[var(--bg-subtle)] rounded-xl px-3.5 py-2.5 leading-relaxed">
                Bu tüketim hesabı aradaki {record.partialCountIncluded} kısmi dolumu da dahil ederek toplam{" "}
                <span className="font-mono font-semibold text-[var(--text-primary)]">
                  {formatLiters(record.periodLiters)}
                </span>{" "}
                üzerinden yapılmıştır.
              </p>
            )}

            {deleteError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                {deleteError}
              </div>
            )}
          </div>

          {/* Alt Aksiyonlar */}
          <div className="px-5 py-3.5 pb-safe sm:pb-4 border-t border-[var(--border-subtle)] bg-[var(--bg-card)]">
            {confirmDelete ? (
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400 text-center">
                  Bu kayıt ve bağlı fiş fotoğrafı kalıcı olarak silinecek. Emin misiniz?
                </p>
                <div className="flex gap-2.5">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => setConfirmDelete(false)}
                    className="flex-1 h-11 rounded-xl bg-[var(--bg-subtle)] text-[var(--text-secondary)] font-semibold text-sm transition"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleDelete}
                    className="flex-1 h-11 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 transition"
                  >
                    {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
                    Evet, Sil
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const target = record;
                    onClose();
                    onEdit(target);
                  }}
                  className="flex-1 h-11 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition"
                >
                  <Pencil className="w-4 h-4" />
                  Düzenle
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="h-11 px-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 font-semibold text-sm flex items-center justify-center gap-1.5 transition"
                >
                  <Trash2 className="w-4 h-4" />
                  Sil
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {lightboxOpen && receiptSrc && (
        <ReceiptLightbox
          src={receiptSrc}
          title={`${record.stationName} · ${formatDateShort(record.filledAt)}`}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </>
  );
}

interface HistoryTabProps {
  activeVehicle: Vehicle | null;
  enrichedRecords: EnrichedFuelRecord[];
  onSelectRecord: (record: EnrichedFuelRecord) => void;
}

export function HistoryTab({
  activeVehicle,
  enrichedRecords,
  onSelectRecord,
}: HistoryTabProps) {
  const [query, setQuery] = useState("");
  const [monthFilter, setMonthFilter] = useState("all");

  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    for (const r of enrichedRecords) {
      const d = new Date(r.filledAt);
      if (!Number.isNaN(d.getTime())) {
        const key = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Europe/Istanbul",
          year: "numeric",
          month: "2-digit",
        })
          .format(d)
          .slice(0, 7);
        months.add(key);
      }
    }
    return Array.from(months).sort((a, b) => b.localeCompare(a));
  }, [enrichedRecords]);

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("tr-TR");
    return [...enrichedRecords]
      .sort(
        (a, b) =>
          new Date(b.filledAt).getTime() - new Date(a.filledAt).getTime() ||
          b.odometer - a.odometer
      )
      .filter((r) => {
        if (monthFilter !== "all") {
          const ym = new Intl.DateTimeFormat("en-CA", {
            timeZone: "Europe/Istanbul",
            year: "numeric",
            month: "2-digit",
          })
            .format(new Date(r.filledAt))
            .slice(0, 7);
          if (ym !== monthFilter) return false;
        }
        if (normalizedQuery) {
          const haystack = `${r.stationName} ${r.fuelType} ${r.notes ?? ""} ${r.receiptNo ?? ""}`.toLocaleLowerCase(
            "tr-TR"
          );
          return haystack.includes(normalizedQuery);
        }
        return true;
      });
  }, [enrichedRecords, query, monthFilter]);

  return (
    <div className="space-y-4 animate-fade-in">
      <header className="space-y-3">
        <div className="flex items-end justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
              Dolum Geçmişi
            </h1>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {activeVehicle
                ? `${activeVehicle.name} · ${filtered.length} kayıt`
                : "Araç seçili değil"}
            </p>
          </div>
        </div>

        {/* Arama ve Ay Filtresi */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="history-search-input"
              type="search"
              placeholder="İstasyon veya not ara..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-teal-500/40"
            />
          </div>
          <div className="relative shrink-0">
            <Calendar className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              id="history-month-filter"
              aria-label="Tarihe göre filtrele"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="h-10 pl-8 pr-6 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-teal-500/40"
            >
              <option value="all">Tüm Aylar</option>
              {availableMonths.map((ym) => (
                <option key={ym} value={ym}>
                  {formatMonthShort(ym)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      {filtered.length === 0 ? (
        <div className="rounded-3xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-8 text-center space-y-2">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Kayıt bulunamadı
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            {query || monthFilter !== "all"
              ? "Arama veya tarih filtresini temizleyerek tüm kayıtları görebilirsiniz."
              : "Henüz bu araç için akaryakıt dolumu eklenmedi."}
          </p>
          {(query || monthFilter !== "all") && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setMonthFilter("all");
              }}
              className="mt-2 px-4 py-2 rounded-xl bg-[var(--bg-subtle)] text-xs font-semibold text-teal-600 dark:text-teal-400"
            >
              Filtreleri Temizle
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((rec) => (
            <button
              key={rec.id}
              type="button"
              onClick={() => onSelectRecord(rec)}
              className="w-full text-left rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-teal-500/40 p-4 transition active:scale-[0.995]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-sm font-bold text-[var(--text-primary)] truncate">
                      {rec.stationName}
                    </h3>
                    <span className="px-1.5 py-0.5 rounded-md bg-[var(--bg-subtle)] text-[10px] font-semibold text-[var(--text-muted)] shrink-0">
                      {rec.fuelType}
                    </span>
                    {rec.hasReceipt && (
                      <Receipt
                        className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0"
                        aria-label="Fiş fotoğrafı mevcut"
                      />
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    {formatDateShort(rec.filledAt)}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-sm font-bold font-mono tabular-nums text-[var(--text-primary)]">
                    {formatCurrency(rec.totalAmount)}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-[var(--text-muted)] mt-0.5">
                    {formatLiters(rec.liters)} · {formatUnitPrice(rec.unitPrice)}
                  </p>
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 font-mono tabular-nums text-[var(--text-secondary)]">
                  <span>{formatKm(rec.odometer)}</span>
                  {rec.distanceKm !== null && (
                    <span className="text-[11px] text-[var(--text-muted)]">
                      (+{formatKm(rec.distanceKm)})
                    </span>
                  )}
                </div>

                {rec.status === "calculated" ? (
                  <div className="flex items-center gap-2 font-mono tabular-nums">
                    <span className="font-semibold text-teal-700 dark:text-teal-300">
                      {formatConsumption(rec.consumptionPer100Km)}
                    </span>
                    <span className="text-[var(--text-muted)]">·</span>
                    <span className="font-medium text-[var(--text-primary)]">
                      {formatCostPerKm(rec.costPerKm)}
                    </span>
                  </div>
                ) : (
                  <span
                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${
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
      )}
    </div>
  );
}
