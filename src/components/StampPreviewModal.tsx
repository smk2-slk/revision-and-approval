import React, { useEffect, useRef, useState } from 'react';
import { X, Stamp, RotateCcw, Loader2, CheckCircle2, AlertCircle, Move } from 'lucide-react';
import {
  NormalizedStampPlacement,
  PLANT_HEAD_STAMP_URL,
  StampPreviewResult,
  renderPdfFirstPagePreview,
} from '../services/pdfStampService';

interface StampPreviewModalProps {
  open: boolean;
  fileName: string;
  pdfBlob: Blob | null;
  applying: boolean;
  onConfirm: (placement: NormalizedStampPlacement) => Promise<void>;
  onCancel: () => void;
}

export const StampPreviewModal: React.FC<StampPreviewModalProps> = ({
  open,
  fileName,
  pdfBlob,
  applying,
  onConfirm,
  onCancel,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<StampPreviewResult | null>(null);
  const [placement, setPlacement] = useState<NormalizedStampPlacement>({
    x: 0.67,
    y: 0.615,
    widthRatio: 0.155,
  });

  const stageRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    rectW: number;
    rectH: number;
  } | null>(null);

  useEffect(() => {
    if (!open || !pdfBlob) {
      setPreview(null);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    renderPdfFirstPagePreview(pdfBlob)
      .then((res) => {
        if (cancelled) return;
        setPreview(res);
        setPlacement(res.placement);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : 'Gagal membaca halaman pertama PDF.'
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, pdfBlob]);

  if (!open) return null;

  const stampHeightRatio = preview
    ? (placement.widthRatio * preview.canvasWidth * preview.stampAspect) /
      Math.max(1, preview.canvasHeight)
    : placement.widthRatio * 0.72;

  const clampPlacement = (next: NormalizedStampPlacement): NormalizedStampPlacement => {
    const hRatio = preview
      ? (next.widthRatio * preview.canvasWidth * preview.stampAspect) /
        Math.max(1, preview.canvasHeight)
      : next.widthRatio * 0.72;
    return {
      widthRatio: next.widthRatio,
      x: Math.min(Math.max(0.01, next.x), Math.max(0.01, 0.99 - next.widthRatio)),
      y: Math.min(Math.max(0.01, next.y), Math.max(0.01, 0.99 - hRatio)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current;
    if (!stage || applying) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = stage.getBoundingClientRect();
    dragStateRef.current = {
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: placement.x,
      originY: placement.y,
      rectW: rect.width,
      rectH: rect.height,
    };
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragStateRef.current;
    if (!d) return;
    const dx = (e.clientX - d.startClientX) / Math.max(1, d.rectW);
    const dy = (e.clientY - d.startClientY) / Math.max(1, d.rectH);
    setPlacement((prev) =>
      clampPlacement({
        ...prev,
        x: d.originX + dx,
        y: d.originY + dy,
      })
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current) {
      dragStateRef.current = null;
      try {
        (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] bg-[#0B1426]/65 flex items-center justify-center p-3 sm:p-5"
      onClick={applying ? undefined : onCancel}
    >
      <div
        className="w-full max-w-3xl max-h-[92vh] bg-white border border-[#E2E8F0] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#0B1426] text-white flex items-center justify-center shrink-0">
              <Stamp className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-bold text-[#0B1426]">
                Stempel Plant Head (Halaman Cover)
              </h3>
              <p className="text-[11px] text-slate-500 font-mono truncate">{fileName}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={applying}
            onClick={onCancel}
            className="p-1.5 rounded-lg text-slate-500 hover:text-[#0B1426] hover:bg-slate-200/70 cursor-pointer disabled:opacity-40"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status Bar */}
        {preview && !loading && !error && (
          <div
            className={`px-5 py-2 border-b text-[11px] flex flex-wrap items-center justify-between gap-2 shrink-0 ${
              preview.detected
                ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 font-medium">
              {preview.detected ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  Logo Kementerian ESDM terdeteksi — stempel ditempatkan otomatis di samping kanan logo.
                </>
              ) : (
                <>
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  Logo ESDM tidak terdeteksi otomatis — geser stempel ke posisi di samping logo ESDM.
                </>
              )}
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] opacity-80">
              <Move className="w-3 h-3" />
              Geser untuk menyesuaikan
            </span>
          </div>
        )}

        {/* Interactive Cover Preview Canvas */}
        <div className="flex-1 overflow-auto bg-slate-200/80 p-4 flex items-start justify-center min-h-[340px]">
          {loading ? (
            <div className="my-auto flex flex-col items-center gap-2 text-xs text-slate-600 py-12">
              <Loader2 className="w-6 h-6 animate-spin text-[#0B1426]" />
              <span>Mendeteksi posisi logo Kementerian ESDM pada halaman 1...</span>
            </div>
          ) : error ? (
            <div className="my-auto max-w-md text-center space-y-2 py-12">
              <AlertCircle className="w-6 h-6 text-rose-600 mx-auto" />
              <p className="text-xs text-slate-700">{error}</p>
            </div>
          ) : preview ? (
            <div
              ref={stageRef}
              className="relative bg-white shadow-lg border border-slate-300 select-none overflow-hidden"
              style={{
                width: 'min(100%, 490px)',
                aspectRatio: `${preview.canvasWidth} / ${preview.canvasHeight}`,
              }}
            >
              <img
                src={preview.dataUrl}
                alt="Halaman 1 PDF"
                className="w-full h-full object-contain pointer-events-none block"
                draggable={false}
              />

              {/* Draggable Transparent Stamp Overlay */}
              <div
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                title="Geser stempel untuk menyesuaikan posisi"
                className="absolute cursor-grab active:cursor-grabbing ring-1 ring-dashed ring-[#C8102E]/60 hover:ring-[#C8102E] rounded-full transition-shadow touch-none"
                style={{
                  left: `${placement.x * 100}%`,
                  top: `${placement.y * 100}%`,
                  width: `${placement.widthRatio * 100}%`,
                  height: `${stampHeightRatio * 100}%`,
                }}
              >
                <img
                  src={PLANT_HEAD_STAMP_URL}
                  alt="Stempel REVIEWED Plant Head"
                  className="w-full h-full object-contain pointer-events-none"
                  draggable={false}
                />
              </div>
            </div>
          ) : null}
        </div>

        {/* Fine-tune Size Control & Actions */}
        <div className="px-5 py-3.5 bg-white border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <label className="text-xs font-medium text-slate-700 whitespace-nowrap">
              Ukuran Stempel
            </label>
            <input
              type="range"
              min={8}
              max={26}
              step={0.5}
              disabled={!preview || applying}
              value={Number((placement.widthRatio * 100).toFixed(1))}
              onChange={(e) => {
                const nextWidthRatio = Number(e.target.value) / 100;
                setPlacement((prev) =>
                  clampPlacement({
                    ...prev,
                    widthRatio: nextWidthRatio,
                  })
                );
              }}
              className="w-28 accent-[#0B1426] cursor-pointer"
            />
            <span className="font-mono text-[11px] text-slate-500 tabular-nums w-10">
              {Math.round(placement.widthRatio * 100)}%
            </span>
            {preview && (
              <button
                type="button"
                disabled={applying}
                onClick={() => setPlacement(preview.placement)}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-[#0B1426] hover:bg-slate-100 rounded-md cursor-pointer"
                title="Kembalikan ke posisi otomatis di samping logo ESDM"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={applying}
              onClick={onCancel}
              className="h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!preview || loading || applying}
              onClick={() => void onConfirm(placement)}
              className="h-9 px-4 inline-flex items-center gap-2 text-xs font-semibold text-white bg-[#0B1426] hover:bg-[#172540] rounded-lg transition-colors cursor-pointer disabled:opacity-55"
            >
              {applying ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Stamp className="w-3.5 h-3.5" />
              )}
              {applying ? 'Menyimpan Stempel...' : 'Terapkan Stempel ke PDF'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
