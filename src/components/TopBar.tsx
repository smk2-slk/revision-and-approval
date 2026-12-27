import React, { useState, useRef, useEffect } from 'react';
import {
  Bell,
  Menu,
  ArrowRight,
  CheckCheck,
  AlertCircle,
  Info,
  CheckCircle2,
  AlertTriangle,
  X,
  Calendar,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { NavTab, ROLE_META, UserRole } from '../types/smk2';
import { TOTAL_ELEMENTS } from '../data/smk2Elements';
import { formatRelativeTimeID } from '../utils/filename';

interface TopBarProps {
  onOpenMobileMenu: () => void;
}

const TAB_TITLES: Record<NavTab, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Summary Dashboard',
    subtitle: `Rekapitulasi progres ${TOTAL_ELEMENTS} elemen audit SMK2`,
  },
  edit_lampiran: {
    title: 'Draft Laporan',
    subtitle: 'Pantau progres & catatan revisi laporan; unggah hasil akhir dalam format PDF agar tata letak tidak berubah',
  },
  review_pjk2: {
    title: 'Review PJK2',
    subtitle: 'Antrean pemeriksaan tahap 1 & checklist revisi teknis',
  },
  review_ph: {
    title: 'Review Plant Head',
    subtitle: 'Persetujuan akhir (ACC by PH) & penguncian arsip dokumen',
  },
  revisi_riwayat: {
    title: 'Revisi & Riwayat',
    subtitle: 'Daftar checklist revisi aktif, versi file, dan jejak audit',
  },
  arsip_acc: {
    title: 'Arsip ACC (Final)',
    subtitle: 'Repositori dokumen terkunci yang telah disetujui akhir',
  },
};

export const TopBar: React.FC<TopBarProps> = ({ onOpenMobileMenu }) => {
  const {
    activeTab,
    activeRole,
    selectedPeriod,
    hasDriveToken,
    vaultSyncStatus,
    connectGoogleDrive,
    pushToast,
    roleNotifications,
    unreadCount,
    profile,
    markNotificationRead,
    markAllNotificationsRead,
    jumpToElementByRole,
  } = usePortal();

  const [notifOpen, setNotifOpen] = useState(false);
  const [filterUnreadOnly, setFilterUnreadOnly] = useState(false);
  const [dismissedBannerId, setDismissedBannerId] = useState<string | null>(null);
  const [connectingDrive, setConnectingDrive] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  const uid = profile?.uid || '';
  const latestUnread = roleNotifications.find(
    (n) => !n.readBy.includes(uid) && n.id !== dismissedBannerId
  );

  const displayedNotifs = filterUnreadOnly
    ? roleNotifications.filter((n) => !n.readBy.includes(uid))
    : roleNotifications;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    if (notifOpen) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [notifOpen]);

  const tabInfo = TAB_TITLES[activeTab];

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case 'critical':
        return <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />;
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />;
      case 'success':
        return <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />;
      default:
        return <Info className="w-4 h-4 text-sky-600 shrink-0" />;
    }
  };

  return (
    <div className="sticky top-0 z-30 bg-white border-b border-[#E2E8F0] no-print">
      {/* Main Top Header */}
      <header className="h-16 px-4 sm:px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
            aria-label="Buka navigasi"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-base sm:text-lg font-bold text-[#0B1426] truncate whitespace-nowrap">
              {tabInfo.title}
            </h1>
            <p className="hidden sm:block text-xs text-slate-500 truncate">{tabInfo.subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Locked Active Period Indicator (selected at login, cannot switch inside portal) */}
          <div
            className="inline-flex items-center gap-1.5 h-8.5 px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-mono font-semibold text-[#0B1426] whitespace-nowrap select-none"
            title="Periode laporan terkunci selama sesi ini. Untuk ganti tahun, pilih Ganti Peran."
          >
            <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span>{selectedPeriod}</span>
          </div>

          {/* Always-visible Google Drive Connection Indicator: Green = Connected, Red = Click to Reconnect */}
          {hasDriveToken ? (
            <div
              className="inline-flex items-center gap-1.5 h-8.5 px-2.5 sm:px-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-semibold text-emerald-700 whitespace-nowrap select-none"
              title="Koneksi Google Drive aktif (smk2.slk@gmail.com)"
              aria-label="Terkoneksi dengan Google Drive smk2.slk@gmail.com"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Terkoneksi Google</span>
              <span className="sm:hidden">Google</span>
            </div>
          ) : (
            <button
              type="button"
              disabled={connectingDrive}
              onClick={async () => {
                setConnectingDrive(true);
                try {
                  await connectGoogleDrive();
                } catch (err) {
                  pushToast({
                    title: 'Gagal menghubungkan Google Drive',
                    message: err instanceof Error ? err.message : 'Pastikan memilih akun smk2.slk@gmail.com dan izinkan popup.',
                    severity: 'warning',
                  });
                } finally {
                  setConnectingDrive(false);
                }
              }}
              className="inline-flex items-center gap-1.5 h-8.5 px-2.5 sm:px-3 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 cursor-pointer whitespace-nowrap disabled:opacity-60 transition-colors"
              title="Google Drive smk2.slk@gmail.com belum terhubung — klik untuk menghubungkan"
              aria-label="Koneksi Google Drive smk2.slk@gmail.com terputus, klik untuk koneksi ulang"
            >
              <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">
                {connectingDrive ? 'Menghubungkan...' : 'Koneksi Ulang Google'}
              </span>
              <span className="sm:hidden">
                {connectingDrive ? '...' : 'Koneksi Ulang'}
              </span>
            </button>
          )}

          {/* Active Role Readout */}
          <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-500 whitespace-nowrap px-1">
            <span className="font-semibold text-[#0B1426]">{ROLE_META[activeRole].label}</span>
            <span aria-hidden="true">·</span>
            <span>SMK2</span>
          </div>

          {/* Notification Bell & Popover */}
          <div className="relative" ref={popoverRef}>
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              className="relative flex items-center gap-2 h-8.5 px-3 rounded-lg border border-[#E2E8F0] bg-white hover:bg-slate-50 text-[#0B1426] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              aria-label={`Notifikasi (${unreadCount} belum dibaca)`}
            >
              <Bell className="w-4 h-4 text-slate-600" />
              <span className="hidden sm:inline text-xs font-medium">Notifikasi</span>
              {unreadCount > 0 && (
                <span className="font-mono text-[11px] font-bold text-[#C8102E] tabular-nums">
                  ({unreadCount})
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-[340px] sm:w-[390px] max-w-[92vw] bg-white border border-[#E2E8F0] rounded-xl shadow-lg overflow-hidden animate-fade-slide">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      Notifikasi {ROLE_META[activeRole].shortLabel}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {unreadCount} belum dibaca dari {roleNotifications.length} total
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    disabled={unreadCount === 0}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0B1426] hover:underline disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Tandai semua
                  </button>
                </div>

                {/* Filter Toggle */}
                <div className="px-4 py-2 bg-slate-50 border-b border-slate-100 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFilterUnreadOnly(false)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                      !filterUnreadOnly ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Semua
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterUnreadOnly(true)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                      filterUnreadOnly ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Belum dibaca ({unreadCount})
                  </button>
                </div>

                <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-100">
                  {displayedNotifs.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      Tidak ada notifikasi {filterUnreadOnly ? 'yang belum dibaca' : 'untuk peran ini'}.
                    </div>
                  ) : (
                    displayedNotifs.map((n) => {
                      const isRead = n.readBy.includes(uid);
                      return (
                        <div
                          key={n.id}
                          className={`p-3.5 transition-colors ${isRead ? 'bg-white' : 'bg-sky-50/45'}`}
                        >
                          <div className="flex items-start gap-2.5">
                            {getSeverityIcon(n.severity)}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-baseline justify-between gap-2">
                                <p className={`text-xs ${isRead ? 'font-medium text-slate-700' : 'font-semibold text-slate-900'}`}>
                                  {n.title}
                                </p>
                                <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                                  {formatRelativeTimeID(n.createdAt)}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 mt-0.5 leading-snug">
                                {n.message}
                              </p>
                              <div className="mt-2 flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => {
                                    markNotificationRead(n.id);
                                    jumpToElementByRole(n.elementId);
                                    setNotifOpen(false);
                                  }}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0B1426] hover:underline cursor-pointer"
                                >
                                  Buka {n.elementId}
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                                {!isRead && (
                                  <button
                                    type="button"
                                    onClick={() => markNotificationRead(n.id)}
                                    className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                                  >
                                    Tandai dibaca
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Drive 97-Folder Auto-Provisioning Progress Bar */}
      {vaultSyncStatus?.active && (
        <div className="px-4 sm:px-6 py-2 border-t border-sky-200 bg-sky-50 flex items-center justify-between gap-3 text-xs text-sky-900">
          <span className="truncate font-medium">
            Menyiapkan folder Google Drive: <span className="font-mono">{vaultSyncStatus.label}</span>
          </span>
          <span className="font-mono text-[11px] tabular-nums shrink-0">
            {vaultSyncStatus.done}/{vaultSyncStatus.total}
          </span>
        </div>
      )}

      {/* Role-Aware Persistent Actionable Notification Bar */}
      {latestUnread && (
        <div
          className={`px-4 sm:px-6 py-2 border-t flex items-center justify-between gap-3 text-xs ${
            latestUnread.severity === 'critical'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : latestUnread.severity === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : latestUnread.severity === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-sky-50 border-sky-200 text-sky-900'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {getSeverityIcon(latestUnread.severity)}
            <span className="truncate">
              <strong className="font-semibold">{latestUnread.title}:</strong>{' '}
              {latestUnread.message}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                markNotificationRead(latestUnread.id);
                jumpToElementByRole(latestUnread.elementId);
              }}
              className="inline-flex items-center gap-1 font-semibold underline-offset-2 hover:underline cursor-pointer whitespace-nowrap"
            >
              Buka {latestUnread.elementId}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDismissedBannerId(latestUnread.id)}
              className="p-0.5 opacity-60 hover:opacity-100 cursor-pointer"
              aria-label="Sembunyikan banner"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

    </div>
  );
};
