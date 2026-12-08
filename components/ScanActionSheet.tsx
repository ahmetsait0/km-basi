"use client";

import { Camera, ImagePlus, PenLine, X } from "lucide-react";
import { useRef, type ChangeEvent } from "react";

interface ScanActionSheetProps {
  open: boolean;
  hasVehicles: boolean;
  onClose: () => void;
  onSelectImage: (file: File) => void;
  onSelectManual: () => void;
  onAddVehicleFirst: () => void;
}

export function ScanActionSheet({
  open,
  hasVehicles,
  onClose,
  onSelectImage,
  onSelectManual,
  onAddVehicleFirst,
}: ScanActionSheetProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    onClose();
    onSelectImage(file);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="scan-sheet-title"
    >
      <div
        className="w-full max-w-md rounded-t-3xl bg-[var(--bg-card)] border-t border-x border-[var(--border-subtle)] p-5 pb-safe animate-slide-up shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-[var(--border-subtle)] mx-auto mb-4" />

        <div className="flex items-center justify-between mb-4">
          <div>
            <h2
              id="scan-sheet-title"
              className="text-base font-bold text-[var(--text-primary)]"
            >
              Yeni Yakıt Kaydı
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Akaryakıt fişinizi tarayın veya elle girin
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="p-2 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Gizli dosya girişleri: Kamera (environment) ve Galeri */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />

        {!hasVehicles ? (
          <div className="rounded-2xl bg-[var(--bg-subtle)] p-5 text-center space-y-3">
            <p className="text-sm font-medium text-[var(--text-primary)]">
              Fiş eklemeden önce en az bir araç tanımlamalısınız.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onAddVehicleFirst();
              }}
              className="w-full h-11 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm transition"
            >
              İlk Aracını Ekle
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            <button
              id="scan-option-camera"
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="w-full flex items-center gap-3.5 p-3.5 rounded-2xl bg-teal-600 hover:bg-teal-700 active:scale-[0.99] text-white transition text-left"
            >
              <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <Camera className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold">Kamerayla Çek</p>
                <p className="text-xs text-teal-100 mt-0.5">
                  Arka kamera ile fişi çek, yapay zeka otomatik okusun
                </p>
              </div>
            </button>

            <button
              id="scan-option-gallery"
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="w-full flex items-center gap-3.5 p-3.5 rounded-2xl bg-[var(--bg-subtle)] hover:bg-[var(--border-subtle)]/70 active:scale-[0.99] text-[var(--text-primary)] transition text-left"
            >
              <div className="w-11 h-11 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 text-teal-600 dark:text-teal-400">
                <ImagePlus className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold">Galeriden Seç</p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Telefonundaki fiş fotoğrafını yükleyip analiz et
                </p>
              </div>
            </button>

            <button
              id="scan-option-manual"
              type="button"
              onClick={() => {
                onClose();
                onSelectManual();
              }}
              className="w-full flex items-center gap-3.5 p-3.5 rounded-2xl bg-[var(--bg-subtle)] hover:bg-[var(--border-subtle)]/70 active:scale-[0.99] text-[var(--text-primary)] transition text-left"
            >
              <div className="w-11 h-11 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0 text-[var(--text-secondary)]">
                <PenLine className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold">Manuel Ekle</p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Fiş fotoğrafı olmadan değerleri elle gir
                </p>
              </div>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
