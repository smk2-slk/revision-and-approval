import { Smk2Element, STATUS_META } from '../types/smk2';

/**
 * Strips any extension (.pdf/.docx), ACC suffix, and trailing _revN suffix to obtain the canonical base stem.
 */
export function stripFilenameSuffixes(fileName: string): string {
  const withoutExt = fileName.replace(/\.(pdf|docx)$/i, '');
  const withoutAcc = withoutExt
    .replace(/\s*-\s*ACC by PJK2$/i, '')
    .replace(/\s*-\s*ACC by PH$/i, '');
  const withoutRev = withoutAcc.replace(/_rev\d+$/i, '');
  return withoutRev.trim().replace(/\s+/g, '_') || 'SMK2_Lampiran';
}

/**
 * Builds the next versioned PDF filename on upload without silently overwriting history.
 * - First upload (version 1): `<base>.pdf`
 * - Subsequent revisions (rev 1, rev 2, ...): `<base>_rev1.pdf`, `<base>_rev2.pdf`
 */
export function buildVersionedFileName(baseFileName: string, versionNumber: number): string {
  const cleanBase = stripFilenameSuffixes(baseFileName);
  if (versionNumber <= 1) {
    return `${cleanBase}.pdf`;
  }
  const revIndex = versionNumber - 1;
  return `${cleanBase}_rev${revIndex}.pdf`;
}

/**
 * Appends ` - ACC by PJK2` or ` - ACC by PH` while enforcing `.pdf` extension.
 */
export function buildApprovedFileName(fileName: string, approver: 'PJK2' | 'PH'): string {
  const withoutExt = fileName
    .replace(/\.(pdf|docx)$/i, '')
    .replace(/\s*-\s*ACC by PJK2$/i, '')
    .replace(/\s*-\s*ACC by PH$/i, '')
    .trim();
  return `${withoutExt} - ACC by ${approver}.pdf`;
}

export function sanitizeBaseName(input: string): string {
  return input
    .trim()
    .replace(/[^a-zA-Z0-9_\-\s]/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 120);
}

export function formatTimestampID(iso?: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatShortDateID(iso?: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatRelativeTimeID(iso?: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  if (Number.isNaN(diffMs)) return '—';
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Baru saja';
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay} hari lalu`;
  return formatShortDateID(iso);
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function exportElementsToCsv(elements: Smk2Element[], period?: string): void {
  const headers = [
    'Elemen',
    'No',
    'Elemen (A–E)',
    'Deskripsi Elemen',
    'Dasar Hukum',
    'Status',
    'Versi',
    'Nama File',
    'Revisi PJK2',
    'Revisi PH',
    'ACC PJK2 Oleh',
    'ACC Final Oleh',
    'Terkunci',
    'Terakhir Diperbarui',
  ];

  const escapeCsv = (val: string | number | boolean | undefined): string => {
    const str = String(val ?? '');
    if (str.includes('"') || str.includes(',') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = elements.map((el) =>
    [
      el.code,
      el.number,
      el.category,
      el.title,
      el.legalBasis,
      STATUS_META[el.status].label,
      el.currentVersion === 0 ? 'Draf' : `v${el.currentVersion}`,
      el.fileName,
      el.pjk2RevCount,
      el.phRevCount,
      el.pjk2ApprovedBy || '',
      el.finalApprovedBy || '',
      el.locked ? 'Ya' : 'Tidak',
      formatTimestampID(el.updatedAt),
    ]
      .map(escapeCsv)
      .join(',')
  );

  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const periodTag = period ? `_${period}` : '';
  link.download = `Rekap_SMK2${periodTag}_${elements.length}_Elemen_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
