import React from 'react';
import {
  LayoutDashboard,
  FileText,
  ClipboardCheck,
  ShieldCheck,
  History,
  Archive,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Users,
  UserCog,
  X,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { ElementStatus, NavTab, ROLE_META, UserRole } from '../types/smk2';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ mobileOpen, onCloseMobile }) => {
  const {
    activeTab,
    setActiveTab,
    sidebarCollapsed,
    toggleSidebar,
    elements,
    activeRole,
    profile,
    canManageAccess,
    openAdminPanel,
    openRoleSelector,
    signOutPortal,
  } = usePortal();

  const pjk2QueueCount = elements.filter((e) => e.status === ElementStatus.PENDING_PJK2_REVIEW).length;
  const phQueueCount = elements.filter((e) => e.status === ElementStatus.PENDING_PH_REVIEW).length;
  const revisionCount = elements.filter(
    (e) =>
      e.status === ElementStatus.REVISION_REQUIRED_PJK2 ||
      e.status === ElementStatus.REVISION_REQUIRED_PH
  ).length;
  const approvedCount = elements.filter((e) => e.status === ElementStatus.APPROVED_FINAL).length;

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ElementType;
    count?: number;
    highlightFor?: UserRole;
  }> = [
    { id: 'dashboard', label: 'Summary Dashboard', icon: LayoutDashboard },
    {
      id: 'edit_lampiran',
      label: 'Draft Laporan',
      icon: FileText,
      count: revisionCount > 0 ? revisionCount : undefined,
      highlightFor: UserRole.ADMIN,
    },
    {
      id: 'review_pjk2',
      label: 'Review PJK2',
      icon: ClipboardCheck,
      count: pjk2QueueCount,
      highlightFor: UserRole.PJK2,
    },
    {
      id: 'review_ph',
      label: 'Review Plant Head',
      icon: ShieldCheck,
      count: phQueueCount,
      highlightFor: UserRole.PLANT_HEAD,
    },
    { id: 'revisi_riwayat', label: 'Revisi & Riwayat', icon: History },
    { id: 'arsip_acc', label: 'Arsip ACC (Final)', icon: Archive, count: approvedCount },
  ];

  const handleSelect = (tab: NavTab) => {
    setActiveTab(tab);
    onCloseMobile();
  };

  const renderContent = (isMobile: boolean) => {
    const collapsed = isMobile ? false : sidebarCollapsed;

    return (
      <div className="flex flex-col h-full bg-white text-[#0B1426] select-none border-r border-[#E2E8F0]">
        {/* Crisp White Corporate Header with SKS–ESDM Logos */}
        <div
          className={`relative flex items-center h-16 border-b border-[#E2E8F0] shrink-0 ${
            collapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            className="flex items-center gap-2 min-w-0 cursor-pointer"
            title="Report System SMK2 IPP Kalteng–1"
          >
            {collapsed ? (
              <span className="w-8 h-8 rounded-lg bg-[#0B1426] text-white font-display text-xs font-bold flex items-center justify-center">
                K2
              </span>
            ) : (
              <img
                src="./assets/sks-esdm-logos.png"
                alt="PT. SKS Listrik Kalimantan | Kementerian ESDM"
                className="h-8 w-auto object-contain select-none"
                draggable={false}
              />
            )}
          </button>

          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              className="p-1.5 rounded-md text-slate-500 hover:text-[#0B1426] hover:bg-slate-100 cursor-pointer"
              aria-label="Tutup menu"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            !collapsed && (
              <button
                type="button"
                onClick={toggleSidebar}
                className="p-1.5 rounded-md text-slate-400 hover:text-[#0B1426] hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                title="Perkecil sidebar"
                aria-label="Perkecil sidebar"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            )
          )}
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-1">
          {!isMobile && collapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              className="w-full flex items-center justify-center h-9 mb-2 rounded-lg text-slate-500 hover:text-[#0B1426] hover:bg-slate-100 transition-colors cursor-pointer"
              title="Perluas sidebar"
              aria-label="Perluas sidebar"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}

          {!collapsed && (
            <p className="px-2.5 pt-1 pb-1.5 text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">
              Menu Utama
            </p>
          )}

          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const emphasizeCount = item.highlightFor === activeRole && (item.count ?? 0) > 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                title={collapsed ? item.label : undefined}
                className={`relative w-full flex items-center rounded-lg transition-colors cursor-pointer text-left ${
                  collapsed ? 'justify-center h-10 px-0' : 'justify-between h-10 px-3 gap-2.5'
                } ${
                  active
                    ? 'bg-red-50/80 text-[#C8102E] font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-[#0B1426]'
                }`}
              >
                {active && !collapsed && (
                  <span
                    className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#C8102E]"
                    aria-hidden="true"
                  />
                )}
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-[#C8102E]' : 'text-slate-500'
                    }`}
                  />
                  {!collapsed && (
                    <span className="text-[13px] truncate whitespace-nowrap">{item.label}</span>
                  )}
                </span>
                {!collapsed && typeof item.count === 'number' && (
                  <span
                    className={`font-mono text-[11px] tabular-nums shrink-0 ${
                      active
                        ? 'text-[#C8102E] font-semibold'
                        : emphasizeCount
                          ? 'text-[#C8102E] font-semibold'
                          : 'text-slate-400'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom User Profile & Sign Out */}
        <div className="border-t border-[#E2E8F0] p-3 shrink-0 bg-[#FAFBFD]">
          {!collapsed ? (
            <div className="space-y-2.5">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#0B1426] truncate">
                  {profile?.displayName || 'Pengguna Portal'}
                </p>
                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                  {ROLE_META[activeRole].label} · IPP Kalteng–1
                </p>
              </div>
              <div className="flex flex-col gap-1.5">
                {canManageAccess && (
                  <button
                    type="button"
                    onClick={() => {
                      openAdminPanel();
                      onCloseMobile();
                    }}
                    className="w-full flex items-center justify-center gap-2 h-8.5 px-3 rounded-lg text-xs font-semibold text-white bg-[#0B1426] hover:bg-[#172540] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <UserCog className="w-3.5 h-3.5" />
                    Panel Admin
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    openRoleSelector();
                    onCloseMobile();
                  }}
                  className="w-full flex items-center justify-center gap-2 h-8 px-3 rounded-lg text-xs font-medium text-[#0B1426] bg-white border border-[#E2E8F0] hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Users className="w-3.5 h-3.5" />
                  Ganti Peran
                </button>
                <button
                  type="button"
                  onClick={signOutPortal}
                  className="w-full flex items-center justify-center gap-2 h-8 px-3 rounded-lg text-xs font-medium text-slate-600 bg-white border border-[#E2E8F0] hover:bg-red-50 hover:text-[#C8102E] hover:border-red-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Keluar
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {canManageAccess && (
                <button
                  type="button"
                  onClick={openAdminPanel}
                  title="Panel Admin"
                  aria-label="Panel Admin"
                  className="w-full flex items-center justify-center h-9 rounded-lg text-white bg-[#0B1426] hover:bg-[#172540] transition-colors cursor-pointer"
                >
                  <UserCog className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={openRoleSelector}
                title="Ganti Peran"
                aria-label="Ganti Peran"
                className="w-full flex items-center justify-center h-9 rounded-lg text-slate-600 hover:text-[#0B1426] hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <Users className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={signOutPortal}
                title="Keluar"
                aria-label="Keluar"
                className="w-full flex items-center justify-center h-9 rounded-lg text-slate-500 hover:text-[#C8102E] hover:bg-red-50 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden lg:block shrink-0 h-screen sticky top-0 transition-[width] duration-200 ease-out no-print ${
          sidebarCollapsed ? 'w-[68px]' : 'w-[248px]'
        }`}
      >
        {renderContent(false)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-[#0B1426]/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[264px] max-w-[85vw] h-full shadow-xl">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
