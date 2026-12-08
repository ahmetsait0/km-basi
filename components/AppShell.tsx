"use client";

import { Loader2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { calculateFuelChain, calculateSummaryKPI } from "@/lib/fuelStats";
import type {
  AuthUser,
  EnrichedFuelRecord,
  FuelRecord,
  Vehicle,
} from "@/lib/types";
import { BottomNav, type AppTab } from "./BottomNav";
import { DashboardTab } from "./DashboardTab";
import { HistoryTab, RecordDetailModal } from "./HistoryTab";
import { LoginScreen } from "./LoginScreen";
import { RecordFormModal } from "./RecordFormModal";
import { ScanActionSheet } from "./ScanActionSheet";
import { SettingsTab } from "./SettingsTab";
import { StatsTab } from "./StatsTab";
import { VehicleModal } from "./VehicleModal";

function subscribeToTheme(onStoreChange: () => void): () => void {
  const observer = new MutationObserver(onStoreChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

function getClientThemeSnapshot(): "light" | "dark" {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function getServerThemeSnapshot(): "light" | "dark" {
  return "light";
}

export function AppShell() {
  const searchParams = useSearchParams();
  const codeFromUrl = searchParams.get("code");

  const [authLoading, setAuthLoading] = useState(true);
  const [autoLoginInProgress, setAutoLoginInProgress] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [allRecords, setAllRecords] = useState<FuelRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [activeVehicleId, setActiveVehicleId] = useState<string>("");

  const [activeTab, setActiveTab] = useState<AppTab>("dashboard");
  const theme = useSyncExternalStore(
    subscribeToTheme,
    getClientThemeSnapshot,
    getServerThemeSnapshot
  );

  // Modallar
  const [scanSheetOpen, setScanSheetOpen] = useState(false);
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [recordInitialFile, setRecordInitialFile] = useState<File | null>(null);
  const [editingRecord, setEditingRecord] = useState<FuelRecord | null>(null);
  const [detailRecordId, setDetailRecordId] = useState<string | null>(null);

  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const bootstrappedRef = useRef(false);

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3000);
  }

  function handleChangeTheme(next: "light" | "dark") {
    if (next === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
    try {
      localStorage.setItem("km-basi-theme", next);
    } catch {
      // ignore storage errors
    }
  }

  const fetchUserData = useCallback(async () => {
    setDataLoading(true);
    try {
      const [vehRes, recRes] = await Promise.all([
        fetch("/api/vehicles", { cache: "no-store" }),
        fetch("/api/records", { cache: "no-store" }),
      ]);

      if (vehRes.status === 401 || recRes.status === 401) {
        setUser(null);
        return;
      }

      const vehData = (await vehRes.json()) as { vehicles?: Vehicle[] };
      const recData = (await recRes.json()) as { records?: FuelRecord[] };

      const nextVehicles = vehData.vehicles ?? [];
      const nextRecords = recData.records ?? [];
      setVehicles(nextVehicles);
      setAllRecords(nextRecords);

      setActiveVehicleId((prev) => {
        if (prev && nextVehicles.some((v) => v.id === prev)) {
          return prev;
        }
        const defaultVeh =
          nextVehicles.find((v) => v.isDefault) ?? nextVehicles[0];
        return defaultVeh?.id ?? "";
      });
    } catch (err) {
      console.error("[Data Load Error]", err);
    } finally {
      setDataLoading(false);
    }
  }, []);

  const performLogin = useCallback(
    async (code: string, fromUrl = false) => {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        user?: AuthUser;
        error?: string;
      };

      if (!res.ok || !data.user) {
        throw new Error(data.error || "Geçersiz erişim kodu");
      }

      if (fromUrl && typeof window !== "undefined") {
        // ?code=... parametresini adres çubuğundan anında temizle
        const cleanUrl = window.location.pathname + window.location.hash;
        window.history.replaceState({}, "", cleanUrl);
      }

      setAuthError(null);
      setUser(data.user);
      await fetchUserData();
    },
    [fetchUserData]
  );

  // İlk açılış: ?code=... varsa otomatik giriş, yoksa /api/auth/me kontrolü
  useEffect(() => {
    if (bootstrappedRef.current) return;
    bootstrappedRef.current = true;

    async function bootstrap() {
      if (codeFromUrl && codeFromUrl.trim().length > 0) {
        setAutoLoginInProgress(true);
        try {
          await performLogin(codeFromUrl.trim(), true);
        } catch (err) {
          setAuthError(
            err instanceof Error ? err.message : "Geçersiz erişim kodu"
          );
          if (typeof window !== "undefined") {
            const cleanUrl = window.location.pathname + window.location.hash;
            window.history.replaceState({}, "", cleanUrl);
          }
        } finally {
          setAutoLoginInProgress(false);
          setAuthLoading(false);
        }
        return;
      }

      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as { user?: AuthUser };
          if (data.user) {
            setUser(data.user);
            await fetchUserData();
          }
        }
      } catch {
        // Oturum yok
      } finally {
        setAuthLoading(false);
      }
    }

    void bootstrap();
  }, [codeFromUrl, performLogin, fetchUserData]);

  // Tüm araçların kayıtlarını araç bazında zincirle (CSV/JSON dışa aktarımı için)
  const allEnrichedRecords = useMemo(() => {
    const byVehicle = new Map<string, FuelRecord[]>();
    for (const r of allRecords) {
      const list = byVehicle.get(r.vehicleId) ?? [];
      list.push(r);
      byVehicle.set(r.vehicleId, list);
    }
    const merged: EnrichedFuelRecord[] = [];
    for (const list of byVehicle.values()) {
      merged.push(...calculateFuelChain(list));
    }
    return merged;
  }, [allRecords]);

  const activeVehicle = useMemo(
    () => vehicles.find((v) => v.id === activeVehicleId) ?? vehicles[0] ?? null,
    [vehicles, activeVehicleId]
  );

  const activeEnrichedRecords = useMemo(() => {
    if (!activeVehicle) return [];
    const vehicleOnly = allRecords.filter(
      (r) => r.vehicleId === activeVehicle.id
    );
    return calculateFuelChain(vehicleOnly);
  }, [allRecords, activeVehicle]);

  const activeKpi = useMemo(
    () => calculateSummaryKPI(activeEnrichedRecords),
    [activeEnrichedRecords]
  );

  const detailRecord = useMemo(
    () => allEnrichedRecords.find((r) => r.id === detailRecordId) ?? null,
    [allEnrichedRecords, detailRecordId]
  );

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setVehicles([]);
    setAllRecords([]);
    setActiveVehicleId("");
    setActiveTab("dashboard");
  }

  function handleOpenManualRecord() {
    if (vehicles.length === 0) {
      setEditingVehicle(null);
      setVehicleModalOpen(true);
      return;
    }
    setEditingRecord(null);
    setRecordInitialFile(null);
    setRecordModalOpen(true);
  }

  function handleSelectReceiptImage(file: File) {
    setEditingRecord(null);
    setRecordInitialFile(file);
    setRecordModalOpen(true);
  }

  function handleEditRecord(record: EnrichedFuelRecord) {
    setRecordInitialFile(null);
    setEditingRecord(record);
    setRecordModalOpen(true);
  }

  function handleRecordSaved(saved: FuelRecord) {
    setAllRecords((prev) => {
      const exists = prev.some((r) => r.id === saved.id);
      if (exists) {
        return prev.map((r) => (r.id === saved.id ? saved : r));
      }
      return [...prev, saved];
    });
    setActiveVehicleId(saved.vehicleId);
    showToast(editingRecord ? "Kayıt güncellendi" : "Yakıt kaydı kaydedildi");
  }

  function handleRecordDeleted(recordId: string) {
    setAllRecords((prev) => prev.filter((r) => r.id !== recordId));
    showToast("Kayıt ve fiş görseli silindi");
  }

  async function handleVehicleSaved(vehicle: Vehicle) {
    await fetchUserData();
    setActiveVehicleId(vehicle.id);
    showToast(editingVehicle ? "Araç güncellendi" : "Yeni araç eklendi");
  }

  if (authLoading && !autoLoginInProgress) {
    return (
      <main className="app-height flex flex-col items-center justify-center gap-3 bg-[var(--bg-canvas)]">
        <Loader2 className="w-7 h-7 animate-spin text-teal-600 dark:text-teal-400" />
        <p className="text-xs font-medium text-[var(--text-muted)]">
          Km Başı yükleniyor...
        </p>
      </main>
    );
  }

  if (!user) {
    return (
      <LoginScreen
        autoLoginInProgress={autoLoginInProgress}
        initialError={authError}
        onLogin={(code) => performLogin(code, false)}
      />
    );
  }

  return (
    <div className="app-height bg-[var(--bg-canvas)]">
      {/* Masaüstünde şık ortalanmış mobil çerçeve, mobilde tam ekran */}
      <div className="max-w-md mx-auto app-height bg-[var(--bg-shell)] md:border-x md:border-[var(--border-subtle)] md:shadow-sm flex flex-col relative">
        <main className="flex-1 px-4 pt-5 pt-safe pb-28">
          {dataLoading && vehicles.length === 0 ? (
            <div className="py-20 flex flex-col items-center gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-teal-600 dark:text-teal-400" />
              <p className="text-xs text-[var(--text-muted)]">
                Verileriniz yükleniyor...
              </p>
            </div>
          ) : (
            <>
              {activeTab === "dashboard" && (
                <DashboardTab
                  user={user}
                  vehicles={vehicles}
                  activeVehicle={activeVehicle}
                  onSelectVehicle={setActiveVehicleId}
                  onAddVehicle={() => {
                    setEditingVehicle(null);
                    setVehicleModalOpen(true);
                  }}
                  onOpenScan={() => setScanSheetOpen(true)}
                  onOpenManual={handleOpenManualRecord}
                  onViewAllHistory={() => setActiveTab("history")}
                  onSelectRecord={(rec) => setDetailRecordId(rec.id)}
                  enrichedRecords={activeEnrichedRecords}
                  kpi={activeKpi}
                />
              )}

              {activeTab === "stats" && (
                <StatsTab
                  activeVehicle={activeVehicle}
                  enrichedRecords={activeEnrichedRecords}
                />
              )}

              {activeTab === "history" && (
                <HistoryTab
                  activeVehicle={activeVehicle}
                  enrichedRecords={activeEnrichedRecords}
                  onSelectRecord={(rec) => setDetailRecordId(rec.id)}
                />
              )}

              {activeTab === "settings" && (
                <SettingsTab
                  user={user}
                  vehicles={vehicles}
                  allEnrichedRecords={allEnrichedRecords}
                  theme={theme}
                  onChangeTheme={handleChangeTheme}
                  onAddVehicle={() => {
                    setEditingVehicle(null);
                    setVehicleModalOpen(true);
                  }}
                  onEditVehicle={(v) => {
                    setEditingVehicle(v);
                    setVehicleModalOpen(true);
                  }}
                  onVehiclesChanged={fetchUserData}
                  onLogout={handleLogout}
                />
              )}
            </>
          )}
        </main>

        {/* Alt Gezinme Çubuğu + Fiş Tara FAB */}
        <BottomNav
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onOpenScan={() => setScanSheetOpen(true)}
        />
      </div>

      {/* Bildirim (Toast) */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-2xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold shadow-lg animate-fade-in">
          {toast}
        </div>
      )}

      {/* 3 Seçenekli Fiş Tara Alt Menüsü */}
      <ScanActionSheet
        open={scanSheetOpen}
        hasVehicles={vehicles.length > 0}
        onClose={() => setScanSheetOpen(false)}
        onSelectImage={handleSelectReceiptImage}
        onSelectManual={handleOpenManualRecord}
        onAddVehicleFirst={() => {
          setEditingVehicle(null);
          setVehicleModalOpen(true);
        }}
      />

      {/* OCR Doğrulama / Manuel Kayıt / Düzenleme Modalı */}
      <RecordFormModal
        open={recordModalOpen}
        vehicles={vehicles}
        activeVehicleId={activeVehicle?.id ?? ""}
        existingRecords={allRecords}
        editingRecord={editingRecord}
        initialFile={recordInitialFile}
        onClose={() => {
          setRecordModalOpen(false);
          setRecordInitialFile(null);
          setEditingRecord(null);
        }}
        onSaved={handleRecordSaved}
      />

      {/* Kayıt Detay + Lightbox + Silme Modalı */}
      <RecordDetailModal
        record={detailRecord}
        vehicleName={
          vehicles.find((v) => v.id === detailRecord?.vehicleId)?.name ?? "Araç"
        }
        onClose={() => setDetailRecordId(null)}
        onEdit={handleEditRecord}
        onDeleted={handleRecordDeleted}
      />

      {/* Araç Ekle / Düzenle Modalı */}
      <VehicleModal
        open={vehicleModalOpen}
        editingVehicle={editingVehicle}
        isFirstVehicle={vehicles.length === 0}
        onClose={() => {
          setVehicleModalOpen(false);
          setEditingVehicle(null);
        }}
        onSaved={handleVehicleSaved}
      />
    </div>
  );
}
