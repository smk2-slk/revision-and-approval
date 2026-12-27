import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  History,
  CheckSquare,
  Square,
  Search,
  Paperclip,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { ElementStatus, STATUS_META, UserRole } from '../types/smk2';
import { StatusText } from '../components/StatusIndicator';
import { formatTimestampID } from '../utils/filename';
import { safeExternalUrl } from '../utils/safeUrl';

export const RevisiRiwayatView: React.FC = () => {
  const {
    elements,
    selectedPeriod,
    revisionsByElement,
    loadRevisionsForElement,
    auditLogs,
    activeRole,
    setSelectedElementId,
    setActiveTab,
    openElementDrawer,
  } = usePortal();

  const [tab, setTab] = useState<'revisions' | 'audit'>('revisions');
  const [search, setSearch] = useState('');

  const revisionElements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return elements.filter((el) => {
      const needsRev =
        el.status === ElementStatus.REVISION_REQUIRED_PJK2 ||
        el.status === ElementStatus.REVISION_REQUIRED_PH;
      if (!needsRev) return false;
      if (q) return `${el.code} ${el.title} ${el.fileName}`.toLowerCase().includes(q);
      return true;
    });
  }, [elements, search]);

  const requestedRevKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    requestedRevKeysRef.current.clear();
  }, [selectedPeriod]);

  useEffect(() => {
    if (tab !== 'revisions') return;
    for (const el of revisionElements) {
      const key = `${selectedPeriod}:${el.id}`;
      if (revisionsByElement[el.id] && revisionsByElement[el.id].length > 0) continue;
      if (requestedRevKeysRef.current.has(key)) continue;
      requestedRevKeysRef.current.add(key);
      void loadRevisionsForElement(el.id).catch(() => {
        requestedRevKeysRef.current.delete(key);
      });
    }
  }, [loadRevisionsForElement, revisionElements, revisionsByElement, selectedPeriod, tab]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter((l) =>
      `${l.elementId} ${l.action} ${l.actorName} ${l.fileName || ''} ${l.note || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [auditLogs, search]);

  return (
    <div className="p-4 sm:p-6 max-w-[1380px] mx-auto space-y-5">
      {/* Sub-navigation & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setTab('revisions')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap ${
              tab === 'revisions'
                ? 'bg-white text-[#0B1426] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Revisi Aktif ({revisionElements.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap ${
              tab === 'audit'
                ? 'bg-white text-[#0B1426] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Jejak Audit ({auditLogs.length})
          </button>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tab === 'revisions' ? 'Cari elemen revisi...' : 'Cari log aktivitas...'}
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-sky-600"
          />
        </div>
      </div>

      {tab === 'revisions' ? (
        revisionElements.length === 0 ? (
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center space-y-2">
            <AlertCircle className="w-7 h-7 text-emerald-600 mx-auto" />
            <h3 className="text-sm font-semibold text-slate-900">
              Tidak ada elemen yang memerlukan revisi
            </h3>
            <p className="text-xs text-slate-500">
              Semua elemen yang dikembalikan oleh PJK2 atau Plant Head akan tampil di sini bersama checklist perbaikannya.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {revisionElements.map((el) => {
              const latestRev = (revisionsByElement[el.id] || []).find(
                (r) => r.decision === 'REVISION_REQUESTED'
              );
              const totalRev = el.pjk2RevCount + el.phRevCount;
              return (
                <div
                  key={el.id}
                  className="bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono font-semibold text-[#0B1426]">{el.code}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">Siklus ke-{totalRev}</span>
                        </div>
                        <h3 className="mt-0.5 text-sm font-semibold text-slate-900 leading-snug">
                          {el.title}
                        </h3>
                      </div>
                      <StatusText status={el.status} compact />
                    </div>

                    <p className="font-mono text-[11px] text-slate-500 break-all">{el.fileName}</p>

                    {latestRev?.reviewerNotes && (
                      <p className="text-xs text-slate-700 bg-slate-50 rounded-lg p-3 border border-slate-100 leading-relaxed">
                        {latestRev.reviewerNotes}
                      </p>
                    )}

                    {latestRev && latestRev.checklist.length > 0 && (
                      <ul className="space-y-1.5">
                        {latestRev.checklist.map((chk) => (
                          <li key={chk.id} className="flex items-start gap-2 text-xs text-slate-700">
                            {chk.completed ? (
                              <CheckSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <Square className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                            )}
                            <span className={chk.completed ? 'line-through text-slate-400' : ''}>
                              {chk.text}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {latestRev?.attachments && latestRev.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {latestRev.attachments.map((att) => {
                          const safeHref = safeExternalUrl(att.webViewLink);
                          return activeRole === UserRole.ADMIN && safeHref ? (
                            <a
                              key={att.id}
                              href={safeHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#0B1426] bg-sky-50 hover:bg-sky-100 rounded border border-sky-200/70"
                            >
                              <Paperclip className="w-3 h-3 shrink-0" />
                              <span className="truncate max-w-[180px]">{att.fileName}</span>
                            </a>
                          ) : (
                            <span
                              key={att.id}
                              title="Tautan unduh langsung hanya tersedia untuk Admin SMK2"
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 bg-slate-50 rounded border border-slate-200"
                            >
                              <Paperclip className="w-3 h-3 shrink-0" />
                              <span className="truncate max-w-[180px]">{att.fileName}</span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 tabular-nums">
                      Diperbarui {formatTimestampID(el.updatedAt)}
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openElementDrawer(el.id)}
                        className="text-slate-600 hover:text-slate-900 font-medium cursor-pointer"
                      >
                        Riwayat
                      </button>
                      {activeRole === UserRole.ADMIN && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedElementId(el.id);
                            setActiveTab('edit_lampiran');
                          }}
                          className="inline-flex items-center gap-1 text-[#0B1426] font-semibold hover:underline cursor-pointer"
                        >
                          Buka Draft Laporan
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center gap-2">
            <History className="w-4 h-4 text-[#0B1426]" />
            <h3 className="text-sm font-semibold text-slate-900">
              Audit Trail Transisi Status (Append-Only)
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-3 px-4 whitespace-nowrap">Waktu</th>
                  <th className="py-3 px-4 whitespace-nowrap">Elemen</th>
                  <th className="py-3 px-4">Aksi &amp; File</th>
                  <th className="py-3 px-4 whitespace-nowrap">Aktor &amp; Peran</th>
                  <th className="py-3 px-4 whitespace-nowrap">Transisi Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      Belum ada rekaman jejak audit.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => (
                    <tr
                      key={log.id}
                      onClick={() => openElementDrawer(log.elementId)}
                      className="hover:bg-red-50/35 cursor-pointer"
                    >
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                        {formatTimestampID(log.timestamp)}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-[#C8102E] whitespace-nowrap">
                        {log.elementId}
                      </td>
                      <td className="py-3 px-4 min-w-[240px]">
                        <p className="font-medium text-slate-900">{log.action}</p>
                        {log.fileName && (
                          <p className="font-mono text-[11px] text-slate-500 truncate max-w-[380px] mt-0.5">
                            {log.fileName}
                          </p>
                        )}
                        {log.note && (
                          <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">{log.note}</p>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="text-slate-800">{log.actorName}</p>
                        <p className="text-[11px] text-slate-500">{log.actorRole}</p>
                      </td>
                      <td className="py-3 px-4 text-[11px] text-slate-600 whitespace-nowrap">
                        {log.previousStatus === 'NONE'
                          ? '—'
                          : STATUS_META[log.previousStatus]?.shortLabel || log.previousStatus}{' '}
                        &rarr;{' '}
                        <span className="font-semibold text-slate-900">
                          {STATUS_META[log.nextStatus]?.shortLabel || log.nextStatus}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
