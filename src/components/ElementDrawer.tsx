import React, { useEffect, useState } from 'react';
import {
  X,
  FileText,
  Download,
  ExternalLink,
  ArrowRight,
  Lock,
  CheckSquare,
  Square,
  Clock,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { ElementRevision, ElementStatus, UserRole } from '../types/smk2';
import { StatusText } from './StatusIndicator';
import { formatTimestampID } from '../utils/filename';
import { triggerLocalFileDownload } from '../services/docxService';
import { driveService } from '../services/driveService';
import { safeExternalUrl } from '../utils/safeUrl';

export const ElementDrawer: React.FC = () => {
  const {
    drawerElementId,
    closeElementDrawer,
    elements,
    activeRole,
    loadRevisionsForElement,
    setSelectedElementId,
    setActiveTab,
    pushToast,
  } = usePortal();

  const [revisions, setRevisions] = useState<ElementRevision[]>([]);
  const [loadingRevs, setLoadingRevs] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const element = elements.find((e) => e.id === drawerElementId) || null;

  useEffect(() => {
    if (!drawerElementId) return;
    setLoadingRevs(true);
    loadRevisionsForElement(drawerElementId)
      .then(setRevisions)
      .catch(() => setRevisions([]))
      .finally(() => setLoadingRevs(false));
  }, [drawerElementId, loadRevisionsForElement]);

  if (!element) return null;

  const canDownload = activeRole === UserRole.ADMIN;
  const hasDriveFile = Boolean(element.driveFileId);

  const handleDownload = async () => {
    if (!element.driveFileId) return;
    setDownloading(true);
    try {
      const blob = await driveService.downloadFileBlob(element.driveFileId);
      triggerLocalFileDownload(blob, element.fileName);
      pushToast({
        title: 'Unduhan dari Google Drive dimulai',
        message: `${element.fileName} berhasil diunduh.`,
        severity: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Gagal mengunduh dari Google Drive',
        message: err instanceof Error ? err.message : 'Pastikan Google Drive sudah terhubung.',
        severity: 'warning',
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleOpenWorkflow = () => {
    setSelectedElementId(element.id);
    closeElementDrawer();
    if (element.status === ElementStatus.APPROVED_FINAL) {
      setActiveTab('arsip_acc');
    } else if (element.status === ElementStatus.PENDING_PJK2_REVIEW && activeRole === UserRole.PJK2) {
      setActiveTab('review_pjk2');
    } else if (element.status === ElementStatus.PENDING_PH_REVIEW && activeRole === UserRole.PLANT_HEAD) {
      setActiveTab('review_ph');
    } else {
      setActiveTab('edit_lampiran');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end no-print" role="dialog" aria-modal="true">
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
        onClick={closeElementDrawer}
        aria-hidden="true"
      />
      <div className="relative w-full max-w-xl bg-white h-full shadow-xl border-l border-[#E2E8F0] flex flex-col animate-fade-slide">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-[#0B1426]">{element.code}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{element.category}</span>
            </div>
            <h2 className="mt-1 font-display text-base font-semibold text-slate-900 leading-snug">
              {element.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={closeElementDrawer}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
            aria-label="Tutup panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <StatusText status={element.status} />
            <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
              <span>Versi {element.currentVersion === 0 ? 'Draf' : `v${element.currentVersion}`}</span>
              <span aria-hidden="true">·</span>
              <span>Rev PJK2: {element.pjk2RevCount}</span>
              <span aria-hidden="true">·</span>
              <span>Rev PH: {element.phRevCount}</span>
            </div>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-xs">
            <div className="sm:col-span-2">
              <dt className="text-slate-500">Nama File Aktif</dt>
              <dd className="mt-1 font-mono text-slate-900 flex items-center gap-2 break-all">
                <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                {element.fileName}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Dasar Hukum</dt>
              <dd className="mt-1 text-slate-800">{element.legalBasis}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Terakhir Diperbarui</dt>
              <dd className="mt-1 text-slate-800 tabular-nums">
                {formatTimestampID(element.updatedAt)} · {element.updatedBy}
              </dd>
            </div>
            {element.pjk2ApprovedBy && (
              <div>
                <dt className="text-slate-500">ACC by PJK2</dt>
                <dd className="mt-1 text-emerald-800 font-medium">
                  {element.pjk2ApprovedBy} ({formatTimestampID(element.pjk2ApprovedAt)})
                </dd>
              </div>
            )}
            {element.finalApprovedBy && (
              <div>
                <dt className="text-slate-500">ACC Final (Plant Head)</dt>
                <dd className="mt-1 text-emerald-800 font-medium flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  {element.finalApprovedBy} ({formatTimestampID(element.finalApprovedAt)})
                </dd>
              </div>
            )}
          </dl>

          <div>
            <h3 className="text-xs font-semibold text-slate-900 mb-1.5">Ringkasan Lampiran</h3>
            <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
              {element.attachmentSummary}
            </p>
          </div>

          {/* Revision & Review History */}
          <div>
            <h3 className="text-xs font-semibold text-slate-900 mb-3 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              Riwayat Versi &amp; Keputusan ({revisions.length})
            </h3>
            {loadingRevs ? (
              <div className="space-y-2">
                <div className="h-14 bg-slate-100 rounded-lg animate-pulse" />
                <div className="h-14 bg-slate-100 rounded-lg animate-pulse" />
              </div>
            ) : revisions.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 border-t border-slate-100">
                Belum ada riwayat unggahan ke Google Drive untuk elemen ini.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 border-t border-b border-slate-100">
                {revisions.map((rev) => (
                  <div key={rev.id} className="py-3.5 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        {rev.versionLabel}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {formatTimestampID(rev.uploadedAt)}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-slate-600 break-all">{rev.fileName}</p>
                    <p className="text-xs text-slate-500">
                      Oleh {rev.uploadedBy} · Keputusan: <strong className="text-slate-700">{rev.decision}</strong>
                    </p>
                    {rev.reviewerNotes && (
                      <p className="text-xs text-slate-700 bg-slate-50 px-3 py-2 rounded-md mt-1">
                        {rev.reviewerNotes}
                      </p>
                    )}
                    {rev.checklist.length > 0 && (
                      <ul className="mt-1.5 space-y-1">
                        {rev.checklist.map((chk) => (
                          <li key={chk.id} className="flex items-start gap-1.5 text-xs text-slate-600">
                            {chk.completed ? (
                              <CheckSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <Square className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                            )}
                            <span className={chk.completed ? 'line-through text-slate-400' : ''}>
                              {chk.text}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-[#E2E8F0] bg-slate-50 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2">
            {canDownload && (
              <button
                type="button"
                disabled={!hasDriveFile || downloading}
                onClick={handleDownload}
                title={
                  hasDriveFile
                    ? `Unduh ${element.fileName} dari Google Drive`
                    : 'Belum ada file di Google Drive'
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-[#E2E8F0] rounded-lg hover:bg-slate-50 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                {downloading ? 'Mengunduh...' : 'Download'}
              </button>
            )}
            {canDownload && element.driveFileId && safeExternalUrl(element.webViewLink) && (
              <a
                href={safeExternalUrl(element.webViewLink)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-[#E2E8F0] rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Drive
              </a>
            )}
          </div>
          <button
            type="button"
            onClick={handleOpenWorkflow}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0B1426] rounded-lg hover:bg-[#172540] transition-colors cursor-pointer whitespace-nowrap"
          >
            {element.locked
              ? 'Lihat di Arsip Final'
              : activeRole === UserRole.ADMIN
                ? 'Buka Draft Laporan'
                : 'Buka Antrean Review'}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
