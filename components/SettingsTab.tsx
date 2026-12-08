"use client";

import {
  Car,
  Download,
  FileJson,
  FileSpreadsheet,
  Loader2,
  LogOut,
  Moon,
  Pencil,
  Plus,
  Star,
  Sun,
  Trash2,
  UserCheck,
} from "lucide-react";
import { useState } from "react";
import { exportBackupAsJson, exportRecordsAsCsv } from "@/lib/exportData";
import { formatNumber } from "@/lib/format";
import type { AuthUser, EnrichedFuelRecord, Vehicle } from "@/lib/types";

interface SettingsTabProps {
  user: AuthUser;
  vehicles: Vehicle[];
  allEnrichedRecords: EnrichedFuelRecord[];
  theme: "light" | "dark";
  onChangeTheme: (theme: "light" | "dark") => void;
  onAddVehicle: () => void;
  onEditVehicle: (vehicle: Vehicle) => void;
  onVehiclesChanged: () => Promise<void>;
  onLogout: () => Promise<void>;
}

export function SettingsTab({
  user,
  vehicles,
  allEnrichedRecords,
  theme,
  onChangeTheme,
  onAddVehicle,
  onEditVehicle,
  onVehiclesChanged,
  onLogout,
}: SettingsTabProps) {
  const [busyVehicleId, setBusyVehicleId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function handleSetDefault(vehicle: Vehicle) {
    if (vehicle.isDefault) return;
    setBusyVehicleId(vehicle.id);
    setActionError(null);
    try {
      const res = await fetch(`/api/vehicles/${vehicle.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDefault: true }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Varsayılan araç güncellenemedi.");
      }
      await onVehiclesChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Bir hata oluştu.");
    } finally {
      setBusyVehicleId(null);
    }
  }

  async function handleDeleteVehicle(vehicleId: string) {
    setBusyVehicleId(vehicleId);
    setActionError(null);
    try {
      const res = await fetch(`/api/vehicles/${vehicleId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Araç silinemedi.");
      }
      setConfirmDeleteId(null);
      await onVehiclesChanged();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Bir hata oluştu.");
    } finally {
      setBusyVehicleId(null);
    }
  }

  async function handleLogoutClick() {
    setLoggingOut(true);
    try {
      await onLogout();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <header>
        <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
          Ayarlar
        </h1>
        <p className="text-xs text-[var(--text-muted)] mt-0.5">
          Araçlar, tema, dışa aktarma ve oturum yönetimi
        </p>
      </header>

      {/* Kullanıcı Profil Kartı */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-teal-600/12 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[var(--text-primary)] truncate">
              {user.displayName}
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Aktif kişisel erişim oturumu
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold shrink-0">
          Aktif
        </span>
      </section>

      {/* Çoklu Araç Yönetimi */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Car className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Araçlarım ({vehicles.length})
            </h2>
          </div>
          <button
            id="settings-add-vehicle-btn"
            type="button"
            onClick={onAddVehicle}
            className="h-8 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center gap-1 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Ekle
          </button>
        </div>

        {actionError && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            {actionError}
          </div>
        )}

        {vehicles.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-3 text-center">
            Henüz kayıtlı aracınız yok.
          </p>
        ) : (
          <div className="space-y-2.5">
            {vehicles.map((v) => {
              const isBusy = busyVehicleId === v.id;
              const isConfirming = confirmDeleteId === v.id;
              return (
                <div
                  key={v.id}
                  className="rounded-xl bg-[var(--bg-subtle)]/70 border border-[var(--border-subtle)] p-3 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                          {v.name}
                        </p>
                        {v.isDefault && (
                          <span className="px-1.5 py-0.5 rounded-md bg-teal-600/15 text-teal-700 dark:text-teal-300 text-[10px] font-semibold">
                            Varsayılan
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        {v.brandModel ? `${v.brandModel} · ` : ""}
                        {v.fuelType}
                        {v.tankCapacity !== null
                          ? ` · ${formatNumber(v.tankCapacity, 1)} L depo`
                          : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy || v.isDefault}
                        onClick={() => handleSetDefault(v)}
                        title={
                          v.isDefault ? "Varsayılan araç" : "Varsayılan yap"
                        }
                        aria-label="Varsayılan yap"
                        className={`p-2 rounded-lg transition ${
                          v.isDefault
                            ? "text-amber-500"
                            : "text-[var(--text-muted)] hover:text-amber-500 hover:bg-[var(--bg-card)]"
                        }`}
                      >
                        <Star
                          className="w-4 h-4"
                          fill={v.isDefault ? "currentColor" : "none"}
                        />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onEditVehicle(v)}
                        aria-label="Aracı düzenle"
                        className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-card)] transition"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          setConfirmDeleteId(isConfirming ? null : v.id)
                        }
                        aria-label="Aracı sil"
                        className="p-2 rounded-lg text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isConfirming && (
                    <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                      <p className="text-[11px] text-rose-600 dark:text-rose-400">
                        Araç ve tüm yakıt kayıtları silinecek!
                      </p>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1 rounded-lg bg-[var(--bg-card)] text-xs font-medium text-[var(--text-secondary)]"
                        >
                          Vazgeç
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeleteVehicle(v.id)}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-semibold flex items-center gap-1"
                        >
                          {isBusy && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          Sil
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Görünüm / Tema Seçici */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 space-y-3">
        <h2 className="text-sm font-bold text-[var(--text-primary)]">
          Görünüm
        </h2>
        <div className="grid grid-cols-2 gap-2">
          <button
            id="theme-light-btn"
            type="button"
            onClick={() => onChangeTheme("light")}
            className={`h-11 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition ${
              theme === "light"
                ? "bg-teal-600 text-white border-teal-600 shadow-xs"
                : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-subtle)]"
            }`}
          >
            <Sun className="w-4 h-4" />
            Açık Tema
          </button>
          <button
            id="theme-dark-btn"
            type="button"
            onClick={() => onChangeTheme("dark")}
            className={`h-11 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition ${
              theme === "dark"
                ? "bg-teal-600 text-white border-teal-600 shadow-xs"
                : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-subtle)]"
            }`}
          >
            <Moon className="w-4 h-4" />
            Koyu Tema
          </button>
        </div>
      </section>

      {/* Veri Dışa Aktarma */}
      <section className="rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Download className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            Veri Dışa Aktarma
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            id="export-csv-btn"
            type="button"
            disabled={allEnrichedRecords.length === 0}
            onClick={() => exportRecordsAsCsv(allEnrichedRecords, vehicles)}
            className="h-11 px-3 rounded-xl bg-[var(--bg-subtle)] hover:bg-[var(--border-subtle)] disabled:opacity-45 text-[var(--text-primary)] text-xs font-semibold flex items-center justify-center gap-2 transition"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            CSV Dışa Aktar
          </button>
          <button
            id="export-json-btn"
            type="button"
            disabled={allEnrichedRecords.length === 0 && vehicles.length === 0}
            onClick={() =>
              exportBackupAsJson(user.displayName, vehicles, allEnrichedRecords)
            }
            className="h-11 px-3 rounded-xl bg-[var(--bg-subtle)] hover:bg-[var(--border-subtle)] disabled:opacity-45 text-[var(--text-primary)] text-xs font-semibold flex items-center justify-center gap-2 transition"
          >
            <FileJson className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            JSON Yedek İndir
          </button>
        </div>
        <p className="text-[11px] text-[var(--text-muted)]">
          CSV dosyası Türkçe karakterler ve Excel ile tam uyumlu UTF-8 BOM biçiminde indirilir.
        </p>
      </section>

      {/* Güvenli Çıkış */}
      <button
        id="logout-btn"
        type="button"
        disabled={loggingOut}
        onClick={handleLogoutClick}
        className="w-full h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 font-semibold text-sm flex items-center justify-center gap-2 transition"
      >
        {loggingOut ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <LogOut className="w-4 h-4" />
        )}
        Güvenli Çıkış Yap
      </button>
    </div>
  );
}
