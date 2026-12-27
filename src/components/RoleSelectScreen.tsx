import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  UserCheck,
  Award,
  ArrowRight,
  LogOut,
  Check,
  AlertCircle,
  UserCog,
  Lock,
  Eye,
  EyeOff,
  KeyRound,
  Calendar,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { PORTAL_IDENTITIES, PortalIdentity, UserRole } from '../types/smk2';

const SUPPORTS_TEXT_SECURITY =
  typeof CSS !== 'undefined' &&
  typeof CSS.supports === 'function' &&
  CSS.supports('-webkit-text-security', 'disc');

const ROLE_SUBTITLE: Record<UserRole, string> = {
  [UserRole.ADMIN]: 'Upload PDF & kelola laporan',
  [UserRole.PJK2]: 'Review tahap 1 & revisi',
  [UserRole.PLANT_HEAD]: 'ACC final & kunci dokumen',
};

const ROLE_ICON: Record<UserRole, React.ElementType> = {
  [UserRole.ADMIN]: ShieldCheck,
  [UserRole.PJK2]: UserCheck,
  [UserRole.PLANT_HEAD]: Award,
};

export const RoleSelectScreen: React.FC = () => {
  const {
    firebaseUser,
    profile,
    isOwner,
    canManageAccess,
    selectedPeriod,
    availablePeriods,
    hasPasswordForRole,
    openAdminPanel,
    selectPortalIdentity,
    signOutPortal,
  } = usePortal();

  const defaultId = useMemo<PortalIdentity['id']>(() => {
    const matched = PORTAL_IDENTITIES.find((item) => item.role === profile?.role);
    return matched?.id || 'admin_smk2';
  }, [profile?.role]);

  const [selectedId, setSelectedId] = useState<PortalIdentity['id']>(defaultId);
  const [chosenPeriod, setChosenPeriod] = useState<string>(() =>
    availablePeriods.includes(selectedPeriod) ? selectedPeriod : availablePeriods[0]
  );
  const [rolePassword, setRolePassword] = useState('');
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

  const selectedIdentity =
    PORTAL_IDENTITIES.find((i) => i.id === selectedId) || PORTAL_IDENTITIES[0];
  const needsInitialSetup = isOwner && !hasPasswordForRole(selectedIdentity.role);
  const effectivePeriod = availablePeriods.includes(chosenPeriod)
    ? chosenPeriod
    : availablePeriods[0];

  const handleSelectRole = (id: PortalIdentity['id']) => {
    setSelectedId(id);
    setRolePassword('');
    setConfirmPassword('');
    setError(null);
  };

  const handleConfirm = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);

    if (!availablePeriods.includes(effectivePeriod)) {
      setError(
        canManageAccess
          ? 'Periode belum tersedia. Tambahkan tahun baru melalui Panel Admin.'
          : 'Periode belum tersedia.'
      );
      return;
    }

    if (!rolePassword.trim()) {
      setError(`Masukkan password ${selectedIdentity.roleLabel}.`);
      return;
    }

    if (needsInitialSetup) {
      if (rolePassword.trim().length < 6) {
        setError('Password awal minimal 6 karakter.');
        return;
      }
      if (rolePassword.trim() !== confirmPassword.trim()) {
        setError('Konfirmasi password tidak sesuai.');
        return;
      }
    }

    if (cooldownSeconds > 0) {
      setError(`Terlalu banyak percobaan salah. Tunggu ${cooldownSeconds} detik lalu coba lagi.`);
      return;
    }

    setSubmitting(true);
    try {
      await selectPortalIdentity(selectedIdentity, rolePassword, effectivePeriod);
      setFailedAttempts(0);
      setCooldownUntil(0);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menyimpan pilihan peran.';
      const isPasswordMismatch = msg.toLowerCase().includes('tidak sesuai');
      if (isPasswordMismatch) {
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
      setError(
        msg.toLowerCase().includes('permission')
          ? 'Akun ini tidak memiliki izin untuk peran tersebut.'
          : msg
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col items-center justify-center p-4">
      <form
        onSubmit={handleConfirm}
        autoComplete="off"
        className="w-full max-w-[360px] bg-white border border-[#E2E8F0] rounded-2xl shadow-[0_8px_24px_rgba(11,20,38,0.05)] px-5 py-6 space-y-4"
      >
        {/* Compact Brand Header */}
        <div className="flex flex-col items-center text-center">
          <img
            src="./assets/sks-esdm-logos.png"
            alt="PT. SKS Listrik Kalimantan | Kementerian ESDM"
            className="h-9 w-auto object-contain select-none"
            draggable={false}
          />
          <p className="mt-2 text-[11px] font-medium text-slate-500 truncate max-w-full">
            {firebaseUser?.email || profile?.email}
          </p>
        </div>

        {/* Title */}
        <div className="text-center border-t border-slate-100 pt-3">
          <h1 className="font-display text-base font-bold text-[#0B1426]">
            Pilih Peran
          </h1>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Report System SMK2 IPP Kalteng–1
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2 p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-[#991B1B]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#C8102E]" />
            <span>{error}</span>
          </div>
        )}

        {/* Compact Minimalist Role Options */}
        <div className="space-y-2">
          {PORTAL_IDENTITIES.map((item) => {
            const Icon = ROLE_ICON[item.role];
            const active = selectedId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectRole(item.id)}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                  active
                    ? 'border-[#C8102E] bg-red-50/50 ring-1 ring-[#C8102E]'
                    : 'border-[#E2E8F0] hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-[#0B1426] text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[#0B1426] leading-tight">
                      {item.personName}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {ROLE_SUBTITLE[item.role]}
                    </p>
                  </div>
                </div>
                <span
                  className={`w-4.5 h-4.5 rounded-full flex items-center justify-center shrink-0 border ${
                    active
                      ? 'bg-[#C8102E] border-[#C8102E] text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {active && <Check className="w-2.5 h-2.5" />}
                </span>
              </button>
            );
          })}
        </div>

        {/* Period Selection (locked once inside portal; new years added only in Panel Admin) */}
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1426]">
              <Calendar className="w-3.5 h-3.5 text-[#0B1426]" />
              Periode Laporan SMK2
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {availablePeriods.map((yr) => {
              const isSelected = effectivePeriod === yr;
              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => {
                    setChosenPeriod(yr);
                    if (error) setError(null);
                  }}
                  className={`h-9 rounded-lg border text-xs font-mono font-semibold transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#0B1426] border-[#0B1426] text-white'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {yr}
                </button>
              );
            })}
          </div>
          <p className="text-[10px] text-slate-400">
            {canManageAccess
              ? 'Periode terkunci setelah masuk. Penambahan tahun baru hanya melalui Panel Admin.'
              : 'Periode terkunci setelah masuk.'}
          </p>
        </div>

        {/* Compact Password Field */}
        <div className="space-y-2 pt-0.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="role-access-password"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1426]"
            >
              {needsInitialSetup ? (
                <KeyRound className="w-3.5 h-3.5 text-[#C8102E]" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-[#C8102E]" />
              )}
              {needsInitialSetup
                ? `Password Baru ${selectedIdentity.roleLabel}`
                : `Password ${selectedIdentity.roleLabel}`}
            </label>
            {needsInitialSetup && (
              <span className="text-[10px] font-medium text-amber-700">
                Pengaturan awal
              </span>
            )}
          </div>

          <div className="relative">
            <input
              id="role-access-password"
              type={showPass || SUPPORTS_TEXT_SECURITY ? 'text' : 'password'}
              value={rolePassword}
              onChange={(e) => {
                setRolePassword(e.target.value);
                if (error) setError(null);
              }}
              placeholder={
                needsInitialSetup ? 'Minimal 6 karakter' : 'Masukkan password'
              }
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              data-bwignore="true"
              data-form-type="other"
              className={`w-full h-10 px-3.5 pr-9 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#0B1426] focus:ring-2 focus:ring-[#0B1426]/10 ${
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

          {needsInitialSetup && (
            <input
              type={showPass || SUPPORTS_TEXT_SECURITY ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Ulangi password"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              data-lpignore="true"
              data-1p-ignore="true"
              data-bwignore="true"
              data-form-type="other"
              className={`w-full h-10 px-3.5 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#0B1426] focus:ring-2 focus:ring-[#0B1426]/10 ${
                !showPass && SUPPORTS_TEXT_SECURITY ? 'password-masked' : ''
              }`}
            />
          )}
        </div>

        {/* Full-width Submit */}
        <button
          type="submit"
          disabled={submitting || cooldownSeconds > 0}
          className="w-full h-10 px-4 inline-flex items-center justify-center gap-2 text-xs font-semibold text-white bg-[#0B1426] hover:bg-[#172540] rounded-xl transition-colors cursor-pointer disabled:opacity-60"
        >
          {submitting
            ? 'Memverifikasi...'
            : cooldownSeconds > 0
              ? `Tunggu ${cooldownSeconds} detik...`
              : needsInitialSetup
                ? `Simpan & Masuk (${effectivePeriod})`
                : `Masuk · ${selectedIdentity.roleLabel} (${effectivePeriod})`}
          <ArrowRight className="w-3.5 h-3.5" />
        </button>

        {/* Minimal Footer Actions */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
          {canManageAccess ? (
            <button
              type="button"
              onClick={openAdminPanel}
              className="inline-flex items-center gap-1.5 font-medium text-slate-600 hover:text-[#0B1426] cursor-pointer"
            >
              <UserCog className="w-3.5 h-3.5" />
              Panel Admin
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={signOutPortal}
            className="inline-flex items-center gap-1.5 font-medium text-slate-500 hover:text-[#C8102E] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </div>
      </form>
    </div>
  );
};
