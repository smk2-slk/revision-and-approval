import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Trash2,
  Search,
  AlertCircle,
  CheckSquare,
  Square,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip,
  Image as ImageIcon,
  FileText,
  X,
  Check,
  Stamp,
  Loader2,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import {
  ChecklistItem,
  ElementRevision,
  ElementStatus,
  UserRole,
} from '../types/smk2';
import {
  DRIVE_REVIEW_PH_FOLDER_NAME,
  DRIVE_REVIEW_PJK2_FOLDER_NAME,
  getElementFolderSpec,
} from '../data/smk2Elements';
import { WordViewer } from '../components/WordViewer';
import { StatusText } from '../components/StatusIndicator';
import { ConfirmModal } from '../components/ConfirmModal';
import { StampPreviewModal } from '../components/StampPreviewModal';
import { driveService, getCachedDriveBlob } from '../services/driveService';
import { NormalizedStampPlacement, applyStampToPdf } from '../services/pdfStampService';
import { buildApprovedFileName, formatTimestampID, generateId } from '../utils/filename';
import {
  deleteUnstampedPdfBackup,
  getUnstampedPdfBackup,
  setUnstampedPdfBackup,
} from '../utils/unstampedPdfStore';

interface ReviewQueueViewProps {
  stage: 'PJK2' | 'PH';
}

interface ReviewDraft {
  notes: string;
  checklist: ChecklistItem[];
  updatedAt: string;
}

const REVIEW_DRAFT_PREFIX = 'smk2_review_draft_v1:';
const PH_STAMPED_STORAGE_KEY = 'smk2_ph_stamped_v1';
// Keeps selected local File objects strictly isolated per `${stage}:${elementId}` across screen switches
const pendingRevisionFilesStore = new Map<string, File[]>();

function getStampStorageKey(period: string): string {
  return period === '2026' ? PH_STAMPED_STORAGE_KEY : `${PH_STAMPED_STORAGE_KEY}_${period}`;
}

function makeStampKey(elementId: string, version: number, period: string): string {
  return period === '2026' ? `${elementId}:${version}` : `${period}:${elementId}:${version}`;
}

function readPhStampedKeys(period: string): Set<string> {
  try {
    const raw = localStorage.getItem(getStampStorageKey(period));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((k): k is string => typeof k === 'string'));
    }
    return new Set();
  } catch {
    return new Set();
  }
}

function writePhStampedKeys(keys: Set<string>, period: string): void {
  try {
    localStorage.setItem(getStampStorageKey(period), JSON.stringify(Array.from(keys)));
  } catch {
    // Ignore storage quota errors
  }
}

function makeDraftKey(stage: 'PJK2' | 'PH', elementId: string, period: string): string {
  return period === '2026' ? `${stage}:${elementId}` : `${period}:${stage}:${elementId}`;
}

function readReviewDraft(key: string): ReviewDraft {
  try {
    const raw = localStorage.getItem(`${REVIEW_DRAFT_PREFIX}${key}`);
    if (!raw) return { notes: '', checklist: [], updatedAt: '' };
    const parsed = JSON.parse(raw) as Partial<ReviewDraft>;
    return {
      notes: typeof parsed.notes === 'string' ? parsed.notes : '',
      checklist: Array.isArray(parsed.checklist) ? parsed.checklist : [],
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch {
    return { notes: '', checklist: [], updatedAt: '' };
  }
}

function writeReviewDraft(key: string, notes: string, checklist: ChecklistItem[]): void {
  try {
    if (!notes && checklist.length === 0) {
      localStorage.removeItem(`${REVIEW_DRAFT_PREFIX}${key}`);
      return;
    }
    const payload: ReviewDraft = {
      notes,
      checklist,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(`${REVIEW_DRAFT_PREFIX}${key}`, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

function clearReviewDraft(key: string): void {
  try {
    localStorage.removeItem(`${REVIEW_DRAFT_PREFIX}${key}`);
  } catch {
    // Ignore
  }
  pendingRevisionFilesStore.delete(key);
}

export const ReviewQueueView: React.FC<ReviewQueueViewProps> = ({ stage }) => {
  const {
    elements,
    selectedPeriod,
    driveVaultRootName,
    selectedElementId,
    setSelectedElementId,
    activeRole,
    profile,
    hasDriveToken,
    loadRevisionsForElement,
    submitPjk2Decision,
    submitPlantHeadDecision,
    pushToast,
  } = usePortal();

  const targetStatus =
    stage === 'PJK2' ? ElementStatus.PENDING_PJK2_REVIEW : ElementStatus.PENDING_PH_REVIEW;
  const requiredRole = stage === 'PJK2' ? UserRole.PJK2 : UserRole.PLANT_HEAD;

  const [search, setSearch] = useState('');
  const [listCollapsed, setListCollapsed] = useState(false);
  const [revisions, setRevisions] = useState<ElementRevision[]>([]);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [newItemText, setNewItemText] = useState('');
  const [notes, setNotes] = useState('');
  const [revisionFiles, setRevisionFiles] = useState<File[]>([]);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [confirmDecision, setConfirmDecision] = useState<'ACC' | 'REVISION' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [stampedKeySet, setStampedKeySet] = useState<Set<string>>(() =>
    readPhStampedKeys(selectedPeriod)
  );
  const [stampModalOpen, setStampModalOpen] = useState(false);
  const [stampSourceBlob, setStampSourceBlob] = useState<Blob | null>(null);
  const [loadingStampSource, setLoadingStampSource] = useState(false);
  const [applyingStamp, setApplyingStamp] = useState(false);
  const [viewerRefreshKey, setViewerRefreshKey] = useState(0);
  const revFileInputRef = useRef<HTMLInputElement>(null);
  const activeKeyRef = useRef<string | null>(null);

  const queueElements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return elements.filter((el) => {
      if (el.status !== targetStatus) return false;
      if (q) return `${el.code} ${el.title} ${el.fileName}`.toLowerCase().includes(q);
      return true;
    });
  }, [elements, targetStatus, search]);

  const activeElement = useMemo(() => {
    const exactMatch = queueElements.find((e) => e.id === selectedElementId);
    return exactMatch || queueElements[0] || null;
  }, [queueElements, selectedElementId]);

  const activeDraftKey = activeElement
    ? makeDraftKey(stage, activeElement.id, selectedPeriod)
    : null;

  // Hydrate saved draft (notes, checklist) and isolated pending files ONLY when element/stage changes
  useEffect(() => {
    if (!activeElement || !activeDraftKey) {
      activeKeyRef.current = null;
      return;
    }
    if (selectedElementId !== activeElement.id) {
      setSelectedElementId(activeElement.id);
    }

    const saved = readReviewDraft(activeDraftKey);
    const savedFiles = pendingRevisionFilesStore.get(activeDraftKey) || [];

    // Update activeKeyRef before syncing state so we never accidentally overwrite a new element's draft with old values
    activeKeyRef.current = activeDraftKey;
    setNotes(saved.notes);
    setChecklist(saved.checklist);
    setRevisionFiles(savedFiles);
    setDraftSavedAt(saved.notes || saved.checklist.length > 0 ? saved.updatedAt || 'saved' : null);
    setNewItemText('');
    setConfirmDecision(null);
    if (revFileInputRef.current) revFileInputRef.current.value = '';

    loadRevisionsForElement(activeElement.id)
      .then((revs) => {
        setRevisions(revs);
      })
      .catch(() => setRevisions([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDraftKey, loadRevisionsForElement]);

  const persistDraftNow = (nextNotes: string, nextChecklist: ChecklistItem[]) => {
    const key = activeKeyRef.current;
    if (!key) return;
    writeReviewDraft(key, nextNotes, nextChecklist);
    setDraftSavedAt(nextNotes || nextChecklist.length > 0 ? new Date().toISOString() : null);
  };

  const isAuthorizedRole = activeRole === requiredRole;
  const activeStampKey = activeElement
    ? makeStampKey(activeElement.id, activeElement.currentVersion, selectedPeriod)
    : null;
  const isPhStamped =
    stage !== 'PH' || Boolean(activeStampKey && stampedKeySet.has(activeStampKey));

  const updateStampedKeys = (mutator: (prev: Set<string>) => void) => {
    setStampedKeySet((prev) => {
      const next = new Set(prev);
      mutator(next);
      writePhStampedKeys(next, selectedPeriod);
      return next;
    });
  };

  const handleOpenStampModal = async () => {
    if (!activeElement || !activeStampKey || !isAuthorizedRole) return;
    if (!activeElement.driveFileId) {
      pushToast({
        title: 'Dokumen belum tersedia di Drive',
        message: 'Elemen ini belum memiliki file PDF di Google Drive untuk diberi stempel.',
        severity: 'warning',
      });
      return;
    }

    const lowerName = (activeElement.fileName || '').toLowerCase();
    const looksLikePdf = !lowerName || lowerName.endsWith('.pdf');
    if (!looksLikePdf) {
      pushToast({
        title: 'Format file belum PDF',
        message: 'Stempel otomatis hanya dapat dibubuhkan pada dokumen berformat PDF.',
        severity: 'warning',
      });
      return;
    }

    setLoadingStampSource(true);
    try {
      let source = await getUnstampedPdfBackup(activeStampKey);
      const alreadyStampedOnRefresh = !source && stampedKeySet.has(activeStampKey);
      if (alreadyStampedOnRefresh) {
        pushToast({
          title: 'Salinan PDF asli tidak ditemukan',
          message:
            'Halaman sempat dimuat ulang sehingga salinan sebelum stempel tidak tersedia. Untuk mencegah stempel ganda, silakan lanjutkan ACC atau minta unggah ulang jika posisi perlu digeser.',
          severity: 'warning',
        });
        return;
      }
      const hadBackup = Boolean(source);
      if (!source) {
        source = getCachedDriveBlob(activeElement.driveFileId);
      }
      if (!source) {
        if (!hasDriveToken) {
          pushToast({
            title: 'Hubungkan Google Drive terlebih dahulu',
            message: 'Klik tombol "Hubungkan Drive" di atas untuk memuat PDF sebelum memberi stempel.',
            severity: 'warning',
          });
          return;
        }
        source = await driveService.downloadFileBlob(activeElement.driveFileId);
      }

      const normalizedBlob =
        source.type === 'application/pdf'
          ? source
          : new Blob([await source.arrayBuffer()], { type: 'application/pdf' });

      if (!hadBackup) {
        await setUnstampedPdfBackup(activeStampKey, normalizedBlob);
      }

      setStampSourceBlob(normalizedBlob);
      setStampModalOpen(true);
    } catch (err) {
      pushToast({
        title: 'Gagal memuat dokumen PDF',
        message:
          err instanceof Error
            ? err.message
            : 'Tidak dapat mengunduh dokumen dari Google Drive.',
        severity: 'critical',
      });
    } finally {
      setLoadingStampSource(false);
    }
  };

  const handleApplyStamp = async (placement: NormalizedStampPlacement) => {
    if (!activeElement?.driveFileId || !activeStampKey || !stampSourceBlob) return;
    if (!hasDriveToken) {
      pushToast({
        title: 'Hubungkan Google Drive terlebih dahulu',
        message: 'Sesi Google Drive diperlukan untuk menyimpan PDF berstempel ke Drive.',
        severity: 'warning',
      });
      return;
    }

    setApplyingStamp(true);
    try {
      const stampedBlob = await applyStampToPdf(stampSourceBlob, placement);
      await driveService.updateFileContent({
        driveFileId: activeElement.driveFileId,
        blob: stampedBlob,
      });

      updateStampedKeys((set) => {
        set.add(activeStampKey);
      });
      setViewerRefreshKey((k) => k + 1);
      setStampModalOpen(false);
      pushToast({
        title: 'Stempel berhasil dibubuhkan',
        message: `Stempel Plant Head telah disematkan pada halaman 1 (${activeElement.code}). Tombol ACC by PH kini aktif.`,
        severity: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Gagal membubuhkan stempel',
        message:
          err instanceof Error
            ? err.message
            : 'Terjadi kesalahan saat menyimpan stempel ke file PDF.',
        severity: 'critical',
      });
    } finally {
      setApplyingStamp(false);
    }
  };

  const addChecklistItem = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (checklist.some((i) => i.text.toLowerCase() === trimmed.toLowerCase())) return;
    setChecklist((prev) => {
      const next = [
        ...prev,
        {
          id: generateId('chk'),
          text: trimmed,
          completed: false,
          createdByRole: activeRole,
          createdByName: profile?.displayName || (stage === 'PJK2' ? 'PJK2' : 'Plant Head'),
          createdAt: new Date().toISOString(),
        },
      ];
      persistDraftNow(notes, next);
      return next;
    });
    setNewItemText('');
  };

  const toggleItem = (id: string) => {
    setChecklist((prev) => {
      const next = prev.map((item) =>
        item.id === id ? { ...item, completed: !item.completed } : item
      );
      persistDraftNow(notes, next);
      return next;
    });
  };

  const removeItem = (id: string) => {
    setChecklist((prev) => {
      const next = prev.filter((item) => item.id !== id);
      persistDraftNow(notes, next);
      return next;
    });
  };

  const handleAddRevisionFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const key = activeKeyRef.current;
    const valid: File[] = [];
    for (const file of Array.from(fileList)) {
      const lower = file.name.toLowerCase();
      const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
      const isImage =
        file.type.startsWith('image/') ||
        /\.(png|jpe?g|webp|gif|bmp)$/.test(lower);
      if (!isPdf && !isImage) {
        pushToast({
          title: 'Format file tidak didukung',
          message: `"${file.name}" diabaikan. Unggah hanya file gambar (PNG/JPG/WEBP) atau PDF.`,
          severity: 'warning',
        });
        continue;
      }
      valid.push(file);
    }
    if (valid.length === 0) return;
    setRevisionFiles((prev) => {
      const combined = [...prev, ...valid];
      const next = combined.length > 15 ? combined.slice(0, 15) : combined;
      if (combined.length > 15) {
        pushToast({
          title: 'Maksimal 15 lampiran',
          message: 'Hanya 15 file pertama yang disertakan dalam satu permintaan revisi.',
          severity: 'warning',
        });
      }
      if (key) {
        pendingRevisionFilesStore.set(key, next);
      }
      return next;
    });
    if (revFileInputRef.current) revFileInputRef.current.value = '';
  };

  const removeRevisionFile = (idx: number) => {
    const key = activeKeyRef.current;
    setRevisionFiles((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      if (key) {
        if (next.length > 0) {
          pendingRevisionFilesStore.set(key, next);
        } else {
          pendingRevisionFilesStore.delete(key);
        }
      }
      return next;
    });
  };

  const handleOpenRevisionConfirm = () => {
    if (checklist.length === 0 && !notes.trim() && revisionFiles.length === 0) {
      pushToast({
        title: 'Tambahkan catatan revisi',
        message: 'Mohon isi minimal 1 item checklist, catatan revisi, atau lampiran gambar/PDF.',
        severity: 'warning',
      });
      return;
    }
    if (revisionFiles.length > 0 && !hasDriveToken) {
      pushToast({
        title: 'Hubungkan Google Drive terlebih dahulu',
        message: 'Klik tombol "Hubungkan Drive" di atas untuk mengunggah file lampiran revisi ke Google Drive.',
        severity: 'warning',
      });
      return;
    }
    setConfirmDecision('REVISION');
  };

  const handleConfirm = async () => {
    if (!activeElement || !confirmDecision) return;
    if (revisionFiles.length > 0 && !hasDriveToken) {
      pushToast({
        title: 'Hubungkan Google Drive terlebih dahulu',
        message: 'Sesi Drive diperlukan untuk menyimpan lampiran gambar/PDF revisi.',
        severity: 'warning',
      });
      return;
    }
    const submittedElementId = activeElement.id;
    const submittedVersion = activeElement.currentVersion;
    const submittedDecision = confirmDecision;
    const submittedKey = makeDraftKey(stage, submittedElementId, selectedPeriod);
    setSubmitting(true);
    try {
      if (stage === 'PJK2') {
        await submitPjk2Decision({
          elementId: submittedElementId,
          decision: submittedDecision,
          checklist,
          notes,
          revisionFiles,
        });
      } else {
        await submitPlantHeadDecision({
          elementId: submittedElementId,
          decision: submittedDecision,
          checklist,
          notes,
          revisionFiles,
        });
      }
      clearReviewDraft(submittedKey);
      pendingRevisionFilesStore.delete(submittedKey);
      if (stage === 'PH' && submittedDecision === 'ACC') {
        const doneStampKey = makeStampKey(submittedElementId, submittedVersion, selectedPeriod);
        void deleteUnstampedPdfBackup(doneStampKey);
        updateStampedKeys((set) => {
          set.delete(doneStampKey);
        });
      }
      if (activeKeyRef.current === submittedKey) {
        setConfirmDecision(null);
        setChecklist([]);
        setNotes('');
        setRevisionFiles([]);
        setDraftSavedAt(null);
        if (revFileInputRef.current) revFileInputRef.current.value = '';
      }
    } catch (err) {
      let message =
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan ke Firestore.';
      if (message.includes('Missing or insufficient permissions')) {
        let pathHint = '';
        try {
          const parsed = JSON.parse(message) as { path?: string };
          if (parsed.path) pathHint = ` [${parsed.path}]`;
        } catch {
          // Ignore non-JSON error message
        }
        message = `Izin Firestore ditolak saat menyimpan keputusan${pathHint}. Pastikan peran aktif sesuai dan muat ulang halaman.`;
      }
      pushToast({
        title: 'Gagal memproses keputusan',
        message,
        severity: 'critical',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (queueElements.length === 0) {
    return (
      <div className="p-6 max-w-2xl mx-auto mt-8">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
          <h2 className="font-display text-base font-semibold text-slate-900">
            Tidak Ada Dokumen Menunggu Review {stage === 'PJK2' ? 'PJK2' : 'Plant Head'}
          </h2>
          <p className="text-xs text-slate-500">
            Seluruh elemen pada antrean {stage === 'PJK2' ? 'tahap 1 (PJK2)' : 'persetujuan akhir (Plant Head)'} telah selesai diproses.
          </p>
        </div>
      </div>
    );
  }

  const nextRenamedFile = activeElement
    ? buildApprovedFileName(activeElement.fileName, stage === 'PJK2' ? 'PJK2' : 'PH')
    : '';

  return (
    <div className="p-4 sm:p-6 max-w-[1440px] mx-auto space-y-4">
      {!isAuthorizedRole && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2.5 text-xs text-amber-900">
          <AlertCircle className="w-4 h-4 shrink-0 text-amber-700" />
          <span>
            Mode pengamatan. Tombol keputusan <strong>ACC</strong> dan <strong>Minta Revisi</strong> hanya aktif untuk peran{' '}
            <strong>{stage === 'PJK2' ? 'PJK2' : 'Plant Head'}</strong>.
          </span>
        </div>
      )}

      {/* Horizontal compact queue selector on mobile + side column on xl */}
      <div className="flex flex-col xl:flex-row gap-5 items-start">
        {/* Queue List (collapsible to left) */}
        {listCollapsed ? (
          <div className="w-full xl:w-12 shrink-0 xl:sticky xl:top-[84px]">
            <button
              type="button"
              onClick={() => setListCollapsed(false)}
              title={`Tampilkan antrean ${stage === 'PJK2' ? 'PJK2' : 'Plant Head'}`}
              aria-label={`Tampilkan antrean ${stage === 'PJK2' ? 'PJK2' : 'Plant Head'}`}
              className="w-full bg-white border border-[#E2E8F0] rounded-xl px-3 py-2.5 xl:px-0 xl:py-3 flex items-center justify-center gap-2 xl:flex-col text-slate-700 hover:bg-slate-50 hover:text-[#0B1426] transition-colors cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4 shrink-0" />
              <span className="text-xs font-medium xl:hidden">
                Tampilkan Antrean {stage === 'PJK2' ? 'PJK2' : 'Plant Head'} ({queueElements.length})
              </span>
              <span className="hidden xl:block font-mono text-[10px] font-semibold text-slate-500 tabular-nums">
                {queueElements.length}
              </span>
            </button>
          </div>
        ) : (
          <div className="w-full xl:w-[270px] shrink-0 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden xl:sticky xl:top-[84px]">
            <div className="p-3 border-b border-[#E2E8F0] space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-900">
                  Antrean {stage === 'PJK2' ? 'PJK2' : 'Plant Head'}{' '}
                  <span className="font-mono font-normal text-slate-500 tabular-nums">
                    ({queueElements.length})
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setListCollapsed(true)}
                  title="Minimize ke kiri"
                  aria-label="Minimize antrean ke kiri"
                  className="p-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari elemen (a.1.a)..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-slate-50 border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-sky-600"
                />
              </div>
            </div>

            <div className="max-h-[220px] xl:max-h-[600px] overflow-y-auto divide-y divide-slate-100">
              {queueElements.map((el) => {
                const selected = el.id === activeElement?.id;
                return (
                  <button
                    key={el.id}
                    type="button"
                    onClick={() => setSelectedElementId(el.id)}
                    className={`w-full text-left p-3 transition-colors cursor-pointer ${
                      selected ? 'bg-sky-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#0B1426]">{el.code}</span>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        v{el.currentVersion}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-800 line-clamp-2 leading-snug">
                      {el.title}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500 truncate">
                      {el.updatedBy} · {formatTimestampID(el.updatedAt)}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Center Word Viewer */}
        <div className="flex-1 w-full space-y-3 min-w-0">
          {activeElement && (
            <>
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#0B1426]">
                    {activeElement.code} · {activeElement.category}
                  </span>
                  <StatusText status={activeElement.status} compact />
                </div>
                <h2 className="mt-1 font-display text-base font-semibold text-slate-900">
                  {activeElement.title}
                </h2>
                {activeElement.adminNotes && (
                  <p className="mt-2 text-xs text-slate-700 bg-slate-50 rounded-lg px-3 py-2 border border-slate-100">
                    <strong>Catatan Admin:</strong> {activeElement.adminNotes}
                  </p>
                )}
              </div>

              <WordViewer
                element={activeElement}
                revisions={revisions}
                viewerRole={activeRole}
                maxHeightClass="h-[520px]"
                refreshKey={viewerRefreshKey}
              />
            </>
          )}
        </div>

        {/* Right Structured Checklist & Decision Panel */}
        <div
          className={`w-full shrink-0 space-y-4 ${
            stage === 'PH' ? 'xl:w-[404px]' : 'xl:w-[340px]'
          }`}
        >
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Checklist Revisi &amp; Catatan {stage === 'PJK2' ? 'PJK2' : 'Plant Head'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tambahkan item temuan spesifik agar Admin dapat menindaklanjuti dengan tepat.
              </p>
            </div>

            {/* Custom Checklist Item Input */}
            <div className="flex gap-2">
              <input
                type="text"
                disabled={!isAuthorizedRole}
                value={newItemText}
                onChange={(e) => setNewItemText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addChecklistItem(newItemText);
                  }
                }}
                placeholder="Tulis item checklist baru..."
                className="flex-1 min-w-0 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600 disabled:bg-slate-50"
              />
              <button
                type="button"
                disabled={!isAuthorizedRole || !newItemText.trim()}
                onClick={() => addChecklistItem(newItemText)}
                className="px-3 py-2 text-xs font-medium text-white bg-[#0B1426] rounded-lg hover:bg-[#172540] cursor-pointer disabled:opacity-45 whitespace-nowrap"
              >
                Tambah
              </button>
            </div>

            {/* Checklist Items */}
            <div className="space-y-1.5 max-h-[200px] overflow-y-auto">
              {checklist.length === 0 ? (
                <p className="text-xs text-slate-400 py-2">
                  Belum ada item revisi ditambahkan.
                </p>
              ) : (
                checklist.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-100"
                  >
                    <button
                      type="button"
                      disabled={!isAuthorizedRole}
                      onClick={() => toggleItem(item.id)}
                      className="flex items-start gap-2 text-left text-xs text-slate-800 cursor-pointer flex-1 min-w-0"
                    >
                      {item.completed ? (
                        <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <span className={item.completed ? 'line-through text-slate-400' : ''}>
                        {item.text}
                      </span>
                    </button>
                    {isAuthorizedRole && (
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        className="text-slate-400 hover:text-rose-600 p-0.5 cursor-pointer shrink-0"
                        aria-label="Hapus item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Reviewer Free-Text Notes (auto-saved per element) */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="text-xs font-medium text-slate-700">
                  Catatan Pemeriksa
                </label>
                <div className="flex items-center gap-2 text-[10px]">
                  {draftSavedAt && (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                      <Check className="w-3 h-3" />
                      Tersimpan otomatis
                    </span>
                  )}
                  <span className="text-slate-400 tabular-nums">{notes.length}/3000</span>
                </div>
              </div>
              <textarea
                rows={3}
                disabled={!isAuthorizedRole}
                value={notes}
                onChange={(e) => {
                  const val = e.target.value;
                  setNotes(val);
                  persistDraftNow(val, checklist);
                }}
                maxLength={3000}
                placeholder="Tuliskan evaluasi teknis, poin koreksi, atau keterangan persetujuan..."
                className="w-full px-3 py-2 text-xs leading-relaxed border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600 disabled:bg-slate-50"
              />
            </div>

            {/* Multi-file Revision Evidence Upload (Images / PDF) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-700">
                  Upload File Bagian Revisi (Gambar / PDF)
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {revisionFiles.length} / 15 file
                </span>
              </div>

              <input
                ref={revFileInputRef}
                type="file"
                multiple
                accept=".pdf,application/pdf,image/*"
                className="hidden"
                onChange={(e) => handleAddRevisionFiles(e.target.files)}
              />

              <button
                type="button"
                disabled={!isAuthorizedRole || submitting}
                onClick={() => revFileInputRef.current?.click()}
                className="w-full border border-dashed border-slate-300 bg-slate-50/70 hover:bg-slate-100/80 rounded-lg px-3 py-3 flex items-center justify-center gap-2 text-xs font-medium text-slate-700 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Paperclip className="w-3.5 h-3.5 text-[#0B1426]" />
                <span>Pilih Gambar atau PDF (bisa lebih dari 1)</span>
              </button>

              {activeElement && (
                <p className="text-[10px] text-slate-400 leading-snug">
                  Tujuan Drive:{' '}
                  <span className="font-mono text-slate-500">
                    {driveVaultRootName} /{' '}
                    {stage === 'PJK2' ? DRIVE_REVIEW_PJK2_FOLDER_NAME : DRIVE_REVIEW_PH_FOLDER_NAME} /{' '}
                    {getElementFolderSpec(activeElement.number).folderName}
                  </span>
                </p>
              )}

              {revisionFiles.length > 0 && (
                <ul className="space-y-1.5 max-h-[160px] overflow-y-auto pt-1">
                  {revisionFiles.map((file, idx) => {
                    const isImage = file.type.startsWith('image/');
                    return (
                      <li
                        key={`${file.name}_${file.size}_${idx}`}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-[#E2E8F0] text-xs"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          {isImage ? (
                            <ImageIcon className="w-3.5 h-3.5 text-[#0B1426] shrink-0" />
                          ) : (
                            <FileText className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                          )}
                          <span className="truncate text-slate-800">{file.name}</span>
                          <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                            {Math.max(1, Math.round(file.size / 1024))} KB
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => removeRevisionFile(idx)}
                          className="text-slate-400 hover:text-rose-600 p-0.5 cursor-pointer shrink-0"
                          aria-label={`Hapus ${file.name}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Decision CTA Buttons */}
            {stage === 'PH' ? (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    disabled={!isAuthorizedRole || submitting || loadingStampSource}
                    onClick={handleOpenRevisionConfirm}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 px-2.5 py-2.5 text-[11px] font-medium text-rose-800 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-lg transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                    Minta Revisi
                  </button>
                  <button
                    type="button"
                    disabled={!isAuthorizedRole || submitting || loadingStampSource}
                    onClick={() => void handleOpenStampModal()}
                    title={
                      isPhStamped
                        ? 'Stempel sudah diterapkan — klik untuk atur ulang posisi'
                        : 'Bubuhkan stempel REVIEWED Plant Head di samping logo ESDM'
                    }
                    className={`inline-flex flex-1 items-center justify-center gap-1.5 px-2.5 py-2.5 text-[11px] font-medium rounded-lg transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap border ${
                      isPhStamped
                        ? 'text-emerald-800 bg-emerald-50 border-emerald-300 hover:bg-emerald-100'
                        : 'text-[#0B1426] bg-slate-50 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {loadingStampSource ? (
                      <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                    ) : isPhStamped ? (
                      <Check className="w-3.5 h-3.5 shrink-0 text-emerald-700" />
                    ) : (
                      <Stamp className="w-3.5 h-3.5 shrink-0" />
                    )}
                    Berikan Stempel
                  </button>
                  <button
                    type="button"
                    disabled={!isAuthorizedRole || submitting || !isPhStamped}
                    onClick={() => setConfirmDecision('ACC')}
                    title={
                      !isPhStamped
                        ? 'Berikan stempel terlebih dahulu untuk mengaktifkan tombol ACC by PH'
                        : 'Setujui dan kunci dokumen sebagai arsip final'
                    }
                    className="inline-flex flex-1 items-center justify-center gap-1.5 px-2.5 py-2.5 text-[11px] font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ACC by PH
                  </button>
                </div>
                {!isPhStamped && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200/80 rounded-md px-2.5 py-1.5 leading-snug">
                    Berikan stempel terlebih dahulu untuk mengaktifkan tombol ACC by PH.
                  </p>
                )}
              </div>
            ) : (
              <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={!isAuthorizedRole || submitting}
                  onClick={handleOpenRevisionConfirm}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-rose-800 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-lg transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <XCircle className="w-4 h-4" />
                  Minta Revisi
                </button>
                <button
                  type="button"
                  disabled={!isAuthorizedRole || submitting}
                  onClick={() => setConfirmDecision('ACC')}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  ACC by PJK2
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      {activeElement && (
        <ConfirmModal
          open={confirmDecision !== null}
          title={
            confirmDecision === 'ACC'
              ? `Konfirmasi ACC by ${stage === 'PJK2' ? 'PJK2' : 'PH'}?`
              : `Konfirmasi Permintaan Revisi (${stage === 'PJK2' ? 'PJK2' : 'Plant Head'})?`
          }
          description={
            confirmDecision === 'ACC'
              ? stage === 'PJK2'
                ? 'File di Google Drive akan di-rename otomatis menambahkan "- ACC by PJK2" dan diteruskan ke Plant Head untuk persetujuan akhir.'
                : 'File di Google Drive akan di-rename otomatis menambahkan "- ACC by PH", dokumen dikunci permanen sebagai arsip final, dan notifikasi dikirim ke Admin & PJK2.'
              : 'Status elemen akan diubah ke Perlu Revisi, hitungan siklus revisi bertambah 1, dan alert prioritas dikirim ke Admin.'
          }
          detailItems={[
            { label: 'Elemen', value: `${activeElement.code} — ${activeElement.title}` },
            {
              label: confirmDecision === 'ACC' ? 'Nama File Baru' : 'Item Checklist',
              value:
                confirmDecision === 'ACC'
                  ? nextRenamedFile
                  : `${checklist.length} item (${checklist.filter((c) => !c.completed).length} belum selesai)`,
            },
            ...(revisionFiles.length > 0
              ? [
                  {
                    label: 'Lampiran File Revisi',
                    value: `${revisionFiles.length} file (${stage === 'PJK2' ? DRIVE_REVIEW_PJK2_FOLDER_NAME : DRIVE_REVIEW_PH_FOLDER_NAME})`,
                  },
                ]
              : []),
          ]}
          confirmLabel={
            confirmDecision === 'ACC'
              ? `Ya, ACC by ${stage === 'PJK2' ? 'PJK2' : 'PH'}`
              : 'Kirim Permintaan Revisi'
          }
          tone={confirmDecision === 'ACC' ? 'success' : 'danger'}
          loading={submitting}
          onConfirm={handleConfirm}
          onCancel={() => setConfirmDecision(null)}
        />
      )}

      {/* Plant Head Stamp Placement Modal */}
      {stage === 'PH' && activeElement && (
        <StampPreviewModal
          open={stampModalOpen}
          fileName={activeElement.fileName}
          pdfBlob={stampSourceBlob}
          applying={applyingStamp}
          onConfirm={handleApplyStamp}
          onCancel={() => {
            if (!applyingStamp) setStampModalOpen(false);
          }}
        />
      )}
    </div>
  );
};
