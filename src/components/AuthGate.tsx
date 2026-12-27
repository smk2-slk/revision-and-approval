import React, { useState } from 'react';
import { Lock, Mail, AlertCircle, Loader2, ArrowLeft } from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { isValidEmailAddress, normalizeEmail } from '../utils/emailKey';

export const AuthGate: React.FC = () => {
  const { loginWithGoogle } = usePortal();
  const [emailInput, setEmailInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setError(null);
    const trimmed = normalizeEmail(emailInput);
    if (trimmed && !isValidEmailAddress(trimmed)) {
      setError('Format alamat email Google belum valid. Contoh: nama@gmail.com');
      return;
    }

    setLoading(true);
    try {
      await loginWithGoogle(trimmed || undefined);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      setError(
        msg.toLowerCase().includes('popup')
          ? 'Jendela login Google ditutup atau diblokir browser. Izinkan popup untuk melanjutkan.'
          : msg
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void handleGoogleLogin();
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-[360px] bg-white border border-[#E2E8F0] rounded-2xl shadow-[0_8px_24px_rgba(11,20,38,0.05)] px-5 py-6">
        {/* Dual Corporate & Government Logo Header */}
        <div className="flex justify-center mb-4">
          <img
            src="./assets/sks-esdm-logos.png"
            alt="PT. SKS Listrik Kalimantan | Kementerian ESDM"
            className="h-9 w-auto object-contain select-none"
            draggable={false}
          />
        </div>

        {/* Restricted Access Kicker */}
        <div className="flex items-center justify-center gap-1.5 text-[#C8102E] mb-1.5">
          <Lock className="w-3 h-3 stroke-[2.2]" />
          <span className="text-[10px] font-bold tracking-[0.08em] uppercase">
            Akses Terbatas
          </span>
        </div>

        {/* Title & Subtitle */}
        <div className="text-center mb-5">
          <h1 className="font-display text-[19px] font-bold text-[#0B1426] tracking-tight leading-snug">
            Report System SMK2 IPP Kalteng–1
          </h1>
          <p className="mt-1.5 text-[12px] text-slate-500 leading-relaxed">
            PT. SKS Listrik Kalimantan (IPP3 Kalteng-1 2×100MW)
          </p>
        </div>

        {/* Error Banner */}
        {error && (
          <div className="mb-3.5 flex items-start gap-2 p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-[#991B1B]">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#C8102E]" />
            <span>{error}</span>
          </div>
        )}

        {/* Email Hint + Google Sign-In Form */}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label
              htmlFor="google-login-email"
              className="block text-xs font-semibold text-[#0B1426] mb-1"
            >
              Alamat Email Google
            </label>
            <div className="relative">
              <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="google-login-email"
                type="email"
                value={emailInput}
                onChange={(e) => {
                  setEmailInput(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="nama@gmail.com"
                autoComplete="email"
                className="w-full h-10 pl-9 pr-3 text-[13px] text-[#0B1426] placeholder:text-slate-400 bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#0B1426] focus:ring-2 focus:ring-[#0B1426]/10 transition-colors"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-10 px-4 rounded-xl bg-[#0B1426] hover:bg-[#172540] active:bg-[#08101E] text-white text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-65 flex items-center justify-center gap-2"
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {loading ? 'Menghubungkan Google...' : 'Masuk dengan Google'}
          </button>

          <a
            href="https://smk2-slk.web.id/"
            rel="noopener noreferrer"
            className="w-full h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1426] text-[13px] font-medium transition-colors flex items-center justify-center gap-2"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-slate-500" />
            Kembali ke Halaman Utama
          </a>
        </form>

        {/* Helper Note */}
        <p className="mt-4 text-center text-[11px] text-slate-400 leading-relaxed">
          Hanya akun Google yang terdaftar dan aktif yang dapat mengakses sistem ini.
        </p>
      </div>
    </div>
  );
};
