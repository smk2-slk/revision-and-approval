export enum ElementStatus {
  DRAFT_ATTACHMENT = 'DRAFT_ATTACHMENT',
  PENDING_PJK2_REVIEW = 'PENDING_PJK2_REVIEW',
  REVISION_REQUIRED_PJK2 = 'REVISION_REQUIRED_PJK2',
  PENDING_PH_REVIEW = 'PENDING_PH_REVIEW',
  REVISION_REQUIRED_PH = 'REVISION_REQUIRED_PH',
  APPROVED_FINAL = 'APPROVED_FINAL',
}

export enum UserRole {
  ADMIN = 'ADMIN',
  PJK2 = 'PJK2',
  PLANT_HEAD = 'PLANT_HEAD',
}

export type NavTab =
  | 'dashboard'
  | 'edit_lampiran'
  | 'review_pjk2'
  | 'review_ph'
  | 'revisi_riwayat'
  | 'arsip_acc';

export type DriveMode = 'live';

export type AppMode = 'live';

export interface ChecklistItem {
  id: string;
  text: string;
  completed: boolean;
  createdByRole: UserRole;
  createdByName: string;
  createdAt: string;
}

export interface Smk2Element {
  id: string; // SMK2-01 .. SMK2-XX (up to 97)
  number: number; // 1 .. 97
  code: string; // SMK2-01 .. SMK2-XX (up to 97)
  title: string;
  category: string;
  pillarIndex: number; // 1 .. 5
  legalBasis: string;
  status: ElementStatus;
  currentVersion: number; // 0 for initial draft before upload, 1+ after uploads
  pjk2RevCount: number;
  phRevCount: number;
  driveFileId?: string;
  webViewLink?: string;
  fileName: string;
  baseFileName: string;
  previewUrl?: string;
  attachmentSummary: string;
  adminNotes?: string;
  pjk2ApprovedAt?: string;
  pjk2ApprovedBy?: string;
  finalApprovedAt?: string;
  finalApprovedBy?: string;
  locked: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface RevisionAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  driveFileId: string;
  webViewLink: string;
  previewUrl: string;
  uploadedAt: string;
}

export interface ElementRevision {
  id: string;
  elementId: string;
  versionNumber: number;
  versionLabel: string;
  fileName: string;
  driveFileId?: string;
  webViewLink?: string;
  previewUrl?: string;
  uploadedBy: string;
  uploadedByUid: string;
  uploadedAt: string;
  checklist: ChecklistItem[];
  reviewerNotes: string;
  reviewerRole: UserRole;
  decision: 'UPLOADED' | 'REVISION_REQUESTED' | 'ACC_BY_PJK2' | 'ACC_BY_PH';
  attachments?: RevisionAttachment[];
}

export interface PortalNotification {
  id: string;
  targetRole: UserRole;
  elementId: string;
  title: string;
  message: string;
  readBy: string[];
  severity: 'info' | 'warning' | 'success' | 'critical';
  createdByUid: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  elementId: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  previousStatus: ElementStatus | 'NONE';
  nextStatus: ElementStatus;
  fileName?: string;
  note?: string;
  timestamp: string;
}

export interface PortalSettings {
  driveMode: DriveMode;
  sharedDriveId: string;
  folderDraftId: string;
  folderPjk2Id: string;
  folderPhId: string;
  folderFinalId: string;
  driveProxyUrl: string;
  webhookUrl: string;
  autoNotifyEmail: boolean;
  updatedAt: string;
  updatedBy: string;
}

export const OWNER_ADMIN_EMAIL = 'smk2.slk@gmail.com';
export const OWNER_ADMIN_EMAILS = ['smk2.slk@gmail.com', 'miqbalsyachjaya@gmail.com'] as const;

export function isOwnerAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  return (OWNER_ADMIN_EMAILS as readonly string[]).includes(clean);
}

export const DEFAULT_PERIOD = '2026';
export const DEFAULT_PERIOD_YEARS: string[] = ['2026', '2027', '2028'];

export interface Smk2Period {
  id: string; // e.g. '2026', '2027'
  year: string; // 4-digit year string
  label: string; // e.g. 'Periode 2026'
  createdAt: string;
  createdBy: string;
}

export interface AllowedEmailEntry {
  id: string; // sha256 lowercase hex of normalized email
  email: string; // normalized lowercase email
  name: string;
  role: UserRole;
  active: boolean;
  notes?: string;
  accessPassHash?: string; // optional per-email salted SHA-256 hash (`salt:hash`)
  addedByUid: string;
  addedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface AccessPasswordConfig {
  adminHash?: string; // salted SHA-256 hash for Admin SMK2 & Panel Admin Akses
  pjk2Hash?: string; // salted SHA-256 hash for PJK2
  phHash?: string; // salted SHA-256 hash for Plant Head
  updatedAt: string;
  updatedBy: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  sidebarCollapsed?: boolean;
  photoURL?: string;
}

export interface DriveVersionItem {
  id: string;
  modifiedTime: string;
  lastModifyingUser?: string;
  originalFilename?: string;
  size?: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'success' | 'critical';
  elementId?: string;
}

export const STATUS_META: Record<
  ElementStatus,
  {
    label: string;
    shortLabel: string;
    description: string;
    textColor: string;
    dotColor: string;
    bgColor: string;
    borderColor: string;
  }
> = {
  [ElementStatus.DRAFT_ATTACHMENT]: {
    label: 'Draf Lampiran',
    shortLabel: 'Draf',
    description: 'Menunggu Admin menyiapkan dan mengunggah dokumen PDF (.pdf) ke Google Drive',
    textColor: 'text-slate-700',
    dotColor: 'bg-slate-400',
    bgColor: 'bg-slate-100',
    borderColor: 'border-slate-200',
  },
  [ElementStatus.PENDING_PJK2_REVIEW]: {
    label: 'Menunggu Review PJK2',
    shortLabel: 'Review PJK2',
    description: 'Dokumen telah diunggah dan sedang dalam antrean pemeriksaan PJK2',
    textColor: 'text-amber-800',
    dotColor: 'bg-amber-500',
    bgColor: 'bg-amber-50',
    borderColor: 'border-amber-200',
  },
  [ElementStatus.REVISION_REQUIRED_PJK2]: {
    label: 'Revisi Diminta (PJK2)',
    shortLabel: 'Revisi PJK2',
    description: 'Perlu perbaikan lampiran sesuai catatan & checklist dari PJK2',
    textColor: 'text-rose-800',
    dotColor: 'bg-rose-600',
    bgColor: 'bg-rose-50',
    borderColor: 'border-rose-200',
  },
  [ElementStatus.PENDING_PH_REVIEW]: {
    label: 'Menunggu Review Plant Head',
    shortLabel: 'Review PH',
    description: 'Telah ACC by PJK2, menunggu pemeriksaan akhir Plant Head',
    textColor: 'text-sky-800',
    dotColor: 'bg-sky-600',
    bgColor: 'bg-sky-50',
    borderColor: 'border-sky-200',
  },
  [ElementStatus.REVISION_REQUIRED_PH]: {
    label: 'Revisi Diminta (Plant Head)',
    shortLabel: 'Revisi PH',
    description: 'Perlu perbaikan lampiran sesuai catatan & checklist dari Plant Head',
    textColor: 'text-orange-800',
    dotColor: 'bg-orange-600',
    bgColor: 'bg-orange-50',
    borderColor: 'border-orange-200',
  },
  [ElementStatus.APPROVED_FINAL]: {
    label: 'ACC Final (Terkunci)',
    shortLabel: 'ACC Final',
    description: 'Disetujui akhir oleh Plant Head (ACC by PH) dan diarsipkan permanen',
    textColor: 'text-emerald-800',
    dotColor: 'bg-emerald-600',
    bgColor: 'bg-emerald-50',
    borderColor: 'border-emerald-200',
  },
};

export const ROLE_META: Record<
  UserRole,
  { label: string; shortLabel: string; description: string }
> = {
  [UserRole.ADMIN]: {
    label: 'Admin SMK2',
    shortLabel: 'Admin',
    description: 'Pantau progres & catatan revisi, unggah file laporan PDF (.pdf) ke Google Drive',
  },
  [UserRole.PJK2]: {
    label: 'PJK2',
    shortLabel: 'PJK2',
    description: 'Penanggung Jawab Keselamatan Ketenagalistrikan — review tahap 1 & checklist revisi',
  },
  [UserRole.PLANT_HEAD]: {
    label: 'Plant Head',
    shortLabel: 'Plant Head',
    description: 'Persetujuan akhir (ACC by PH) dan penguncian dokumen final',
  },
};

export interface PortalIdentity {
  id: 'admin_smk2' | 'pjk2' | 'plant_head';
  role: UserRole;
  personName: string;
  displayName: string;
  roleLabel: string;
  description: string;
}

export const PORTAL_IDENTITIES: PortalIdentity[] = [
  {
    id: 'admin_smk2',
    role: UserRole.ADMIN,
    personName: 'Admin SMK2',
    displayName: 'Admin SMK2',
    roleLabel: 'Admin SMK2',
    description: 'Pantau progres, kelola catatan, serta unggah/hapus PDF ke Google Drive',
  },
  {
    id: 'pjk2',
    role: UserRole.PJK2,
    personName: 'PJK2',
    displayName: 'PJK2',
    roleLabel: 'PJK2',
    description: 'Pemeriksaan tahap 1 & checklist revisi teknis',
  },
  {
    id: 'plant_head',
    role: UserRole.PLANT_HEAD,
    personName: 'Plant Head',
    displayName: 'Plant Head',
    roleLabel: 'Plant Head',
    description: 'Persetujuan akhir (ACC by PH) & penguncian dokumen final',
  },
];

export const PRESET_CHECKLIST_ITEMS: string[] = [
  'Update dasar hukum & regulasi terbaru',
  'Perbaiki lampiran foto & keterangan lapangan',
  'Sesuaikan tanggal bukti & nomor dokumen',
  'Lengkapi tanda tangan pengesahan pimpinan',
  'Rapikan penomoran tabel & daftar isi lampiran',
  'Tambahkan bukti daftar hadir sosialisasi / inspeksi',
];
