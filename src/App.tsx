import React, { useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PortalProvider, usePortal } from './context/PortalContext';
import { AuthGate } from './components/AuthGate';
import { AccessDeniedScreen } from './components/AccessDeniedScreen';
import { RoleSelectScreen } from './components/RoleSelectScreen';
import { PasswordGateScreen } from './components/PasswordGateScreen';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { ElementDrawer } from './components/ElementDrawer';
import { ToastContainer } from './components/ToastContainer';
import { SummaryDashboard } from './views/SummaryDashboard';
import { EditLampiranView } from './views/EditLampiranView';
import { ReviewQueueView } from './views/ReviewQueueView';
import { RevisiRiwayatView } from './views/RevisiRiwayatView';
import { ArsipAccView } from './views/ArsipAccView';
import { AccessAdminPanel } from './views/AccessAdminPanel';

const PortalShell: React.FC = () => {
  const {
    isCheckingAuth,
    appMode,
    roleSelected,
    rolePasswordVerified,
    adminPanelPasswordVerified,
    accessDenied,
    canManageAccess,
    adminPanelOpen,
    activeTab,
    toasts,
    dismissToast,
    jumpToElementByRole,
  } = usePortal();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex flex-col items-center justify-center gap-4 p-4">
        <img
          src="./assets/sks-esdm-logos.png"
          alt="PT. SKS Listrik Kalimantan | Kementerian ESDM"
          className="h-11 w-auto object-contain animate-pulse"
        />
        <p className="text-xs font-medium text-[#0B1426]">
          Memeriksa sesi autentikasi Report System SMK2...
        </p>
      </div>
    );
  }

  if (accessDenied) {
    return <AccessDeniedScreen />;
  }

  if (!appMode) {
    return <AuthGate />;
  }

  if (adminPanelOpen && canManageAccess) {
    if (!adminPanelPasswordVerified) {
      return <PasswordGateScreen mode="admin_panel" />;
    }
    return (
      <>
        <AccessAdminPanel />
        <ToastContainer
          toasts={toasts}
          onDismiss={dismissToast}
          onJumpToElement={jumpToElementByRole}
        />
      </>
    );
  }

  if (!roleSelected) {
    return <RoleSelectScreen />;
  }

  if (!rolePasswordVerified) {
    return <PasswordGateScreen mode="portal" />;
  }

  const renderActiveView = () => {
    switch (activeTab) {
      case 'dashboard':
        return <SummaryDashboard />;
      case 'edit_lampiran':
        return <EditLampiranView />;
      case 'review_pjk2':
        return <ReviewQueueView stage="PJK2" />;
      case 'review_ph':
        return <ReviewQueueView stage="PH" />;
      case 'revisi_riwayat':
        return <RevisiRiwayatView />;
      case 'arsip_acc':
        return <ArsipAccView />;
      default:
        return <SummaryDashboard />;
    }
  };

  return (
    <div className="min-h-screen flex bg-[#F5F7FA] text-[#0B1426]">
      <Sidebar mobileOpen={mobileMenuOpen} onCloseMobile={() => setMobileMenuOpen(false)} />
      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <main className="flex-1 min-w-0">{renderActiveView()}</main>
      </div>
      <ElementDrawer />
      <ToastContainer
        toasts={toasts}
        onDismiss={dismissToast}
        onJumpToElement={jumpToElementByRole}
      />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <PortalProvider>
        <PortalShell />
      </PortalProvider>
    </ErrorBoundary>
  );
}
