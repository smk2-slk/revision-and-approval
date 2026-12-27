import React, { useEffect, useState } from 'react';
import {
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  LogOut,
  ArrowLeft,
  ShieldCheck,
  KeyRound,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { ROLE_META, UserRole } from '../types/smk2';

interface PasswordGateScreenProps {
  mode: 'portal' | 'admin_panel';
}

const SUPPORTS_TEXT_SECURITY =
  typeof CSS !== 'undefined' &&
  typeof CSS.supports === 'function' &&
  CSS.supports('-webkit-text-security', 'disc');

export const PasswordGateScreen: React.FC<PasswordGateScreenProps> = ({ mode }) => {
  const {
    firebaseUser,
    profile,
    isOwner,
    hasPasswordForRole,
    hasPersonalPasswordOverride,
    unlockPortalWithPassword,
    unlockAdminPanelWithPassword,
    closeAdminPanel,
    signOutPortal,
  } = usePortal();

  const targetRole = mode === 'admin_panel' ? UserRole.ADMIN : profile?.role || UserRole.PJK2;
  const isFirstSetup =
    isOwner &&
    !hasPasswordForRole(targetRole) &&
    !(mode === 'portal' && hasPersonalPasswordOverride);
  const missingPasswordForUser =
    !isOwner &&
    !hasPasswordForRole(targetRole) &&
    !(mode === 'portal' && hasPersonalPasswordOverride);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (cooldownUntil <= Date.now()) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= cooldownUntil) {
        setCooldownUntil(0);
        setFailedAttempts(0);
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [cooldownUntil]);

  const cooldownSeconds = cooldownUntil > nowMs ? Math.ceil((cooldownUntil - nowMs) / 1000) : 0;

  const roleLabel =
    mode === 'admin_panel' ? 'Panel Admin Akses' : ROLE_META[targetRole].label;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!password.trim()) {
      setError('Masukkan password terlebih dahulu.');
      return;
    }

    if (isFirstSetup) {
      if (password.trim().length < 6) {
        setError('Password minimal 6 karakter.');
        return;
      }
      if (password.trim() !== confirmPassword.trim()) {
        setError('Konfirmasi password tidak sama.');
        return;
      }
    }

    if (cooldownSeconds > 0) {
      setError(`Terlalu banyak percobaan salah. Tunggu ${cooldownSeconds} detik lalu coba lagi.`);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'admin_panel') {
        await unlockAdminPanelWithPassword(password);
      } else {
        await unlockPortalWithPassword(password);
      }
      setPassword('');
      setConfirmPassword('');
      setFailedAttempts(0);
      setCooldownUntil(0);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Verifikasi password gagal.';
      if (msg.toLowerCase().includes('tidak sesuai')) {
        const nextAttempts = failedAttempts + 1;
        setFailedAttempts(nextAttempts);
        if (nextAttempts >= 5) {
          const until = Date.now() + 30_000;
          setCooldownUntil(until);
          setNowMs(Date.now());
          setError('Terlalu banyak percobaan password salah. Tunggu 30 detik lalu coba lagi.');
          return;
        }
      }
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-[360px] bg-white border border-[#E2E8F0] rounded-2xl shadow-[0_8px_24px_rgba(11,20,38,0.05)] px-5 py-6">
        {/* Brand Logos */}
        <div className="flex justify-center mb-4">
          <img
            src="./assets/sks-esdm-logos.png"
            alt="PT. SKS Listrik Kalimantan | Kementerian ESDM"
            className="h-9 w-auto object-contain select-none"
            draggable={false}
          />
        </div>

        {/* Security Kicker */}
        <div className="flex items-center justify-center gap-1.5 text-[#C8102E] mb-1.5">
          {isFirstSetup ? (
            <KeyRound className="w-3 h-3 stroke-[2.2]" />
          ) : (
            <Lock className="w-3 h-3 stroke-[2.2]" />
          )}
          <span className="text-[10px] font-bold tracking-[0.08em] uppercase">
            {isFirstSetup ? 'Pengaturan Awal' : 'Verifikasi Password'}
          </span>
        </div>

        {/* Title */}
        <div className="text-center mb-4">
          <h1 className="font-display text-lg font-bold text-[#0B1426] tracking-tight">
            {isFirstSetup ? `Buat Password ${roleLabel}` : `Masuk sebagai ${roleLabel}`}
          </h1>
          <p className="mt-1 text-[12px] text-slate-500 leading-relaxed">
            {isFirstSetup
              ? 'Buat password awal (minimal 6 karakter) untuk peran ini.'
              : missingPasswordForUser
                ? 'Password untuk peran ini belum diaktifkan oleh Admin SMK2.'
                : 'Masukkan password akses untuk melanjutkan.'}
          </p>
        </div>

        {/* Authenticated Email Box */}
        <div className="mb-4 flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold text-[#0B1426] truncate font-mono">
              {firebaseUser?.email || profile?.email}
            </p>
          </div>
          <span className="px-1.5 py-0.5 rounded-md bg-red-50 border border-red-100 text-[10px] font-semibold text-[#C8102E] shrink-0">
            {mode === 'admin_panel' ? 'ADMIN' : ROLE_META[targetRole].shortLabel}
          </span>
        </div>

        {error && (
          <div className="mb-4 flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-[#991B1B]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#C8102E]" />
            <span>{error}</span>
          </div>
        )}

        {missingPasswordForUser ? (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed text-center">
            Minta <strong>Admin SMK2</strong> menetapkan password untuk peran{' '}
            <strong>{roleLabel}</strong> (atau password khusus email Anda) melalui menu{' '}
            <strong>Panel Admin Akses</strong>.
          </div>
        ) : (
          <form onSubmit={handleSubmit} autoComplete="off" className="space-y-3">
            <div>
              <label
                htmlFor="gate-password"
                className="block text-xs font-semibold text-[#0B1426] mb-1"
              >
                {isFirstSetup ? 'Password Baru' : `Password ${roleLabel}`}
              </label>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="gate-password"
                  type={showPass || SUPPORTS_TEXT_SECURITY ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder={isFirstSetup ? 'Minimal 6 karakter' : 'Masukkan password'}
                  autoFocus
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  className={`w-full h-10 pl-9 pr-10 text-xs text-[#0B1426] placeholder:text-slate-400 bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#0B1426] focus:ring-2 focus:ring-[#0B1426]/10 ${
                    !showPass && SUPPORTS_TEXT_SECURITY ? 'password-masked' : ''
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="p-1 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  aria-label={showPass ? 'Sembunyikan password' : 'Tampilkan password'}
                >
                  {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {isFirstSetup && (
              <div>
                <label
                  htmlFor="gate-password-confirm"
                  className="block text-xs font-semibold text-[#0B1426] mb-1"
                >
                  Ulangi Password Baru
                </label>
                <input
                  id="gate-password-confirm"
                  type={showPass || SUPPORTS_TEXT_SECURITY ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Ketik ulang password"
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                  data-bwignore="true"
                  data-form-type="other"
                  className={`w-full h-10 px-3.5 text-xs text-[#0B1426] placeholder:text-slate-400 bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#0B1426] focus:ring-2 focus:ring-[#0B1426]/10 ${
                    !showPass && SUPPORTS_TEXT_SECURITY ? 'password-masked' : ''
                  }`}
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || cooldownSeconds > 0}
              className="w-full h-10 px-4 rounded-xl bg-[#0B1426] hover:bg-[#172540] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-65 flex items-center justify-center gap-2"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {submitting
                ? 'Memverifikasi...'
                : cooldownSeconds > 0
                  ? `Tunggu ${cooldownSeconds} detik...`
                  : isFirstSetup
                    ? 'Simpan & Lanjutkan'
                    : 'Verifikasi & Masuk'}
            </button>
          </form>
        )}

        {/* Footer Links */}
        <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
          {mode === 'admin_panel' ? (
            <button
              type="button"
              onClick={closeAdminPanel}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0B1426] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Kembali
            </button>
          ) : (
            <span className="text-[11px] text-slate-400">Report System SMK2</span>
          )}

          <button
            type="button"
            onClick={signOutPortal}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#C8102E] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Ganti Akun
          </button>
        </div>
      </div>
    </div>
  );
};
