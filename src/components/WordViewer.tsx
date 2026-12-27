import React, { useEffect, useState } from 'react';
import { Eye, ShieldAlert, ExternalLink, Download, Lock, RefreshCw, Trash2 } from 'lucide-react';
import { ElementRevision, Smk2Element, UserRole } from '../types/smk2';
import { triggerLocalFileDownload } from '../services/docxService';
import { driveService, getCachedDriveBlob } from '../services/driveService';
import { usePortal } from '../context/PortalContext';
import { ConfirmModal } from './ConfirmModal';
import { PdfCanvasViewer } from './PdfCanvasViewer';
import { safeExternalUrl } from '../utils/safeUrl';

interface WordViewerProps {
  element: Smk2Element;
  revisions: ElementRevision[];
  viewerRole: UserRole;
  maxHeightClass?: string;
  refreshKey?: number;
}

/**
 * View-Only PDF Viewer:
 * - Loads the real PDF binary from live Google Drive API v3 (or instant in-memory cache)
 *   and renders it natively via a PDF Blob URL so layout, fonts, and tables stay identical.
 * - Also provides a toggle to Google Drive's `/preview` iframe and direct Drive link.
 * - Hides download/print affordances for non-admin reviewers (PJK2 / Plant Head).
 */
export const WordViewer: React.FC<WordViewerProps> = ({
  element,
  viewerRole,
  maxHeightClass = 'h-[580px]',
  refreshKey = 0,
}) => {
  const { hasDriveToken, connectGoogleDrive, deleteElementDriveFile, pushToast } = usePortal();
  const hasLiveDriveFile = Boolean(element.driveFileId);
  const drivePreviewUrl = hasLiveDriveFile
    ? element.previewUrl || driveService.getPreviewUrl(element.driveFileId!)
    : undefined;

  const [renderMode, setRenderMode] = useState<'pdf' | 'iframe'>('pdf');
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsReconnect, setNeedsReconnect] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const isAdmin = viewerRole === UserRole.ADMIN;

  useEffect(() => {
    setRenderMode('pdf');
  }, [element.id, element.driveFileId]);

  useEffect(() => {
    if (renderMode !== 'pdf') return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setNeedsReconnect(false);
    setPdfBlob(null);

    (async () => {
      try {
        if (!element.driveFileId) {
          if (!cancelled) {
            setError('Belum ada file PDF yang diunggah ke Google Drive untuk elemen ini.');
            setLoading(false);
          }
          return;
        }

        let blob: Blob;
        const cached = getCachedDriveBlob(element.driveFileId);
        if (cached) {
          blob = cached;
        } else if (hasDriveToken) {
          blob = await driveService.downloadFileBlob(element.driveFileId);
        } else {
          if (!cancelled) {
            setNeedsReconnect(true);
            setError(
              'Sesi Google Drive belum aktif setelah muat ulang halaman. Klik "Hubungkan Google Drive" untuk menampilkan dokumen PDF asli dari Drive.'
            );
            setLoading(false);
          }
          return;
        }

        // Ensure explicit application/pdf MIME
        const normalizedBlob =
          blob.type === 'application/pdf'
            ? blob
            : new Blob([await blob.arrayBuffer()], { type: 'application/pdf' });

        if (!cancelled) {
          setPdfBlob(normalizedBlob);
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Gagal memuat pratinjau dokumen PDF.';
          if (msg.includes('401') || msg.toLowerCase().includes('token')) {
            setNeedsReconnect(true);
          }
          setError(msg);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [element.id, element.driveFileId, element.updatedAt, renderMode, hasDriveToken, refreshKey]);

  const handleReconnect = async () => {
    setConnecting(true);
    try {
      await connectGoogleDrive();
    } catch (err) {
      pushToast({
        title: 'Gagal menghubungkan Google Drive',
        message: err instanceof Error ? err.message : 'Silakan izinkan popup login Google.',
        severity: 'warning',
      });
    } finally {
      setConnecting(false);
    }
  };

  const handleAdminDownload = async () => {
    if (!element.driveFileId) return;
    setDownloading(true);
    try {
      const blob = await driveService.downloadFileBlob(element.driveFileId);
      triggerLocalFileDownload(blob, element.fileName);
    } catch (err) {
      pushToast({
        title: 'Gagal mengunduh dari Drive',
        message: err instanceof Error ? err.message : 'Silakan hubungkan ulang Google Drive.',
        severity: 'warning',
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteElementDriveFile(element.id);
      setConfirmDeleteOpen(false);
    } catch (err) {
      pushToast({
        title: 'Gagal menghapus dari Google Drive',
        message: err instanceof Error ? err.message : 'Pastikan Google Drive sudah terhubung.',
        severity: 'warning',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
      {/* Viewer Toolbar */}
      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Eye className="w-4 h-4 text-[#0369A1] shrink-0" />
          <span className="font-mono text-xs font-medium text-slate-800 truncate">
            {element.fileName}
          </span>
          {element.locked && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 shrink-0">
              <Lock className="w-3 h-3" />
              Final
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {hasLiveDriveFile && (
            <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-md">
              <button
                type="button"
                onClick={() => setRenderMode('pdf')}
                className={`px-2 py-1 text-[11px] font-medium rounded cursor-pointer ${
                  renderMode === 'pdf' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Pratinjau PDF
              </button>
              <button
                type="button"
                onClick={() => setRenderMode('iframe')}
                className={`px-2 py-1 text-[11px] font-medium rounded cursor-pointer ${
                  renderMode === 'iframe' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Drive Embed
              </button>
            </div>
          )}

          {isAdmin ? (
            <>
              <button
                type="button"
                disabled={!hasLiveDriveFile || downloading}
                onClick={handleAdminDownload}
                title={
                  hasLiveDriveFile
                    ? `Unduh ${element.fileName} dari Google Drive`
                    : 'Belum ada file di Google Drive'
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Download className="w-3 h-3" />
                {downloading ? 'Mengunduh...' : 'Download'}
              </button>
              {hasLiveDriveFile && safeExternalUrl(element.webViewLink) && (
                <a
                  href={safeExternalUrl(element.webViewLink)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 whitespace-nowrap"
                >
                  <ExternalLink className="w-3 h-3" />
                  Buka Drive
                </a>
              )}
              {hasLiveDriveFile && !element.locked && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-rose-700 bg-white border border-rose-200 rounded-md hover:bg-rose-50 cursor-pointer disabled:opacity-45 whitespace-nowrap"
                >
                  <Trash2 className="w-3 h-3" />
                  Hapus
                </button>
              )}
            </>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 whitespace-nowrap">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
              Mode Baca Saja (Unduh &amp; Cetak Dinonaktifkan)
            </span>
          )}
        </div>
      </div>

      {/* Viewer Surface */}
      <div
        className={`relative bg-slate-100/80 overflow-hidden ${maxHeightClass} ${
          !isAdmin ? 'select-none no-print' : ''
        }`}
        onContextMenu={!isAdmin ? (e) => e.preventDefault() : undefined}
      >
        {renderMode === 'iframe' && hasLiveDriveFile && drivePreviewUrl ? (
          <iframe
            title={`Pratinjau ${element.fileName}`}
            src={drivePreviewUrl}
            className="w-full h-full border-0 bg-white"
            sandbox="allow-scripts allow-same-origin"
            allow="autoplay"
          />
        ) : loading ? (
          <div className="p-8 space-y-4 max-w-3xl mx-auto">
            <div className="h-6 w-2/3 bg-slate-200 rounded animate-pulse" />
            <div className="h-4 w-full bg-slate-200 rounded animate-pulse" />
            <div className="h-4 w-5/6 bg-slate-200 rounded animate-pulse" />
            <div className="h-40 w-full bg-slate-200 rounded animate-pulse" />
          </div>
        ) : error ? (
          <div className="h-full flex items-center justify-center p-8">
            <div className="text-center space-y-3 max-w-md">
              <p className="text-xs text-slate-700 leading-relaxed">{error}</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {needsReconnect && (
                  <button
                    type="button"
                    disabled={connecting}
                    onClick={handleReconnect}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F2942] hover:bg-[#163A5B] rounded-lg cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${connecting ? 'animate-spin' : ''}`} />
                    {connecting ? 'Menghubungkan...' : 'Hubungkan Google Drive'}
                  </button>
                )}
                {isAdmin && hasLiveDriveFile && safeExternalUrl(element.webViewLink) && (
                  <a
                    href={safeExternalUrl(element.webViewLink)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Buka di Google Drive
                  </a>
                )}
              </div>
            </div>
          </div>
        ) : pdfBlob ? (
          <PdfCanvasViewer
            blob={pdfBlob}
            fileName={element.fileName}
            readOnly={!isAdmin}
            className="h-full"
          />
        ) : null}
      </div>

      {/* Security Enforcement Footer Note */}
      <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
        <span>
          Sumber:{' '}
          {hasLiveDriveFile
            ? renderMode === 'iframe'
              ? 'Google Drive /preview iframe'
              : 'Google Drive API v3 (PDF Viewer)'
            : 'Belum ada file PDF di Google Drive'}
        </span>
        <span>
          Proteksi produksi: aktifkan <span className="font-mono">copyRequiresWriterPermission: true</span> pada Drive API v3
        </span>
      </div>

      <ConfirmModal
        open={confirmDeleteOpen}
        title="Apakah yakin akan dihapus?"
        description="File PDF yang tersimpan di Google Drive untuk elemen ini akan dihapus dan elemen akan dikembalikan ke status draf/revisi agar dapat diunggah ulang."
        detailItems={[
          { label: 'Elemen', value: element.code },
          { label: 'Nama File', value: element.fileName },
        ]}
        confirmLabel="Ya, Hapus"
        tone="danger"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
};
