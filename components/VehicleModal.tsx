"use client";

import { Car, Loader2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { parseDecimalInput } from "@/lib/format";
import { FUEL_TYPES, type FuelType, type Vehicle } from "@/lib/types";

interface VehicleModalProps {
  open: boolean;
  editingVehicle: Vehicle | null;
  isFirstVehicle: boolean;
  onClose: () => void;
  onSaved: (vehicle: Vehicle) => void;
}

export function VehicleModal(props: VehicleModalProps) {
  if (!props.open) return null;
  const key = props.editingVehicle?.id ?? "new-vehicle";
  return <VehicleModalInner key={key} {...props} />;
}

function VehicleModalInner({
  editingVehicle,
  isFirstVehicle,
  onClose,
  onSaved,
}: VehicleModalProps) {
  const [name, setName] = useState(editingVehicle?.name ?? "");
  const [brandModel, setBrandModel] = useState(editingVehicle?.brandModel ?? "");
  const [fuelType, setFuelType] = useState<FuelType>(
    editingVehicle?.fuelType ?? "Motorin"
  );
  const [tankCapacity, setTankCapacity] = useState(
    editingVehicle && editingVehicle.tankCapacity !== null
      ? String(editingVehicle.tankCapacity).replace(".", ",")
      : ""
  );
  const [isDefault, setIsDefault] = useState(
    editingVehicle ? editingVehicle.isDefault : isFirstVehicle
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Lütfen araç adını veya plakasını girin.");
      return;
    }

    let parsedCapacity: number | null = null;
    if (tankCapacity.trim()) {
      const n = parseDecimalInput(tankCapacity);
      if (!Number.isFinite(n) || n <= 0 || n > 999) {
        setError("Depo kapasitesi geçerli bir sayı olmalıdır (örn. 50).");
        return;
      }
      parsedCapacity = n;
    }

    setSaving(true);
    setError(null);
    try {
      const endpoint = editingVehicle
        ? `/api/vehicles/${editingVehicle.id}`
        : "/api/vehicles";
      const method = editingVehicle ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          brandModel: brandModel.trim() || null,
          fuelType,
          tankCapacity: parsedCapacity,
          isDefault,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        vehicle?: Vehicle;
        error?: string;
      };
      if (!res.ok || !data.vehicle) {
        throw new Error(data.error || "Araç kaydedilemedi.");
      }

      onSaved(data.vehicle);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bir hata oluştu.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="vehicle-modal-title"
    >
      <div
        className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-5 pb-safe sm:pb-6 animate-slide-up shadow-2xl max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-600/12 text-teal-600 dark:text-teal-400 flex items-center justify-center">
              <Car className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="vehicle-modal-title"
                className="text-base font-bold text-[var(--text-primary)]"
              >
                {editingVehicle ? "Aracı Düzenle" : "Yeni Araç Ekle"}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Yakıt takibi için araç bilgilerini tanımlayın
              </p>
            </div>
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

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="vehicle-name"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              Araç Adı / Plaka *
            </label>
            <input
              id="vehicle-name"
              type="text"
              required
              placeholder="Örn: 34 ABC 123 veya Şehir İçi Aracım"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-600"
            />
          </div>

          <div>
            <label
              htmlFor="vehicle-brand-model"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              Marka / Model (İsteğe bağlı)
            </label>
            <input
              id="vehicle-brand-model"
              type="text"
              placeholder="Örn: Volkswagen Golf 1.5 eTSI"
              value={brandModel}
              onChange={(e) => setBrandModel(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-600"
            />
          </div>

          <div>
            <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Varsayılan Yakıt Tipi
            </span>
            <div className="grid grid-cols-4 gap-2">
              {FUEL_TYPES.map((ft) => (
                <button
                  key={ft}
                  type="button"
                  onClick={() => setFuelType(ft)}
                  className={`h-10 rounded-xl text-xs font-semibold border transition ${
                    fuelType === ft
                      ? "bg-teal-600 text-white border-teal-600 shadow-xs"
                      : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-teal-500/50"
                  }`}
                >
                  {ft}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="vehicle-tank"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              Depo Kapasitesi (Litre, isteğe bağlı)
            </label>
            <input
              id="vehicle-tank"
              type="text"
              inputMode="decimal"
              placeholder="Örn: 50"
              value={tankCapacity}
              onChange={(e) => setTankCapacity(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-sm font-mono tabular-nums text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-teal-500/40 focus:border-teal-600"
            />
          </div>

          <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[var(--bg-subtle)] cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                Varsayılan araç yap
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Uygulama açıldığında bu araç otomatik seçilir
              </p>
            </div>
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="w-5 h-5 accent-teal-600 rounded"
            />
          </label>

          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 rounded-xl bg-[var(--bg-subtle)] text-[var(--text-secondary)] font-semibold text-sm hover:bg-[var(--border-subtle)] transition"
            >
              Vazgeç
            </button>
            <button
              id="vehicle-save-btn"
              type="submit"
              disabled={saving}
              className="flex-1 h-11 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 transition"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {editingVehicle ? "Güncelle" : "Kaydet"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
