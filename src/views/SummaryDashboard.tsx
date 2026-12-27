import React, { useMemo, useState } from 'react';
import {
  Search,
  Download,
  Printer,
  Database,
  ArrowUpRight,
  RotateCcw,
  RefreshCw,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { ElementStatus, STATUS_META, UserRole } from '../types/smk2';
import { SMK2_PILLARS, TOTAL_ELEMENTS } from '../data/smk2Elements';
import { StatusText } from '../components/StatusIndicator';
import { exportElementsToCsv, formatShortDateID } from '../utils/filename';

const TOTAL_FIXED = TOTAL_ELEMENTS;

type FilterKey = 'ALL' | 'REVISION' | ElementStatus;

export const SummaryDashboard: React.FC = () => {
  const {
    elements,
    selectedPeriod,
    outdatedFirestoreCount,
    isLoadingData,
    openElementDrawer,
    appMode,
    activeRole,
    seedFirestore97Elements,
    syncOfficialElementTitles,
    pushToast,
  } = usePortal();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterKey>('ALL');
  const [pillarFilter, setPillarFilter] = useState<number | 'ALL'>('ALL');
  const [seeding, setSeeding] = useState(false);
  const [syncingTitles, setSyncingTitles] = useState(false);

  const outdatedTitleCount = outdatedFirestoreCount;

  const handleSyncTitles = async () => {
    setSyncingTitles(true);
    try {
      await syncOfficialElementTitles();
    } catch (err) {
      pushToast({
        title: 'Gagal menyinkronkan nama elemen',
        message: err instanceof Error ? err.message : 'Pastikan akun Admin memiliki akses.',
        severity: 'critical',
      });
    } finally {
      setSyncingTitles(false);
    }
  };

  const stats = useMemo(() => {
    const draft = elements.filter((e) => e.status === ElementStatus.DRAFT_ATTACHMENT).length;
    const pendingPjk2 = elements.filter((e) => e.status === ElementStatus.PENDING_PJK2_REVIEW).length;
    const revPjk2 = elements.filter((e) => e.status === ElementStatus.REVISION_REQUIRED_PJK2).length;
    const pendingPh = elements.filter((e) => e.status === ElementStatus.PENDING_PH_REVIEW).length;
    const revPh = elements.filter((e) => e.status === ElementStatus.REVISION_REQUIRED_PH).length;
    const approved = elements.filter((e) => e.status === ElementStatus.APPROVED_FINAL).length;
    const submitted = elements.length - draft;
    const accByPjk2Interim = pendingPh + revPh + approved;

    return {
      draft,
      pendingPjk2,
      revPjk2,
      pendingPh,
      revPh,
      approved,
      submitted,
      totalRev: revPjk2 + revPh,
      accByPjk2Interim,
      approvedPct: Math.round((approved / TOTAL_FIXED) * 100),
      submittedPct: Math.round((submitted / TOTAL_FIXED) * 100),
    };
  }, [elements]);

  const pillarBreakdown = useMemo(() => {
    return SMK2_PILLARS.map((pillar) => {
      const items = elements.filter((e) => e.pillarIndex === pillar.index);
      const approved = items.filter((e) => e.status === ElementStatus.APPROVED_FINAL).length;
      const pendingPh = items.filter((e) => e.status === ElementStatus.PENDING_PH_REVIEW).length;
      const pendingPjk2 = items.filter((e) => e.status === ElementStatus.PENDING_PJK2_REVIEW).length;
      const revPh = items.filter((e) => e.status === ElementStatus.REVISION_REQUIRED_PH).length;
      const revPjk2 = items.filter((e) => e.status === ElementStatus.REVISION_REQUIRED_PJK2).length;
      const draft = items.filter((e) => e.status === ElementStatus.DRAFT_ATTACHMENT).length;
      return {
        ...pillar,
        total: items.length,
        approved,
        pendingPh,
        pendingPjk2,
        revPh,
        revPjk2,
        draft,
      };
    }).filter((p) => p.total > 0);
  }, [elements]);

  const filteredElements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return elements.filter((el) => {
      if (pillarFilter !== 'ALL' && el.pillarIndex !== pillarFilter) return false;
      if (statusFilter === 'REVISION') {
        if (
          el.status !== ElementStatus.REVISION_REQUIRED_PJK2 &&
          el.status !== ElementStatus.REVISION_REQUIRED_PH
        ) {
          return false;
        }
      } else if (statusFilter !== 'ALL' && el.status !== statusFilter) {
        return false;
      }
      if (q) {
        const hay = `${el.code} ${el.title} ${el.category} ${el.fileName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [elements, search, statusFilter, pillarFilter]);

  const handleSeed = async (mode: 'clean' | 'demo') => {
    setSeeding(true);
    try {
      await seedFirestore97Elements(mode);
    } catch {
      pushToast({
        title: 'Gagal menginisialisasi Firestore',
        message: 'Pastikan akun Anda memiliki peran ADMIN dan email terverifikasi.',
        severity: 'critical',
      });
    } finally {
      setSeeding(false);
    }
  };

  if (isLoadingData) {
    return (
      <div className="p-6 max-w-[1360px] mx-auto space-y-5">
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-[#E2E8F0] rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="h-36 bg-white border border-[#E2E8F0] rounded-xl animate-pulse" />
        <div className="h-80 bg-white border border-[#E2E8F0] rounded-xl animate-pulse" />
      </div>
    );
  }

  // Empty live Firestore state — explicit user-triggered initialization
  if (appMode === 'live' && elements.length === 0) {
    return (
      <div className="p-6 max-w-2xl mx-auto mt-10">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-sky-50 text-[#0B1426] mx-auto flex items-center justify-center">
            <Database className="w-6 h-6" />
          </div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Data Periode {selectedPeriod} Belum Diinisialisasi
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Database Firestore Anda terhubung, namun {TOTAL_FIXED} elemen audit SMK2 (<span className="font-mono">a.1.a</span> – <span className="font-mono">e.6.a</span>) untuk <strong>Periode {selectedPeriod}</strong> belum dibuat. Pilih mode inisialisasi awal di bawah ini.
          </p>
          {activeRole === UserRole.ADMIN ? (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={seeding}
                onClick={() => handleSeed('clean')}
                className="px-4 py-2.5 text-sm font-medium text-white bg-[#0B1426] hover:bg-[#172540] rounded-lg cursor-pointer disabled:opacity-60"
              >
                {seeding ? 'Menyimpan...' : `Inisialisasi ${TOTAL_FIXED} Draf Bersih`}
              </button>
              <button
                type="button"
                disabled={seeding}
                onClick={() => handleSeed('demo')}
                className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer disabled:opacity-60"
              >
                Isi dengan Contoh Status
              </button>
            </div>
          ) : (
            <p className="text-xs text-amber-700">
              Hubungi pengguna dengan peran <strong>Admin SMK2</strong> untuk menginisialisasi {TOTAL_FIXED} elemen awal.
            </p>
          )}
        </div>
      </div>
    );
  }

  const stackedSegments = [
    { label: 'ACC Final (PH)', count: stats.approved, color: 'bg-emerald-600' },
    { label: 'Review Plant Head', count: stats.pendingPh, color: 'bg-sky-600' },
    { label: 'Review PJK2', count: stats.pendingPjk2, color: 'bg-amber-500' },
    { label: 'Revisi PH', count: stats.revPh, color: 'bg-orange-500' },
    { label: 'Revisi PJK2', count: stats.revPjk2, color: 'bg-rose-600' },
    { label: 'Draf Lampiran', count: stats.draft, color: 'bg-slate-300' },
  ];

  return (
    <div className="p-4 sm:p-6 max-w-[1380px] mx-auto space-y-6">
      {activeRole === UserRole.ADMIN && outdatedTitleCount > 0 && (
        <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 flex flex-wrap items-center justify-between gap-3 no-print">
          <p className="text-xs text-sky-900">
            Terdapat <strong>{outdatedTitleCount} elemen</strong> di database yang deskripsinya belum disinkronkan dengan daftar resmi PDF SMK2 (<span className="font-mono">a.1.a</span> – <span className="font-mono">e.6.a</span>).
          </p>
          <button
            type="button"
            disabled={syncingTitles}
            onClick={handleSyncTitles}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0B1426] hover:bg-[#172540] rounded-lg cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingTitles ? 'animate-spin' : ''}`} />
            {syncingTitles ? 'Menyinkronkan...' : 'Sinkronkan Nama Elemen'}
          </button>
        </div>
      )}

      {/* Executive Summary Banner */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs text-slate-500">
              <span className="font-semibold text-[#C8102E]">Report System SMK2 IPP Kalteng–1</span> · Permen ESDM No. 10/2021 ·{' '}
              <span className="font-mono font-semibold text-[#0B1426] tabular-nums">{TOTAL_FIXED}</span> elemen (
              <span className="font-mono">a.1.a</span> – <span className="font-mono">e.6.a</span>)
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0B1426]">
              Progres Penyelesaian Audit SMK2 — Periode {selectedPeriod}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-4 no-print shrink-0">
            <div className="pr-4 border-r border-[#E2E8F0] text-left sm:text-right">
              <p className="text-[11px] text-slate-500">Capaian ACC Final</p>
              <p className="font-mono text-xl font-bold text-[#0B1426] tabular-nums leading-tight">
                {stats.approvedPct}%{' '}
                <span className="text-xs font-normal text-slate-500">
                  ({stats.approved}/{TOTAL_FIXED})
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  exportElementsToCsv(elements, selectedPeriod);
                  pushToast({
                    title: 'Ekspor CSV berhasil',
                    message: `Rekapitulasi ${elements.length} elemen SMK2 Periode ${selectedPeriod} telah diunduh.`,
                    severity: 'success',
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B1426] bg-white border border-[#E2E8F0] rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B1426] rounded-lg hover:bg-[#172540] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak / PDF
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Mandatory 97-Element KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Elemen</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {TOTAL_FIXED}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Target wajib audit</p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-slate-500">Sudah Diunggah</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {stats.submitted}
            <span className="text-sm font-normal text-slate-400">/{TOTAL_FIXED}</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {stats.submittedPct}% masuk alur kerja
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-slate-500">Perlu Revisi</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-rose-700 tabular-nums">
            {stats.totalRev}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            PJK2: {stats.revPjk2} · PH: {stats.revPh}
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-slate-500">Review PJK2</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {stats.pendingPjk2}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">Menunggu verifikasi tahap 1</p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-slate-500">Review Plant Head</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-sky-700 tabular-nums">
            {stats.pendingPh}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            {stats.accByPjk2Interim} sudah ACC PJK2
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
          <p className="text-xs text-slate-500">ACC Final (Terkunci)</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {stats.approved}
          </p>
          <p className="mt-1 text-[11px] text-emerald-700 tabular-nums">
            {stats.approvedPct}% selesai disahkan
          </p>
        </div>
      </div>

      {/* Stacked Breakdown Bar + 5-Pillar Matrix */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 bg-white border border-[#E2E8F0] rounded-xl p-5 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Distribusi Status {TOTAL_FIXED} Elemen
              </h3>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {stats.approved} / {TOTAL_FIXED} Final ({stats.approvedPct}%)
              </span>
            </div>

            <div className="mt-4 h-5 w-full rounded-md overflow-hidden flex bg-slate-100">
              {stackedSegments.map((seg) => {
                if (seg.count === 0) return null;
                const widthPct = (seg.count / TOTAL_FIXED) * 100;
                return (
                  <div
                    key={seg.label}
                    className={`${seg.color} h-full transition-all duration-300`}
                    style={{ width: `${widthPct}%` }}
                    title={`${seg.label}: ${seg.count} elemen (${Math.round(widthPct)}%)`}
                  />
                );
              })}
            </div>

            <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5">
              {stackedSegments.map((seg) => (
                <div key={seg.label} className="flex items-center justify-between text-xs gap-2">
                  <span className="flex items-center gap-2 text-slate-600 truncate">
                    <span className={`w-2.5 h-2.5 rounded-xs shrink-0 ${seg.color}`} />
                    <span className="truncate">{seg.label}</span>
                  </span>
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {seg.count}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              Total kumulatif revisi tercatat:{' '}
              <strong className="font-mono text-slate-800 tabular-nums">
                {elements.reduce((acc, el) => acc + el.pjk2RevCount + el.phRevCount, 0)}
              </strong>{' '}
              siklus
            </span>
            <span>
              Draf belum diunggah:{' '}
              <strong className="font-mono text-slate-800 tabular-nums">{stats.draft}</strong> elemen
            </span>
          </div>
        </div>

        <div className="xl:col-span-5 bg-white border border-[#E2E8F0] rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3.5">
            Capaian per Elemen SMK2
          </h3>
          <div className="space-y-3.5">
            {pillarBreakdown.map((p) => {
              const pct = p.total > 0 ? Math.round((p.approved / p.total) * 100) : 0;
              return (
                <div key={p.index}>
                  <div className="flex items-baseline justify-between gap-2 text-xs mb-1">
                    <button
                      type="button"
                      onClick={() =>
                        setPillarFilter((cur) => (cur === p.index ? 'ALL' : p.index))
                      }
                      className={`font-medium truncate text-left cursor-pointer hover:text-[#0B1426] ${
                        pillarFilter === p.index ? 'text-[#0B1426] underline' : 'text-slate-800'
                      }`}
                    >
                      {p.name}
                    </button>
                    <span className="font-mono text-slate-500 tabular-nums shrink-0">
                      {p.approved}/{p.total} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden flex">
                    {p.approved > 0 && (
                      <div
                        className="bg-emerald-600 h-full transition-all duration-300"
                        style={{ width: `${(p.approved / p.total) * 100}%` }}
                        title={`ACC Final (PH): ${p.approved}`}
                      />
                    )}
                    {p.pendingPh > 0 && (
                      <div
                        className="bg-sky-600 h-full transition-all duration-300"
                        style={{ width: `${(p.pendingPh / p.total) * 100}%` }}
                        title={`Review Plant Head: ${p.pendingPh}`}
                      />
                    )}
                    {p.pendingPjk2 > 0 && (
                      <div
                        className="bg-amber-500 h-full transition-all duration-300"
                        style={{ width: `${(p.pendingPjk2 / p.total) * 100}%` }}
                        title={`Review PJK2: ${p.pendingPjk2}`}
                      />
                    )}
                    {p.revPh > 0 && (
                      <div
                        className="bg-orange-500 h-full transition-all duration-300"
                        style={{ width: `${(p.revPh / p.total) * 100}%` }}
                        title={`Revisi PH: ${p.revPh}`}
                      />
                    )}
                    {p.revPjk2 > 0 && (
                      <div
                        className="bg-rose-600 h-full transition-all duration-300"
                        style={{ width: `${(p.revPjk2 / p.total) * 100}%` }}
                        title={`Revisi PJK2: ${p.revPjk2}`}
                      />
                    )}
                    {p.draft > 0 && (
                      <div
                        className="bg-slate-300 h-full transition-all duration-300"
                        style={{ width: `${(p.draft / p.total) * 100}%` }}
                        title={`Draf Lampiran: ${p.draft}`}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Filterable 97-Element Data Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        {/* Table Toolbar */}
        <div className="p-4 border-b border-[#E2E8F0] space-y-3 no-print">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari elemen (a.1.a), deskripsi, atau nama file..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-[#E2E8F0] rounded-lg focus:outline-none focus:bg-white focus:border-sky-600"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div
                className="flex items-center gap-1"
                role="group"
                aria-label="Filter elemen A sampai E"
              >
                <span className="text-xs font-medium text-slate-500 mr-1">Elemen:</span>
                <button
                  type="button"
                  onClick={() => setPillarFilter('ALL')}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                    pillarFilter === 'ALL'
                      ? 'bg-[#0B1426] text-white border-[#0B1426]'
                      : 'bg-white text-slate-600 border-[#E2E8F0] hover:bg-slate-50 hover:text-[#0B1426]'
                  }`}
                >
                  Semua
                </button>
                {SMK2_PILLARS.map((p) => {
                  const isActive = pillarFilter === p.index;
                  return (
                    <button
                      key={p.index}
                      type="button"
                      title={p.name}
                      onClick={() => setPillarFilter((cur) => (cur === p.index ? 'ALL' : p.index))}
                      className={`w-8 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#C8102E] text-white border-[#C8102E]'
                          : 'bg-white text-slate-700 border-[#E2E8F0] hover:bg-slate-50 hover:text-[#0B1426]'
                      }`}
                    >
                      {p.letter}
                    </button>
                  );
                })}
              </div>

              {(search || statusFilter !== 'ALL' || pillarFilter !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('ALL');
                    setPillarFilter('ALL');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-xs text-slate-600 hover:text-[#0B1426] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Interactive Status Filter Buttons */}
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {(
              [
                { key: 'ALL', label: `Semua (${elements.length})` },
                { key: ElementStatus.DRAFT_ATTACHMENT, label: `Draf (${stats.draft})` },
                { key: ElementStatus.PENDING_PJK2_REVIEW, label: `Review PJK2 (${stats.pendingPjk2})` },
                { key: 'REVISION', label: `Revisi (${stats.totalRev})` },
                { key: ElementStatus.PENDING_PH_REVIEW, label: `Review PH (${stats.pendingPh})` },
                { key: ElementStatus.APPROVED_FINAL, label: `ACC Final (${stats.approved})` },
              ] as Array<{ key: FilterKey; label: string }>
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  statusFilter === tab.key
                    ? 'bg-[#0B1426] text-white'
                    : 'bg-slate-100 text-slate-600 hover:text-[#0B1426] hover:bg-slate-200/70'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* High-Density Data Grid */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="py-3 px-4 whitespace-nowrap">Elemen</th>
                <th className="py-3 px-4">Deskripsi Elemen</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Versi</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Rev PJK2 / PH</th>
                <th className="py-3 px-4 whitespace-nowrap">Diperbarui</th>
                <th className="py-3 px-4 text-right whitespace-nowrap no-print">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredElements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Tidak ada elemen yang sesuai dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                filteredElements.map((el) => (
                  <tr
                    key={el.id}
                    onClick={() => openElementDrawer(el.id)}
                    className="hover:bg-red-50/35 transition-colors cursor-pointer"
                  >
                    <td className="py-2.5 px-4 font-mono font-semibold text-[#C8102E] whitespace-nowrap">
                      {el.code}
                    </td>
                    <td className="py-2.5 px-4 min-w-[260px] max-w-[460px]">
                      <p className="font-medium text-[#0B1426] truncate">{el.title}</p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {el.category} · <span className="font-mono">{el.fileName}</span>
                      </p>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <StatusText status={el.status} compact />
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      {el.currentVersion === 0 ? '—' : `v${el.currentVersion}`}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {el.pjk2RevCount} / {el.phRevCount}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 tabular-nums whitespace-nowrap">
                      {formatShortDateID(el.updatedAt)}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap no-print">
                      <span className="inline-flex items-center gap-1 text-[#0B1426] font-semibold">
                        Detail
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-2.5 bg-slate-50 border-t border-[#E2E8F0] flex items-center justify-between text-xs text-slate-500">
          <span className="tabular-nums">
            Menampilkan {filteredElements.length} dari {elements.length} elemen (target tetap {TOTAL_FIXED})
          </span>
          <span className="hidden sm:inline">
            Klik baris untuk membuka panel riwayat &amp; checklist
          </span>
        </div>
      </div>

      {/* Print footer metadata */}
      <div className="hidden print:block pt-4 border-t border-slate-300 text-xs text-slate-600">
        Dicetak dari SMK2 Revision &amp; Approval Portal — Total {TOTAL_FIXED} Elemen · ACC Final:{' '}
        {stats.approved} ({stats.approvedPct}%) · {STATUS_META[ElementStatus.PENDING_PJK2_REVIEW].label}:{' '}
        {stats.pendingPjk2} · {STATUS_META[ElementStatus.PENDING_PH_REVIEW].label}: {stats.pendingPh}
      </div>
    </div>
  );
};
