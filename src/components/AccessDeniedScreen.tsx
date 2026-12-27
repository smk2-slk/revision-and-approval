import React, { useState } from 'react';
import { ShieldAlert, LogOut, MailWarning, RefreshCw } from 'lucide-react';
import { usePortal } from '../context/PortalContext';

export const AccessDeniedScreen: React.FC = () => {
  const { accessDenied, signOutPortal, loginWithGoogle } = usePortal();
  const [switching, setSwitching] = useState(false);

  if (!accessDenied) return null;

  const isInactive = accessDenied.reason === 'INACTIVE';
  const isUnverified = accessDenied.reason === 'UNVERIFIED';

  const title = isInactive
    ? 'Akses Akun Dinonaktifkan'
    : isUnverified
      ? 'Email Belum Terverifikasi'
      : 'Email Belum Terdaftar';

  const description = isInactive
    ? 'Email Google ini terdaftar, tetapi status aksesnya sedang dinonaktifkan oleh Admin SMK2.'
    : isUnverified
      ? 'Gunakan akun Google yang sudah terverifikasi untuk masuk ke Report System SMK2.'
      : 'Email Google ini belum terdaftar. Minta Admin SMK2 menambahkannya melalui Panel Admin.';

  const handleTryAnother = async () => {
    setSwitching(true);
    try {
      await signOutPortal();
      await loginWithGoogle();
    } catch {
      // User closed popup or cancelled; auth gate will stay visible
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-[360px] bg-white border border-[#E2E8F0] rounded-2xl shadow-[0_8px_24px_rgba(11,20,38,0.05)] px-5 py-6 text-center space-y-4">
        <div className="flex justify-center">
          <img
            src="./assets/sks-esdm-logos.png"
            alt="PT. SKS Listrik Kalimantan | Kementerian ESDM"
            className="h-9 w-auto object-contain select-none"
            draggable={false}
          />
        </div>

        <div className="w-10 h-10 mx-auto rounded-xl bg-red-50 border border-red-200 flex items-center justify-center">
          {isUnverified ? (
            <MailWarning className="w-5 h-5 text-[#C8102E]" />
          ) : (
            <ShieldAlert className="w-5 h-5 text-[#C8102E]" />
          )}
        </div>

        <div className="space-y-1">
          <h1 className="font-display text-lg font-bold text-[#0B1426]">{title}</h1>
          <p className="text-[12px] text-slate-500 leading-relaxed">{description}</p>
        </div>

        <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3.5 py-2.5 text-left">
          <p className="text-[10px] font-medium text-slate-500">Email yang digunakan</p>
          <p className="mt-0.5 font-mono text-xs font-semibold text-[#0B1426] break-all">
            {accessDenied.email}
          </p>
        </div>

        <div className="flex flex-col gap-2 pt-0.5">
          <button
            type="button"
            disabled={switching}
            onClick={handleTryAnother}
            className="w-full inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-[#0B1426] hover:bg-[#172540] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${switching ? 'animate-spin' : ''}`} />
            {switching ? 'Membuka login Google...' : 'Gunakan Akun Google Lain'}
          </button>
          <button
            type="button"
            onClick={signOutPortal}
            className="w-full inline-flex items-center justify-center gap-2 h-9 px-4 rounded-xl border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar ke Halaman Login
          </button>
        </div>

        <p className="text-[10px] text-slate-400">
          Report System SMK2 IPP Kalteng–1
        </p>
      </div>
    </div>
  );
};
