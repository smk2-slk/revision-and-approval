import {
  AuditLogEntry,
  ElementRevision,
  ElementStatus,
  PortalNotification,
  PortalSettings,
  Smk2Element,
  UserRole,
} from '../types/smk2';

export interface PillarMeta {
  index: number;
  letter: 'A' | 'B' | 'C' | 'D' | 'E';
  name: string;
  range: string;
  legalRef: string;
}

// Full 97 official SMK2 audit elements aligned with kriteria_dan_penilaian_smk2.pdf
export const TOTAL_ELEMENTS = 97;

export const SMK2_PILLARS: PillarMeta[] = [
  { index: 1, letter: 'A', name: 'Elemen A — Penetapan Kebijakan K2', range: 'a.1.a – a.4.h', legalRef: 'Elemen 1 (Max Score 10) · Permen ESDM 10/2021' },
  { index: 2, letter: 'B', name: 'Elemen B — Organisasi & Kewenangan SMK2', range: 'b.1.a – b.2.i', legalRef: 'Elemen 2 (Max Score 10) · Permen ESDM 10/2021' },
  { index: 3, letter: 'C', name: 'Elemen C — Perencanaan Pemenuhan Kebijakan K2', range: 'c.1.a – c.4.c', legalRef: 'Elemen 3 (Max Score 10) · Permen ESDM 10/2021' },
  { index: 4, letter: 'D', name: 'Elemen D — Pelaksanaan Kebijakan K2', range: 'd.1.a – d.10.a', legalRef: 'Elemen 4 (Max Score 60) · Permen ESDM 10/2021' },
  { index: 5, letter: 'E', name: 'Elemen E — Evaluasi & Tindak Lanjut K2', range: 'e.1.a – e.6.a', legalRef: 'Elemen 5 (Max Score 10) · Permen ESDM 10/2021' },
];

// All 97 authentic SMK2 audit element titles extracted verbatim from kriteria_dan_penilaian_smk2.pdf
// (Active count controlled by TOTAL_ELEMENTS above)
const ELEMENT_TITLES: string[] = [
  // Elemen A (1–17): Penetapan Kebijakan Badan Usaha terkait Keselamatan Ketenagalistrikan
  'elemen a.1.a | Strategi Badan Usaha yang sesuai dengan Ketentuan Peraturan Perundang-undangan Keselamatan Ketenagalistrikan',
  'elemen a.1.b | Menguraikan visi, misi, dan tujuan Badan Usaha terkait Keselamatan Ketenagalistrikan',
  'elemen a.1.c | Mewujudkan komitmen untuk mendorong keterlibatan pekerja dalam penerapan Keselamatan Ketenagalistrikan',
  'elemen a.2.a | Mendukung strategi manajemen',
  'elemen a.2.b | Mendukung tujuan Keselamatan Ketenagalistrikan',
  'elemen a.2.c | Memenuhi persyaratan umum Keselamatan Ketenagalistrikan untuk Instalasi Penyediaan Tenaga Listrik dan memenuhi ketentuan SNI sesuai dengan peraturan perundang-undangan di bidang ketenagalistrikan untuk Instalasi Pemanfaatan Tenaga Listrik dan peralatan dan pemanfaat tenaga listrik',
  'elemen a.2.d | Memenuhi ketentuan pedoman penerapan SMK2',
  'elemen a.3.a | Bersifat dinamis dan dapat ditinjau ulang secara berkala',
  'elemen a.3.b | Sesuai dengan strategi perubahan Badan Usaha dan ketentuan peraturan perundang-undangan',
  'elemen a.4.a | Sistem dokumentasi memuat tugas dan tindakan yang diperlukan untuk mewujudkan Keselamatan Ketenagalistrikan',
  'elemen a.4.b | Sistem dokumentasi memuat pembagian tanggung jawab dan kewenangan untuk mewujudkan Keselamatan Ketenagalistrikan',
  'elemen a.4.c | Sistem dokumentasi memuat sistem pendukung dan jangka waktu untuk mewujudkan Keselamatan Ketenagalistrikan',
  'elemen a.4.d | Sistem dokumentasi memuat tata cara pengendalian dokumen dan rekaman Keselamatan Ketenagalistrikan',
  'elemen a.4.e | Sistem dokumentasi memuat identifikasi dan mitigasi risiko',
  'elemen a.4.f | Sistem komunikasi memuat disosialisasikan kepada seluruh pekerja bidang ketenagalistrikan, tamu, Badan Usaha jasa penunjang ketenagalistrikan, pemasok, dan/atau pelanggan',
  'elemen a.4.g | Sistem komunikasi memuat melibatkan pemangku kepentingan dalam penyusunan',
  'elemen a.4.h | Sistem komunikasi memuat mengatur penyampaian informasi mengenai penerapan',

  // Elemen B (18–30): Penetapan Organisasi, dan Kewenangan SMK2
  'elemen b.1.a | Memiliki PJBU',
  'elemen b.1.b | Memiliki PJK2',
  'elemen b.1.c | Memiliki teknisi Keselamatan Ketenagalistrikan atau analis Keselamatan Ketenagalistrikan',
  'elemen b.1.d | Memiliki tim tanggap darurat',
  'elemen b.2.a | PJBU memiliki kewenangan menetapkan kebijakan terkait penerapan Keselamatan Ketenagalistrikan dalam organisasi',
  'elemen b.2.b | PJBU memiliki kewenangan menunjuk dan menetapkan PJK2',
  'elemen b.2.c | PJK2 memiliki tugas melaksanakan kebijakan terkait penerapan Keselamatan Ketenagalistrikan',
  'elemen b.2.d | PJK2 memiliki tugas menyeleksi dan menempatkan personel',
  'elemen b.2.e | PJK2 memiliki tugas menyelenggarakan dan melaksanakan pendidikan dan pelatihan terkait Keselamatan Ketenagalistrikan',
  'elemen b.2.f | PJK2 memiliki tugas menyusun, menetapkan, dan menerapkan komunikasi Keselamatan Ketenagalistrikan',
  'elemen b.2.g | PJK2 memiliki tugas mengelola administrasi Keselamatan Ketenagalistrikan',
  'elemen b.2.h | PJK2 memiliki tugas menyusun, menerapkan, dan mendokumentasikan partisipasi, konsultasi, motivasi, dan kesadaran penerapan Keselamatan Ketenagalistrikan',
  'elemen b.2.i | PJK2 memiliki tugas mengumpulkan dan menganalisis data serta mencatat rincian dari setiap kejadian yang terkait penerapan Keselamatan Ketenagalistrikan',

  // Elemen C (31–48): Perencanaan Pemenuhan Kebijakan Keselamatan Ketenagalistrikan
  'elemen c.1.a | Pemilik Instalasi Tenaga Listrik harus menginventarisasi dan membuat daftar yang menjelaskan telah dipenuhi dan dipatuhinya ketentuan peraturan perundang-undangan dan persyaratan lain yang terkait di tingkat lokal, nasional, regional, dan internasional',
  'elemen c.2.a | Identifikasi potensi bahaya, penilaian, dan pengendalian risiko',
  'elemen c.2.b | Perbandingan penerapan Keselamatan Ketenagalistrikan dengan Badan Usaha ketenagalistrikan lain dan/atau sektor lain yang lebih baik',
  'elemen c.2.c | Peninjauan sebab akibat kejadian yang membahayakan',
  'elemen c.2.d | Kompensasi dan gangguan serta hasil penilaian sebelumnya yang berkaitan dengan Keselamatan Ketenagalistrikan',
  'elemen c.2.e | Penilaian efisiensi dan efektivitas sumber daya yang disediakan',
  'elemen c.3.a | Penyusunan program SMK2 dibuat berdasarkan peraturan perundang-undangan dan persyaratan lainnya yang terkait',
  'elemen c.3.b | Penyusunan program SMK2 dibuat berdasarkan skala prioritas berdasarkan tingkat risiko',
  'elemen c.3.c | Penyusunan program SMK2 dibuat berdasarkan upaya pengendalian risiko',
  'elemen c.3.d | Penyusunan program SMK2 dibuat berdasarkan tersedianya sumber daya',
  'elemen c.3.e | Penyusunan program SMK2 dibuat berdasarkan jangka waktu pelaksanaan',
  'elemen c.3.f | Penyusunan program SMK2 dibuat berdasarkan permasalahan terkait penerapan Keselamatan Ketenagalistrikan',
  'elemen c.3.g | Penyusunan program SMK2 dibuat berdasarkan hasil kinerja',
  'elemen c.3.h | Penyusunan program SMK2 dibuat berdasarkan pengukuran dan indikator pencapaian yang ditetapkan',
  'elemen c.3.i | Penyusunan program SMK2 dibuat berdasarkan sistem pertanggungjawaban sesuai dengan fungsi dan tingkat manajemen Badan Usaha',
  'elemen c.4.a | Rencana kerja dan anggaran tahunan SMK2 dibuat berdasarkan pemenuhan terhadap peraturan perundang-undangan dan persyaratan lainnya yang terkait',
  'elemen c.4.b | Rencana kerja dan anggaran tahunan SMK2 dibuat berdasarkan skala prioritas sasaran dan program SMK2',
  'elemen c.4.c | Rencana kerja dan anggaran tahunan SMK2 dibuat berdasarkan kebutuhan untuk perbaikan dan peningkatan SMK2 yang berkelanjutan',

  // Elemen D (49–91): Pelaksanaan Kebijakan Keselamatan Ketenagalistrikan
  'elemen d.1.a | Melaksanakan analisis tingkat kekritisan (criticality level) peralatan',
  'elemen d.1.b | Melaksanakan identifikasi mode kerusakan atau kegagalan operasi peralatan kritis (critical part) Instalasi Tenaga Listrik',
  'elemen d.1.c | Melaksanakan analisis dampak kerusakan atau kegagalan operasi',
  'elemen d.1.d | Melaksanakan penentuan prioritas pelaksanaan pemeliharaan peralatan',
  'elemen d.1.e | Melaksanakan perencanaan pemeliharaan peralatan dengan bantuan decision support system',
  'elemen d.1.f | Melaksanakan pemeliharaan peralatan untuk mengatasi gangguan keandalan operasi Instalasi Tenaga Listrik',
  'elemen d.2.a | Mengidentifikasi pekerjaan yang dilaksanakan oleh pihak ketiga',
  'elemen d.2.b | Mendokumentasikan pekerjaan yang dilaksanakan oleh pihak ketiga',
  'elemen d.2.c | Memantau aktivitas yang dilaksanakan pihak ketiga',
  'elemen d.2.d | Mengomunikasikan potensi risiko bahaya',
  'elemen d.2.e | Melakukan evaluasi terhadap pekerjaan yang dilaksanakan oleh pihak ketiga',
  'elemen d.3.a | Penyusunan rencana kebutuhan sumber daya manusia untuk penerapan SMK2',
  'elemen d.3.b | Identifikasi kompetensi yang dibutuhkan dalam rangka penerapan SMK2',
  'elemen d.3.c | Pendidikan dan pelatihan yang terkait Keselamatan Ketenagalistrikan',
  'elemen d.3.d | Penyusunan dan penerapan standar operasional prosedur (SOP) Keselamatan Ketenagalistrikan',
  'elemen d.4.a | Penetapan konteks risiko Instalasi Tenaga Listrik',
  'elemen d.4.b | Identifikasi dan klasifikasi risiko dalam pengelolaan Keselamatan Ketenagalistrikan',
  'elemen d.4.c | Analisis dan penilaian tingkat risiko',
  'elemen d.4.d | Mitigasi pengendalian risiko',
  'elemen d.4.e | Evaluasi dan perbaikan pengelolaan Keselamatan Ketenagalistrikan secara berkala',
  'elemen d.5.a | Menyusun prosedur penanggulangan kondisi darurat yang mempertimbangkan analisis atau hasil identifikasi risiko yang terkait penerapan Keselamatan Ketenagalistrikan',
  'elemen d.5.b | Mengidentifikasi potensi gangguan pada peralatan kritis yang dapat mengganggu keandalan operasi atau menyebabkan kerusakan yang membahayakan',
  'elemen d.5.c | Menjalin kerja sama dengan pihak lain yang terkait untuk tindakan yang paling sesuai apabila terjadi kondisi darurat',
  'elemen d.5.d | Melakukan investigasi apabila terjadi kegagalan atau kecelakaan',
  'elemen d.5.e | Membuat laporan tertulis apabila terjadi kegagalan atau kecelakaan',
  'elemen d.6.a | Melakukan kajian dan identifikasi risiko sebelum perubahan ditetapkan',
  'elemen d.6.b | Melakukan revisi struktur organisasi dan tugas',
  'elemen d.6.c | Melakukan revisi kebijakan manajemen aset, strategi, tujuan, dan rencana',
  'elemen d.6.d | Melakukan revisi proses dan prosedur manajemen aset',
  'elemen d.6.e | Pemutakhiran aset, sistem, atau teknologi',
  'elemen d.6.f | Identifikasi stakeholder',
  'elemen d.7.a | Kelayakan informasi harus disahkan oleh manajemen sebelum diterapkan',
  'elemen d.7.b | Informasi harus dipelihara dan dikaji secara berkala atau dapat direvisi',
  'elemen d.7.c | Informasi yang sudah tidak digunakan harus ditarik',
  'elemen d.7.d | Penyimpanan informasi harus dikelola untuk kumpulan pengetahuan',
  'elemen d.7.e | Informasi harus tersimpan dalam bentuk elektronik sehingga dapat dibuka kembali jika diperlukan',
  'elemen d.8.a | Penerapan SMK2 pada seluruh siklus proses organisasi yang meliputi kegiatan operasi, pemeliharaan, pengujian, penggunaan, serta pemindahan dan pembuangan aset',
  'elemen d.8.b | Pemilik Instalasi Tenaga Listrik harus yakin bahwa peralatan dan fasilitas dipelihara secara baik dan dikalibrasi',
  'elemen d.8.c | Pemilik Instalasi Tenaga Listrik harus membangun dan menjaga proses dan prosedur penerapan SMK2 agar sesuai rencana dan fungsinya',
  'elemen d.8.d | SMK2 harus dapat terpantau dan terukur unjuk kerja atau kondisinya',
  'elemen d.9.a | Melaksanakan ketentuan yang diatur dalam Persyaratan Umum Keselamatan Ketenagalistrikan dan SNI sesuai dengan peraturan perundang-undangan di bidang ketenagalistrikan',
  'elemen d.9.b | Melaksanakan ketentuan yang diatur dalam pedoman penerapan Keselamatan Ketenagalistrikan',
  'elemen d.10.a | Melaksanakan dokumentasi pelaksanaan SMK2',

  // Elemen E (92–97): Evaluasi dan Tindak Lanjut Penerapan Keselamatan Ketenagalistrikan
  'elemen e.1.a | Pencapaian Sasaran, Target, dan Program SMK2',
  'elemen e.2.a | Kepatuhan terhadap Ketentuan Peraturan Perundang-undangan dan Persyaratan Lainnya',
  'elemen e.3.a | Kejadian Kecelakaan, Kejadian Berbahaya, Kegagalan Operasi dan/atau Gangguan yang Berdampak pada Masyarakat',
  'elemen e.4.a | Pengelolaan Administrasi Keselamatan Ketenagalistrikan',
  'elemen e.5.a | Audit Penerapan SMK2',
  'elemen e.6.a | Dokumentasi dan Tindak Lanjut Ketidaksesuaian',
];

function getPillarForNumber(num: number): PillarMeta {
  if (num <= 17) return SMK2_PILLARS[0];
  if (num <= 30) return SMK2_PILLARS[1];
  if (num <= 48) return SMK2_PILLARS[2];
  if (num <= 91) return SMK2_PILLARS[3];
  return SMK2_PILLARS[4];
}

function splitOfficialTitle(raw: string, fallbackNum: number): {
  displayCode: string; // e.g., a.1.a
  driveShortCode: string; // e.g., A.1.a
  description: string; // clean description without 'elemen x.y.z | '
} {
  const match = raw.match(/^elemen\s+([a-e]\.\d+\.[a-z])\s*\|\s*(.+)$/i);
  if (match) {
    const rawCode = match[1].toLowerCase();
    const parts = rawCode.split('.');
    return {
      displayCode: rawCode,
      driveShortCode: `${parts[0].toUpperCase()}.${parts[1]}.${parts[2].toLowerCase()}`,
      description: match[2].trim(),
    };
  }
  const fallback = `SMK2-${String(fallbackNum).padStart(2, '0')}`;
  return { displayCode: fallback, driveShortCode: fallback, description: raw.trim() };
}

export function getOfficialElementMeta(num: number): {
  displayCode: string;
  title: string;
  category: string;
  pillarIndex: number;
  legalBasis: string;
} | null {
  const raw = ELEMENT_TITLES[num - 1];
  if (!raw) return null;
  const parsed = splitOfficialTitle(raw, num);
  const pillar = getPillarForNumber(num);
  return {
    displayCode: parsed.displayCode,
    title: parsed.description,
    category: pillar.name,
    pillarIndex: pillar.index,
    legalBasis: `${pillar.legalRef} · UU No. 30/2009`,
  };
}

export const DRIVE_VAULT_ROOT_NAME = 'Web Report System SMK2';
export const DRIVE_DOCS_FOLDER_NAME = '1. File Dokumen';
export const DRIVE_REVIEW_PJK2_FOLDER_NAME = '2. File Review PJK2';
export const DRIVE_REVIEW_PH_FOLDER_NAME = '3. File Review PH';
export const DRIVE_ARCHIVE_FOLDER_NAME = '99_Arsip_Revisi_Lama';

export function getDriveVaultNameForPeriod(period: string): string {
  const clean = period.trim();
  if (!clean || clean === '2026') return DRIVE_VAULT_ROOT_NAME;
  return `${DRIVE_VAULT_ROOT_NAME}_${clean}`;
}

export interface ElementFolderSpec {
  elementId: string;
  number: number;
  shortCode: string; // e.g., A.1.a
  folderName: string; // e.g., A.1.a_Strategi_Badan_Usaha
  masterBaseName: string; // e.g., A.1.a_Laporan
}

export function getElementFolderSpec(num: number): ElementFolderSpec {
  const raw = ELEMENT_TITLES[num - 1] || `Lampiran ${num}`;
  const elementId = `SMK2-${String(num).padStart(2, '0')}`;
  const parsed = splitOfficialTitle(raw, num);
  const descPart = parsed.description
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4)
    .join('_');
  const folderName = descPart ? `${parsed.driveShortCode}_${descPart}` : parsed.driveShortCode;
  const masterBaseName = `${parsed.driveShortCode}_Laporan`;
  return { elementId, number: num, shortCode: parsed.driveShortCode, folderName, masterBaseName };
}

export function getAll97FolderSpecs(): ElementFolderSpec[] {
  return ELEMENT_TITLES.map((_, idx) => getElementFolderSpec(idx + 1));
}

function getSlugFileName(num: number, _title: string): string {
  return getElementFolderSpec(num).masterBaseName;
}

export function createInitial97Elements(mode: 'clean' | 'demo'): Smk2Element[] {
  const now = Date.now();
  const isoAgo = (hoursAgo: number) => new Date(now - hoursAgo * 3600_000).toISOString();
  const activeTitles = ELEMENT_TITLES.slice(0, TOTAL_ELEMENTS);
  const isPilotFive = activeTitles.length <= 5;

  return activeTitles.map((rawTitle, idx) => {
    const num = idx + 1;
    const id = `SMK2-${String(num).padStart(2, '0')}`;
    const parsed = splitOfficialTitle(rawTitle, num);
    const code = parsed.displayCode;
    const title = parsed.description;
    const pillar = getPillarForNumber(num);
    const baseFileName = getSlugFileName(num, rawTitle);

    if (mode === 'clean') {
      return {
        id,
        number: num,
        code,
        title,
        category: pillar.name,
        pillarIndex: pillar.index,
        legalBasis: `${pillar.legalRef} · UU No. 30/2009`,
        status: ElementStatus.DRAFT_ATTACHMENT,
        currentVersion: 0,
        pjk2RevCount: 0,
        phRevCount: 0,
        fileName: `${baseFileName}.pdf`,
        baseFileName,
        attachmentSummary: `Lampiran bukti penerapan untuk elemen ${code} (${title}) mencakup dokumen SOP/kebijakan terkait, rekaman pelaksanaan operasional, serta dokumentasi lapangan sesuai standar ${pillar.legalRef}.`,
        adminNotes: '',
        locked: false,
        updatedAt: new Date().toISOString(),
        updatedBy: 'Admin SMK2',
      };
    }

    // Realistic Demo Mode distribution across all 6 workflow states (total = 97)
    let status = ElementStatus.DRAFT_ATTACHMENT;
    let currentVersion = 0;
    let pjk2RevCount = 0;
    let phRevCount = 0;
    let fileName = `${baseFileName}.pdf`;
    let driveFileId: string | undefined;
    let webViewLink: string | undefined;
    let previewUrl: string | undefined;
    let pjk2ApprovedAt: string | undefined;
    let pjk2ApprovedBy: string | undefined;
    let finalApprovedAt: string | undefined;
    let finalApprovedBy: string | undefined;
    let locked = false;
    let updatedAt = isoAgo(12 + (num % 30) * 4);
    let updatedBy = 'Admin SMK2';
    let adminNotes = '';

    if (isPilotFive) {
      // Focused 5-element pilot distribution so every workflow tab is immediately testable
      if (num === 1) {
        status = ElementStatus.DRAFT_ATTACHMENT;
        currentVersion = 0;
        fileName = `${baseFileName}.pdf`;
        updatedAt = isoAgo(6);
        updatedBy = 'Rina Kartika (Admin)';
      } else if (num === 2) {
        status = ElementStatus.PENDING_PJK2_REVIEW;
        currentVersion = 1;
        fileName = `${baseFileName}.pdf`;
        updatedAt = isoAgo(4);
        updatedBy = 'Rina Kartika (Admin)';
        adminNotes = 'Dokumen awal telah diperbarui dari lokal dan siap diperiksa oleh PJK2.';
      } else if (num === 3) {
        status = ElementStatus.REVISION_REQUIRED_PJK2;
        currentVersion = 1;
        pjk2RevCount = 1;
        fileName = `${baseFileName}.pdf`;
        updatedAt = isoAgo(2);
        updatedBy = 'Ir. Hendra Kusuma (PJK2)';
      } else if (num === 4) {
        status = ElementStatus.PENDING_PH_REVIEW;
        currentVersion = 1;
        fileName = `${baseFileName} - ACC by PJK2.pdf`;
        pjk2ApprovedAt = isoAgo(5);
        pjk2ApprovedBy = 'Ir. Hendra Kusuma (PJK2)';
        updatedAt = pjk2ApprovedAt;
        updatedBy = pjk2ApprovedBy;
      } else if (num === 5) {
        status = ElementStatus.APPROVED_FINAL;
        currentVersion = 1;
        fileName = `${baseFileName} - ACC by PH.pdf`;
        pjk2ApprovedAt = isoAgo(36);
        pjk2ApprovedBy = 'Ir. Hendra Kusuma (PJK2)';
        finalApprovedAt = isoAgo(12);
        finalApprovedBy = 'Budi Santoso (Plant Head)';
        locked = true;
        updatedAt = finalApprovedAt;
        updatedBy = finalApprovedBy;
      }
    } else if (num <= 34) {
      // 34 elements Approved Final (locked)
      status = ElementStatus.APPROVED_FINAL;
      currentVersion = num % 5 === 0 ? 2 : 1;
      pjk2RevCount = num % 5 === 0 ? 1 : 0;
      const revSuffix = currentVersion > 1 ? `_rev${currentVersion - 1}` : '';
      fileName = `${baseFileName}${revSuffix} - ACC by PH.pdf`;
      driveFileId = `mock_${code.toLowerCase()}_final`;
      webViewLink = `https://drive.google.com/file/d/${driveFileId}/view`;
      previewUrl = `mock://drive/${driveFileId}/preview`;
      pjk2ApprovedAt = isoAgo(96 + num);
      pjk2ApprovedBy = 'Ir. Hendra Kusuma (PJK2)';
      finalApprovedAt = isoAgo(24 + num);
      finalApprovedBy = 'Budi Santoso (Plant Head)';
      locked = true;
      updatedAt = finalApprovedAt;
      updatedBy = finalApprovedBy;
    } else if (num <= 50) {
      // 16 elements Pending Plant Head Review (ACC by PJK2 interim)
      status = ElementStatus.PENDING_PH_REVIEW;
      currentVersion = num % 4 === 0 ? 2 : 1;
      pjk2RevCount = num % 4 === 0 ? 1 : 0;
      const revSuffix = currentVersion > 1 ? `_rev${currentVersion - 1}` : '';
      fileName = `${baseFileName}${revSuffix} - ACC by PJK2.pdf`;
      driveFileId = `mock_${code.toLowerCase()}_ph`;
      webViewLink = `https://drive.google.com/file/d/${driveFileId}/view`;
      previewUrl = `mock://drive/${driveFileId}/preview`;
      pjk2ApprovedAt = isoAgo(10 + (num - 34));
      pjk2ApprovedBy = 'Ir. Hendra Kusuma (PJK2)';
      updatedAt = pjk2ApprovedAt;
      updatedBy = pjk2ApprovedBy;
    } else if (num <= 54) {
      // 4 elements Revision Required by Plant Head
      status = ElementStatus.REVISION_REQUIRED_PH;
      currentVersion = 2;
      pjk2RevCount = 1;
      phRevCount = 1;
      fileName = `${baseFileName}_rev1 - ACC by PJK2.pdf`;
      driveFileId = `mock_${code.toLowerCase()}_revph`;
      webViewLink = `https://drive.google.com/file/d/${driveFileId}/view`;
      previewUrl = `mock://drive/${driveFileId}/preview`;
      pjk2ApprovedAt = isoAgo(30 + num);
      pjk2ApprovedBy = 'Ir. Hendra Kusuma (PJK2)';
      updatedAt = isoAgo(2 + (num - 50));
      updatedBy = 'Budi Santoso (Plant Head)';
      adminNotes = 'Mohon perbarui tanggal tanda tangan & tambahkan foto evidensi terbaru.';
    } else if (num <= 72) {
      // 18 elements Pending PJK2 Review
      status = ElementStatus.PENDING_PJK2_REVIEW;
      currentVersion = num % 6 === 0 ? 2 : 1;
      pjk2RevCount = num % 6 === 0 ? 1 : 0;
      const revSuffix = currentVersion > 1 ? `_rev${currentVersion - 1}` : '';
      fileName = `${baseFileName}${revSuffix}.pdf`;
      driveFileId = `mock_${code.toLowerCase()}_pjk2`;
      webViewLink = `https://drive.google.com/file/d/${driveFileId}/view`;
      previewUrl = `mock://drive/${driveFileId}/preview`;
      updatedAt = isoAgo(1 + (num - 54) * 2);
      updatedBy = 'Rina Kartika (Admin)';
      adminNotes =
        currentVersion > 1
          ? `Perbaikan revisi rev${currentVersion - 1} sesuai catatan checklist PJK2.`
          : 'Dokumen awal telah dilengkapi dan siap diperiksa oleh PJK2.';
    } else if (num <= 79) {
      // 7 elements Revision Required by PJK2
      status = ElementStatus.REVISION_REQUIRED_PJK2;
      currentVersion = 1;
      pjk2RevCount = 1;
      fileName = `${baseFileName}.pdf`;
      driveFileId = `mock_${code.toLowerCase()}_revpjk2`;
      webViewLink = `https://drive.google.com/file/d/${driveFileId}/view`;
      previewUrl = `mock://drive/${driveFileId}/preview`;
      updatedAt = isoAgo(1 + (num - 72));
      updatedBy = 'Ir. Hendra Kusuma (PJK2)';
    } else {
      // 18 elements Draft Attachment
      status = ElementStatus.DRAFT_ATTACHMENT;
      currentVersion = 0;
      fileName = `${baseFileName}.pdf`;
      updatedAt = isoAgo(48 + (num - 79));
      updatedBy = 'Rina Kartika (Admin)';
    }

    return {
      id: code,
      number: num,
      code,
      title,
      category: pillar.name,
      pillarIndex: pillar.index,
      legalBasis: `${pillar.legalRef} · UU No. 30/2009`,
      status,
      currentVersion,
      pjk2RevCount,
      phRevCount,
      driveFileId,
      webViewLink,
      fileName,
      baseFileName,
      previewUrl,
      attachmentSummary: `Dokumen pemenuhan audit ${code} (${title}) disusun berdasarkan ${pillar.legalRef}.\n\nRuang lingkup lampiran meliputi dokumen standar/prosedur operasional, rekaman implementasi di unit pembangkit dan gardu induk, bukti sosialisasi kepada personel lapangan, serta evaluasi tindak lanjut temuan internal tahun berjalan.`,
      adminNotes,
      pjk2ApprovedAt,
      pjk2ApprovedBy,
      finalApprovedAt,
      finalApprovedBy,
      locked,
      updatedAt,
      updatedBy,
    };
  });
}

export function createDemoRevisions(elements: Smk2Element[]): Record<string, ElementRevision[]> {
  const map: Record<string, ElementRevision[]> = {};

  for (const el of elements) {
    if (el.currentVersion === 0) continue;

    const revs: ElementRevision[] = [];
    const baseTime = new Date(el.updatedAt).getTime();

    revs.push({
      id: `rev_${el.id}_upload_1`,
      elementId: el.id,
      versionNumber: 1,
      versionLabel: 'v1 (Awal)',
      fileName: `${el.baseFileName}.pdf`,
      driveFileId: el.driveFileId,
      webViewLink: el.webViewLink,
      previewUrl: el.previewUrl,
      uploadedBy: 'Rina Kartika (Admin)',
      uploadedByUid: 'demo_admin',
      uploadedAt: new Date(baseTime - 48 * 3600_000).toISOString(),
      checklist: [],
      reviewerNotes: 'Unggahan awal dokumen lampiran ke Google Drive.',
      reviewerRole: UserRole.ADMIN,
      decision: 'UPLOADED',
    });

    if (el.status === ElementStatus.REVISION_REQUIRED_PJK2) {
      revs.unshift({
        id: `rev_${el.id}_pjk2_req`,
        elementId: el.id,
        versionNumber: el.currentVersion,
        versionLabel: `v${el.currentVersion} (Revisi PJK2)`,
        fileName: el.fileName,
        driveFileId: el.driveFileId,
        uploadedBy: 'Ir. Hendra Kusuma (PJK2)',
        uploadedByUid: 'demo_pjk2',
        uploadedAt: el.updatedAt,
        checklist: [
          {
            id: `chk_${el.id}_1`,
            text: 'Update dasar hukum & nomor Permen ESDM 10/2021',
            completed: false,
            createdByRole: UserRole.PJK2,
            createdByName: 'Ir. Hendra Kusuma',
            createdAt: el.updatedAt,
          },
          {
            id: `chk_${el.id}_2`,
            text: 'Perbaiki lampiran foto inspeksi lapangan (cantumkan tanggal)',
            completed: false,
            createdByRole: UserRole.PJK2,
            createdByName: 'Ir. Hendra Kusuma',
            createdAt: el.updatedAt,
          },
          {
            id: `chk_${el.id}_3`,
            text: 'Sesuaikan tanda tangan verifikasi pengawas area',
            completed: true,
            createdByRole: UserRole.PJK2,
            createdByName: 'Ir. Hendra Kusuma',
            createdAt: el.updatedAt,
          },
        ],
        reviewerNotes:
          'Mohon lengkapi referensi hukum terbaru dan ganti foto halaman 4 dengan resolusi jelas bertanggal audit.',
        reviewerRole: UserRole.PJK2,
        decision: 'REVISION_REQUESTED',
      });
    } else if (el.status === ElementStatus.REVISION_REQUIRED_PH) {
      revs.unshift({
        id: `rev_${el.id}_ph_req`,
        elementId: el.id,
        versionNumber: el.currentVersion,
        versionLabel: `v${el.currentVersion} (Revisi PH)`,
        fileName: el.fileName,
        driveFileId: el.driveFileId,
        uploadedBy: 'Budi Santoso (Plant Head)',
        uploadedByUid: 'demo_ph',
        uploadedAt: el.updatedAt,
        checklist: [
          {
            id: `chk_${el.id}_ph1`,
            text: 'Sesuaikan tanggal bukti evaluasi dengan jadwal triwulan berjalan',
            completed: false,
            createdByRole: UserRole.PLANT_HEAD,
            createdByName: 'Budi Santoso',
            createdAt: el.updatedAt,
          },
          {
            id: `chk_${el.id}_ph2`,
            text: 'Tambahkan ringkasan eksekutif & tanda tangan manajer pemeliharaan',
            completed: false,
            createdByRole: UserRole.PLANT_HEAD,
            createdByName: 'Budi Santoso',
            createdAt: el.updatedAt,
          },
        ],
        reviewerNotes:
          'Substansi teknis sudah baik, namun tanggal pengesahan dan ringkasan eksekutif perlu diperbaiki sebelum ACC Final.',
        reviewerRole: UserRole.PLANT_HEAD,
        decision: 'REVISION_REQUESTED',
      });
    } else if (el.status === ElementStatus.PENDING_PH_REVIEW) {
      revs.unshift({
        id: `rev_${el.id}_pjk2_acc`,
        elementId: el.id,
        versionNumber: el.currentVersion,
        versionLabel: `v${el.currentVersion} (ACC PJK2)`,
        fileName: el.fileName,
        driveFileId: el.driveFileId,
        uploadedBy: el.pjk2ApprovedBy || 'Ir. Hendra Kusuma (PJK2)',
        uploadedByUid: 'demo_pjk2',
        uploadedAt: el.pjk2ApprovedAt || el.updatedAt,
        checklist: [
          {
            id: `chk_${el.id}_acc1`,
            text: 'Dasar hukum & lampiran bukti telah sesuai',
            completed: true,
            createdByRole: UserRole.PJK2,
            createdByName: 'Ir. Hendra Kusuma',
            createdAt: el.updatedAt,
          },
        ],
        reviewerNotes: 'Telah diverifikasi sesuai checklist SMK2. Diteruskan ke Plant Head.',
        reviewerRole: UserRole.PJK2,
        decision: 'ACC_BY_PJK2',
      });
    } else if (el.status === ElementStatus.APPROVED_FINAL) {
      revs.unshift({
        id: `rev_${el.id}_pjk2_acc`,
        elementId: el.id,
        versionNumber: el.currentVersion,
        versionLabel: `v${el.currentVersion} (ACC PJK2)`,
        fileName: `${el.baseFileName} - ACC by PJK2.pdf`,
        uploadedBy: el.pjk2ApprovedBy || 'Ir. Hendra Kusuma (PJK2)',
        uploadedByUid: 'demo_pjk2',
        uploadedAt: el.pjk2ApprovedAt || new Date(baseTime - 24 * 3600_000).toISOString(),
        checklist: [],
        reviewerNotes: 'Disetujui pada verifikasi teknis tahap 1.',
        reviewerRole: UserRole.PJK2,
        decision: 'ACC_BY_PJK2',
      });
      revs.unshift({
        id: `rev_${el.id}_ph_acc`,
        elementId: el.id,
        versionNumber: el.currentVersion,
        versionLabel: `v${el.currentVersion} (ACC Final)`,
        fileName: el.fileName,
        driveFileId: el.driveFileId,
        uploadedBy: el.finalApprovedBy || 'Budi Santoso (Plant Head)',
        uploadedByUid: 'demo_ph',
        uploadedAt: el.finalApprovedAt || el.updatedAt,
        checklist: [],
        reviewerNotes: 'Disetujui akhir (ACC by PH) dan dikunci sebagai arsip resmi audit SMK2.',
        reviewerRole: UserRole.PLANT_HEAD,
        decision: 'ACC_BY_PH',
      });
    }

    map[el.id] = revs;
  }

  return map;
}

export function createDemoNotifications(): PortalNotification[] {
  const now = Date.now();
  const minAgo = (m: number) => new Date(now - m * 60_000).toISOString();
  return [
    {
      id: 'notif_admin_1',
      targetRole: UserRole.ADMIN,
      elementId: 'SMK2-03',
      title: 'Revisi Diminta oleh PJK2',
      message: 'Elemen SMK2-03 memerlukan revisi (diminta oleh PJK2) — update dasar hukum & foto bukti.',
      readBy: [],
      severity: 'critical',
      createdByUid: 'demo_pjk2',
      createdAt: minAgo(14),
    },
    {
      id: 'notif_pjk2_1',
      targetRole: UserRole.PJK2,
      elementId: 'SMK2-02',
      title: 'Dokumen Baru Menunggu Review',
      message: 'Admin mengunggah lampiran baru untuk elemen SMK2-02. Menunggu pemeriksaan PJK2.',
      readBy: [],
      severity: 'info',
      createdByUid: 'demo_admin',
      createdAt: minAgo(22),
    },
    {
      id: 'notif_ph_1',
      targetRole: UserRole.PLANT_HEAD,
      elementId: 'SMK2-04',
      title: 'Siap Review Plant Head (ACC PJK2)',
      message: 'Elemen SMK2-04 telah di-ACC by PJK2 dan siap untuk persetujuan akhir Plant Head.',
      readBy: [],
      severity: 'info',
      createdByUid: 'demo_pjk2',
      createdAt: minAgo(35),
    },
  ];
}

export function createDemoAuditLogs(): AuditLogEntry[] {
  const now = Date.now();
  const minAgo = (m: number) => new Date(now - m * 60_000).toISOString();
  return [
    {
      id: 'log_1',
      action: 'PJK2 meminta revisi lampiran',
      elementId: 'SMK2-03',
      actorUid: 'demo_pjk2',
      actorName: 'Ir. Hendra Kusuma',
      actorRole: UserRole.PJK2,
      previousStatus: ElementStatus.PENDING_PJK2_REVIEW,
      nextStatus: ElementStatus.REVISION_REQUIRED_PJK2,
      fileName: 'SMK2-03_Penetapan_Sasaran_dan_Target.pdf',
      note: 'Perbaiki lampiran foto & update dasar hukum Permen ESDM 10/2021.',
      timestamp: minAgo(14),
    },
    {
      id: 'log_2',
      action: 'Admin mengunggah lampiran lokal ke Drive',
      elementId: 'SMK2-02',
      actorUid: 'demo_admin',
      actorName: 'Rina Kartika',
      actorRole: UserRole.ADMIN,
      previousStatus: ElementStatus.DRAFT_ATTACHMENT,
      nextStatus: ElementStatus.PENDING_PJK2_REVIEW,
      fileName: 'SMK2-02_Kebijakan_Tertulis_Keselamatan_Ketenagalistrikan.pdf',
      note: 'File diperbarui dari lokal dan diteruskan ke PJK2.',
      timestamp: minAgo(22),
    },
    {
      id: 'log_3',
      action: 'PJK2 menyetujui dokumen (ACC by PJK2)',
      elementId: 'SMK2-04',
      actorUid: 'demo_pjk2',
      actorName: 'Ir. Hendra Kusuma',
      actorRole: UserRole.PJK2,
      previousStatus: ElementStatus.PENDING_PJK2_REVIEW,
      nextStatus: ElementStatus.PENDING_PH_REVIEW,
      fileName: 'SMK2-04_Pengesahan_Kebijakan_K2_oleh - ACC by PJK2.pdf',
      note: 'Auto-rename file selesai, diteruskan ke Plant Head.',
      timestamp: minAgo(35),
    },
    {
      id: 'log_4',
      action: 'Plant Head menyetujui akhir (ACC by PH) & mengunci',
      elementId: 'SMK2-05',
      actorUid: 'demo_ph',
      actorName: 'Budi Santoso',
      actorRole: UserRole.PLANT_HEAD,
      previousStatus: ElementStatus.PENDING_PH_REVIEW,
      nextStatus: ElementStatus.APPROVED_FINAL,
      fileName: 'SMK2-05_Sosialisasi_Kebijakan_K2_ke - ACC by PH.pdf',
      note: 'Dokumen final dikunci permanen sebagai arsip audit SMK2.',
      timestamp: minAgo(180),
    },
  ];
}

export const DEFAULT_PORTAL_SETTINGS: PortalSettings = {
  driveMode: 'live',
  sharedDriveId: import.meta.env.VITE_DRIVE_SHARED_DRIVE_ID || '',
  folderDraftId: import.meta.env.VITE_DRIVE_FOLDER_DRAFT || '',
  folderPjk2Id: import.meta.env.VITE_DRIVE_FOLDER_PJK2_REVIEW || '',
  folderPhId: import.meta.env.VITE_DRIVE_FOLDER_PH_REVIEW || '',
  folderFinalId: import.meta.env.VITE_DRIVE_FOLDER_FINAL_ACC || '',
  driveProxyUrl: import.meta.env.VITE_DRIVE_PROXY_BASE_URL || '',
  webhookUrl: '',
  autoNotifyEmail: false,
  updatedAt: new Date().toISOString(),
  updatedBy: 'System Default',
};
