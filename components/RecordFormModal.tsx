"use client";

import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  formatCurrency,
  formatDateTime,
  formatInteger,
  formatNumber,
  fromIstanbulDateTimeParts,
  parseDecimalInput,
  toIstanbulDateTimeParts,
} from "@/lib/format";
import {
  findDuplicateRecord,
  hasMathMismatch,
  validateOdometer,
} from "@/lib/fuelStats";
import { compressReceiptImage, type CompressedImage } from "@/lib/imageCompress";
import {
  FUEL_TYPES,
  type FuelRecord,
  type FuelType,
  type OcrResult,
  type Vehicle,
} from "@/lib/types";
import { ReceiptLightbox } from "./ReceiptLightbox";

const QUICK_STATIONS = [
  "Opet",
  "Shell",
  "Petrol Ofisi",
  "BP",
  "TP",
  "Aytemiz",
  "TotalEnergies",
];

interface RecordFormModalProps {
  open: boolean;
  vehicles: Vehicle[];
  activeVehicleId: string;
  existingRecords: FuelRecord[];
  editingRecord: FuelRecord | null;
  initialFile: File | null;
  onClose: () => void;
  onSaved: (record: FuelRecord) => void;
}

export function RecordFormModal(props: RecordFormModalProps) {
  if (!props.open) return null;
  const modalKey = props.editingRecord
    ? `edit-${props.editingRecord.id}`
    : props.initialFile
      ? `scan-${props.initialFile.name}-${props.initialFile.lastModified}`
      : `manual-${props.activeVehicleId}`;
  return <RecordFormModalInner key={modalKey} {...props} />;
}

function RecordFormModalInner({
  vehicles,
  activeVehicleId,
  existingRecords,
  editingRecord,
  initialFile,
  onClose,
  onSaved,
}: RecordFormModalProps) {
  const defaultVehicle =
    vehicles.find((v) => v.id === activeVehicleId) ?? vehicles[0];
  const initialDateTime = editingRecord
    ? toIstanbulDateTimeParts(editingRecord.filledAt)
    : toIstanbulDateTimeParts(new Date().toISOString());

  const [vehicleId, setVehicleId] = useState(
    editingRecord?.vehicleId ?? defaultVehicle?.id ?? ""
  );
  const [stationName, setStationName] = useState(
    editingRecord?.stationName ?? ""
  );
  const [fuelType, setFuelType] = useState<FuelType>(
    editingRecord?.fuelType ?? defaultVehicle?.fuelType ?? "Motorin"
  );
  const [date, setDate] = useState(initialDateTime.date);
  const [time, setTime] = useState(initialDateTime.time);
  const [odometer, setOdometer] = useState(
    editingRecord ? String(editingRecord.odometer) : ""
  );
  const [liters, setLiters] = useState(
    editingRecord ? formatNumber(editingRecord.liters, 2) : ""
  );
  const [unitPrice, setUnitPrice] = useState(
    editingRecord ? formatNumber(editingRecord.unitPrice, 2) : ""
  );
  const [totalAmount, setTotalAmount] = useState(
    editingRecord ? formatNumber(editingRecord.totalAmount, 2) : ""
  );
  const [isFullTank, setIsFullTank] = useState(
    editingRecord ? editingRecord.isFullTank : true
  );
  const [receiptNo, setReceiptNo] = useState(editingRecord?.receiptNo ?? "");
  const [notes, setNotes] = useState(editingRecord?.notes ?? "");

  const [compressedImage, setCompressedImage] = useState<CompressedImage | null>(null);
  const [removeExistingReceipt, setRemoveExistingReceipt] = useState(false);
  const [ocrPhase, setOcrPhase] = useState<"idle" | "compressing" | "analyzing">(
    initialFile && !editingRecord ? "compressing" : "idle"
  );
  const [ocrConfidence, setOcrConfidence] = useState<number | null>(null);
  const [ocrNotice, setOcrNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savePhase, setSavePhase] = useState<"idle" | "uploading" | "saving">("idle");
  const [error, setError] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const attachInputRef = useRef<HTMLInputElement>(null);

  async function processReceiptFile(file: File, skipInitialState = false) {
    if (!skipInitialState) {
      setError(null);
      setOcrNotice(null);
      setOcrConfidence(null);
      setOcrPhase("compressing");
    }

    try {
      const compressed = await compressReceiptImage(file);
      setCompressedImage(compressed);
      setRemoveExistingReceipt(false);

      setOcrPhase("analyzing");
      const formData = new FormData();
      formData.append("file", compressed.file);

      const res = await fetch("/api/analyze", {
        method: "POST",
        body: formData,
      });

      const data = (await res.json().catch(() => ({}))) as {
        result?: OcrResult;
        error?: string;
      };

      if (!res.ok || !data.result) {
        setOcrNotice(
          data.error ||
            "Fiş otomatik okunamadı; fotoğraf eklendi, değerleri elle girebilirsiniz."
        );
        return;
      }

      const ocr = data.result;
      if (ocr.stationName) setStationName(ocr.stationName);
      if (ocr.date) setDate(ocr.date);
      if (ocr.time) setTime(ocr.time);
      if (ocr.fuelType) setFuelType(ocr.fuelType);
      if (ocr.liters > 0) setLiters(formatNumber(ocr.liters, 2));
      if (ocr.unitPrice > 0) setUnitPrice(formatNumber(ocr.unitPrice, 2));
      if (ocr.totalAmount > 0) setTotalAmount(formatNumber(ocr.totalAmount, 2));
      if (ocr.receiptNo) setReceiptNo(ocr.receiptNo);
      setOcrConfidence(ocr.confidence);
    } catch (err) {
      setOcrNotice(
        err instanceof Error
          ? err.message
          : "Görsel işlenirken hata oluştu. Değerleri elle girebilirsiniz."
      );
    } finally {
      setOcrPhase("idle");
    }
  }

  useEffect(() => {
    if (!initialFile || editingRecord) return;
    let active = true;
    void (async () => {
      if (!active) return;
      await processReceiptFile(initialFile, true);
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const vehicleRecords = useMemo(
    () => existingRecords.filter((r) => r.vehicleId === vehicleId),
    [existingRecords, vehicleId]
  );

  const lastOdometer = useMemo(() => {
    const others = vehicleRecords.filter((r) => r.id !== editingRecord?.id);
    if (others.length === 0) return null;
    return Math.max(...others.map((r) => r.odometer));
  }, [vehicleRecords, editingRecord]);

  const parsedLiters = parseDecimalInput(liters);
  const parsedUnitPrice = parseDecimalInput(unitPrice);
  const parsedTotalAmount = parseDecimalInput(totalAmount);
  const parsedOdometer = Number(odometer.replace(/[^\d]/g, ""));
  const filledAtIso = fromIstanbulDateTimeParts(date, time);

  const mathCheck = useMemo(
    () => hasMathMismatch(parsedLiters, parsedUnitPrice, parsedTotalAmount),
    [parsedLiters, parsedUnitPrice, parsedTotalAmount]
  );

  const odometerCheck = useMemo(() => {
    if (!odometer.trim()) return { valid: true, severity: "none" as const, message: null };
    return validateOdometer(
      vehicleRecords,
      { odometer: parsedOdometer, filledAt: filledAtIso },
      editingRecord?.id
    );
  }, [odometer, vehicleRecords, parsedOdometer, filledAtIso, editingRecord]);

  const duplicateRecord = useMemo(() => {
    if (!vehicleId || !Number.isFinite(parsedTotalAmount) || parsedTotalAmount <= 0) {
      return null;
    }
    return findDuplicateRecord(
      vehicleRecords,
      {
        vehicleId,
        filledAt: filledAtIso,
        totalAmount: parsedTotalAmount,
      },
      editingRecord?.id
    );
  }, [vehicleRecords, vehicleId, filledAtIso, parsedTotalAmount, editingRecord]);

  const previewSrc = compressedImage
    ? compressedImage.previewUrl
    : editingRecord && editingRecord.hasReceipt && !removeExistingReceipt
      ? `/api/receipt/${editingRecord.id}`
      : null;

  function handleAttachChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    void processReceiptFile(file);
  }

  function handleVehicleChange(nextId: string) {
    setVehicleId(nextId);
    if (!editingRecord && !compressedImage) {
      const target = vehicles.find((v) => v.id === nextId);
      if (target) setFuelType(target.fuelType);
    }
  }

  function handleAutoComputeTotal() {
    if (
      Number.isFinite(parsedLiters) &&
      parsedLiters > 0 &&
      Number.isFinite(parsedUnitPrice) &&
      parsedUnitPrice > 0
    ) {
      setTotalAmount(formatNumber(parsedLiters * parsedUnitPrice, 2));
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!vehicleId) {
      setError("Lütfen bir araç seçin.");
      return;
    }
    if (!stationName.trim()) {
      setError("Lütfen istasyon adını girin.");
      return;
    }
    if (!Number.isInteger(parsedOdometer) || parsedOdometer <= 0) {
      setError("Lütfen geçerli bir kilometre (odometre) değeri girin.");
      return;
    }
    if (!Number.isFinite(parsedLiters) || parsedLiters <= 0) {
      setError("Lütfen geçerli bir litre miktarı girin.");
      return;
    }
    if (!Number.isFinite(parsedUnitPrice) || parsedUnitPrice <= 0) {
      setError("Lütfen geçerli bir birim fiyat girin.");
      return;
    }
    if (!Number.isFinite(parsedTotalAmount) || parsedTotalAmount <= 0) {
      setError("Lütfen geçerli bir toplam tutar girin.");
      return;
    }

    setSaving(true);
    try {
      let receiptBlobUrl: string | undefined;

      // Sıkıştırılmış fiş görseli yalnızca "Kaydet" dendiğinde Vercel Blob'a yüklenir
      if (compressedImage) {
        setSavePhase("uploading");
        const uploadForm = new FormData();
        uploadForm.append("file", compressedImage.file);

        const uploadRes = await fetch("/api/upload", {
          method: "POST",
          body: uploadForm,
        });
        const uploadData = (await uploadRes.json().catch(() => ({}))) as {
          url?: string;
          error?: string;
        };

        if (!uploadRes.ok || !uploadData.url) {
          throw new Error(
            uploadData.error || "Fiş görseli Vercel Blob'a yüklenemedi."
          );
        }
        receiptBlobUrl = uploadData.url;
      }

      setSavePhase("saving");
      const endpoint = editingRecord
        ? `/api/records/${editingRecord.id}`
        : "/api/records";
      const method = editingRecord ? "PATCH" : "POST";

      const payload: Record<string, unknown> = {
        vehicleId,
        stationName: stationName.trim(),
        fuelType,
        odometer: parsedOdometer,
        liters: parsedLiters,
        unitPrice: parsedUnitPrice,
        totalAmount: parsedTotalAmount,
        isFullTank,
        receiptNo: receiptNo.trim() || null,
        filledAt: filledAtIso,
        notes: notes.trim() || null,
      };

      if (receiptBlobUrl) {
        payload.receiptBlobUrl = receiptBlobUrl;
      } else if (editingRecord && removeExistingReceipt) {
        payload.removeReceipt = true;
      }

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => ({}))) as {
        record?: FuelRecord;
        error?: string;
      };

      if (!res.ok || !data.record) {
        throw new Error(data.error || "Yakıt kaydı kaydedilemedi.");
      }

      onSaved(data.record);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kayıt sırasında hata oluştu.");
    } finally {
      setSaving(false);
      setSavePhase("idle");
    }
  }

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="record-form-title"
      >
        <div className="w-full max-w-md h-[94dvh] sm:h-auto sm:max-h-[92dvh] rounded-t-3xl sm:rounded-3xl bg-[var(--bg-card)] border border-[var(--border-subtle)] flex flex-col overflow-hidden animate-slide-up shadow-2xl">
          {/* Üst başlık */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)] shrink-0">
            <div>
              <h2
                id="record-form-title"
                className="text-base font-bold text-[var(--text-primary)]"
              >
                {editingRecord
                  ? "Kaydı Düzenle"
                  : compressedImage || ocrPhase !== "idle"
                    ? "Fiş Doğrulama ve Onay"
                    : "Manuel Dolum Ekle"}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Bilgileri kontrol edip onaylayın
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              aria-label="Kapat"
              className="p-2 rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <input
            ref={attachInputRef}
            type="file"
            accept="image/*"
            onChange={handleAttachChange}
            className="hidden"
          />

          {/* Form gövdesi */}
          <form
            id="record-verify-form"
            onSubmit={handleSubmit}
            className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
          >
            {/* Fiş önizleme + OCR durumu */}
            {previewSrc ? (
              <div className="relative rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-slate-950/90">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewSrc}
                  alt="Fiş önizlemesi"
                  onClick={() => setLightboxOpen(true)}
                  className="w-full h-44 object-cover opacity-90 cursor-zoom-in"
                />

                {ocrPhase !== "idle" && (
                  <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-xs flex flex-col items-center justify-center gap-2 text-white px-4 text-center">
                    <Loader2 className="w-7 h-7 animate-spin text-teal-400" />
                    <p className="text-sm font-semibold">
                      {ocrPhase === "compressing"
                        ? "Fotoğraf sıkıştırılıyor..."
                        : "Gemini 2.5 Flash fişi okuyor..."}
                    </p>
                    <p className="text-xs text-slate-300">
                      İstasyon, litre, birim fiyat ve tutar çıkarılıyor
                    </p>
                  </div>
                )}

                <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                  {ocrConfidence !== null && (
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold backdrop-blur-md ${
                        ocrConfidence >= 0.8
                          ? "bg-emerald-950/80 text-emerald-300"
                          : ocrConfidence >= 0.55
                            ? "bg-amber-950/80 text-amber-300"
                            : "bg-rose-950/80 text-rose-300"
                      }`}
                    >
                      <Sparkles className="w-3 h-3" />%
                      {Math.round(ocrConfidence * 100)} OCR
                    </span>
                  )}
                  {compressedImage && (
                    <span className="px-2 py-1 rounded-full text-[11px] font-mono bg-slate-950/75 text-slate-200 backdrop-blur-md">
                      {Math.max(1, Math.round(compressedImage.sizeBytes / 1024))} KB
                    </span>
                  )}
                </div>

                <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    className="h-8 px-2.5 rounded-lg bg-slate-950/75 hover:bg-slate-900 text-white text-xs font-medium flex items-center gap-1 backdrop-blur-md transition"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                    Büyüt
                  </button>
                  <button
                    type="button"
                    onClick={() => attachInputRef.current?.click()}
                    disabled={ocrPhase !== "idle"}
                    className="h-8 px-2.5 rounded-lg bg-slate-950/75 hover:bg-slate-900 text-white text-xs font-medium flex items-center gap-1 backdrop-blur-md transition"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Değiştir
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCompressedImage(null);
                      setOcrConfidence(null);
                      if (editingRecord?.hasReceipt) {
                        setRemoveExistingReceipt(true);
                      }
                    }}
                    aria-label="Fiş görselini kaldır"
                    className="h-8 w-8 rounded-lg bg-rose-950/80 hover:bg-rose-900 text-rose-200 flex items-center justify-center backdrop-blur-md transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : ocrPhase !== "idle" ? (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-6 flex flex-col items-center gap-2 text-center">
                <Loader2 className="w-6 h-6 animate-spin text-teal-600 dark:text-teal-400" />
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Fotoğraf hazırlanıyor...
                </p>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => attachInputRef.current?.click()}
                className="w-full py-3 px-4 rounded-2xl border border-dashed border-[var(--border-subtle)] hover:border-teal-500/60 bg-[var(--bg-subtle)]/60 flex items-center justify-center gap-2 text-xs font-semibold text-[var(--text-secondary)] transition"
              >
                <Camera className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                Fiş Fotoğrafı Ekle ve Yapay Zekayla Oku (İsteğe bağlı)
              </button>
            )}

            {ocrNotice && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300/70 dark:border-amber-800/60 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{ocrNotice}</span>
              </div>
            )}

            {/* Mükerrer kayıt uyarısı */}
            {duplicateRecord && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Mükerrer Kayıt Uyarısı</p>
                  <p className="mt-0.5 leading-relaxed">
                    Bu araçta {formatDateTime(duplicateRecord.filledAt)} tarihli ve{" "}
                    {formatCurrency(duplicateRecord.totalAmount)} tutarlı bir{" "}
                    {duplicateRecord.stationName} kaydı zaten mevcut.
                  </p>
                </div>
              </div>
            )}

            {/* Araç seçimi */}
            <div>
              <label
                htmlFor="rec-vehicle"
                className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
              >
                Araç
              </label>
              <select
                id="rec-vehicle"
                value={vehicleId}
                onChange={(e) => handleVehicleChange(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-sm font-medium text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} {v.brandModel ? `— ${v.brandModel}` : ""}
                  </option>
                ))}
              </select>
            </div>

            {/* İstasyon adı + hızlı seçiciler */}
            <div>
              <label
                htmlFor="rec-station"
                className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
              >
                İstasyon *
              </label>
              <input
                id="rec-station"
                type="text"
                required
                placeholder="Örn: Opet, Shell, Petrol Ofisi"
                value={stationName}
                onChange={(e) => setStationName(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-teal-500/40"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {QUICK_STATIONS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStationName(st)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition ${
                      stationName.toLocaleLowerCase("tr-TR") ===
                      st.toLocaleLowerCase("tr-TR")
                        ? "bg-teal-600 text-white border-teal-600"
                        : "bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Yakıt tipi */}
            <div>
              <span className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                Yakıt Tipi
              </span>
              <div className="grid grid-cols-4 gap-2">
                {FUEL_TYPES.map((ft) => (
                  <button
                    key={ft}
                    type="button"
                    onClick={() => setFuelType(ft)}
                    className={`h-9 rounded-xl text-xs font-semibold border transition ${
                      fuelType === ft
                        ? "bg-teal-600 text-white border-teal-600"
                        : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-subtle)]"
                    }`}
                  >
                    {ft}
                  </button>
                ))}
              </div>
            </div>

            {/* Tarih & Saat */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="rec-date"
                  className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                >
                  Tarih *
                </label>
                <input
                  id="rec-date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-sm font-mono text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                />
              </div>
              <div>
                <label
                  htmlFor="rec-time"
                  className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                >
                  Saat *
                </label>
                <input
                  id="rec-time"
                  type="time"
                  required
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-sm font-mono text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                />
              </div>
            </div>

            {/* Kilometre (Odometre) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="rec-odometer"
                  className="text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Kilometre (Odometre) *
                </label>
                {lastOdometer !== null && (
                  <span className="text-[11px] font-mono text-[var(--text-muted)]">
                    Son kayıt: {formatInteger(lastOdometer)} km
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  id="rec-odometer"
                  type="text"
                  inputMode="numeric"
                  required
                  placeholder={
                    lastOdometer !== null
                      ? String(lastOdometer + 650)
                      : "Örn: 84320"
                  }
                  value={odometer}
                  onChange={(e) => setOdometer(e.target.value.replace(/[^\d]/g, ""))}
                  className={`w-full h-11 pl-3.5 pr-12 rounded-xl bg-[var(--bg-subtle)] border text-sm font-mono tabular-nums text-[var(--text-primary)] focus:outline-none focus:ring-2 ${
                    odometerCheck.message
                      ? "border-amber-500 focus:ring-amber-500/40"
                      : "border-[var(--border-subtle)] focus:ring-teal-500/40"
                  }`}
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-[var(--text-muted)]">
                  km
                </span>
              </div>
              {odometerCheck.message && (
                <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{odometerCheck.message}</span>
                </p>
              )}
            </div>

            {/* Litre, Birim Fiyat, Toplam Tutar + %2 Matematik Kontrolü */}
            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label
                    htmlFor="rec-liters"
                    className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                  >
                    Litre (L) *
                  </label>
                  <input
                    id="rec-liters"
                    type="text"
                    inputMode="decimal"
                    required
                    placeholder="42,85"
                    value={liters}
                    onChange={(e) => setLiters(e.target.value)}
                    className={`w-full h-11 px-3 rounded-xl border text-sm font-mono tabular-nums text-[var(--text-primary)] focus:outline-none focus:ring-2 ${
                      mathCheck.mismatch
                        ? "bg-amber-50 dark:bg-amber-950/30 border-amber-500 focus:ring-amber-500/40"
                        : "bg-[var(--bg-subtle)] border-[var(--border-subtle)] focus:ring-teal-500/40"
                    }`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="rec-unit-price"
                    className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                  >
                    Birim (₺/L) *
                  </label>
                  <input
                    id="rec-unit-price"
                    type="text"
                    inputMode="decimal"
                    required
                    placeholder="45,10"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    className={`w-full h-11 px-3 rounded-xl border text-sm font-mono tabular-nums text-[var(--text-primary)] focus:outline-none focus:ring-2 ${
                      mathCheck.mismatch
                        ? "bg-amber-50 dark:bg-amber-950/30 border-amber-500 focus:ring-amber-500/40"
                        : "bg-[var(--bg-subtle)] border-[var(--border-subtle)] focus:ring-teal-500/40"
                    }`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="rec-total"
                    className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                  >
                    Tutar (₺) *
                  </label>
                  <input
                    id="rec-total"
                    type="text"
                    inputMode="decimal"
                    required
                    placeholder="1932,54"
                    value={totalAmount}
                    onChange={(e) => setTotalAmount(e.target.value)}
                    className={`w-full h-11 px-3 rounded-xl border text-sm font-mono tabular-nums text-[var(--text-primary)] focus:outline-none focus:ring-2 ${
                      mathCheck.mismatch
                        ? "bg-amber-50 dark:bg-amber-950/30 border-amber-500 focus:ring-amber-500/40"
                        : "bg-[var(--bg-subtle)] border-[var(--border-subtle)] focus:ring-teal-500/40"
                    }`}
                  />
                </div>
              </div>

              {mathCheck.mismatch && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        Tutar Farkı (%{formatNumber(mathCheck.diffPercent, 1)})
                      </p>
                      <p className="mt-0.5">
                        Litre × Birim Fiyat ={" "}
                        <span className="font-mono font-semibold">
                          {formatCurrency(mathCheck.expectedTotal)}
                        </span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleAutoComputeTotal}
                    className="shrink-0 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold transition"
                  >
                    Düzelt
                  </button>
                </div>
              )}

              {!totalAmount.trim() &&
                Number.isFinite(parsedLiters) &&
                parsedLiters > 0 &&
                Number.isFinite(parsedUnitPrice) &&
                parsedUnitPrice > 0 && (
                  <button
                    type="button"
                    onClick={handleAutoComputeTotal}
                    className="text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
                  >
                    Toplam tutarı hesapla:{" "}
                    {formatCurrency(parsedLiters * parsedUnitPrice)}
                  </button>
                )}
            </div>

            {/* Tam depo / Kısmi dolum anahtarı */}
            <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Tam Depo Dolumu
                </p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-snug">
                  {isFullTank
                    ? "Önceki tam depodan bu yana gerçek L/100 km tüketimi hesaplanır."
                    : "Kısmi dolum olarak işaretlenir; litre ve tutar sonraki tam depoya aktarılır."}
                </p>
              </div>
              <input
                id="rec-full-tank"
                type="checkbox"
                checked={isFullTank}
                onChange={(e) => setIsFullTank(e.target.checked)}
                className="w-5 h-5 accent-teal-600 rounded shrink-0"
              />
            </label>

            {/* Fiş No ve Notlar */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="rec-receipt-no"
                  className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                >
                  Fiş No (İsteğe bağlı)
                </label>
                <input
                  id="rec-receipt-no"
                  type="text"
                  placeholder="Örn: 0142"
                  value={receiptNo}
                  onChange={(e) => setReceiptNo(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-sm font-mono text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                />
              </div>
              <div>
                <label
                  htmlFor="rec-notes"
                  className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                >
                  Notlar (İsteğe bağlı)
                </label>
                <input
                  id="rec-notes"
                  type="text"
                  placeholder="Şehir dışı, klima açık..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                />
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                {error}
              </div>
            )}
          </form>

          {/* Sabit alt aksiyon barı */}
          <div className="px-5 py-3.5 pb-safe sm:pb-4 border-t border-[var(--border-subtle)] bg-[var(--bg-card)] flex gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="flex-1 h-12 rounded-xl bg-[var(--bg-subtle)] text-[var(--text-secondary)] font-semibold text-sm hover:bg-[var(--border-subtle)] transition"
            >
              İptal
            </button>
            <button
              id="record-save-btn"
              type="submit"
              form="record-verify-form"
              disabled={saving || ocrPhase !== "idle"}
              className="flex-[1.6] h-12 rounded-xl bg-teal-600 hover:bg-teal-700 active:scale-[0.99] disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 transition shadow-sm"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {savePhase === "uploading"
                    ? "Fiş Yükleniyor..."
                    : "Kaydediliyor..."}
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  {editingRecord ? "Değişiklikleri Kaydet" : "Kaydet"}
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {lightboxOpen && previewSrc && (
        <ReceiptLightbox
          src={previewSrc}
          title={stationName ? `${stationName} — Fiş Önizlemesi` : "Fiş Önizlemesi"}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </>
  );
}
