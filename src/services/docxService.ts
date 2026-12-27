import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  HeadingLevel,
  AlignmentType,
  BorderStyle,
  ShadingType,
} from 'docx';
import mammoth from 'mammoth';
import { ElementRevision, Smk2Element, STATUS_META } from '../types/smk2';
import { formatTimestampID } from '../utils/filename';

/**
 * Generates a real, downloadable .docx Word document for any SMK2 audit element
 * containing metadata header, regulatory reference, attachment prose, revision table,
 * and sign-off verification block.
 */
export async function generateElementDocxBlob(
  element: Smk2Element,
  revisions: ElementRevision[] = []
): Promise<Blob> {
  const borderConfig = {
    style: BorderStyle.SINGLE,
    size: 1,
    color: 'CBD5E1',
  };
  const cellBorders = {
    top: borderConfig,
    bottom: borderConfig,
    left: borderConfig,
    right: borderConfig,
  };

  const makeMetaRow = (label: string, value: string) =>
    new TableRow({
      children: [
        new TableCell({
          width: { size: 32, type: WidthType.PERCENTAGE },
          borders: cellBorders,
          shading: { type: ShadingType.CLEAR, fill: 'F1F5F9' },
          children: [
            new Paragraph({
              children: [new TextRun({ text: label, bold: true, size: 20, color: '0F2942' })],
            }),
          ],
        }),
        new TableCell({
          width: { size: 68, type: WidthType.PERCENTAGE },
          borders: cellBorders,
          children: [
            new Paragraph({
              children: [new TextRun({ text: value, size: 20, color: '1E293B' })],
            }),
          ],
        }),
      ],
    });

  const revisionRows =
    revisions.length > 0
      ? revisions.map(
          (rev) =>
            new TableRow({
              children: [
                new TableCell({
                  borders: cellBorders,
                  children: [new Paragraph({ children: [new TextRun({ text: rev.versionLabel, size: 18, bold: true })] })],
                }),
                new TableCell({
                  borders: cellBorders,
                  children: [new Paragraph({ children: [new TextRun({ text: rev.fileName, size: 18 })] })],
                }),
                new TableCell({
                  borders: cellBorders,
                  children: [new Paragraph({ children: [new TextRun({ text: rev.decision, size: 18 })] })],
                }),
                new TableCell({
                  borders: cellBorders,
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: `${rev.uploadedBy} (${formatTimestampID(rev.uploadedAt)})`,
                          size: 18,
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            })
        )
      : [
          new TableRow({
            children: [
              new TableCell({
                columnSpan: 4,
                borders: cellBorders,
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: 'Belum ada riwayat unggahan sebelumnya.',
                        italics: true,
                        size: 18,
                        color: '64748B',
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ];

  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
            alignment: AlignmentType.LEFT,
            children: [
              new TextRun({
                text: 'SISTEM MANAJEMEN KESELAMATAN KETENAGALISTRIKAN (SMK2)',
                bold: true,
                size: 18,
                color: '0369A1',
              }),
            ],
          }),
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 80, after: 160 },
            children: [
              new TextRun({
                text: `Lampiran Audit ${element.code} — ${element.title}`,
                bold: true,
                size: 30,
                color: '0F2942',
              }),
            ],
          }),
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 120, after: 100 },
            children: [new TextRun({ text: '1. Identitas & Status Dokumen', bold: true, size: 24 })],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              makeMetaRow('Kode Elemen', element.code),
              makeMetaRow('Pilar SMK2', element.category),
              makeMetaRow('Dasar Hukum', element.legalBasis),
              makeMetaRow('Status Workflow', STATUS_META[element.status].label),
              makeMetaRow('Nama File Aktif', element.fileName),
              makeMetaRow('Versi Dokumen', element.currentVersion === 0 ? 'Draf Lokal' : `v${element.currentVersion}`),
              makeMetaRow('Jumlah Revisi (PJK2 / PH)', `${element.pjk2RevCount} / ${element.phRevCount}`),
              makeMetaRow('Terakhir Diperbarui', `${formatTimestampID(element.updatedAt)} oleh ${element.updatedBy}`),
            ],
          }),
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 240, after: 100 },
            children: [new TextRun({ text: '2. Ringkasan Bukti & Lampiran Teknis', bold: true, size: 24 })],
          }),
          ...element.attachmentSummary
            .split('\n')
            .filter(Boolean)
            .map(
              (line) =>
                new Paragraph({
                  spacing: { after: 100 },
                  children: [new TextRun({ text: line, size: 21, color: '1E293B' })],
                })
            ),
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 200, after: 100 },
            children: [new TextRun({ text: '3. Daftar Bukti Pendukung Wajib', bold: true, size: 24 })],
          }),
          new Paragraph({
            bullet: { level: 0 },
            children: [new TextRun({ text: `Dokumen kebijakan/SOP terkait ${element.title} yang telah disahkan manajemen.`, size: 20 })],
          }),
          new Paragraph({
            bullet: { level: 0 },
            children: [new TextRun({ text: 'Rekaman sosialisasi, daftar hadir, dan notulensi rapat internal keselamatan ketenagalistrikan.', size: 20 })],
          }),
          new Paragraph({
            bullet: { level: 0 },
            children: [new TextRun({ text: 'Dokumentasi foto inspeksi lapangan bertanggal dan hasil evaluasi tindak lanjut temuan.', size: 20 })],
          }),
          new Paragraph({
            bullet: { level: 0 },
            children: [new TextRun({ text: `Referensi kesesuaian terhadap ${element.legalBasis}.`, size: 20 })],
          }),
          ...(element.adminNotes
            ? [
                new Paragraph({
                  heading: HeadingLevel.HEADING_2,
                  spacing: { before: 200, after: 80 },
                  children: [new TextRun({ text: '4. Catatan Pengantar Admin', bold: true, size: 24 })],
                }),
                new Paragraph({
                  spacing: { after: 100 },
                  children: [new TextRun({ text: element.adminNotes, size: 20, italics: true, color: '334155' })],
                }),
              ]
            : []),
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 240, after: 100 },
            children: [new TextRun({ text: '5. Riwayat Versi & Persetujuan', bold: true, size: 24 })],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: ['Versi', 'Nama File', 'Keputusan', 'Aktor & Waktu'].map(
                  (h) =>
                    new TableCell({
                      borders: cellBorders,
                      shading: { type: ShadingType.CLEAR, fill: '0F2942' },
                      children: [
                        new Paragraph({
                          children: [new TextRun({ text: h, bold: true, size: 18, color: 'FFFFFF' })],
                        }),
                      ],
                    })
                ),
              }),
              ...revisionRows,
            ],
          }),
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 240, after: 100 },
            children: [new TextRun({ text: '6. Lembar Pengesahan Berjenjang', bold: true, size: 24 })],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: ['Disusun Oleh (Admin)', 'Diperiksa (PJK2)', 'Disetujui Akhir (Plant Head)'].map(
                  (col) =>
                    new TableCell({
                      width: { size: 33.3, type: WidthType.PERCENTAGE },
                      borders: cellBorders,
                      shading: { type: ShadingType.CLEAR, fill: 'F1F5F9' },
                      children: [
                        new Paragraph({
                          alignment: AlignmentType.CENTER,
                          children: [new TextRun({ text: col, bold: true, size: 18, color: '0F2942' })],
                        }),
                      ],
                    })
                ),
              }),
              new TableRow({
                children: [
                  new TableCell({
                    borders: cellBorders,
                    children: [
                      new Paragraph({
                        spacing: { before: 120, after: 120 },
                        alignment: AlignmentType.CENTER,
                        children: [new TextRun({ text: element.updatedBy || 'Admin SMK2', size: 18 })],
                      }),
                    ],
                  }),
                  new TableCell({
                    borders: cellBorders,
                    children: [
                      new Paragraph({
                        spacing: { before: 120, after: 120 },
                        alignment: AlignmentType.CENTER,
                        children: [
                          new TextRun({
                            text: element.pjk2ApprovedBy
                              ? `ACC by PJK2\n${element.pjk2ApprovedBy}`
                              : 'Menunggu ACC PJK2',
                            size: 18,
                            color: element.pjk2ApprovedBy ? '15803D' : '64748B',
                          }),
                        ],
                      }),
                    ],
                  }),
                  new TableCell({
                    borders: cellBorders,
                    children: [
                      new Paragraph({
                        spacing: { before: 120, after: 120 },
                        alignment: AlignmentType.CENTER,
                        children: [
                          new TextRun({
                            text: element.finalApprovedBy
                              ? `ACC by PH (FINAL)\n${element.finalApprovedBy}`
                              : 'Menunggu ACC PH',
                            size: 18,
                            color: element.finalApprovedBy ? '15803D' : '64748B',
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      },
    ],
  });

  return Packer.toBlob(doc);
}

/**
 * Triggers a local browser download of a Blob using its exact filename (defaulting to .pdf if missing extension).
 */
export function triggerLocalFileDownload(blob: Blob, fileName: string): void {
  const safeName = /\.(pdf|docx)$/i.test(fileName) ? fileName : `${fileName}.pdf`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Triggers a local browser download of a Blob as a `.docx` file.
 */
export function triggerLocalDocxDownload(blob: Blob, fileName: string): void {
  triggerLocalFileDownload(blob, fileName);
}

/**
 * Converts a .docx Blob or ArrayBuffer to sanitized HTML using mammoth.js
 * for the embedded View-Only Word Viewer fallback.
 */
export async function convertDocxBlobToHtml(blob: Blob): Promise<string> {
  const arrayBuffer = await blob.arrayBuffer();
  const result = await mammoth.convertToHtml({ arrayBuffer });
  return result.value;
}
