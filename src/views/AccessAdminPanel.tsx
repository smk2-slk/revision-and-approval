import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  ArrowLeft,
  LogOut,
  UserPlus,
  Search,
  Pencil,
  Trash2,
  Check,
  Copy,
  Lock,
  AlertCircle,
  X,
  Power,
  Mail,
  KeyRound,
  Eye,
  EyeOff,
  Calendar,
  Plus,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import {
  AllowedEmailEntry,
  DEFAULT_PERIOD,
  OWNER_ADMIN_EMAIL,
  isOwnerAdminEmail,
  ROLE_META,
  UserRole,
} from '../types/smk2';
import { formatTimestampID } from '../utils/filename';
import { isValidEmailAddress, isValidPasswordInput, normalizeEmail } from '../utils/emailKey';
import { ConfirmModal } from '../components/ConfirmModal';

type RoleFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

const SUPPORTS_TEXT_SECURITY =
  typeof CSS !== 'undefined' &&
  typeof CSS.supports === 'function' &&
  CSS.supports('-webkit-text-security', 'disc');

export const AccessAdminPanel: React.FC = () => {
  const {
    firebaseUser,
    profile,
    allowedEmails,
    isLoadingAllowedEmails,
    canManageAccess,
    availablePeriods,
    addPeriod,
    resetPeriodData,
    hasPasswordForRole,
    saveRolePassword,
    closeAdminPanel,
    signOutPortal,
    addAllowedEmail,
    updateAllowedEmail,
    deleteAllowedEmail,
    pushToast,
  } = usePortal();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');

  // Role password management state
  const [rolePassDrafts, setRolePassDrafts] = useState<Record<UserRole, string>>({
    [UserRole.ADMIN]: '',
    [UserRole.PJK2]: '',
    [UserRole.PLANT_HEAD]: '',
  });
  const [rolePassVisible, setRolePassVisible] = useState<Record<UserRole, boolean>>({
    [UserRole.ADMIN]: false,
    [UserRole.PJK2]: false,
    [UserRole.PLANT_HEAD]: false,
  });
  const [savingRolePass, setSavingRolePass] = useState<UserRole | null>(null);

  // Reporting period management state
  const [newPeriodYear, setNewPeriodYear] = useState('');
  const [addingPeriod, setAddingPeriod] = useState(false);
  const [periodError, setPeriodError] = useState<string | null>(null);
  const [resetPeriodTarget, setResetPeriodTarget] = useState<string>(DEFAULT_PERIOD);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resettingPeriod, setResettingPeriod] = useState(false);

  // Form state (shared for Add & Edit modal)
  const [formOpen, setFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<AllowedEmailEntry | null>(null);
  const [emailInput, setEmailInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [roleInput, setRoleInput] = useState<UserRole>(UserRole.PJK2);
  const [notesInput, setNotesInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [clearPassword, setClearPassword] = useState(false);
  const [showModalPassword, setShowModalPassword] = useState(false);
  const [activeInput, setActiveInput] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AllowedEmailEntry | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'portal' | 'admin' | null>(null);

  const stats = useMemo(() => {
    const activeList = allowedEmails.filter((e) => e.active);
    return {
      total: allowedEmails.length + 1, // +1 for protected owner
      activeCount: activeList.length + 1,
      inactiveCount: allowedEmails.filter((e) => !e.active).length,
    };
  }, [allowedEmails]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allowedEmails.filter((entry) => {
      if (roleFilter === 'INACTIVE') {
        if (entry.active) return false;
      } else if (roleFilter === 'ACTIVE') {
        if (!entry.active) return false;
      }
      if (q) {
        return `${entry.email} ${entry.name} ${entry.notes || ''}`
          .toLowerCase()
          .includes(q);
      }
      return true;
    });
  }, [allowedEmails, roleFilter, search]);

  const openAddModal = () => {
    setEditingEntry(null);
    setEmailInput('');
    setNameInput('');
    setRoleInput(UserRole.PJK2);
    setNotesInput('');
    setPasswordInput('');
    setClearPassword(false);
    setShowModalPassword(false);
    setActiveInput(true);
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (entry: AllowedEmailEntry) => {
    setEditingEntry(entry);
    setEmailInput(entry.email);
    setNameInput(entry.name);
    setRoleInput(entry.role);
    setNotesInput(entry.notes || '');
    setPasswordInput('');
    setClearPassword(false);
    setShowModalPassword(false);
    setActiveInput(entry.active);
    setFormError(null);
    setFormOpen(true);
  };

  const handleSaveRolePassword = async (role: UserRole) => {
    const draft = rolePassDrafts[role].trim();
    if (!isValidPasswordInput(draft)) {
      pushToast({
        title: 'Password terlalu pendek',
        message: 'Masukkan minimal 6 karakter password.',
        severity: 'warning',
      });
      return;
    }
    setSavingRolePass(role);
    try {
      await saveRolePassword(role, draft);
      setRolePassDrafts((prev) => ({ ...prev, [role]: '' }));
    } catch (err) {
      pushToast({
        title: 'Gagal menyimpan password',
        message: err instanceof Error ? err.message : 'Terjadi kesalahan.',
        severity: 'critical',
      });
    } finally {
      setSavingRolePass(null);
    }
  };

  const handleAddPeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    setPeriodError(null);
    const clean = newPeriodYear.trim();
    if (!/^20[2-9][0-9]$/.test(clean)) {
      setPeriodError('Masukkan tahun 4 digit yang valid (contoh: 2029).');
      return;
    }
    if (availablePeriods.includes(clean)) {
      setPeriodError(`Periode ${clean} sudah terdaftar.`);
      return;
    }
    setAddingPeriod(true);
    try {
      await addPeriod(clean);
      setNewPeriodYear('');
    } catch (err) {
      setPeriodError(err instanceof Error ? err.message : 'Gagal menambahkan periode baru.');
    } finally {
      setAddingPeriod(false);
    }
  };

  const handleConfirmResetPeriod = async () => {
    setResettingPeriod(true);
    try {
      await resetPeriodData(resetPeriodTarget);
      setConfirmResetOpen(false);
    } catch (err) {
      pushToast({
        title: 'Gagal mereset data periode',
        message: err instanceof Error ? err.message : 'Terjadi kesalahan saat menghapus data lama.',
        severity: 'critical',
      });
    } finally {
      setResettingPeriod(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!editingEntry) {
      const cleanEmail = normalizeEmail(emailInput);
      if (!isValidEmailAddress(cleanEmail)) {
        setFormError('Masukkan alamat email Google yang valid (contoh: nama@gmail.com).');
        return;
      }
      if (isOwnerAdminEmail(cleanEmail)) {
        setFormError('Email pemilik utama sudah selalu aktif dan memiliki akses penuh.');
        return;
      }
    }
    if (!nameInput.trim()) {
      setFormError('Nama pengguna wajib diisi agar tercatat rapi di riwayat revisi.');
      return;
    }
    const cleanPass = passwordInput.trim();
    if (cleanPass && !isValidPasswordInput(cleanPass)) {
      setFormError('Password khusus minimal 6 karakter.');
      return;
    }

    setSaving(true);
    try {
      if (editingEntry) {
        await updateAllowedEmail({
          id: editingEntry.id,
          name: nameInput,
          role: roleInput,
          notes: notesInput,
          active: activeInput,
          password: cleanPass || undefined,
          clearPassword: !cleanPass && clearPassword,
        });
      } else {
        await addAllowedEmail({
          email: emailInput,
          name: nameInput,
          role: roleInput,
          notes: notesInput,
          active: activeInput,
          password: cleanPass || undefined,
        });
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan data email.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (entry: AllowedEmailEntry) => {
    setTogglingId(entry.id);
    try {
      await updateAllowedEmail({
        id: entry.id,
        name: entry.name,
        role: entry.role,
        notes: entry.notes,
        active: !entry.active,
      });
    } catch (err) {
      pushToast({
        title: 'Gagal mengubah status',
        message: err instanceof Error ? err.message : 'Terjadi kesalahan.',
        severity: 'critical',
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteAllowedEmail(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err) {
      pushToast({
        title: 'Gagal menghapus email',
        message: err instanceof Error ? err.message : 'Terjadi kesalahan.',
        severity: 'critical',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleCopyUrl = async (kind: 'portal' | 'admin') => {
    const base = `${window.location.origin}${window.location.pathname}`;
    const url = kind === 'admin' ? `${base}#admin-akses` : base;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(kind);
      pushToast({
        title: 'Link disalin',
        message: kind === 'admin' ? 'Link Panel Admin Akses disalin.' : 'Link Report System SMK2 disalin.',
        severity: 'success',
      });
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      pushToast({
        title: 'Gagal menyalin link',
        message: url,
        severity: 'info',
      });
    }
  };

  if (!canManageAccess) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E2E8F0] rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center">
            <Lock className="w-6 h-6 text-rose-700" />
          </div>
          <h1 className="font-display text-xl font-semibold text-slate-900">
            Halaman Khusus Admin Akses
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Hanya akun pemilik utama ({OWNER_ADMIN_EMAIL}) yang dapat mengatur daftar email, password, dan periode laporan Report System SMK2.
          </p>
          <button
            type="button"
            onClick={closeAdminPanel}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B1426] text-white text-sm font-medium hover:bg-[#172540] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke Report System
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-[#0B1426] flex flex-col">
      {/* Standalone Light Executive Admin Console Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#E2E8F0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src="./assets/sks-esdm-logos.png"
              alt="PT. SKS Listrik Kalimantan | Kementerian ESDM"
              className="h-8 w-auto object-contain shrink-0"
            />
            <div className="hidden sm:block h-6 w-px bg-slate-200 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-display text-sm sm:text-base font-bold text-[#0B1426] tracking-tight truncate">
                  Panel Admin Akses
                </h1>
                <span className="hidden md:inline-block text-[11px] text-[#C8102E] font-semibold">
                  · Report System SMK2
                </span>
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                {firebaseUser?.email || profile?.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={closeAdminPanel}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#0B1426] hover:bg-[#172540] text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Kembali ke Portal</span>
              <span className="sm:hidden">Portal</span>
            </button>
            <button
              type="button"
              onClick={signOutPortal}
              title="Keluar Akun"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-[#E2E8F0] bg-white hover:bg-red-50 hover:text-[#C8102E] hover:border-red-200 text-xs font-medium text-slate-600 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Title & Primary Action */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#C8102E] mb-1">
              Kontrol Akses &amp; Password
            </p>
            <h2 className="font-display text-2xl font-bold text-[#0B1426]">
              Manajemen Email &amp; Password Peran
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 max-w-2xl">
              Cukup daftarkan email Google yang diizinkan. Setelah masuk ke web, setiap pengguna dapat memilih peran <strong>Admin SMK2</strong>, <strong>PJK2</strong>, atau <strong>Plant Head</strong> menggunakan password peran masing-masing.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openAddModal()}
            className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-[#0B1426] hover:bg-[#172540] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-4 h-4" />
            Tambah Email Baru
          </button>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
            <p className="text-xs text-slate-500">Total Email Terdaftar</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {stats.total}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Termasuk 1 pemilik utama</p>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
            <p className="text-xs text-slate-500">Email Aktif</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
              {stats.activeCount}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Dapat masuk ke web</p>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
            <p className="text-xs text-slate-500">Akses Panel Admin</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-[#0B1426] tabular-nums">
              1
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Hanya Pemilik Utama</p>
          </div>
          <div className="bg-white border border-[#E2E8F0] rounded-xl p-4">
            <p className="text-xs text-slate-500">Nonaktif</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-rose-700 tabular-nums">
              {stats.inactiveCount}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Akses sementara ditutup</p>
          </div>
        </div>

        {/* Role Password Security Card */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-[#0B1426] flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#C8102E]" />
                Keamanan &amp; Password Peran
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Password wajib dimasukkan saat masuk sebagai Admin, PJK2, atau Plant Head. Disimpan dalam bentuk hash aman (bukan teks biasa).
              </p>
            </div>
          </div>

          <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { role: UserRole.ADMIN, label: 'Admin SMK2', desc: 'Akses upload PDF & kelola laporan' },
              { role: UserRole.PJK2, label: 'PJK2', desc: 'Akses review tahap 1' },
              { role: UserRole.PLANT_HEAD, label: 'Plant Head', desc: 'Akses ACC Final & kunci dokumen' },
            ].map((item) => {
              const configured = hasPasswordForRole(item.role);
              const visible = rolePassVisible[item.role];
              const isSaving = savingRolePass === item.role;
              return (
                <div
                  key={item.role}
                  className="p-3.5 rounded-xl border border-[#E2E8F0] bg-[#FAFBFD] space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#0B1426]">{item.label}</p>
                      <p className="text-[11px] text-slate-500">{item.desc}</p>
                    </div>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border shrink-0 ${
                        configured
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {configured ? 'Aktif' : 'Belum diatur'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1 min-w-0">
                      <input
                        type={visible || SUPPORTS_TEXT_SECURITY ? 'text' : 'password'}
                        value={rolePassDrafts[item.role]}
                        onChange={(e) =>
                          setRolePassDrafts((prev) => ({ ...prev, [item.role]: e.target.value }))
                        }
                        placeholder={configured ? 'Ganti password...' : 'Minimal 6 karakter'}
                        autoComplete="off"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        data-lpignore="true"
                        data-1p-ignore="true"
                        data-bwignore="true"
                        data-form-type="other"
                        className={`w-full h-9 pl-3 pr-8 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1426] ${
                          !visible && SUPPORTS_TEXT_SECURITY ? 'password-masked' : ''
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setRolePassVisible((prev) => ({ ...prev, [item.role]: !prev[item.role] }))
                        }
                        className="p-1 text-slate-400 hover:text-slate-700 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                        aria-label="Lihat password"
                      >
                        {visible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={isSaving || !rolePassDrafts[item.role].trim()}
                      onClick={() => void handleSaveRolePassword(item.role)}
                      className="h-9 px-3 rounded-lg bg-[#0B1426] hover:bg-[#172540] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {isSaving ? '...' : 'Simpan'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* SMK2 Reporting Period Management Card */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-[#0B1426] flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#C8102E]" />
                Pengaturan Periode Laporan SMK2
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Hanya Panel Admin yang dapat menambahkan tahun periode baru. Tahun yang ditambahkan otomatis muncul di pilihan layar Pilih Peran.
              </p>
            </div>
            <span className="text-[11px] font-mono font-semibold text-slate-600 tabular-nums">
              {availablePeriods.length} Periode
            </span>
          </div>

          <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="space-y-2 min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Periode Tersedia
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {availablePeriods.map((yr) => {
                  const isDefault = yr === DEFAULT_PERIOD;
                  return (
                    <span
                      key={yr}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-mono font-semibold tabular-nums ${
                        isDefault
                          ? 'bg-[#0B1426] text-white border-[#0B1426]'
                          : 'bg-[#FAFBFD] text-[#0B1426] border-[#E2E8F0]'
                      }`}
                    >
                      <span>{yr}</span>
                      {isDefault && (
                        <span className="font-sans text-[10px] font-medium text-slate-300">
                          Default
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-400">
                Data dan folder Google Drive setiap tahun dipisahkan secara otomatis (periode 2026 menggunakan data utama).
              </p>
            </div>

            <form
              onSubmit={handleAddPeriod}
              className="w-full lg:w-auto lg:min-w-[300px] space-y-2 shrink-0"
            >
              <label
                htmlFor="admin-new-period-year"
                className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
              >
                Tambah Tahun Periode Baru
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="admin-new-period-year"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  value={newPeriodYear}
                  onChange={(e) => {
                    setNewPeriodYear(e.target.value.replace(/[^0-9]/g, '').slice(0, 4));
                    if (periodError) setPeriodError(null);
                  }}
                  placeholder="Contoh: 2029"
                  className="flex-1 min-w-0 h-9 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1426] focus:ring-2 focus:ring-[#0B1426]/10"
                />
                <button
                  type="submit"
                  disabled={addingPeriod || newPeriodYear.trim().length !== 4}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#0B1426] hover:bg-[#172540] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {addingPeriod ? 'Menyimpan...' : 'Tambah Tahun'}
                </button>
              </div>
              {periodError && (
                <p className="flex items-start gap-1.5 text-[11px] text-[#991B1B]">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#C8102E]" />
                  <span>{periodError}</span>
                </p>
              )}
            </form>
          </div>

          {/* Danger Zone: Reset Unsynced Period Data */}
          <div className="px-4 sm:px-5 py-4 border-t border-rose-100 bg-rose-50/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-bold text-rose-900">
                Hapus &amp; Reset Data Laporan Lama (Tidak Sinkron)
              </p>
              <p className="text-[11px] text-rose-800/85 leading-relaxed">
                Menghapus seluruh tautan file Drive lama, riwayat revisi, notifikasi, log audit, dan cache folder pada periode terpilih, lalu mereset 97 elemen kembali ke draf bersih agar sinkron dengan <span className="font-mono font-semibold">smk2.slk@gmail.com</span>. Daftar email &amp; password tetap aman.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <select
                aria-label="Pilih periode yang akan direset"
                value={resetPeriodTarget}
                onChange={(e) => setResetPeriodTarget(e.target.value)}
                disabled={resettingPeriod}
                className="h-9 px-2.5 rounded-lg border border-rose-200 bg-white text-xs font-mono font-semibold text-slate-900 focus:outline-none focus:border-rose-600"
              >
                {availablePeriods.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={resettingPeriod}
                onClick={() => setConfirmResetOpen(true)}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {resettingPeriod ? 'Menghapus...' : 'Hapus Data Periode'}
              </button>
            </div>
          </div>
        </div>

        {/* Shareable Links Strip */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-[#0B1426]">Tautan Akses Cepat</p>
            <p className="text-[11px] text-slate-500">
              Bagikan tautan portal ke Admin/PJK2/Plant Head setelah email Google mereka ditambahkan. Panel admin dapat dibuka langsung melalui akhiran <span className="font-mono text-slate-700">#admin-akses</span>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleCopyUrl('portal')}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#E2E8F0] bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
            >
              {copiedKey === 'portal' ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              Salin Link Portal
            </button>
            <button
              type="button"
              onClick={() => handleCopyUrl('admin')}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#E2E8F0] bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
            >
              {copiedKey === 'admin' ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              Salin Link Panel Admin
            </button>
          </div>
        </div>

        {/* Protected Owner Row */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3 bg-slate-50 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-slate-600" />
              Pemilik Utama (Dilindungi)
            </p>
            <span className="text-[11px] font-medium text-emerald-700">Selalu Aktif</span>
          </div>
          <div className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[#0B1426] text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">Pemilik Portal SMK2</p>
                <p className="font-mono text-xs text-slate-600 truncate">{OWNER_ADMIN_EMAIL}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="inline-flex items-center px-2.5 py-1 rounded-md border border-slate-900 bg-slate-900 text-white text-[11px] font-medium">
                Owner · Admin Penuh
              </span>
              <span className="text-[11px] text-slate-400">Tidak dapat dihapus</span>
            </div>
          </div>
        </div>

        {/* Allowlist Table Card */}
        <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
          {/* Toolbar */}
          <div className="p-4 border-b border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { k: 'ALL', l: `Semua (${allowedEmails.length})` },
                  { k: 'ACTIVE', l: 'Aktif' },
                  { k: 'INACTIVE', l: `Nonaktif (${stats.inactiveCount})` },
                ] as Array<{ k: RoleFilter; l: string }>
              ).map((tab) => (
                <button
                  key={tab.k}
                  type="button"
                  onClick={() => setRoleFilter(tab.k)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer transition-colors whitespace-nowrap ${
                    roleFilter === tab.k
                      ? 'bg-[#0B1426] text-white'
                      : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.l}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari email, nama, atau catatan..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-[#E2E8F0] rounded-lg focus:outline-none focus:bg-white focus:border-sky-600"
              />
            </div>
          </div>

          {/* Table Content */}
          {isLoadingAllowedEmails ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Memuat daftar email terdaftar...
            </div>
          ) : filteredList.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <div className="w-10 h-10 mx-auto rounded-lg bg-slate-100 flex items-center justify-center">
                <Mail className="w-5 h-5 text-slate-400" />
              </div>
              <p className="text-sm font-medium text-slate-800">
                {allowedEmails.length === 0
                  ? 'Belum ada email tambahan yang terdaftar'
                  : 'Tidak ada email yang sesuai filter'}
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {allowedEmails.length === 0
                  ? 'Klik "Tambah Email Baru" di atas untuk mendaftarkan email Google yang diizinkan masuk ke Report System SMK2.'
                  : 'Coba ubah kata kunci pencarian atau pilih tab filter lain.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <th className="py-3 px-4 sm:px-5">Pengguna &amp; Email Google</th>
                    <th className="py-3 px-4">Hak Akses</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 hidden md:table-cell">Diperbarui</th>
                    <th className="py-3 px-4 sm:px-5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredList.map((entry) => {
                    const isSelf =
                      normalizeEmail(firebaseUser?.email || '') === normalizeEmail(entry.email);
                    return (
                      <tr key={entry.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4 sm:px-5">
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 flex items-center gap-2">
                              <span>{entry.name}</span>
                              {isSelf && (
                                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-[#E2E8F0]">
                                  Anda
                                </span>
                              )}
                            </p>
                            <p className="font-mono text-[11px] text-slate-600 mt-0.5 break-all">
                              {entry.email}
                            </p>
                            {entry.notes && (
                              <p className="text-[11px] text-slate-400 mt-0.5">{entry.notes}</p>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="inline-flex items-center px-2.5 py-1 rounded-md border text-[11px] font-medium bg-sky-50 text-sky-800 border-sky-200">
                            Pengguna Web
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <button
                            type="button"
                            disabled={togglingId === entry.id || isSelf}
                            onClick={() => handleToggleActive(entry)}
                            title={
                              isSelf
                                ? 'Tidak dapat menonaktifkan akun sendiri'
                                : entry.active
                                  ? 'Klik untuk menonaktifkan akses'
                                  : 'Klik untuk mengaktifkan akses'
                            }
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                              entry.active
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                            }`}
                          >
                            <Power className="w-3 h-3" />
                            {entry.active ? 'Aktif' : 'Nonaktif'}
                          </button>
                        </td>
                        <td className="py-3.5 px-4 hidden md:table-cell text-slate-500 whitespace-nowrap tabular-nums">
                          <p>{formatTimestampID(entry.updatedAt)}</p>
                          <p className="text-[10px] text-slate-400">Oleh {entry.addedByName}</p>
                        </td>
                        <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(entry)}
                              title="Edit peran / nama"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => setDeleteTarget(entry)}
                              title={isSelf ? 'Tidak dapat menghapus akun sendiri' : 'Hapus akses email'}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* Add / Edit Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55"
          role="dialog"
          aria-modal="true"
          aria-labelledby="allowlist-modal-title"
        >
          <div className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-2xl shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
              <div>
                <h3 id="allowlist-modal-title" className="font-display text-base font-semibold text-slate-900">
                  {editingEntry ? 'Edit Akses Email' : 'Tambah Email Google Baru'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Email terdaftar dapat memilih peran Admin SMK2 / PJK2 / Plant Head langsung di web dengan password peran.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} autoComplete="off" className="p-5 space-y-4">
              {formError && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-700" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label htmlFor="allow-email" className="block text-xs font-medium text-slate-700 mb-1">
                  Email Google
                </label>
                <input
                  id="allow-email"
                  type="email"
                  disabled={Boolean(editingEntry)}
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="contoh: nama.petugas@gmail.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600 disabled:bg-slate-100 disabled:text-slate-500"
                  required
                />
                {editingEntry && (
                  <p className="mt-1 text-[11px] text-slate-400">
                    Email tidak dapat diubah. Hapus dan tambah baru jika ingin mengganti alamat email.
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="allow-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Lengkap / Identitas Petugas
                </label>
                <input
                  id="allow-name"
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Contoh: Admin SMK2 / PJK2 / Plant Head"
                  maxLength={120}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600"
                  required
                />
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-[#E2E8F0] text-[11px] text-slate-600 leading-relaxed">
                Akun yang ditambahkan dapat masuk ke portal Report System SMK2 dan memilih peran dengan password. Pengaturan <strong>Panel Admin</strong> tetap khusus untuk <span className="font-mono text-slate-800">{OWNER_ADMIN_EMAIL}</span>.
              </div>

              <div>
                <label htmlFor="allow-notes" className="block text-xs font-medium text-slate-700 mb-1">
                  Catatan / Jabatan (Opsional)
                </label>
                <input
                  id="allow-notes"
                  type="text"
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="Contoh: PJK2 Unit Pembangkit"
                  maxLength={300}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B1426]/10 focus:border-[#0B1426]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="allow-password" className="block text-xs font-medium text-slate-700">
                    Password Khusus Email (Opsional)
                  </label>
                  {editingEntry?.accessPassHash && !clearPassword && (
                    <button
                      type="button"
                      onClick={() => setClearPassword(true)}
                      className="text-[11px] text-[#C8102E] hover:underline cursor-pointer"
                    >
                      Gunakan password peran
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="allow-password"
                    type={showModalPassword || SUPPORTS_TEXT_SECURITY ? 'text' : 'password'}
                    value={passwordInput}
                    onChange={(e) => {
                      setPasswordInput(e.target.value);
                      if (clearPassword) setClearPassword(false);
                    }}
                    placeholder={
                      editingEntry?.accessPassHash && !clearPassword
                        ? 'Biarkan kosong untuk tetap pakai password khusus'
                        : 'Kosongkan untuk mengikuti password peran'
                    }
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-bwignore="true"
                    data-form-type="other"
                    className={`w-full px-3 py-2 pr-10 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B1426]/10 focus:border-[#0B1426] ${
                      !showModalPassword && SUPPORTS_TEXT_SECURITY ? 'password-masked' : ''
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowModalPassword((v) => !v)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                    aria-label="Lihat password"
                  >
                    {showModalPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {clearPassword && (
                  <p className="mt-1 text-[11px] text-amber-700">
                    Password khusus akan dihapus — pengguna akan memakai password peran {ROLE_META[roleInput].label}.
                  </p>
                )}
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-lg bg-slate-50 border border-[#E2E8F0] cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeInput}
                  onChange={(e) => setActiveInput(e.target.checked)}
                  className="w-4 h-4 accent-[#0B1426]"
                />
                <span className="text-xs text-slate-700">
                  <strong>Status Aktif</strong> — izinkan email ini masuk ke Report System SMK2
                </span>
              </label>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="h-9 px-4 rounded-lg border border-[#E2E8F0] text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 px-4 rounded-lg bg-[#0B1426] hover:bg-[#172540] text-white text-xs font-medium cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : editingEntry ? 'Simpan Perubahan' : 'Tambahkan Email'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Akses Email?"
        description={
          deleteTarget
            ? `Email ${deleteTarget.email} (${deleteTarget.name}) akan langsung kehilangan akses login ke Report System SMK2.`
            : ''
        }
        confirmLabel="Ya, Hapus Akses"
        cancelLabel="Batal"
        tone="danger"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />

      {/* Reset Period Data Confirmation Modal */}
      <ConfirmModal
        open={confirmResetOpen}
        title={`Hapus & Reset Data Periode ${resetPeriodTarget}?`}
        description="Tindakan ini akan menghapus semua riwayat revisi, notifikasi, jejak audit, dan pengaturan folder Drive lama pada periode ini, serta mengembalikan 97 elemen SMK2 ke draf kosong agar siap diunggah ke Google Drive smk2.slk@gmail.com. Daftar email diizinkan dan password tidak terpengaruh."
        detailItems={[
          { label: 'Periode', value: resetPeriodTarget },
          { label: 'Folder Drive Baru', value: resetPeriodTarget === DEFAULT_PERIOD ? 'Web Report System SMK2' : `Web Report System SMK2_${resetPeriodTarget}` },
          { label: 'Akun Drive', value: 'smk2.slk@gmail.com' },
        ]}
        confirmLabel="Ya, Hapus & Reset"
        cancelLabel="Batal"
        tone="danger"
        loading={resettingPeriod}
        onConfirm={handleConfirmResetPeriod}
        onCancel={() => {
          if (!resettingPeriod) setConfirmResetOpen(false);
        }}
      />
    </div>
  );
};
