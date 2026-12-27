import React, { useEffect, useMemo, useState } from 'react';
import { Lock, Search, CheckCircle2 } from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { ElementRevision, ElementStatus } from '../types/smk2';
import { TOTAL_ELEMENTS } from '../data/smk2Elements';
import { WordViewer } from '../components/WordViewer';
import { formatTimestampID } from '../utils/filename';

export const ArsipAccView: React.FC = () => {
  const { elements, selectedElementId, setSelectedElementId, activeRole, loadRevisionsForElement } =
    usePortal();

  const [search, setSearch] = useState('');
  const [revisions, setRevisions] = useState<ElementRevision[]>([]);

  const approvedElements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return elements.filter((el) => {
      if (el.status !== ElementStatus.APPROVED_FINAL) return false;
      if (q) {
        return `${el.code} ${el.title} ${el.fileName} ${el.finalApprovedBy || ''}`
          .toLowerCase()
          .includes(q);
      }
      return true;
    });
  }, [elements, search]);

  const activeElement = useMemo(() => {
    return approvedElements.find((e) => e.id === selectedElementId) || approvedElements[0] || null;
  }, [approvedElements, selectedElementId]);

  useEffect(() => {
    if (!activeElement) return;
    loadRevisionsForElement(activeElement.id)
      .then(setRevisions)
      .catch(() => setRevisions([]));
  }, [activeElement?.id, loadRevisionsForElement]);

  if (approvedElements.length === 0) {
    return (
      <div className="p-6 max-w-2xl mx-auto mt-8">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-10 text-center space-y-2">
          <Lock className="w-8 h-8 text-slate-400 mx-auto" />
          <h2 className="font-display text-base font-semibold text-slate-900">
            Arsip ACC Final Masih Kosong
          </h2>
          <p className="text-xs text-slate-500">
            Dokumen yang telah memperoleh persetujuan akhir <strong>ACC by PH</strong> akan terkunci permanen dan tampil di sini.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-[1400px] mx-auto">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Approved List */}
        <div className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-xl overflow-hidden lg:sticky lg:top-[84px]">
          <div className="p-3.5 border-b border-[#E2E8F0] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Dokumen Terkunci (Final)
              </span>
              <span className="font-mono text-emerald-700 font-semibold tabular-nums">
                {approvedElements.length} / {TOTAL_ELEMENTS}
              </span>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari arsip final..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-[#E2E8F0] rounded-lg focus:outline-none focus:border-sky-600"
              />
            </div>
          </div>

          <div className="max-h-[580px] overflow-y-auto divide-y divide-slate-100">
            {approvedElements.map((el) => {
              const selected = el.id === activeElement?.id;
              return (
                <button
                  key={el.id}
                  type="button"
                  onClick={() => setSelectedElementId(el.id)}
                  className={`w-full text-left p-3.5 transition-colors cursor-pointer ${
                    selected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#0B1426]">{el.code}</span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                      <Lock className="w-3 h-3" />
                      ACC Final
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-800 line-clamp-1">{el.title}</p>
                  <p className="mt-1 font-mono text-[10px] text-slate-500 truncate">{el.fileName}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Locked Metadata & Viewer */}
        <div className="lg:col-span-8 space-y-4 min-w-0">
          {activeElement && (
            <>
              <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-[#0B1426]">
                        {activeElement.code}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeElement.category}</span>
                    </div>
                    <h2 className="mt-1 font-display text-lg font-semibold text-slate-900">
                      {activeElement.title}
                    </h2>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                    <Lock className="w-3.5 h-3.5" />
                    Terkunci Permanen
                  </span>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
                  <div>
                    <dt className="text-slate-500">ACC Tahap 1 (PJK2)</dt>
                    <dd className="mt-0.5 text-slate-900 font-medium">
                      {activeElement.pjk2ApprovedBy || '—'} ·{' '}
                      <span className="text-slate-500 font-normal tabular-nums">
                        {formatTimestampID(activeElement.pjk2ApprovedAt)}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">ACC Final (Plant Head)</dt>
                    <dd className="mt-0.5 text-emerald-800 font-medium">
                      {activeElement.finalApprovedBy || '—'} ·{' '}
                      <span className="text-slate-500 font-normal tabular-nums">
                        {formatTimestampID(activeElement.finalApprovedAt)}
                      </span>
                    </dd>
                  </div>
                </dl>
              </div>

              <WordViewer
                element={activeElement}
                revisions={revisions}
                viewerRole={activeRole}
                maxHeightClass="h-[540px]"
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
};
