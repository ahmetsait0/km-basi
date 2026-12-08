"use client";

import { Loader2, X, ZoomIn, ZoomOut } from "lucide-react";
import { useState } from "react";

interface ReceiptLightboxProps {
  src: string | null;
  title?: string;
  onClose: () => void;
}

export function ReceiptLightbox({ src, title, onClose }: ReceiptLightboxProps) {
  const [zoom, setZoom] = useState<1 | 1.8 | 2.5>(1);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!src) return null;

  function cycleZoom() {
    setZoom((prev) => (prev === 1 ? 1.8 : prev === 1.8 ? 2.5 : 1));
  }

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/92 backdrop-blur-md flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Fiş görseli önizleme"
    >
      <div className="flex items-center justify-between px-4 py-3 pt-safe border-b border-white/10 text-white">
        <p className="text-sm font-semibold truncate pr-3">
          {title || "Akaryakıt Fişi"}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={cycleZoom}
            aria-label={zoom === 1 ? "Yakınlaştır" : "Uzaklaştır"}
            className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center gap-1.5 transition"
          >
            {zoom === 1 ? (
              <>
                <ZoomIn className="w-4 h-4" />
                Yakınlaştır
              </>
            ) : (
              <>
                <ZoomOut className="w-4 h-4" />
                {zoom}x
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div
        className="flex-1 overflow-auto flex items-center justify-center p-4"
        onClick={onClose}
      >
        {!loaded && !failed && (
          <div className="flex flex-col items-center gap-2 text-slate-300">
            <Loader2 className="w-7 h-7 animate-spin text-teal-400" />
            <span className="text-xs">Fiş görseli yükleniyor...</span>
          </div>
        )}

        {failed ? (
          <div
            className="rounded-2xl bg-white/10 px-5 py-4 text-center text-sm text-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            Fiş görseli yüklenemedi.
          </div>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt="Akaryakıt fişi"
            onClick={(e) => {
              e.stopPropagation();
              cycleZoom();
            }}
            onLoad={() => setLoaded(true)}
            onError={() => {
              setLoaded(true);
              setFailed(true);
            }}
            style={{
              transform: `scale(${zoom})`,
              transformOrigin: "center top",
            }}
            className={`max-h-[82dvh] max-w-full rounded-xl object-contain transition-transform duration-200 cursor-zoom-in ${
              loaded ? "opacity-100" : "opacity-0 absolute"
            }`}
          />
        )}
      </div>
    </div>
  );
}
