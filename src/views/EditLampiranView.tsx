import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Upload,
  Download,
  Save,
  FileText,
  AlertCircle,
  Lock,
  CheckSquare,
  Square,
  X,
  CheckCircle2,
  Eye,
  EyeOff,
  Clock,
  MessageSquare,
  RefreshCw,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip,
  Image as ImageIcon,
  ExternalLink,
  Check,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { ElementRevision, ElementStatus, RevisionAttachment, UserRole } from '../types/smk2';
import { buildVersionedFileName, formatTimestampID } from '../utils/filename';
import {
  DRIVE_ARCHIVE_FOLDER_NAME,
  DRIVE_DOCS_FOLDER_NAME,
  getElementFolderSpec,
  TOTAL_ELEMENTS,
} from '../data/smk2Elements';
import { StatusText } from '../components/StatusIndicator';
import { ConfirmModal } from '../components/ConfirmModal';
import { WordViewer } from '../components/WordViewer';
import { PdfCanvasViewer } from '../components/PdfCanvasViewer';
import { triggerLocalFileDownload } from '../services/docxService';
import { driveService } from '../services/driveService';
import { safeExternalUrl } from '../utils/safeUrl';

type QueueFilter = 'ALL' | 'DRAFT' | 'REVISION' | 'APPROVED';

type AdminFindingResponse = {
  checked: boolean;
  note: string;
};

type AdminFindingMap = Record<string, AdminFindingResponse>;

const ADMIN_FINDING_PREFIX = 'smk2_admin_rev_response_v1:';
const REVIEWER_NOTE_ITEM_KEY = '__reviewer_note__';

function makeAdminFindingStorageKey(
  elementId: string,
  revisionId: string,
  period: string
): string {
  const prefix = period === '2026' ? ADMIN_FINDING_PREFIX : `${ADMIN_FINDING_PREFIX}${period}:`;
  return `${prefix}${elementId}:${revisionId}`;
}

function readAdminFindingMap(key: string): AdminFindingMap {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as AdminFindingMap;
  } catch {
    return {};
  }
}

function writeAdminFindingMap(key: string, map: AdminFindingMap): void {
  try {
    const hasAny = Object.values(map).some((v) => v.checked || v.note.trim().length > 0);
    if (!hasAny) {
      localStorage.removeItem(key);
      return;
    }
    localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function clearAdminFindingMap(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

const WORKFLOW_STAGES = [
  { key: 'draft', label: 'Draf Lokal' },
  { key: 'pjk2', label: 'Review PJK2' },
  { key: 'ph', label: 'Review Plant Head' },
  { key: 'final', label: 'ACC Final' },
] as const;

function getStageState(
  status: ElementStatus,
  stageIndex: number
): 'done' | 'active' | 'revision' | 'pending' {
  if (status === ElementStatus.APPROVED_FINAL) return 'done';

  if (status === ElementStatus.DRAFT_ATTACHMENT) {
    return stageIndex === 0 ? 'active' : 'pending';
  }
  if (status === ElementStatus.PENDING_PJK2_REVIEW) {
    if (stageIndex === 0) return 'done';
    if (stageIndex === 1) return 'active';
    return 'pending';
  }
  if (status === ElementStatus.REVISION_REQUIRED_PJK2) {
    if (stageIndex === 0) return 'done';
    if (stageIndex === 1) return 'revision';
    return 'pending';
  }
  if (status === ElementStatus.PENDING_PH_REVIEW) {
    if (stageIndex <= 1) return 'done';
    if (stageIndex === 2) return 'active';
    return 'pending';
  }
  if (status === ElementStatus.REVISION_REQUIRED_PH) {
    if (stageIndex <= 1) return 'done';
    if (stageIndex === 2) return 'revision';
    return 'pending';
  }
  return 'pending';
}

export const EditLampiranView: React.FC = () => {
  const {
    elements,
    selectedPeriod,
    driveVaultRootName,
    selectedElementId,
    setSelectedElementId,
    activeRole,
    hasDriveToken,
    connectGoogleDrive,
    loadRevisionsForElement,
    saveAttachmentDraft,
    uploadElementToDrive,
    pushToast,
  } = usePortal();

  const [queueFilter, setQueueFilter] = useState<QueueFilter>('ALL');
  const [listCollapsed, setListCollapsed] = useState(false);
  const [search, setSearch] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [showLocalPreview, setShowLocalPreview] = useState(false);
  const [revisions, setRevisions] = useState<ElementRevision[]>([]);
  const [savingNote, setSavingNote] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [connectingDrive, setConnectingDrive] = useState(false);
  const [confirmUploadOpen, setConfirmUploadOpen] = useState(false);
  const [adminFindings, setAdminFindings] = useState<AdminFindingMap>({});
  const [findingsSaved, setFindingsSaved] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<{
    att: RevisionAttachment;
    blob: Blob | null;
    loading: boolean;
    error: string | null;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedElement = useMemo(
    () => elements.find((e) => e.id === selectedElementId) || elements[0] || null,
    [elements, selectedElementId]
  );

  // Reset form state ONLY when switching to a different element ID
  useEffect(() => {
    if (!selectedElement) return;
    setAdminNotes(selectedElement.adminNotes || '');
    setPickedFile(null);
    setShowLocalPreview(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedElement?.id]);

  // Load revision history cleanly when selected element changes
  useEffect(() => {
    if (!selectedElement) return;
    loadRevisionsForElement(selectedElement.id)
      .then(setRevisions)
      .catch(() => setRevisions([]));
  }, [selectedElement?.id, loadRevisionsForElement]);

  const queueElements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return elements.filter((el) => {
      if (queueFilter === 'DRAFT') {
        if (el.status !== ElementStatus.DRAFT_ATTACHMENT) return false;
      } else if (queueFilter === 'REVISION') {
        if (
          el.status !== ElementStatus.REVISION_REQUIRED_PJK2 &&
          el.status !== ElementStatus.REVISION_REQUIRED_PH
        ) {
          return false;
        }
      } else if (queueFilter === 'APPROVED') {
        if (el.status !== ElementStatus.APPROVED_FINAL) return false;
      }
      if (q) {
        return `${el.code} ${el.title}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [elements, queueFilter, search]);


  const latestRevisionRequest = revisions.find((r) => r.decision === 'REVISION_REQUESTED');
  const findingStorageKey =
    selectedElement && latestRevisionRequest
      ? makeAdminFindingStorageKey(selectedElement.id, latestRevisionRequest.id, selectedPeriod)
      : null;

  // Hydrate Admin's checklist & response notes for the active revision request
  useEffect(() => {
    if (!findingStorageKey) {
      setAdminFindings({});
      setFindingsSaved(false);
      return;
    }
    const stored = readAdminFindingMap(findingStorageKey);
    // Pre-seed completed status from reviewer checklist items if not yet toggled locally
    const merged: AdminFindingMap = { ...stored };
    if (latestRevisionRequest) {
      for (const item of latestRevisionRequest.checklist) {
        if (!merged[item.id] && item.completed) {
          merged[item.id] = { checked: true, note: '' };
        }
      }
    }
    setAdminFindings(merged);
    setFindingsSaved(Object.values(stored).some((v) => v.checked || v.note.trim().length > 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [findingStorageKey]);

  if (!selectedElement) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Belum ada elemen SMK2 tersedia. Inisialisasi {TOTAL_ELEMENTS} elemen di halaman Summary Dashboard terlebih dahulu.
      </div>
    );
  }

  const isAdmin = activeRole === UserRole.ADMIN;
  const isLocked = selectedElement.locked;
  const canUpload =
    isAdmin &&
    !isLocked &&
    (selectedElement.status === ElementStatus.DRAFT_ATTACHMENT ||
      selectedElement.status === ElementStatus.REVISION_REQUIRED_PJK2 ||
      selectedElement.status === ElementStatus.REVISION_REQUIRED_PH);

  const folderSpec = getElementFolderSpec(selectedElement.number);
  const nextUploadFileName = buildVersionedFileName(
    folderSpec.masterBaseName,
    Math.max(1, selectedElement.currentVersion + 1)
  );
  const isReuploadToPh = selectedElement.status === ElementStatus.REVISION_REQUIRED_PH;
  const nextRecipient = isReuploadToPh ? 'Plant Head' : 'PJK2';
  const targetFolderLabel = `${driveVaultRootName} / ${DRIVE_DOCS_FOLDER_NAME} / ${folderSpec.folderName}`;
  const isRevisionRequired =
    selectedElement.status === ElementStatus.REVISION_REQUIRED_PJK2 ||
    selectedElement.status === ElementStatus.REVISION_REQUIRED_PH;

  const recentRevisions = revisions.slice(0, 5);
  const hasDriveFile = Boolean(selectedElement.driveFileId);

  const updateAdminFinding = (itemKey: string, patch: Partial<AdminFindingResponse>) => {
    if (!findingStorageKey) return;
    setAdminFindings((prev) => {
      const current: AdminFindingResponse = prev[itemKey] || { checked: false, note: '' };
      const next: AdminFindingMap = {
        ...prev,
        [itemKey]: { ...current, ...patch },
      };
      writeAdminFindingMap(findingStorageKey, next);
      setFindingsSaved(Object.values(next).some((v) => v.checked || v.note.trim().length > 0));
      return next;
    });
  };

  const buildCombinedAdminNotes = (): string => {
    const base = adminNotes.trim();
    if (!latestRevisionRequest || !isRevisionRequired) return base.slice(0, 2000);

    const lines: string[] = [];
    if (latestRevisionRequest.reviewerNotes?.trim()) {
      const resp = adminFindings[REVIEWER_NOTE_ITEM_KEY];
      if (resp?.checked || resp?.note?.trim()) {
        const mark = resp?.checked ? '[OK]' : '[BELUM]';
        const noteText = resp?.note?.trim();
        lines.push(`${mark} Catatan pemeriksa${noteText ? ` — ${noteText}` : ''}`);
      }
    }
    for (const item of latestRevisionRequest.checklist) {
      const resp = adminFindings[item.id];
      if (resp?.checked || resp?.note?.trim()) {
        const mark = resp?.checked ? '[OK]' : '[BELUM]';
        const noteText = resp?.note?.trim();
        lines.push(`${mark} ${item.text}${noteText ? ` — ${noteText}` : ''}`);
      }
    }
    if (lines.length === 0) return base.slice(0, 2000);
    const section = `Tindak lanjut revisi:\n${lines.join('\n')}`;
    const combined = base ? `${base}\n\n${section}` : section;
    return combined.slice(0, 2000);
  };

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name)) {
      pushToast({
        title: 'Format file harus PDF',
        message: 'Harap pilih file berformat .pdf (ekspor dari Word ke PDF terlebih dahulu) agar tata letak tidak berubah.',
        severity: 'warning',
      });
      return;
    }
    setPickedFile(file);
    pushToast({
      title: 'File PDF siap diunggah',
      message: `${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB) siap dikirim ke Google Drive sebagai ${nextUploadFileName}.`,
      severity: 'info',
    });
  };

  const handleDownloadFromDrive = async () => {
    if (!selectedElement.driveFileId) {
      pushToast({
        title: 'Belum ada file di Google Drive',
        message: 'Unggah file PDF terlebih dahulu agar dapat diunduh dari Drive.',
        severity: 'warning',
      });
      return;
    }
    setDownloading(true);
    try {
      const blob = await driveService.downloadFileBlob(selectedElement.driveFileId);
      triggerLocalFileDownload(blob, selectedElement.fileName);
      pushToast({
        title: 'Dokumen diunduh dari Google Drive',
        message: `${selectedElement.fileName} berhasil diunduh.`,
        severity: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Gagal mengunduh dari Google Drive',
        message:
          err instanceof Error
            ? err.message
            : 'Pastikan Google Drive sudah terhubung lalu coba kembali.',
        severity: 'warning',
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleSaveNote = async () => {
    setSavingNote(true);
    try {
      await saveAttachmentDraft({
        elementId: selectedElement.id,
        baseFileName: selectedElement.baseFileName,
        attachmentSummary: selectedElement.attachmentSummary,
        adminNotes,
      });
    } catch (err) {
      pushToast({
        title: 'Gagal menyimpan catatan',
        message: err instanceof Error ? err.message : 'Terjadi kesalahan.',
        severity: 'critical',
      });
    } finally {
      setSavingNote(false);
    }
  };

  const handleConfirmUpload = async () => {
    if (!pickedFile) {
      setConfirmUploadOpen(false);
      pushToast({
        title: 'File lokal belum dipilih',
        message: 'Pilih file PDF (.pdf) hasil ekspor dari Word atau aplikasi terpisah terlebih dahulu.',
        severity: 'warning',
      });
      return;
    }
    setUploading(true);
    try {
      const mergedAdminNotes = buildCombinedAdminNotes();
      await uploadElementToDrive({
        elementId: selectedElement.id,
        file: pickedFile,
        baseFileName: selectedElement.baseFileName,
        attachmentSummary: selectedElement.attachmentSummary,
        adminNotes: mergedAdminNotes,
      });
      if (findingStorageKey) {
        clearAdminFindingMap(findingStorageKey);
        setAdminFindings({});
        setFindingsSaved(false);
      }
      setPickedFile(null);
      setShowLocalPreview(false);
      setConfirmUploadOpen(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      loadRevisionsForElement(selectedElement.id)
        .then(setRevisions)
        .catch(() => {});
    } catch (err) {
      pushToast({
        title: 'Upload Google Drive gagal',
        message: err instanceof Error ? err.message : 'Terjadi kesalahan saat mengunggah.',
        severity: 'critical',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleReconnectDrive = async () => {
    setConnectingDrive(true);
    try {
      await connectGoogleDrive();
    } catch (err) {
      pushToast({
        title: 'Gagal menghubungkan Google Drive',
        message: err instanceof Error ? err.message : 'Izinkan popup login Google untuk melanjutkan.',
        severity: 'warning',
      });
    } finally {
      setConnectingDrive(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-[1440px] mx-auto">
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* Left Element Selector (collapsible to left) */}
        {listCollapsed ? (
          <div className="w-full lg:w-12 shrink-0 lg:sticky lg:top-[84px]">
            <button
              type="button"
              onClick={() => setListCollapsed(false)}
              title="Tampilkan daftar dokumen"
              aria-label="Tampilkan daftar dokumen"
              className="w-full bg-white border border-[#E2E8F0] rounded-xl px-3 py-2.5 lg:px-0 lg:py-3 flex items-center justify-center gap-2 lg:flex-col text-slate-700 hover:bg-slate-50 hover:text-[#0B1426] transition-colors cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4 shrink-0" />
              <span className="text-xs font-medium lg:hidden">
                Tampilkan Daftar Dokumen ({queueElements.length})
              </span>
              <span className="hidden lg:block font-mono text-[10px] font-semibold text-slate-500 tabular-nums">
                {queueElements.length}
              </span>
            </button>
          </div>
        ) : (
          <div className="w-full lg:w-[320px] xl:w-[340px] shrink-0 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden lg:sticky lg:top-[84px]">
            <div className="p-3.5 border-b border-[#E2E8F0] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900">
                  Daftar Dokumen{' '}
                  <span className="font-mono font-normal text-slate-500 tabular-nums">
                    ({queueElements.length})
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setListCollapsed(true)}
                  title="Minimize ke kiri"
                  aria-label="Minimize daftar dokumen ke kiri"
                  className="p-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari a.1.a atau deskripsi..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-[#E2E8F0] rounded-lg focus:outline-none focus:bg-white focus:border-sky-600"
                />
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { k: 'ALL', l: 'Semua' },
                    { k: 'DRAFT', l: 'Draft' },
                    { k: 'REVISION', l: 'Revisi' },
                    { k: 'APPROVED', l: 'ACC Final' },
                  ] as Array<{ k: QueueFilter; l: string }>
                ).map((tab) => (
                  <button
                    key={tab.k}
                    type="button"
                    onClick={() => setQueueFilter(tab.k)}
                    className={`py-1.5 px-1.5 text-[11px] font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap text-center ${
                      queueFilter === tab.k
                        ? 'bg-[#0B1426] text-white'
                        : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.l}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-[560px] overflow-y-auto divide-y divide-slate-100">
              {queueElements.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Tidak ada elemen pada filter ini.
                </div>
              ) : (
                queueElements.map((el) => {
                  const isSelected = el.id === selectedElement.id;
                  return (
                    <button
                      key={el.id}
                      type="button"
                      onClick={() => setSelectedElementId(el.id)}
                      className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                        isSelected ? 'bg-sky-50/75' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-[#0B1426]">
                          {el.code}
                        </span>
                        <StatusText status={el.status} compact />
                      </div>
                      <p className="mt-1 text-xs text-slate-800 line-clamp-2 leading-snug">
                        {el.title}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                        {el.currentVersion === 0 ? 'Belum diunggah' : `Versi v${el.currentVersion}`}
                        {(el.pjk2RevCount > 0 || el.phRevCount > 0) &&
                          ` · Rev ${el.pjk2RevCount + el.phRevCount}x`}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Right Panel: Progress, Revision Notes & External Word Upload */}
        <div className="flex-1 w-full space-y-5 min-w-0">
          {/* Header & Progress Tracker Card */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono font-semibold text-[#0B1426]">
                    {selectedElement.code}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedElement.category}</span>
                </div>
                <h2 className="mt-1 font-display text-lg font-semibold text-slate-900">
                  {selectedElement.title}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">{selectedElement.legalBasis}</p>
              </div>
              <StatusText status={selectedElement.status} />
            </div>

            {/* 4-Stage Workflow Progress */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              {WORKFLOW_STAGES.map((stage, idx) => {
                const state = getStageState(selectedElement.status, idx);
                return (
                  <div
                    key={stage.key}
                    className={`rounded-lg border px-3 py-2.5 flex items-center gap-2 ${
                      state === 'done'
                        ? 'bg-emerald-50/70 border-emerald-200'
                        : state === 'revision'
                          ? 'bg-rose-50 border-rose-200'
                          : state === 'active'
                            ? 'bg-sky-50 border-sky-200'
                            : 'bg-slate-50 border-[#E2E8F0]/80'
                    }`}
                  >
                    {state === 'done' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    ) : state === 'revision' ? (
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    ) : (
                      <span
                        className={`w-4 h-4 rounded-full font-mono text-[10px] font-semibold flex items-center justify-center shrink-0 ${
                          state === 'active'
                            ? 'bg-[#0B1426] text-white'
                            : 'bg-slate-200 text-slate-500'
                        }`}
                      >
                        {idx + 1}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p
                        className={`text-[11px] font-semibold truncate ${
                          state === 'revision' ? 'text-rose-900' : 'text-slate-800'
                        }`}
                      >
                        {stage.label}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {state === 'done'
                          ? 'Selesai'
                          : state === 'revision'
                            ? 'Perlu revisi'
                            : state === 'active'
                              ? 'Berjalan'
                              : 'Menunggu'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Compact File & Metadata Strip */}
            <dl className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <dt className="text-slate-500">Versi Aktif</dt>
                <dd className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
                  {selectedElement.currentVersion === 0
                    ? 'Draf Lokal'
                    : `v${selectedElement.currentVersion}`}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Jumlah Revisi</dt>
                <dd className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums">
                  PJK2: {selectedElement.pjk2RevCount} · PH: {selectedElement.phRevCount}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Diperbarui</dt>
                <dd className="mt-0.5 text-slate-800 tabular-nums">
                  {formatTimestampID(selectedElement.updatedAt)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Oleh</dt>
                <dd className="mt-0.5 text-slate-800 truncate">{selectedElement.updatedBy}</dd>
              </div>
            </dl>
          </div>

          {/* Active Revision Checklist & Notes (interactive OK checklist + empty note box beside each finding) */}
          {isRevisionRequired && latestRevisionRequest && (() => {
            const hasReviewerNote = Boolean(latestRevisionRequest.reviewerNotes?.trim());
            const totalFindings =
              (hasReviewerNote ? 1 : 0) + latestRevisionRequest.checklist.length;
            const checkedCount =
              (hasReviewerNote && adminFindings[REVIEWER_NOTE_ITEM_KEY]?.checked ? 1 : 0) +
              latestRevisionRequest.checklist.filter((it) => adminFindings[it.id]?.checked).length;

            return (
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-rose-900">
                      Catatan &amp; Checklist Revisi dari{' '}
                      {selectedElement.status === ElementStatus.REVISION_REQUIRED_PH
                        ? 'Plant Head'
                        : 'PJK2'}
                    </h3>
                    <p className="text-xs text-rose-800 mt-0.5">
                      {latestRevisionRequest.uploadedBy} ·{' '}
                      {formatTimestampID(latestRevisionRequest.uploadedAt)}
                    </p>
                  </div>
                  {totalFindings > 0 && (
                    <div className="flex items-center gap-2 text-[11px] shrink-0">
                      {findingsSaved && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <Check className="w-3 h-3" />
                          Tersimpan otomatis
                        </span>
                      )}
                      <span className="font-mono font-semibold text-rose-900 bg-white/80 border border-rose-200 rounded-md px-2 py-0.5 tabular-nums">
                        {checkedCount}/{totalFindings} OK
                      </span>
                    </div>
                  )}
                </div>

                {hasReviewerNote && (() => {
                  const resp = adminFindings[REVIEWER_NOTE_ITEM_KEY] || {
                    checked: false,
                    note: '',
                  };
                  return (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 bg-white/90 border border-rose-200/80 rounded-lg p-2.5">
                      <button
                        type="button"
                        disabled={!isAdmin || isLocked}
                        onClick={() =>
                          updateAdminFinding(REVIEWER_NOTE_ITEM_KEY, {
                            checked: !resp.checked,
                          })
                        }
                        aria-label="Tandai catatan pemeriksa selesai"
                        className="flex items-start gap-2 text-left text-xs text-rose-900 flex-1 min-w-0 cursor-pointer disabled:cursor-not-allowed"
                      >
                        {resp.checked ? (
                          <CheckSquare className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                        ) : (
                          <Square className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        )}
                        <span
                          className={`leading-relaxed break-words ${
                            resp.checked ? 'line-through text-rose-700/60' : ''
                          }`}
                        >
                          {latestRevisionRequest.reviewerNotes}
                        </span>
                      </button>
                      <input
                        type="text"
                        disabled={!isAdmin || isLocked}
                        value={resp.note}
                        onChange={(e) =>
                          updateAdminFinding(REVIEWER_NOTE_ITEM_KEY, {
                            note: e.target.value,
                          })
                        }
                        aria-label="Catatan tindak lanjut admin"
                        maxLength={240}
                        className="w-full sm:w-[220px] shrink-0 h-8 px-2.5 text-xs text-slate-800 bg-white border border-rose-200 rounded-md focus:outline-none focus:border-[#0B1426] focus:ring-1 focus:ring-[#0B1426]/15 disabled:bg-slate-50 disabled:text-slate-500"
                      />
                    </div>
                  );
                })()}

                {latestRevisionRequest.checklist.length > 0 && (
                  <ul className="space-y-2">
                    {latestRevisionRequest.checklist.map((item) => {
                      const resp = adminFindings[item.id] || {
                        checked: Boolean(item.completed),
                        note: '',
                      };
                      return (
                        <li
                          key={item.id}
                          className="flex flex-col sm:flex-row sm:items-center gap-2 bg-white/90 border border-rose-200/80 rounded-lg p-2.5"
                        >
                          <button
                            type="button"
                            disabled={!isAdmin || isLocked}
                            onClick={() =>
                              updateAdminFinding(item.id, {
                                checked: !resp.checked,
                              })
                            }
                            aria-label={`Tandai temuan "${item.text}" selesai`}
                            className="flex items-start gap-2 text-left text-xs text-rose-900 flex-1 min-w-0 cursor-pointer disabled:cursor-not-allowed"
                          >
                            {resp.checked ? (
                              <CheckSquare className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                            ) : (
                              <Square className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                            )}
                            <span
                              className={`leading-snug break-words ${
                                resp.checked ? 'line-through text-rose-700/60' : ''
                              }`}
                            >
                              {item.text}
                            </span>
                          </button>
                          <input
                            type="text"
                            disabled={!isAdmin || isLocked}
                            value={resp.note}
                            onChange={(e) =>
                              updateAdminFinding(item.id, {
                                note: e.target.value,
                              })
                            }
                            aria-label={`Catatan tindak lanjut untuk ${item.text}`}
                            maxLength={240}
                            className="w-full sm:w-[220px] shrink-0 h-8 px-2.5 text-xs text-slate-800 bg-white border border-rose-200 rounded-md focus:outline-none focus:border-[#0B1426] focus:ring-1 focus:ring-[#0B1426]/15 disabled:bg-slate-50 disabled:text-slate-500"
                          />
                        </li>
                      );
                    })}
                  </ul>
                )}
              {latestRevisionRequest.attachments && latestRevisionRequest.attachments.length > 0 && (
                <div className="pt-2 border-t border-rose-200/70 space-y-2">
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-rose-900">
                    <Paperclip className="w-3.5 h-3.5" />
                    Lampiran Bagian Revisi ({latestRevisionRequest.attachments.length} file)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {latestRevisionRequest.attachments.map((att) => {
                      const isImage = att.mimeType.startsWith('image/');
                      return (
                        <div
                          key={att.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-rose-200/80 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {isImage ? (
                              <ImageIcon className="w-4 h-4 text-[#0B1426] shrink-0" />
                            ) : (
                              <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <p className="font-medium text-slate-900 truncate">{att.fileName}</p>
                              <p className="text-[10px] text-slate-500 tabular-nums">
                                {Math.max(1, Math.round(att.size / 1024))} KB
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={async () => {
                                setPreviewAttachment({ att, blob: null, loading: true, error: null });
                                try {
                                  const raw = await driveService.downloadFileBlob(att.driveFileId);
                                  const normalized =
                                    raw.type === att.mimeType
                                      ? raw
                                      : new Blob([await raw.arrayBuffer()], { type: att.mimeType });
                                  setPreviewAttachment({ att, blob: normalized, loading: false, error: null });
                                } catch (err) {
                                  setPreviewAttachment({
                                    att,
                                    blob: null,
                                    loading: false,
                                    error: err instanceof Error ? err.message : 'Gagal memuat lampiran dari Drive.',
                                  });
                                }
                              }}
                              className="px-2 py-1 text-[11px] font-medium text-[#0B1426] bg-sky-50 hover:bg-sky-100 rounded cursor-pointer"
                            >
                              Lihat
                            </button>
                            {isAdmin && safeExternalUrl(att.webViewLink) && (
                              <a
                                href={safeExternalUrl(att.webViewLink)}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Buka di Google Drive"
                                className="p-1 text-slate-500 hover:text-slate-900"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            );
          })()}

          {/* Notes & Upload Card (editing happens externally in Word) */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-6 space-y-5">
            <div className="flex items-start gap-2.5">
              <MessageSquare className="w-4 h-4 text-[#0B1426] mt-0.5 shrink-0" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Catatan Progres &amp; Unggah Laporan (.pdf)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  Edit laporan di aplikasi terpisah lalu simpan/ekspor ke <strong>PDF (.pdf)</strong> agar format dan tata letak dokumen tidak berubah saat direview di Google Drive.
                </p>
              </div>
            </div>

            {!isAdmin && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center gap-2 text-xs text-amber-900">
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-700" />
                <span>
                  Anda masuk sebagai{' '}
                  <strong>{activeRole === UserRole.PLANT_HEAD ? 'Plant Head' : 'PJK2'}</strong>.
                  Hanya peran <strong>Admin</strong> yang dapat memperbarui catatan dan mengunggah file laporan.
                </span>
              </div>
            )}

            {isLocked && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center gap-2 text-xs text-emerald-900">
                <Lock className="w-4 h-4 shrink-0 text-emerald-700" />
                <span>
                  Laporan ini telah <strong>ACC Final (ACC by PH)</strong> dan dikunci permanen oleh{' '}
                  {selectedElement.finalApprovedBy} pada{' '}
                  {formatTimestampID(selectedElement.finalApprovedAt)}.
                </span>
              </div>
            )}

            {!isLocked &&
              isAdmin &&
              (selectedElement.status === ElementStatus.PENDING_PJK2_REVIEW ||
                selectedElement.status === ElementStatus.PENDING_PH_REVIEW) && (
                <div className="p-3 rounded-lg bg-sky-50 border border-sky-200 flex items-center gap-2 text-xs text-sky-900">
                  <Clock className="w-4 h-4 shrink-0 text-sky-700" />
                  <span>
                    Dokumen sedang dalam <strong>review aktif</strong>. Unggahan file baru akan dibuka kembali jika reviewer meminta revisi.
                  </span>
                </div>
              )}

            {/* 1. PDF File Picker & Local Preview (placed above notes) */}
            {canUpload && (
              <div className="space-y-3">
                {!hasDriveToken && (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 text-xs text-amber-900 min-w-0">
                      <AlertCircle className="w-4 h-4 shrink-0 text-amber-700 mt-0.5" />
                      <span>
                        Sesi akses <strong>Google Drive</strong> belum aktif. Hubungkan akun Google Anda terlebih dahulu agar unggahan tersimpan langsung ke Drive dan tampil di pratinjau.
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={connectingDrive}
                      onClick={handleReconnectDrive}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0B1426] hover:bg-[#172540] rounded-lg cursor-pointer shrink-0 disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${connectingDrive ? 'animate-spin' : ''}`} />
                      {connectingDrive ? 'Menghubungkan...' : 'Hubungkan Google Drive'}
                    </button>
                  </div>
                )}

                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleFileChange(e.dataTransfer.files?.[0]);
                  }}
                  className={`border border-dashed rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    pickedFile
                      ? 'border-emerald-300 bg-emerald-50/40'
                      : 'border-slate-300 bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`p-2 bg-white border rounded-lg shrink-0 ${
                        pickedFile ? 'border-emerald-200' : 'border-[#E2E8F0]'
                      }`}
                    >
                      <FileText
                        className={`w-5 h-5 ${pickedFile ? 'text-emerald-700' : 'text-[#0B1426]'}`}
                      />
                    </div>
                    <div className="min-w-0">
                      {pickedFile ? (
                        <>
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {pickedFile.name}
                          </p>
                          <p className="text-[11px] text-slate-600 tabular-nums">
                            {Math.max(1, Math.round(pickedFile.size / 1024))} KB · Disimpan sebagai{' '}
                            <span className="font-mono text-slate-800">{nextUploadFileName}</span>
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="text-xs font-medium text-slate-800">
                            Pilih file PDF (.pdf) siap review
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Tujuan: <strong>Google Drive API v3</strong>
                            {!hasDriveToken ? ' — klik Hubungkan Google Drive di atas terlebih dahulu' : ' (siap mengunggah)'}
                          </p>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {pickedFile && (
                      <>
                        <button
                          type="button"
                          onClick={() => setShowLocalPreview((cur) => !cur)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                        >
                          {showLocalPreview ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              Tutup
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              Pratinjau
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPickedFile(null);
                            setShowLocalPreview(false);
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          }}
                          className="p-1.5 text-slate-500 hover:text-rose-700 cursor-pointer"
                          aria-label="Hapus file terpilih"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </>
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,application/pdf"
                      className="hidden"
                      onChange={(e) => handleFileChange(e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                    >
                      {pickedFile ? 'Ganti PDF' : 'Pilih PDF'}
                    </button>
                  </div>
                </div>

                {/* Canvas-based PDF Preview (safe inside sandboxed iframes) */}
                {pickedFile && showLocalPreview && (
                  <div className="border border-[#E2E8F0] rounded-xl overflow-hidden bg-white">
                    <div className="px-3.5 py-2 bg-slate-50 border-b border-[#E2E8F0] flex items-center justify-between text-[11px] text-slate-600">
                      <span className="font-medium truncate">
                        Pratinjau PDF Lokal:{' '}
                        <span className="font-mono text-slate-800">{pickedFile.name}</span>
                      </span>
                      <span className="shrink-0 text-slate-400">Belum diunggah</span>
                    </div>
                    <PdfCanvasViewer
                      blob={pickedFile}
                      fileName={pickedFile.name}
                      className="h-[460px]"
                    />
                  </div>
                )}
              </div>
            )}

            {/* 2. Short Progress Note for Reviewer */}
            <div className={`space-y-1.5 ${canUpload ? 'pt-4 border-t border-slate-100' : ''}`}>
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-700">
                  Catatan Singkat Admin / Progres
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {adminNotes.length} / 2000
                </span>
              </div>
              <textarea
                rows={2}
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                disabled={!canUpload}
                maxLength={2000}
                placeholder="Contoh: Revisi dasar hukum dan foto inspeksi sudah diperbarui dan diekspor ke PDF, siap direview."
                className="w-full px-3 py-2 text-xs leading-relaxed border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600 disabled:bg-slate-50 disabled:text-slate-500"
              />
              {canUpload && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingNote}
                    onClick={handleSaveNote}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-md cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-3 h-3" />
                    {savingNote ? 'Menyimpan...' : 'Simpan Catatan'}
                  </button>
                </div>
              )}
            </div>

            {/* 3. Final Upload & Download Action Bar at the bottom */}
            {canUpload && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
                <p className="text-[11px] text-slate-500">
                  {pickedFile
                    ? `Siap disimpan ke folder ${targetFolderLabel} dan diteruskan ke ${nextRecipient}.`
                    : hasDriveFile
                      ? 'Pilih file PDF baru untuk memperbarui versi, atau unduh file yang sudah tersimpan di Google Drive.'
                      : 'Pilih file PDF (.pdf) di atas untuk mengunggah. Tombol Download aktif setelah file ada di Google Drive.'}
                </p>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    disabled={!pickedFile || uploading}
                    onClick={() => setConfirmUploadOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B1426] hover:bg-[#172540] rounded-lg transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload ke Google Drive ({nextRecipient})
                  </button>
                  <button
                    type="button"
                    disabled={!hasDriveFile || downloading}
                    onClick={handleDownloadFromDrive}
                    title={
                      hasDriveFile
                        ? `Unduh ${selectedElement.fileName} dari Google Drive`
                        : 'Belum ada file di Google Drive'
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {downloading ? 'Mengunduh...' : 'Download'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Live Uploaded Document Preview */}
          {selectedElement.driveFileId && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-900 px-0.5">
                Dokumen Tersimpan di Google Drive
              </h3>
              <WordViewer
                element={selectedElement}
                revisions={revisions}
                viewerRole={activeRole}
                maxHeightClass="h-[460px]"
              />
            </div>
          )}

          {/* Recent Notes & Version Log */}
          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Riwayat Catatan &amp; Versi ({revisions.length})
              </h3>
            </div>
            {recentRevisions.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Belum ada riwayat unggahan atau catatan review untuk elemen ini.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {recentRevisions.map((rev) => (
                  <li key={rev.id} className="px-5 py-3.5 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono font-semibold text-[#0B1426]">
                          {rev.versionLabel}
                        </span>
                        <span className="text-slate-600 truncate">{rev.uploadedBy}</span>
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                        {formatTimestampID(rev.uploadedAt)}
                      </span>
                    </div>
                    {rev.reviewerNotes && (
                      <p className="text-xs text-slate-700 leading-relaxed">{rev.reviewerNotes}</p>
                    )}
                    <p className="font-mono text-[11px] text-slate-400 truncate">{rev.fileName}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmUploadOpen}
        title="Simpan & Unggah ke Google Drive?"
        description={`File PDF akan disimpan ke ${targetFolderLabel} sebagai file master aktif (${nextUploadFileName}). Jika sudah ada versi sebelumnya, file lama otomatis diarsipkan ke ${DRIVE_ARCHIVE_FOLDER_NAME}.`}
        detailItems={[
          { label: 'Elemen', value: selectedElement.code },
          { label: 'File Lokal Sumber', value: pickedFile?.name || '—' },
          { label: 'Nama File Aktif', value: nextUploadFileName },
          { label: 'Folder Tujuan Drive', value: targetFolderLabel },
          { label: 'Arsip Revisi Lama', value: `${driveVaultRootName} / ${DRIVE_ARCHIVE_FOLDER_NAME}` },
        ]}
        confirmLabel={`Unggah & Kirim ke ${nextRecipient}`}
        loading={uploading}
        onConfirm={handleConfirmUpload}
        onCancel={() => setConfirmUploadOpen(false)}
      />

      {previewAttachment && (
        <RevisionAttachmentModal
          state={previewAttachment}
          isAdmin={isAdmin}
          onClose={() => setPreviewAttachment(null)}
        />
      )}
    </div>
  );
};

const RevisionAttachmentModal: React.FC<{
  state: {
    att: RevisionAttachment;
    blob: Blob | null;
    loading: boolean;
    error: string | null;
  };
  isAdmin: boolean;
  onClose: () => void;
}> = ({ state, isAdmin, onClose }) => {
  const isImage = state.att.mimeType.startsWith('image/');
  const [imgUrl, setImgUrl] = useState('');

  useEffect(() => {
    if (!isImage || !state.blob) {
      setImgUrl('');
      return;
    }
    const url = URL.createObjectURL(state.blob);
    setImgUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [isImage, state.blob]);

  return (
    <div
      className="fixed inset-0 z-[90] bg-slate-900/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl overflow-hidden shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 bg-slate-50 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 truncate">{state.att.fileName}</p>
            <p className="text-[11px] text-slate-500">Lampiran bagian revisi dari Google Drive</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && safeExternalUrl(state.att.webViewLink) && (
              <a
                href={safeExternalUrl(state.att.webViewLink)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-[#E2E8F0] rounded-lg hover:bg-slate-100"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Buka Drive
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
              aria-label="Tutup pratinjau"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 min-h-[380px] overflow-auto bg-slate-100 flex items-center justify-center">
          {state.loading ? (
            <p className="text-xs text-slate-600 p-8">Memuat lampiran dari Google Drive...</p>
          ) : state.error ? (
            <div className="p-8 text-center space-y-2 max-w-md">
              <p className="text-xs text-rose-700">{state.error}</p>
              <p className="text-[11px] text-slate-500">
                Pastikan Google Drive sudah terhubung, atau klik &quot;Buka Drive&quot; di atas.
              </p>
            </div>
          ) : isImage && imgUrl ? (
            <img
              src={imgUrl}
              alt={state.att.fileName}
              className="max-w-full max-h-[75vh] object-contain p-3"
            />
          ) : state.blob ? (
            <PdfCanvasViewer
              blob={state.blob}
              fileName={state.att.fileName}
              className="w-full h-[72vh]"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
};
