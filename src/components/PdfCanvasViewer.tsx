import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { ZoomIn, ZoomOut, RotateCcw, AlertCircle, Loader2, Maximize2, Minimize2 } from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfCanvasViewerProps {
  blob: Blob | null;
  fileName?: string;
  readOnly?: boolean;
  className?: string;
}

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2.0;
const ZOOM_STEP = 0.2;

/**
 * Renders PDF pages onto HTML5 <canvas> elements using PDF.js.
 * Works reliably inside cross-origin/sandboxed iframes where Chrome blocks
 * native `blob:` PDF iframes ("This page has been blocked by Chrome"),
 * and enforces read-only viewing with no browser PDF download/print bar.
 */
export const PdfCanvasViewer: React.FC<PdfCanvasViewerProps> = ({
  blob,
  fileName = 'dokumen.pdf',
  readOnly = false,
  className = 'h-full',
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const pagesHostRef = useRef<HTMLDivElement>(null);

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [zoom, setZoom] = useState(1.0);
  const [containerWidth, setContainerWidth] = useState(0);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [renderingPages, setRenderingPages] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isMaximized, setIsMaximized] = useState(false);

  // Close maximized overlay on Escape key and lock background scroll
  useEffect(() => {
    if (!isMaximized) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMaximized(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMaximized]);

  // Track container width for crisp fit-to-width rendering
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const next = Math.max(0, Math.floor(el.clientWidth - 32));
      setContainerWidth((prev) => (Math.abs(prev - next) >= 12 ? next : prev));
    };

    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(el);
      return () => ro.disconnect();
    }

    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [isMaximized]);

  // Load PDF binary via PDF.js whenever blob changes
  useEffect(() => {
    let cancelled = false;
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;

    setPdfDoc(null);
    setPageCount(0);
    setError(null);

    if (!blob) {
      setLoadingDoc(false);
      return;
    }

    setLoadingDoc(true);

    (async () => {
      try {
        const buffer = await blob.arrayBuffer();
        if (cancelled) return;

        loadingTask = pdfjsLib.getDocument({
          data: new Uint8Array(buffer),
          useSystemFonts: true,
        });

        loadedDoc = await loadingTask.promise;
        if (cancelled) {
          await loadedDoc.cleanup();
          return;
        }

        setPdfDoc(loadedDoc);
        setPageCount(loadedDoc.numPages);
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof Error
              ? err.message
              : 'File PDF tidak dapat dibaca atau format rusak.';
          setError(`Gagal merender pratinjau PDF (${fileName}): ${msg}`);
        }
      } finally {
        if (!cancelled) setLoadingDoc(false);
      }
    })();

    return () => {
      cancelled = true;
      if (loadingTask) {
        loadingTask.destroy().catch(() => {});
      } else if (loadedDoc) {
        loadedDoc.cleanup().catch(() => {});
      }
    };
  }, [blob, fileName]);

  // Render every page cleanly into stacked <canvas> elements
  useEffect(() => {
    const host = pagesHostRef.current;
    if (!pdfDoc || !host) return;

    let cancelled = false;
    const activeTasks: pdfjsLib.RenderTask[] = [];
    host.innerHTML = '';
    setRenderingPages(true);

    (async () => {
      try {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const fallbackWidth = Math.max(320, scrollContainerRef.current?.clientWidth
          ? scrollContainerRef.current.clientWidth - 32
          : 680);
        const targetBaseWidth = Math.max(280, containerWidth || fallbackWidth);

        for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
          if (cancelled) break;

          const page = await pdfDoc.getPage(pageNum);
          if (cancelled) break;

          const baseViewport = page.getViewport({ scale: 1 });
          const fitScale = Math.min(2.2, targetBaseWidth / baseViewport.width);
          const cssScale = fitScale * zoom;
          const displayViewport = page.getViewport({ scale: cssScale });
          const renderViewport = page.getViewport({ scale: cssScale * dpr });

          const wrapper = document.createElement('div');
          wrapper.className = 'relative bg-white shadow-sm border border-[#E2E8F0] mx-auto';
          wrapper.style.width = `${Math.floor(displayViewport.width)}px`;

          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(renderViewport.width);
          canvas.height = Math.floor(renderViewport.height);
          canvas.style.width = `${Math.floor(displayViewport.width)}px`;
          canvas.style.height = `${Math.floor(displayViewport.height)}px`;
          canvas.style.display = 'block';
          canvas.setAttribute('aria-label', `Halaman ${pageNum} dari ${pdfDoc.numPages}`);

          wrapper.appendChild(canvas);
          host.appendChild(wrapper);

          const task = page.render({
            canvas,
            viewport: renderViewport,
          });
          activeTasks.push(task);

          await task.promise;
          page.cleanup();
        }
      } catch (err) {
        if (!cancelled) {
          const name = err instanceof Error ? err.name : '';
          if (name !== 'RenderingCancelledException') {
            setError(
              err instanceof Error ? err.message : 'Gagal menampilkan halaman PDF.'
            );
          }
        }
      } finally {
        if (!cancelled) setRenderingPages(false);
      }
    })();

    return () => {
      cancelled = true;
      for (const task of activeTasks) {
        try {
          task.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [pdfDoc, zoom, containerWidth]);

  if (loadingDoc) {
    return (
      <div className={`w-full flex items-center justify-center bg-slate-100 p-8 ${className}`}>
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-[#0B1426]" />
          <span>Merender halaman PDF...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`w-full flex items-center justify-center bg-slate-100 p-6 ${className}`}>
        <div className="max-w-md text-center space-y-2">
          <AlertCircle className="w-5 h-5 text-rose-600 mx-auto" />
          <p className="text-xs text-slate-700 leading-relaxed">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        isMaximized
          ? `fixed inset-0 z-[100] flex flex-col bg-slate-200 min-h-0 ${
              readOnly ? 'select-none no-print' : ''
            }`
          : `flex flex-col bg-slate-200/75 min-h-0 ${className} ${
              readOnly ? 'select-none no-print' : ''
            }`
      }
      onContextMenu={readOnly ? (e) => e.preventDefault() : undefined}
    >
      {/* Compact PDF Zoom, Page Count & Maximize Strip */}
      <div className="px-3 py-1.5 bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-2 shrink-0 text-[11px] text-slate-600">
        <div className="flex items-center gap-2 min-w-0">
          <span className="tabular-nums font-medium shrink-0">
            {pageCount > 0 ? `${pageCount} halaman` : 'PDF'}
            {renderingPages && (
              <span className="ml-2 text-slate-400 font-normal">Memuat halaman...</span>
            )}
          </span>
          {isMaximized && (
            <span className="font-mono text-[11px] text-slate-500 truncate">
              · {fileName}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={zoom <= MIN_ZOOM}
            onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2))))}
            title="Perkecil"
            className="p-1 rounded hover:bg-slate-100 text-slate-600 disabled:opacity-40 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="w-11 text-center font-mono tabular-nums text-slate-700">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2))))}
            title="Perbesar"
            className="p-1 rounded hover:bg-slate-100 text-slate-600 disabled:opacity-40 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          {zoom !== 1.0 && (
            <button
              type="button"
              onClick={() => setZoom(1.0)}
              title="Reset ukuran"
              className="p-1 rounded hover:bg-slate-100 text-slate-600 cursor-pointer ml-0.5"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
          <span className="w-px h-4 bg-slate-200 mx-1" aria-hidden="true" />
          <button
            type="button"
            onClick={() => setIsMaximized((cur) => !cur)}
            title={isMaximized ? 'Perkecil (Esc)' : 'Maximize / Layar Penuh'}
            className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-slate-100 text-slate-700 font-medium cursor-pointer whitespace-nowrap"
          >
            {isMaximized ? (
              <>
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Tutup Full</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Maximize</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Scrollable Rendered PDF Pages */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-auto p-4"
      >
        <div ref={pagesHostRef} className="space-y-4 min-w-fit mx-auto" />
      </div>
    </div>
  );
};
