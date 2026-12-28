import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  arrayUnion,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  AccessPasswordConfig,
  AllowedEmailEntry,
  AppMode,
  AuditLogEntry,
  ChecklistItem,
  DEFAULT_PERIOD,
  DEFAULT_PERIOD_YEARS,
  ElementRevision,
  ElementStatus,
  NavTab,
  OWNER_ADMIN_EMAIL,
  PortalNotification,
  PortalIdentity,
  PortalSettings,
  RevisionAttachment,
  Smk2Element,
  ToastMessage,
  UserProfile,
  UserRole,
} from '../types/smk2';
import {
  createInitial97Elements,
  DEFAULT_PORTAL_SETTINGS,
  DRIVE_ARCHIVE_FOLDER_NAME,
  DRIVE_DOCS_FOLDER_NAME,
  DRIVE_REVIEW_PH_FOLDER_NAME,
  DRIVE_REVIEW_PJK2_FOLDER_NAME,
  getDriveVaultNameForPeriod,
  getElementFolderSpec,
  getOfficialElementMeta,
  TOTAL_ELEMENTS,
} from '../data/smk2Elements';
import {
  connectDriveAccount,
  db,
  DEFAULT_DRIVE_ACCOUNT_EMAIL,
  getAccessToken,
  handleFirestoreError,
  initAuthListener,
  logoutFirebase,
  onAccessTokenChange,
  OperationType,
  signInWithEmail,
  signInWithGoogleDrive,
  testFirestoreConnection,
} from '../lib/firebase';
import { clearDriveFolderCache, driveService } from '../services/driveService';
import {
  buildApprovedFileName,
  buildVersionedFileName,
  generateId,
  stripFilenameSuffixes,
} from '../utils/filename';
import {
  hashEmailKey,
  hashPasswordSalted,
  isValidEmailAddress,
  isValidPasswordInput,
  normalizeEmail,
  verifyPasswordSalted,
} from '../utils/emailKey';
import { clearAllUnstampedPdfBackups } from '../utils/unstampedPdfStore';

const SIDEBAR_STORAGE_KEY = 'smk2_portal_sidebar_collapsed';
const PERIOD_STORAGE_KEY = 'smk2_portal_selected_period';
const PRODUCTION_RBAC_ENFORCED = import.meta.env.VITE_ENFORCE_PRODUCTION_RBAC === 'true';

function isValidPeriodYear(year: string): boolean {
  return /^20[2-9][0-9]$/.test(year);
}

function periodColPath(
  period: string,
  colName: 'elements' | 'notifications' | 'auditLogs' | 'settings'
): string {
  return period === DEFAULT_PERIOD ? colName : `periods/${period}/${colName}`;
}

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

const ALLOWED_ELEMENT_KEYS = new Set([
  'id', 'number', 'code', 'title', 'category', 'pillarIndex', 'legalBasis',
  'status', 'currentVersion', 'pjk2RevCount', 'phRevCount',
  'driveFileId', 'webViewLink', 'fileName', 'baseFileName', 'previewUrl',
  'attachmentSummary', 'adminNotes',
  'pjk2ApprovedAt', 'pjk2ApprovedBy',
  'finalApprovedAt', 'finalApprovedBy',
  'locked', 'updatedAt', 'updatedBy',
]);

const REQUIRED_ELEMENT_KEYS = [
  'id', 'number', 'code', 'title', 'category', 'pillarIndex', 'legalBasis',
  'status', 'currentVersion', 'pjk2RevCount', 'phRevCount',
  'fileName', 'baseFileName', 'attachmentSummary', 'locked',
  'updatedAt', 'updatedBy',
];

function inspectElementSchema(data: Record<string, unknown>): string[] {
  const issues: string[] = [];
  for (const req of REQUIRED_ELEMENT_KEYS) {
    if (!(req in data)) issues.push(`missing:${req}`);
  }
  for (const k of Object.keys(data)) {
    if (!ALLOWED_ELEMENT_KEYS.has(k)) issues.push(`extra:${k}`);
  }
  if (typeof data.id !== 'string' || !/^SMK2-[0-9]{2}$/.test(data.id)) issues.push(`id:${String(data.id)}`);
  if (typeof data.number !== 'number' || data.number < 1 || data.number > 97) issues.push(`number:${String(data.number)}`);
  if (typeof data.code !== 'string' || (!/^SMK2-[0-9]{2}$/.test(data.code) && !/^[a-eA-E]\.[0-9]+\.[a-zA-Z]$/.test(data.code))) {
    issues.push(`code:${String(data.code)}`);
  }
  if (typeof data.title !== 'string' || data.title.length < 1 || data.title.length > 400) issues.push(`title:${typeof data.title}:${String(data.title || '').length}`);
  if (typeof data.category !== 'string' || data.category.length < 1 || data.category.length > 120) issues.push(`category:${typeof data.category}:${String(data.category || '').length}`);
  if (typeof data.pillarIndex !== 'number' || data.pillarIndex < 1 || data.pillarIndex > 5) issues.push(`pillarIndex:${String(data.pillarIndex)}`);
  if (typeof data.legalBasis !== 'string' || data.legalBasis.length > 240) issues.push(`legalBasis:${typeof data.legalBasis}:${String(data.legalBasis || '').length}`);
  if (typeof data.status !== 'string' || !Object.values(ElementStatus).includes(data.status as ElementStatus)) issues.push(`status:${String(data.status)}`);
  if (typeof data.currentVersion !== 'number' || data.currentVersion < 0 || data.currentVersion > 500) issues.push(`currentVersion:${String(data.currentVersion)}`);
  if (typeof data.pjk2RevCount !== 'number' || data.pjk2RevCount < 0 || data.pjk2RevCount > 500) issues.push(`pjk2RevCount:${String(data.pjk2RevCount)}`);
  if (typeof data.phRevCount !== 'number' || data.phRevCount < 0 || data.phRevCount > 500) issues.push(`phRevCount:${String(data.phRevCount)}`);
  if ('driveFileId' in data && data.driveFileId != null && (typeof data.driveFileId !== 'string' || data.driveFileId.length > 200)) issues.push(`driveFileId:${typeof data.driveFileId}`);
  if ('webViewLink' in data && data.webViewLink != null && (typeof data.webViewLink !== 'string' || data.webViewLink.length > 500 || (data.webViewLink.length > 0 && !/^https:\/\/[^\s]+$/.test(data.webViewLink)))) issues.push(`webViewLink:${typeof data.webViewLink}`);
  if ('previewUrl' in data && data.previewUrl != null && (typeof data.previewUrl !== 'string' || data.previewUrl.length > 500 || (data.previewUrl.length > 0 && !/^https:\/\/[^\s]+$/.test(data.previewUrl)))) issues.push(`previewUrl:${typeof data.previewUrl}`);
  if (typeof data.fileName !== 'string' || data.fileName.length > 260) issues.push(`fileName:${typeof data.fileName}:${String(data.fileName || '').length}`);
  if (typeof data.baseFileName !== 'string' || data.baseFileName.length > 200) issues.push(`baseFileName:${typeof data.baseFileName}:${String(data.baseFileName || '').length}`);
  if (typeof data.attachmentSummary !== 'string' || data.attachmentSummary.length > 4000) issues.push(`attachmentSummary:${typeof data.attachmentSummary}:${String(data.attachmentSummary || '').length}`);
  if ('adminNotes' in data && data.adminNotes != null && (typeof data.adminNotes !== 'string' || data.adminNotes.length > 2000)) issues.push(`adminNotes:${typeof data.adminNotes}`);
  if ('pjk2ApprovedAt' in data && data.pjk2ApprovedAt != null && !(data.pjk2ApprovedAt instanceof Timestamp)) issues.push(`pjk2ApprovedAt:${typeof data.pjk2ApprovedAt}`);
  if ('pjk2ApprovedBy' in data && data.pjk2ApprovedBy != null && (typeof data.pjk2ApprovedBy !== 'string' || data.pjk2ApprovedBy.length > 160)) issues.push(`pjk2ApprovedBy:${typeof data.pjk2ApprovedBy}`);
  if ('finalApprovedAt' in data && data.finalApprovedAt != null && !(data.finalApprovedAt instanceof Timestamp)) issues.push(`finalApprovedAt:${typeof data.finalApprovedAt}`);
  if ('finalApprovedBy' in data && data.finalApprovedBy != null && (typeof data.finalApprovedBy !== 'string' || data.finalApprovedBy.length > 160)) issues.push(`finalApprovedBy:${typeof data.finalApprovedBy}`);
  if (typeof data.locked !== 'boolean') issues.push(`locked:${typeof data.locked}`);
  if (!('updatedAt' in data) || !(data.updatedAt instanceof Timestamp)) issues.push(`updatedAt:${typeof data.updatedAt}`);
  if (typeof data.updatedBy !== 'string' || data.updatedBy.length > 160) issues.push(`updatedBy:${typeof data.updatedBy}`);
  return issues;
}

interface PortalContextValue {
  // Auth & Mode
  isCheckingAuth: boolean;
  appMode: AppMode | null; // null = signed out landing gate
  roleSelected: boolean;
  rolePasswordVerified: boolean;
  adminPanelPasswordVerified: boolean;
  accessPasswords: AccessPasswordConfig | null;
  hasPasswordForRole: (role: UserRole) => boolean;
  hasPersonalPasswordOverride: boolean;
  accessDenied: { email: string; reason: 'NOT_LISTED' | 'INACTIVE' | 'UNVERIFIED' } | null;
  isOwner: boolean;
  canManageAccess: boolean;
  adminPanelOpen: boolean;
  openAdminPanel: () => void;
  closeAdminPanel: () => void;
  firebaseUser: User | null;
  profile: UserProfile | null;
  activeRole: UserRole;
  hasDriveToken: boolean;
  vaultSyncStatus: { active: boolean; done: number; total: number; label: string } | null;
  productionRbacEnforced: boolean;
  firestoreStatus: {
    connected: boolean;
    offline: boolean;
    projectId: string;
    databaseId: string;
    message: string;
  } | null;

  // Navigation & UI
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  selectedPeriod: string;
  availablePeriods: string[];
  driveVaultRootName: string;
  setSelectedPeriod: (period: string) => void;
  addPeriod: (year: string) => Promise<void>;
  resetPeriodData: (period: string) => Promise<{
    deletedRevisions: number;
    deletedNotifications: number;
    deletedAuditLogs: number;
    resetElements: number;
  }>;
  selectedElementId: string;
  setSelectedElementId: (id: string) => void;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  drawerElementId: string | null;
  openElementDrawer: (id: string) => void;
  closeElementDrawer: () => void;
  jumpToElementByRole: (elementId: string) => void;

  // Data
  elements: Smk2Element[];
  outdatedFirestoreCount: number;
  isLoadingData: boolean;
  revisionsByElement: Record<string, ElementRevision[]>;
  notifications: PortalNotification[];
  roleNotifications: PortalNotification[];
  unreadCount: number;
  auditLogs: AuditLogEntry[];
  allowedEmails: AllowedEmailEntry[];
  isLoadingAllowedEmails: boolean;
  settings: PortalSettings;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;

  // Actions
  loginWithGoogle: (loginHint?: string, openAdminAfter?: boolean) => Promise<void>;
  connectGoogleDrive: () => Promise<void>;
  loginWithEmailPassword: (email: string, pass: string) => Promise<void>;
  verifyAccessPassword: (role: UserRole, password: string) => Promise<boolean>;
  unlockPortalWithPassword: (password: string) => Promise<void>;
  unlockAdminPanelWithPassword: (password: string) => Promise<void>;
  saveRolePassword: (role: UserRole, newPassword: string) => Promise<void>;
  selectPortalIdentity: (identity: PortalIdentity, password?: string, period?: string) => Promise<void>;
  openRoleSelector: () => void;
  signOutPortal: () => Promise<void>;
  addAllowedEmail: (params: {
    email: string;
    name: string;
    role: UserRole;
    notes?: string;
    active?: boolean;
    password?: string;
  }) => Promise<void>;
  updateAllowedEmail: (params: {
    id: string;
    name: string;
    role: UserRole;
    notes?: string;
    active: boolean;
    password?: string;
    clearPassword?: boolean;
  }) => Promise<void>;
  deleteAllowedEmail: (id: string) => Promise<void>;
  seedFirestore97Elements: (mode: 'clean' | 'demo') => Promise<void>;
  loadRevisionsForElement: (elementId: string) => Promise<ElementRevision[]>;

  // Workflow Mutations (Optimistic UI + rollback on error)
  saveAttachmentDraft: (params: {
    elementId: string;
    baseFileName: string;
    attachmentSummary: string;
    adminNotes: string;
  }) => Promise<void>;
  uploadElementToDrive: (params: {
    elementId: string;
    file: File | null;
    baseFileName: string;
    attachmentSummary: string;
    adminNotes: string;
  }) => Promise<void>;
  deleteElementDriveFile: (elementId: string) => Promise<void>;
  syncOfficialElementTitles: () => Promise<void>;
  submitPjk2Decision: (params: {
    elementId: string;
    decision: 'ACC' | 'REVISION';
    checklist: ChecklistItem[];
    notes: string;
    revisionFiles?: File[];
  }) => Promise<void>;
  submitPlantHeadDecision: (params: {
    elementId: string;
    decision: 'ACC' | 'REVISION';
    checklist: ChecklistItem[];
    notes: string;
    revisionFiles?: File[];
  }) => Promise<void>;
  markNotificationRead: (notifId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  saveSettings: (nextSettings: Partial<PortalSettings>) => Promise<void>;
}

const PortalContext = createContext<PortalContextValue | null>(null);

export const PortalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [appMode, setAppMode] = useState<AppMode | null>(null);
  const [roleSelected, setRoleSelected] = useState(false);
  const [rolePasswordVerified, setRolePasswordVerified] = useState(false);
  const [adminPanelPasswordVerified, setAdminPanelPasswordVerified] = useState(false);
  const [accessPasswords, setAccessPasswords] = useState<AccessPasswordConfig | null>(null);
  const [personalPassHash, setPersonalPassHash] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState<PortalContextValue['accessDenied']>(null);
  const [canManageAccess, setCanManageAccess] = useState(false);
  const [adminPanelOpen, setAdminPanelOpen] = useState<boolean>(() => {
    try {
      return window.location.hash === '#admin-akses';
    } catch {
      return false;
    }
  });
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [hasDriveToken, setHasDriveToken] = useState(false);
  const [vaultSyncStatus, setVaultSyncStatus] = useState<PortalContextValue['vaultSyncStatus']>(null);
  const isProvisioningVaultRef = useRef(false);
  const settingsLoadedPeriodRef = useRef<string | null>(null);
  const [firestoreStatus, setFirestoreStatus] = useState<PortalContextValue['firestoreStatus']>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedPeriod, setSelectedPeriodState] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(PERIOD_STORAGE_KEY) || '';
      return isValidPeriodYear(saved) ? saved : DEFAULT_PERIOD;
    } catch {
      return DEFAULT_PERIOD;
    }
  });
  const [customPeriods, setCustomPeriods] = useState<string[]>([]);
  const [selectedElementId, setSelectedElementId] = useState<string>('SMK2-01');
  const [drawerElementId, setDrawerElementId] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [elements, setElements] = useState<Smk2Element[]>([]);
  const [outdatedFirestoreIds, setOutdatedFirestoreIds] = useState<string[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [revisionsByElement, setRevisionsByElement] = useState<Record<string, ElementRevision[]>>({});
  const [notifications, setNotifications] = useState<PortalNotification[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [allowedEmails, setAllowedEmails] = useState<AllowedEmailEntry[]>([]);
  const [isLoadingAllowedEmails, setIsLoadingAllowedEmails] = useState(false);
  const [settings, setSettings] = useState<PortalSettings>(DEFAULT_PORTAL_SETTINGS);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const isInitialNotifLoadRef = useRef(true);
  const sidebarCollapsedRef = useRef(sidebarCollapsed);
  sidebarCollapsedRef.current = sidebarCollapsed;

  const isOwner = Boolean(
    firebaseUser?.emailVerified &&
      normalizeEmail(firebaseUser.email || '') === OWNER_ADMIN_EMAIL
  );
  const activeRole: UserRole = profile?.role || UserRole.PJK2;
  const availablePeriods = useMemo(() => {
    const merged = new Set<string>([...DEFAULT_PERIOD_YEARS, ...customPeriods]);
    return Array.from(merged).sort((a, b) => Number(a) - Number(b));
  }, [customPeriods]);

  const driveVaultRootName = useMemo(
    () => getDriveVaultNameForPeriod(selectedPeriod),
    [selectedPeriod]
  );

  const selectedPeriodRef = useRef(selectedPeriod);
  selectedPeriodRef.current = selectedPeriod;

  const setSelectedPeriod = useCallback((nextPeriod: string) => {
    const clean = nextPeriod.trim();
    if (!isValidPeriodYear(clean) || clean === selectedPeriodRef.current) return;
    selectedPeriodRef.current = clean;
    setSelectedPeriodState(clean);
    try {
      localStorage.setItem(PERIOD_STORAGE_KEY, clean);
    } catch {
      // Ignore storage errors
    }
    settingsLoadedPeriodRef.current = null;
    setElements([]);
    setOutdatedFirestoreIds([]);
    setRevisionsByElement({});
    setNotifications([]);
    setAuditLogs([]);
    setSettings(DEFAULT_PORTAL_SETTINGS);
    setDrawerElementId(null);
    setSelectedElementId('SMK2-01');
  }, []);

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = generateId('toast');
    setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 5500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Boot-time Firestore connectivity check
  useEffect(() => {
    testFirestoreConnection().then(setFirestoreStatus).catch(() => {});
  }, []);

  // Keep standalone Admin Access Panel synced with URL hash (#admin-akses)
  useEffect(() => {
    const handleHashChange = () => {
      if (window.location.hash === '#admin-akses') {
        if (isOwner) {
          setAdminPanelOpen(true);
        } else {
          setAdminPanelOpen(false);
          try {
            window.history.pushState(null, '', window.location.pathname + window.location.search);
          } catch {
            // Ignore history errors inside restricted iframes
          }
        }
      } else {
        setAdminPanelOpen(false);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [isOwner]);

  const openAdminPanel = useCallback(() => {
    if (!isOwner) return;
    setAdminPanelOpen(true);
    try {
      if (window.location.hash !== '#admin-akses') {
        window.history.pushState(null, '', '#admin-akses');
      }
    } catch {
      // Ignore history errors inside restricted iframes
    }
  }, [isOwner]);

  const closeAdminPanel = useCallback(() => {
    setAdminPanelOpen(false);
    try {
      if (window.location.hash === '#admin-akses') {
        window.history.pushState(null, '', window.location.pathname + window.location.search);
      }
    } catch {
      // Ignore history errors inside restricted iframes
    }
  }, []);

  // Shared helper to validate email allowlist and load/sync the Firestore user profile
  const loadAndActivateUser = useCallback(
    async (user: User, token: string | null): Promise<{ allowed: boolean; canManageAccess: boolean }> => {
      setFirebaseUser(user);
      setHasDriveToken(Boolean(token));

      const normalizedEmail = normalizeEmail(user.email || '');
      const ownerMatch = Boolean(user.emailVerified && normalizedEmail === OWNER_ADMIN_EMAIL);

      try {
        if (!user.emailVerified) {
          setAccessDenied({ email: normalizedEmail || '(tanpa email)', reason: 'UNVERIFIED' });
          setCanManageAccess(false);
          setProfile(null);
          setRoleSelected(false);
          setAppMode(null);
          return { allowed: false, canManageAccess: false };
        }

        let assignedRole: UserRole = UserRole.ADMIN;
        let allowedName: string | null = null;
        let entryPassHash: string | null = null;
        let isAccessAdminFlag = ownerMatch;

        if (!ownerMatch) {
          const emailKey = await hashEmailKey(normalizedEmail);
          const allowSnap = await getDoc(doc(db, 'allowedEmails', emailKey));
          if (!allowSnap.exists()) {
            setAccessDenied({ email: normalizedEmail, reason: 'NOT_LISTED' });
            setCanManageAccess(false);
            setPersonalPassHash(null);
            setProfile(null);
            setRoleSelected(false);
            setRolePasswordVerified(false);
            setAdminPanelPasswordVerified(false);
            setAppMode(null);
            return { allowed: false, canManageAccess: false };
          }
          const allowData = allowSnap.data();
          if (allowData.active !== true) {
            setAccessDenied({ email: normalizedEmail, reason: 'INACTIVE' });
            setCanManageAccess(false);
            setPersonalPassHash(null);
            setProfile(null);
            setRoleSelected(false);
            setRolePasswordVerified(false);
            setAdminPanelPasswordVerified(false);
            setAppMode(null);
            return { allowed: false, canManageAccess: false };
          }
          assignedRole = (allowData.role as UserRole) || UserRole.PJK2;
          allowedName = String(allowData.name || '').trim() || null;
          entryPassHash =
            typeof allowData.accessPassHash === 'string' && allowData.accessPassHash.length === 97
              ? allowData.accessPassHash
              : null;
          isAccessAdminFlag = false;
        }

        if (!isAccessAdminFlag) {
          setAdminPanelOpen(false);
          try {
            if (window.location.hash === '#admin-akses') {
              window.history.pushState(null, '', window.location.pathname + window.location.search);
            }
          } catch {
            // Ignore history errors inside restricted iframes
          }
        }

        setAccessDenied(null);
        setCanManageAccess(isAccessAdminFlag);
        setPersonalPassHash(entryPassHash);
        setRolePasswordVerified(false);
        setAdminPanelPasswordVerified(false);

        // Fetch hashed role passwords (doc ID: passwords) so password gate can verify locally
        try {
          const passSnap = await getDoc(doc(db, 'accessConfig', 'passwords'));
          if (passSnap.exists()) {
            const p = passSnap.data();
            setAccessPasswords({
              adminHash: typeof p.adminHash === 'string' ? p.adminHash : undefined,
              pjk2Hash: typeof p.pjk2Hash === 'string' ? p.pjk2Hash : undefined,
              phHash: typeof p.phHash === 'string' ? p.phHash : undefined,
              updatedAt: toIsoString(p.updatedAt),
              updatedBy: String(p.updatedBy || 'Admin SMK2'),
            });
          } else {
            setAccessPasswords(null);
          }
        } catch {
          setAccessPasswords(null);
        }

        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);
        const fallbackDisplayName = (
          allowedName ||
          user.displayName ||
          normalizedEmail.split('@')[0] ||
          'Pengguna Portal'
        )
          .trim()
          .slice(0, 120);

        if (snap.exists()) {
          const data = snap.data();
          const storedRole = data.role as UserRole;
          const isValidStoredRole =
            storedRole === UserRole.ADMIN ||
            storedRole === UserRole.PJK2 ||
            storedRole === UserRole.PLANT_HEAD;
          const effectiveRole = isValidStoredRole
            ? storedRole
            : ownerMatch
              ? UserRole.ADMIN
              : assignedRole;
          const effectiveName = data.displayName || fallbackDisplayName;

          const loadedProfile: UserProfile = {
            uid: user.uid,
            email: data.email || normalizedEmail,
            displayName: effectiveName,
            role: effectiveRole,
            sidebarCollapsed: Boolean(data.sidebarCollapsed),
            photoURL: user.photoURL || undefined,
          };
          setProfile(loadedProfile);
          if (typeof data.sidebarCollapsed === 'boolean') {
            setSidebarCollapsed(data.sidebarCollapsed);
            try {
              localStorage.setItem(SIDEBAR_STORAGE_KEY, String(data.sidebarCollapsed));
            } catch {
              // Ignore storage error
            }
          }
        } else {
          const safeEmail = normalizedEmail.slice(0, 200);
          const initialCollapsed = sidebarCollapsedRef.current;

          const newProfile: UserProfile = {
            uid: user.uid,
            email: safeEmail,
            displayName: fallbackDisplayName,
            role: ownerMatch ? UserRole.ADMIN : assignedRole,
            sidebarCollapsed: initialCollapsed,
            photoURL: user.photoURL || undefined,
          };
          await setDoc(userRef, {
            uid: newProfile.uid,
            email: newProfile.email,
            displayName: newProfile.displayName,
            role: newProfile.role,
            sidebarCollapsed: initialCollapsed,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setProfile(newProfile);
        }

        // Preload available custom periods so RoleSelectScreen shows them before entering
        try {
          const pSnap = await getDocs(query(collection(db, 'periods'), where('year', '>', ''), limit(50)));
          const years = pSnap.docs
            .map((d) => String(d.data()?.year || d.id))
            .filter((y) => isValidPeriodYear(y));
          if (years.length > 0) setCustomPeriods(years);
        } catch {
          // Non-blocking if empty or not yet initialized
        }

        setAppMode('live');
        // All allowlisted emails select their active role (Admin SMK2 / PJK2 / Plant Head) and period in the web app
        setRoleSelected(false);
        return { allowed: true, canManageAccess: isAccessAdminFlag };
      } catch (err) {
        console.error('Failed loading user profile:', err);
        pushToast({
          title: 'Gagal memuat profil Firebase',
          message:
            'Pastikan email sudah terdaftar & terverifikasi, dan rules Firestore telah aktif.',
          severity: 'warning',
        });
        throw err;
      } finally {
        setIsCheckingAuth(false);
      }
    },
    [pushToast]
  );

  // Sync hasDriveToken immediately if any Drive API call invalidates an expired token (401)
  useEffect(() => {
    return onAccessTokenChange((token) => {
      setHasDriveToken(Boolean(token));
    });
  }, []);

  // Listen for Firebase Auth state (initial session restore & sign-out)
  useEffect(() => {
    const unsubscribe = initAuthListener((user, token) => {
      if (!user) {
        setFirebaseUser(null);
        setHasDriveToken(false);
        setProfile(null);
        setRoleSelected(false);
        setRolePasswordVerified(false);
        setAdminPanelPasswordVerified(false);
        setAccessPasswords(null);
        setPersonalPassHash(null);
        setAccessDenied(null);
        setCanManageAccess(false);
        setAllowedEmails([]);
        setCustomPeriods([]);
        setSettings(DEFAULT_PORTAL_SETTINGS);
        settingsLoadedPeriodRef.current = null;
        setAppMode((prev) => (prev === 'live' ? null : prev));
        setIsCheckingAuth(false);
        return;
      }
      loadAndActivateUser(user, token).catch(() => {});
    });
    return unsubscribe;
  }, [loadAndActivateUser]);

  // Listen to email allowlist in real time for Access Admins / Owner
  useEffect(() => {
    const canReadList =
      appMode === 'live' &&
      firebaseUser &&
      canManageAccess &&
      (adminPanelPasswordVerified || rolePasswordVerified);
    if (!canReadList) {
      setAllowedEmails([]);
      setIsLoadingAllowedEmails(false);
      return;
    }

    setIsLoadingAllowedEmails(true);
    const allowQuery = query(
      collection(db, 'allowedEmails'),
      where('email', '>', ''),
      limit(200)
    );
    const unsubAllow = onSnapshot(
      allowQuery,
      (snap) => {
        const list: AllowedEmailEntry[] = snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              email: String(x.email || ''),
              name: String(x.name || ''),
              role: (x.role as UserRole) || UserRole.PJK2,
              active: Boolean(x.active),
              notes: x.notes ? String(x.notes) : undefined,
              accessPassHash:
                typeof x.accessPassHash === 'string' && x.accessPassHash.length === 97
                  ? x.accessPassHash
                  : undefined,
              addedByUid: String(x.addedByUid || ''),
              addedByName: String(x.addedByName || 'Admin SMK2'),
              createdAt: toIsoString(x.createdAt),
              updatedAt: toIsoString(x.updatedAt),
            };
          })
          .sort((a, b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name));
        setAllowedEmails(list);
        setIsLoadingAllowedEmails(false);
      },
      (err) => {
        setIsLoadingAllowedEmails(false);
        handleFirestoreError(err, OperationType.LIST, 'allowedEmails');
      }
    );

    return () => unsubAllow();
  }, [adminPanelPasswordVerified, appMode, canManageAccess, firebaseUser, rolePasswordVerified]);

  // Attach bounded real-time Firestore listeners in LIVE mode
  const profileUid = profile?.uid;
  const profileRole = profile?.role;
  const firebaseUid = firebaseUser?.uid;

  useEffect(() => {
    if (
      appMode !== 'live' ||
      !roleSelected ||
      !rolePasswordVerified ||
      !firebaseUid ||
      !profileUid ||
      !profileRole
    ) {
      return;
    }

    const activePeriod = selectedPeriod;
    const elementsPath = periodColPath(activePeriod, 'elements');
    const notifsPath = periodColPath(activePeriod, 'notifications');
    const auditPath = periodColPath(activePeriod, 'auditLogs');
    const settingsPath = periodColPath(activePeriod, 'settings');

    setIsLoadingData(true);
    isInitialNotifLoadRef.current = true;
    seenNotifIdsRef.current = new Set();

    // 0. Load available custom periods list once (non-blocking)
    getDocs(query(collection(db, 'periods'), where('year', '>', ''), limit(50)))
      .then((snap) => {
        const years = snap.docs
          .map((d) => String(d.data()?.year || d.id))
          .filter((y) => isValidPeriodYear(y));
        if (years.length > 0) {
          setCustomPeriods(years);
        }
      })
      .catch(() => {
        // Collection may not have docs yet
      });

    // 1. Elements listener (max 100 docs for all 97 SMK2 elements)
    const elementsQuery = query(
      collection(db, elementsPath),
      where('pillarIndex', '>=', 1),
      limit(100)
    );
    const unsubElements = onSnapshot(
      elementsQuery,
      (snap) => {
        const outdatedIds: string[] = [];
        const list: Smk2Element[] = snap.docs
          .map((d) => {
            const x = d.data();
            const num = Number(x.number || 0);
            const official = getOfficialElementMeta(num);
            if (
              official &&
              (x.title !== official.title ||
                x.category !== official.category ||
                Number(x.pillarIndex || 0) !== official.pillarIndex ||
                x.legalBasis !== official.legalBasis)
            ) {
              outdatedIds.push(d.id);
            }
            return {
              id: d.id,
              number: num,
              code: official?.displayCode || x.code || d.id,
              title: official?.title || x.title || '',
              category: official?.category || x.category || '',
              pillarIndex: official?.pillarIndex || Number(x.pillarIndex || 1),
              legalBasis: official?.legalBasis || x.legalBasis || '',
              status: x.status as ElementStatus,
              currentVersion: Number(x.currentVersion || 0),
              pjk2RevCount: Number(x.pjk2RevCount || 0),
              phRevCount: Number(x.phRevCount || 0),
              driveFileId: x.driveFileId || undefined,
              webViewLink: x.webViewLink || undefined,
              fileName: x.fileName || '',
              baseFileName: x.baseFileName || d.id,
              previewUrl: x.previewUrl || undefined,
              attachmentSummary: x.attachmentSummary || '',
              adminNotes: x.adminNotes || '',
              pjk2ApprovedAt: x.pjk2ApprovedAt ? toIsoString(x.pjk2ApprovedAt) : undefined,
              pjk2ApprovedBy: x.pjk2ApprovedBy || undefined,
              finalApprovedAt: x.finalApprovedAt ? toIsoString(x.finalApprovedAt) : undefined,
              finalApprovedBy: x.finalApprovedBy || undefined,
              locked: Boolean(x.locked),
              updatedAt: toIsoString(x.updatedAt),
              updatedBy: x.updatedBy || 'Admin SMK2',
            };
          })
          .sort((a, b) => a.number - b.number);
        setOutdatedFirestoreIds(outdatedIds);
        setElements(list);
        setIsLoadingData(false);
      },
      (err) => {
        setIsLoadingData(false);
        handleFirestoreError(err, OperationType.LIST, elementsPath);
      }
    );

    // 2. Role-scoped Notifications listener (newest-first, with automatic fallback if composite index is absent)
    const handleNotifSnap = (snap: { docs: Array<{ id: string; data: () => Record<string, unknown> }> }) => {
      const list: PortalNotification[] = snap.docs
        .map((d) => {
          const x = d.data();
          return {
            id: d.id,
            targetRole: x.targetRole as UserRole,
            elementId: String(x.elementId || ''),
            title: String(x.title || ''),
            message: String(x.message || ''),
            readBy: Array.isArray(x.readBy) ? (x.readBy as string[]) : [],
            severity: (x.severity as PortalNotification['severity']) || 'info',
            createdByUid: String(x.createdByUid || ''),
            createdAt: toIsoString(x.createdAt),
          };
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 40);

      if (!isInitialNotifLoadRef.current) {
        for (const n of list) {
          if (!seenNotifIdsRef.current.has(n.id) && n.targetRole === profile.role) {
            pushToast({
              title: n.title,
              message: n.message,
              severity: n.severity,
              elementId: n.elementId,
            });
          }
        }
      }
      seenNotifIdsRef.current = new Set(list.map((n) => n.id));
      isInitialNotifLoadRef.current = false;
      setNotifications(list);
    };

    let unsubNotifs = () => {};
    let disposed = false;
    const notifQuery =
      profile.role === UserRole.ADMIN
        ? query(collection(db, notifsPath), orderBy('createdAt', 'desc'), limit(40))
        : query(
            collection(db, notifsPath),
            where('targetRole', '==', profile.role),
            orderBy('createdAt', 'desc'),
            limit(40)
          );

    unsubNotifs = onSnapshot(notifQuery, handleNotifSnap, (err) => {
      const msg = err instanceof Error ? err.message : String(err);
      if (profile.role !== UserRole.ADMIN && msg.toLowerCase().includes('index')) {
        const fallbackQuery = query(
          collection(db, notifsPath),
          where('targetRole', '==', profile.role),
          limit(200)
        );
        if (!disposed) {
          unsubNotifs = onSnapshot(fallbackQuery, handleNotifSnap, (fallbackErr) => {
            handleFirestoreError(fallbackErr, OperationType.LIST, notifsPath);
          });
        }
        return;
      }
      handleFirestoreError(err, OperationType.LIST, notifsPath);
    });

    // 3. Live Audit Logs listener (latest 60, single-field index on timestamp)
    const auditQuery = query(
      collection(db, auditPath),
      where('timestamp', '>', Timestamp.fromDate(new Date('2000-01-01'))),
      orderBy('timestamp', 'desc'),
      limit(60)
    );
    const unsubAudit = onSnapshot(
      auditQuery,
      (snap) => {
        setAuditLogs(
          snap.docs
            .map((d) => {
              const x = d.data();
              return {
                id: d.id,
                action: x.action,
                elementId: x.elementId,
                actorUid: x.actorUid,
                actorName: x.actorName,
                actorRole: x.actorRole as UserRole,
                previousStatus: x.previousStatus,
                nextStatus: x.nextStatus,
                fileName: x.fileName || undefined,
                note: x.note || undefined,
                timestamp: toIsoString(x.timestamp),
              };
            })
            .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
        );
      },
      () => {
        // Collection may be empty or rules still propagating
      }
    );

    // 4. Settings doc (period-guarded so stale responses never contaminate another period)
    settingsLoadedPeriodRef.current = null;
    getDoc(doc(db, settingsPath, 'drive'))
      .then((snap) => {
        if (disposed || selectedPeriodRef.current !== activePeriod) return;
        if (snap.exists()) {
          const x = snap.data();
          setSettings({
            ...DEFAULT_PORTAL_SETTINGS,
            ...x,
            driveMode: 'live',
            updatedAt: toIsoString(x.updatedAt),
          });
        } else {
          setSettings(DEFAULT_PORTAL_SETTINGS);
        }
        settingsLoadedPeriodRef.current = activePeriod;
      })
      .catch(() => {
        if (!disposed && selectedPeriodRef.current === activePeriod) {
          setSettings(DEFAULT_PORTAL_SETTINGS);
          settingsLoadedPeriodRef.current = activePeriod;
        }
      });

    return () => {
      disposed = true;
      unsubElements();
      unsubNotifs();
      unsubAudit();
    };
  }, [appMode, roleSelected, rolePasswordVerified, firebaseUid, profileUid, profileRole, selectedPeriod, pushToast]);

  const runAutoVaultProvision = useCallback(
    async (userRole?: UserRole) => {
      if (isProvisioningVaultRef.current) return;
      if (!getAccessToken()) return;
      const activePeriod = selectedPeriodRef.current;
      const rootName = getDriveVaultNameForPeriod(activePeriod);
      const settingsPath = periodColPath(activePeriod, 'settings');
      isProvisioningVaultRef.current = true;
      setVaultSyncStatus({
        active: true,
        done: 0,
        total: 97,
        label: `Memeriksa ${rootName}...`,
      });
      try {
        const knownRoot =
          settingsLoadedPeriodRef.current === activePeriod && settings.sharedDriveId
            ? settings.sharedDriveId
            : undefined;
        const result = await driveService.ensureVaultStructure({
          knownRootFolderId: knownRoot,
          rootFolderName: rootName,
          onProgress: (done, total, label) => {
            setVaultSyncStatus({ active: true, done, total, label });
          },
        });
        if (selectedPeriodRef.current === activePeriod) {
          settingsLoadedPeriodRef.current = activePeriod;
          setSettings((prev) => ({
            ...prev,
            sharedDriveId: result.rootFolderId,
            folderFinalId: result.archiveFolderId,
            driveMode: 'live',
          }));
        }
        const roleToCheck = userRole ?? activeRole;
        if (roleToCheck === UserRole.ADMIN && firebaseUser) {
          await setDoc(
            doc(db, settingsPath, 'drive'),
            {
              driveMode: 'live',
              sharedDriveId: result.rootFolderId,
              folderFinalId: result.archiveFolderId,
              updatedAt: serverTimestamp(),
              updatedBy: profile?.displayName || 'Admin SMK2',
            },
            { merge: true }
          ).catch(() => {});
        }
        if (result.createdCount > 0) {
          pushToast({
            title: `Struktur Google Drive ${activePeriod} siap`,
            message: `${result.createdCount} folder baru dibuat di ${rootName} (${DRIVE_DOCS_FOLDER_NAME}, ${DRIVE_REVIEW_PJK2_FOLDER_NAME}, ${DRIVE_REVIEW_PH_FOLDER_NAME}).`,
            severity: 'success',
          });
        }
      } catch (err) {
        pushToast({
          title: 'Penyiapan folder Drive belum selesai',
          message: err instanceof Error ? err.message : 'Folder akan dibuat otomatis saat unggah pertama.',
          severity: 'warning',
        });
      } finally {
        isProvisioningVaultRef.current = false;
        setVaultSyncStatus(null);
      }
    },
    [activeRole, firebaseUser, profile, pushToast, settings.sharedDriveId]
  );

  const addPeriod = useCallback(
    async (rawYear: string) => {
      const year = rawYear.trim();
      if (!isValidPeriodYear(year)) {
        throw new Error('Tahun periode tidak valid. Gunakan format 4 digit antara 2020–2099 (contoh: 2029).');
      }
      if (!firebaseUser || !canManageAccess) {
        throw new Error('Hanya Panel Admin yang dapat menambahkan periode laporan baru.');
      }
      if (availablePeriods.includes(year)) {
        throw new Error(`Periode ${year} sudah tersedia di daftar pilihan.`);
      }
      const actorName = (profile?.displayName || firebaseUser.email || 'Admin SMK2').trim().slice(0, 160);
      await setDoc(doc(db, 'periods', year), {
        id: year,
        year,
        label: `Periode ${year}`,
        createdAt: serverTimestamp(),
        createdBy: actorName,
      });
      setCustomPeriods((prev) => Array.from(new Set([...prev, year])));
      pushToast({
        title: `Periode ${year} ditambahkan`,
        message: `Periode laporan SMK2 ${year} kini tersedia di layar Pilih Peran.`,
        severity: 'success',
      });
    },
    [availablePeriods, canManageAccess, firebaseUser, profile?.displayName, pushToast]
  );

  const getRoleHashField = (role: UserRole): 'adminHash' | 'pjk2Hash' | 'phHash' => {
    if (role === UserRole.ADMIN) return 'adminHash';
    if (role === UserRole.PLANT_HEAD) return 'phHash';
    return 'pjk2Hash';
  };

  const hasPasswordForRole = useCallback(
    (role: UserRole): boolean => {
      const field = getRoleHashField(role);
      return Boolean(accessPasswords?.[field]);
    },
    [accessPasswords]
  );

  const verifyAccessPassword = useCallback(
    async (role: UserRole, password: string): Promise<boolean> => {
      const clean = password.trim();
      if (!clean) return false;
      // Personal email password takes precedence (override) over global role password
      if (!isOwner && personalPassHash) {
        return verifyPasswordSalted(clean, personalPassHash);
      }
      const field = getRoleHashField(role);
      const roleHash = accessPasswords?.[field];
      if (roleHash) {
        return verifyPasswordSalted(clean, roleHash);
      }
      return false;
    },
    [accessPasswords, isOwner, personalPassHash]
  );

  const saveRolePassword = useCallback(
    async (role: UserRole, newPassword: string) => {
      if (!firebaseUser || !canManageAccess) {
        throw new Error('Hanya Admin Akses yang dapat mengatur password peran.');
      }
      const clean = newPassword.trim();
      if (!isValidPasswordInput(clean)) {
        throw new Error('Password minimal 6 karakter (maksimal 128 karakter).');
      }
      const hashed = await hashPasswordSalted(clean);
      const field = getRoleHashField(role);
      const updatedBy = (profile?.displayName || firebaseUser.email || 'Admin SMK2')
        .trim()
        .slice(0, 160);
      await setDoc(
        doc(db, 'accessConfig', 'passwords'),
        {
          [field]: hashed,
          updatedAt: serverTimestamp(),
          updatedBy,
        },
        { merge: true }
      );
      setAccessPasswords((prev) => ({
        ...(prev || { updatedAt: new Date().toISOString(), updatedBy }),
        [field]: hashed,
        updatedAt: new Date().toISOString(),
        updatedBy,
      }));
      const roleLabel =
        role === UserRole.ADMIN
          ? 'Admin SMK2'
          : role === UserRole.PLANT_HEAD
            ? 'Plant Head'
            : 'PJK2';
      pushToast({
        title: `Password ${roleLabel} disimpan`,
        message: 'Password berhasil diperbarui dan disimpan secara terenkripsi (hash).',
        severity: 'success',
      });
    },
    [canManageAccess, firebaseUser, profile?.displayName, pushToast]
  );

  const unlockPortalWithPassword = useCallback(
    async (password: string) => {
      const targetRole = profile?.role || UserRole.PJK2;
      const clean = password.trim();
      const hasAnyHash = Boolean((!isOwner && personalPassHash) || hasPasswordForRole(targetRole));

      if (!hasAnyHash) {
        if (isOwner) {
          await saveRolePassword(targetRole, clean);
          setRolePasswordVerified(true);
          if (targetRole === UserRole.ADMIN) {
            setAdminPanelPasswordVerified(true);
          }
          return;
        }
        throw new Error(
          'Password untuk peran ini belum diatur. Hubungi Admin SMK2 untuk mengatur password di Panel Admin Akses.'
        );
      }

      const ok = await verifyAccessPassword(targetRole, clean);
      if (!ok) {
        throw new Error('Password tidak sesuai. Periksa kembali lalu coba lagi.');
      }
      setRolePasswordVerified(true);
      if (targetRole === UserRole.ADMIN) {
        setAdminPanelPasswordVerified(true);
        if (getAccessToken()) {
          void runAutoVaultProvision(UserRole.ADMIN);
        }
      }
    },
    [
      hasPasswordForRole,
      isOwner,
      personalPassHash,
      profile?.role,
      runAutoVaultProvision,
      saveRolePassword,
      verifyAccessPassword,
    ]
  );

  const unlockAdminPanelWithPassword = useCallback(
    async (password: string) => {
      const clean = password.trim();
      const hasPersonal = !isOwner && Boolean(personalPassHash);
      const hasAdminHash = hasPasswordForRole(UserRole.ADMIN);

      if (!hasPersonal && !hasAdminHash) {
        if (isOwner) {
          await saveRolePassword(UserRole.ADMIN, clean);
          setAdminPanelPasswordVerified(true);
          return;
        }
        throw new Error(
          'Password Admin belum diatur. Hubungi Pemilik Portal untuk membuat password awal.'
        );
      }

      const ok = hasPersonal
        ? await verifyPasswordSalted(clean, personalPassHash)
        : await verifyPasswordSalted(clean, accessPasswords?.adminHash);
      if (!ok) {
        throw new Error('Password Admin tidak sesuai.');
      }
      setAdminPanelPasswordVerified(true);
    },
    [accessPasswords?.adminHash, hasPasswordForRole, isOwner, personalPassHash, saveRolePassword]
  );

  const loginWithGoogle = useCallback(
    async (loginHint?: string, openAdminAfter?: boolean) => {
      const res = await signInWithGoogleDrive(loginHint);
      setSettings((prev) => ({
        ...prev,
        driveMode: 'live',
      }));
      setRoleSelected(false);
      setRolePasswordVerified(false);
      setAdminPanelPasswordVerified(false);
      const activation = await loadAndActivateUser(res.user, res.accessToken);
      if (openAdminAfter) {
        if (activation.allowed && activation.canManageAccess) {
          openAdminPanel();
        } else if (activation.allowed && !activation.canManageAccess) {
          closeAdminPanel();
          pushToast({
            title: 'Akses Panel Admin ditolak',
            message: 'Email ini tidak terdaftar sebagai Admin Akses. Silakan masuk melalui pilihan peran.',
            severity: 'warning',
          });
        }
      }
    },
    [closeAdminPanel, loadAndActivateUser, openAdminPanel, pushToast]
  );

  const connectGoogleDrive = useCallback(async () => {
    const res = await connectDriveAccount(DEFAULT_DRIVE_ACCOUNT_EMAIL);
    clearDriveFolderCache();
    setHasDriveToken(true);
    setSettings((prev) => ({ ...prev, driveMode: 'live' }));
    pushToast({
      title: `Google Drive ${res.email} terhubung`,
      message: `Memastikan struktur 97 folder di "${driveVaultRootName}"...`,
      severity: 'success',
    });
    void runAutoVaultProvision();
  }, [driveVaultRootName, pushToast, runAutoVaultProvision]);

  const loginWithEmailPassword = useCallback(
    async (email: string, pass: string) => {
      const user = await signInWithEmail(email, pass);
      setRoleSelected(false);
      setRolePasswordVerified(false);
      setAdminPanelPasswordVerified(false);
      await loadAndActivateUser(user, getAccessToken());
    },
    [loadAndActivateUser]
  );

  const selectPortalIdentity = useCallback(
    async (identity: PortalIdentity, password?: string, period?: string) => {
      if (!firebaseUser) {
        throw new Error('Sesi login belum aktif. Silakan masuk kembali.');
      }

      const targetPeriod = (period || selectedPeriodRef.current || DEFAULT_PERIOD).trim();
      if (!isValidPeriodYear(targetPeriod)) {
        throw new Error('Tahun periode tidak valid. Gunakan format 4 digit (contoh: 2026, 2027).');
      }

      const cleanPass = (password || '').trim();
      if (!cleanPass) {
        throw new Error('Masukkan password peran terlebih dahulu.');
      }

      const isKnownPeriod =
        DEFAULT_PERIOD_YEARS.includes(targetPeriod) || customPeriods.includes(targetPeriod);
      if (!isKnownPeriod) {
        throw new Error(
          `Periode ${targetPeriod} belum tersedia. Tambahkan terlebih dahulu melalui Panel Admin.`
        );
      }

      const roleHasHash = hasPasswordForRole(identity.role);
      const hasPersonal = !isOwner && Boolean(personalPassHash);
      if (!roleHasHash && !hasPersonal) {
        if (isOwner) {
          await saveRolePassword(identity.role, cleanPass);
        } else {
          throw new Error(
            'Password untuk peran ini belum diatur. Hubungi Admin SMK2 untuk mengatur password.'
          );
        }
      } else {
        const ok = await verifyAccessPassword(identity.role, cleanPass);
        if (!ok) {
          throw new Error(`Password untuk ${identity.roleLabel} tidak sesuai.`);
        }
      }

      const safeDisplayName = identity.displayName.trim().slice(0, 120);
      const userRef = doc(db, 'users', firebaseUser.uid);
      const snap = await getDoc(userRef);

      if (snap.exists()) {
        await updateDoc(userRef, {
          displayName: safeDisplayName,
          role: identity.role,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(userRef, {
          uid: firebaseUser.uid,
          email: (firebaseUser.email || '').trim().slice(0, 200),
          displayName: safeDisplayName,
          role: identity.role,
          sidebarCollapsed: sidebarCollapsedRef.current,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      setProfile((prev) => ({
        uid: firebaseUser.uid,
        email: prev?.email || firebaseUser.email || '',
        displayName: safeDisplayName,
        role: identity.role,
        sidebarCollapsed: prev?.sidebarCollapsed ?? sidebarCollapsedRef.current,
        photoURL: prev?.photoURL || firebaseUser.photoURL || undefined,
      }));
      setSelectedPeriod(targetPeriod);
      setRolePasswordVerified(true);
      if (identity.role === UserRole.ADMIN) {
        setAdminPanelPasswordVerified(true);
      }
      setRoleSelected(true);
      setActiveTab('dashboard');

      pushToast({
        title: `Masuk sebagai ${identity.displayName}`,
        message: `Periode aktif: ${targetPeriod} · Peran: ${identity.roleLabel}.`,
        severity: 'success',
      });

      if (identity.role === UserRole.ADMIN && getAccessToken() && targetPeriod === DEFAULT_PERIOD) {
        void runAutoVaultProvision(identity.role);
      }
    },
    [
      customPeriods,
      firebaseUser,
      hasPasswordForRole,
      isOwner,
      personalPassHash,
      pushToast,
      runAutoVaultProvision,
      saveRolePassword,
      setSelectedPeriod,
      verifyAccessPassword,
    ]
  );

  const openRoleSelector = useCallback(() => {
    setDrawerElementId(null);
    setRoleSelected(false);
    setRolePasswordVerified(false);
  }, []);

  const signOutPortal = useCallback(async () => {
    if (appMode === 'live' || firebaseUser) {
      await logoutFirebase();
    }
    clearDriveFolderCache();
    setAppMode(null);
    setRoleSelected(false);
    setRolePasswordVerified(false);
    setAdminPanelPasswordVerified(false);
    setAccessPasswords(null);
    setPersonalPassHash(null);
    setAccessDenied(null);
    setCanManageAccess(false);
    setAdminPanelOpen(false);
    setAllowedEmails([]);
    setCustomPeriods([]);
    setSettings(DEFAULT_PORTAL_SETTINGS);
    settingsLoadedPeriodRef.current = null;
    setProfile(null);
    setHasDriveToken(false);
    setElements([]);
    setRevisionsByElement({});
    setNotifications([]);
    setAuditLogs([]);
    setDrawerElementId(null);
    setActiveTab('dashboard');
    try {
      if (window.location.hash === '#admin-akses') {
        window.history.pushState(null, '', window.location.pathname + window.location.search);
      }
    } catch {
      // Ignore
    }
  }, [appMode, firebaseUser]);

  const addAllowedEmail = useCallback(
    async ({
      email,
      name,
      role,
      notes,
      active = true,
      password,
    }: {
      email: string;
      name: string;
      role: UserRole;
      notes?: string;
      active?: boolean;
      password?: string;
    }) => {
      if (!firebaseUser || !canManageAccess) {
        throw new Error('Hanya Admin Akses yang dapat menambahkan email.');
      }
      const cleanEmail = normalizeEmail(email);
      if (!isValidEmailAddress(cleanEmail)) {
        throw new Error('Format email Google tidak valid.');
      }
      if (cleanEmail === OWNER_ADMIN_EMAIL) {
        throw new Error('Email pemilik utama sudah selalu aktif secara otomatis.');
      }
      const cleanName = name.trim().slice(0, 120);
      if (!cleanName) {
        throw new Error('Nama pengguna wajib diisi.');
      }
      const cleanPass = (password || '').trim();
      if (cleanPass && !isValidPasswordInput(cleanPass)) {
        throw new Error('Password khusus minimal 6 karakter.');
      }
      const cleanNotes = (notes || '').trim().slice(0, 300);
      const id = await hashEmailKey(cleanEmail);
      const ref = doc(db, 'allowedEmails', id);
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) {
        throw new Error('Email tersebut sudah terdaftar. Gunakan tombol Edit untuk mengubah peran atau statusnya.');
      }
      const payload: Record<string, unknown> = {
        id,
        email: cleanEmail,
        name: cleanName,
        role,
        active: Boolean(active),
        addedByUid: firebaseUser.uid,
        addedByName: (profile?.displayName || 'Admin SMK2').trim().slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanNotes) payload.notes = cleanNotes;
      if (cleanPass) payload.accessPassHash = await hashPasswordSalted(cleanPass);
      await setDoc(ref, payload);
      pushToast({
        title: 'Email berhasil ditambahkan',
        message: `${cleanEmail} kini terdaftar sebagai ${role === UserRole.PLANT_HEAD ? 'Plant Head' : role}.`,
        severity: 'success',
      });
    },
    [canManageAccess, firebaseUser, profile?.displayName, pushToast]
  );

  const updateAllowedEmail = useCallback(
    async ({
      id,
      name,
      role,
      notes,
      active,
      password,
      clearPassword,
    }: {
      id: string;
      name: string;
      role: UserRole;
      notes?: string;
      active: boolean;
      password?: string;
      clearPassword?: boolean;
    }) => {
      if (!firebaseUser || !canManageAccess) {
        throw new Error('Hanya Admin Akses yang dapat mengubah data email.');
      }
      const cleanName = name.trim().slice(0, 120);
      if (!cleanName) {
        throw new Error('Nama pengguna wajib diisi.');
      }
      const cleanPass = (password || '').trim();
      if (cleanPass && !isValidPasswordInput(cleanPass)) {
        throw new Error('Password khusus minimal 6 karakter.');
      }
      const cleanNotes = (notes || '').trim().slice(0, 300);
      const updatePayload: Record<string, unknown> = {
        name: cleanName,
        role,
        active: Boolean(active),
        updatedAt: serverTimestamp(),
      };
      updatePayload.notes = cleanNotes ? cleanNotes : deleteField();
      if (cleanPass) {
        updatePayload.accessPassHash = await hashPasswordSalted(cleanPass);
      } else if (clearPassword) {
        updatePayload.accessPassHash = deleteField();
      }
      await updateDoc(doc(db, 'allowedEmails', id), updatePayload);
      pushToast({
        title: 'Akses email diperbarui',
        message: `${cleanName} diperbarui (${active ? 'Aktif' : 'Nonaktif'}).`,
        severity: 'success',
      });
    },
    [canManageAccess, firebaseUser, pushToast]
  );

  const deleteAllowedEmail = useCallback(
    async (id: string) => {
      if (!firebaseUser || !canManageAccess) {
        throw new Error('Hanya Admin Akses yang dapat menghapus email.');
      }
      await deleteDoc(doc(db, 'allowedEmails', id));
      pushToast({
        title: 'Email dihapus',
        message: 'Akses login untuk email tersebut telah dicabut.',
        severity: 'info',
      });
    },
    [canManageAccess, firebaseUser, pushToast]
  );

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore
      }
      if (appMode === 'live' && firebaseUser) {
        updateDoc(doc(db, 'users', firebaseUser.uid), {
          sidebarCollapsed: next,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      return next;
    });
  }, [appMode, firebaseUser]);

  const openElementDrawer = useCallback((id: string) => {
    setDrawerElementId(id);
  }, []);

  const closeElementDrawer = useCallback(() => {
    setDrawerElementId(null);
  }, []);

  const jumpToElementByRole = useCallback(
    (elementId: string) => {
      const target = elements.find((e) => e.id === elementId);
      setSelectedElementId(elementId);
      if (!target) {
        setActiveTab('dashboard');
        return;
      }
      if (target.status === ElementStatus.APPROVED_FINAL) {
        setActiveTab('arsip_acc');
      } else if (activeRole === UserRole.PJK2 && target.status === ElementStatus.PENDING_PJK2_REVIEW) {
        setActiveTab('review_pjk2');
      } else if (activeRole === UserRole.PLANT_HEAD && target.status === ElementStatus.PENDING_PH_REVIEW) {
        setActiveTab('review_ph');
      } else if (activeRole === UserRole.ADMIN) {
        setActiveTab('edit_lampiran');
      } else {
        setDrawerElementId(elementId);
      }
    },
    [elements, activeRole]
  );

  const loadRevisionsForElement = useCallback(
    async (elementId: string): Promise<ElementRevision[]> => {
      if (!firebaseUser) return [];
      const activePeriod = selectedPeriodRef.current;
      const elementsPath = periodColPath(activePeriod, 'elements');
      const path = `${elementsPath}/${elementId}/revisions`;
      try {
        const q = query(
          collection(db, path),
          where('elementId', '==', elementId),
          limit(30)
        );
        const snap = await getDocs(q);
        const list = snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              elementId: x.elementId,
              versionNumber: Number(x.versionNumber || 0),
              versionLabel: x.versionLabel,
              fileName: x.fileName,
              driveFileId: x.driveFileId || undefined,
              webViewLink: x.webViewLink || undefined,
              previewUrl: x.previewUrl || undefined,
              uploadedBy: x.uploadedBy,
              uploadedByUid: x.uploadedByUid,
              uploadedAt: toIsoString(x.uploadedAt),
              checklist: Array.isArray(x.checklist) ? x.checklist : [],
              reviewerNotes: x.reviewerNotes || '',
              reviewerRole: x.reviewerRole as UserRole,
              decision: x.decision,
              attachments: Array.isArray(x.attachments) ? (x.attachments as RevisionAttachment[]) : undefined,
            } as ElementRevision;
          })
          .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
        if (selectedPeriodRef.current === activePeriod) {
          setRevisionsByElement((prev) => ({ ...prev, [elementId]: list }));
        }
        return list;
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    },
    [firebaseUser]
  );

  const seedFirestore97Elements = useCallback(
    async (mode: 'clean' | 'demo') => {
      if (appMode !== 'live' || !firebaseUser) return;
      const activePeriod = selectedPeriodRef.current;
      const elementsPath = periodColPath(activePeriod, 'elements');
      const items = createInitial97Elements(mode);
      const chunks = [items.slice(0, 49), items.slice(49)];
      try {
        for (const chunk of chunks) {
          const batch = writeBatch(db);
          for (const el of chunk) {
            const ref = doc(db, elementsPath, el.id);
            const payload: Record<string, unknown> = {
              id: el.id,
              number: el.number,
              code: el.id,
              title: el.title,
              category: el.category,
              pillarIndex: el.pillarIndex,
              legalBasis: el.legalBasis,
              status: el.status,
              currentVersion: el.currentVersion,
              pjk2RevCount: el.pjk2RevCount,
              phRevCount: el.phRevCount,
              fileName: el.fileName,
              baseFileName: el.baseFileName,
              attachmentSummary: el.attachmentSummary,
              adminNotes: el.adminNotes || '',
              locked: el.locked,
              updatedAt: serverTimestamp(),
              updatedBy: profile?.displayName || 'Admin SMK2',
            };
            if (el.driveFileId) payload.driveFileId = el.driveFileId;
            if (el.webViewLink) payload.webViewLink = el.webViewLink;
            if (el.previewUrl) payload.previewUrl = el.previewUrl;
            if (el.pjk2ApprovedAt) payload.pjk2ApprovedAt = serverTimestamp();
            if (el.pjk2ApprovedBy) payload.pjk2ApprovedBy = el.pjk2ApprovedBy;
            if (el.finalApprovedAt) payload.finalApprovedAt = serverTimestamp();
            if (el.finalApprovedBy) payload.finalApprovedBy = el.finalApprovedBy;
            batch.set(ref, payload);
          }
          await batch.commit();
        }
        const lastCode = `SMK2-${String(TOTAL_ELEMENTS).padStart(2, '0')}`;
        pushToast({
          title: `${TOTAL_ELEMENTS} elemen berhasil diinisialisasi`,
          message: `Seluruh elemen SMK2-01 hingga ${lastCode} telah disimpan ke Firestore (${mode === 'demo' ? 'dengan distribusi sampel' : 'seluruhnya draf bersih'}).`,
          severity: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, periodColPath(selectedPeriodRef.current, 'elements'));
      }
    },
    [appMode, firebaseUser, profile, pushToast]
  );

  // Helper to emit notification + audit log in either mode
  const appendNotificationAndAudit = useCallback(
    async (params: {
      notif: Omit<PortalNotification, 'id' | 'createdAt' | 'createdByUid' | 'readBy'>;
      audit: Omit<AuditLogEntry, 'id' | 'timestamp' | 'actorUid' | 'actorName' | 'actorRole'>;
      extraNotif?: Omit<PortalNotification, 'id' | 'createdAt' | 'createdByUid' | 'readBy'>;
    }) => {
      const nowIso = new Date().toISOString();
      const actorUid = profile?.uid || 'demo_actor';
      const actorName = profile?.displayName || 'Pengguna Portal';

      const newNotif: PortalNotification = {
        ...params.notif,
        id: generateId('notif'),
        readBy: [],
        createdByUid: actorUid,
        createdAt: nowIso,
      };
      const newExtraNotif: PortalNotification | null = params.extraNotif
        ? {
            ...params.extraNotif,
            id: generateId('notif'),
            readBy: [],
            createdByUid: actorUid,
            createdAt: nowIso,
          }
        : null;
      const safeAudit: AuditLogEntry = {
        ...params.audit,
        id: generateId('log'),
        action: params.audit.action.slice(0, 120),
        actorUid,
        actorName: actorName.slice(0, 160),
        actorRole: activeRole,
        ...(params.audit.fileName ? { fileName: params.audit.fileName.slice(0, 260) } : {}),
        note: (params.audit.note || '').slice(0, 3000),
        timestamp: nowIso,
      };
      const safeNotif: PortalNotification = {
        ...newNotif,
        title: newNotif.title.slice(0, 160),
        message: newNotif.message.slice(0, 500),
      };
      const safeExtraNotif: PortalNotification | null = newExtraNotif
        ? {
            ...newExtraNotif,
            title: newExtraNotif.title.slice(0, 160),
            message: newExtraNotif.message.slice(0, 500),
          }
        : null;

      if (appMode === 'live' && firebaseUser) {
        const activePeriod = selectedPeriodRef.current;
        const notifsPath = periodColPath(activePeriod, 'notifications');
        const auditPath = periodColPath(activePeriod, 'auditLogs');
        const batch = writeBatch(db);
        batch.set(doc(db, notifsPath, safeNotif.id), {
          ...safeNotif,
          createdByUid: firebaseUser.uid,
          createdAt: serverTimestamp(),
        });
        if (safeExtraNotif) {
          batch.set(doc(db, notifsPath, safeExtraNotif.id), {
            ...safeExtraNotif,
            createdByUid: firebaseUser.uid,
            createdAt: serverTimestamp(),
          });
        }
        batch.set(doc(db, auditPath, safeAudit.id), {
          ...safeAudit,
          actorUid: firebaseUser.uid,
          timestamp: serverTimestamp(),
        });
        await batch.commit();
        setAuditLogs((prev) => [safeAudit, ...prev].slice(0, 60));
      } else {
        setNotifications((prev) =>
          [safeNotif, ...(safeExtraNotif ? [safeExtraNotif] : []), ...prev].slice(0, 80)
        );
        setAuditLogs((prev) => [safeAudit, ...prev].slice(0, 120));
      }
    },
    [activeRole, appMode, firebaseUser, profile]
  );

  // 1. Save Draft Metadata
  const saveAttachmentDraft = useCallback(
    async ({
      elementId,
      baseFileName,
      attachmentSummary,
      adminNotes,
    }: {
      elementId: string;
      baseFileName: string;
      attachmentSummary: string;
      adminNotes: string;
    }) => {
      const target = elements.find((e) => e.id === elementId);
      if (!target || target.locked) return;
      const cleanBase = stripFilenameSuffixes(baseFileName);
      const nextFileName =
        target.currentVersion === 0
          ? `${cleanBase}.pdf`
          : buildVersionedFileName(cleanBase, target.currentVersion);
      const prevElements = elements;
      const nowIso = new Date().toISOString();

      const updated: Smk2Element = {
        ...target,
        baseFileName: cleanBase,
        fileName: nextFileName,
        attachmentSummary: attachmentSummary.slice(0, 4000),
        adminNotes: adminNotes.slice(0, 2000),
        updatedAt: nowIso,
        updatedBy: profile?.displayName || 'Admin SMK2',
      };

      setElements((prev) => prev.map((e) => (e.id === elementId ? updated : e)));

      try {
        if (appMode === 'live' && firebaseUser) {
          const elementsPath = periodColPath(selectedPeriodRef.current, 'elements');
          await updateDoc(doc(db, elementsPath, elementId), {
            baseFileName: updated.baseFileName,
            fileName: updated.fileName,
            attachmentSummary: updated.attachmentSummary,
            adminNotes: updated.adminNotes,
            updatedAt: serverTimestamp(),
            updatedBy: updated.updatedBy,
          });
        }
        pushToast({
          title: 'Draf lampiran disimpan',
          message: `Metadata untuk ${elementId} berhasil diperbarui.`,
          severity: 'success',
        });
      } catch (err) {
        setElements(prevElements);
        if (appMode === 'live') {
          handleFirestoreError(
            err,
            OperationType.UPDATE,
            `${periodColPath(selectedPeriodRef.current, 'elements')}/${elementId}`
          );
        }
        throw err;
      }
    },
    [appMode, elements, firebaseUser, profile, pushToast]
  );

  // 2. Upload initial or revised PDF to Google Drive
  const uploadElementToDrive = useCallback(
    async ({
      elementId,
      file,
      baseFileName,
      attachmentSummary,
      adminNotes,
    }: {
      elementId: string;
      file: File | null;
      baseFileName: string;
      attachmentSummary: string;
      adminNotes: string;
    }) => {
      if (!file) {
        throw new Error(
          'Wajib pilih file PDF (.pdf) dari komputer lokal terlebih dahulu sebelum menyimpan ke Google Drive.'
        );
      }
      if (!/\.pdf$/i.test(file.name)) {
        throw new Error('Format file wajib berupa PDF (.pdf) agar format dokumen tidak berubah.');
      }
      const target = elements.find((e) => e.id === elementId);
      if (!target || target.locked) {
        throw new Error('Dokumen terkunci atau tidak ditemukan.');
      }

      const isReuploadForPh = target.status === ElementStatus.REVISION_REQUIRED_PH;
      const isReuploadForPjk2 = target.status === ElementStatus.REVISION_REQUIRED_PJK2;
      const nextVersion = Math.max(1, target.currentVersion + 1);
      const folderSpec = getElementFolderSpec(target.number);
      const cleanBase = folderSpec.masterBaseName;
      const activeFileName = buildVersionedFileName(cleanBase, nextVersion);
      const nextStatus = isReuploadForPh
        ? ElementStatus.PENDING_PH_REVIEW
        : ElementStatus.PENDING_PJK2_REVIEW;

      const stageFolder = isReuploadForPh ? 'ph' : 'pjk2';
      const draftElement: Smk2Element = {
        ...target,
        baseFileName: cleanBase,
        fileName: activeFileName,
        currentVersion: nextVersion,
        attachmentSummary: attachmentSummary.slice(0, 4000),
        adminNotes: adminNotes.slice(0, 2000),
      };

      const activePeriod = selectedPeriodRef.current;
      const knownRoot =
        settingsLoadedPeriodRef.current === activePeriod && settings.sharedDriveId
          ? settings.sharedDriveId
          : undefined;
      const { rootFolderId, elementFolderId, archiveFolderId } =
        await driveService.resolveElementFolders(
          target.number,
          knownRoot,
          driveVaultRootName
        );

      const blob = file;
      const uploadRes = await driveService.uploadFile({
        blob,
        fileName: activeFileName,
        elementId,
        stage: stageFolder,
        settings: { ...settings, sharedDriveId: rootFolderId, folderFinalId: archiveFolderId },
        parentFolderId: elementFolderId,
      });

      const versionedFileName = activeFileName;
      const prevElements = elements;
      const prevRevisions = revisionsByElement;
      const nowIso = new Date().toISOString();
      const updatedElement: Smk2Element = {
        ...draftElement,
        status: nextStatus,
        driveFileId: uploadRes.driveFileId,
        webViewLink: uploadRes.webViewLink,
        previewUrl: uploadRes.previewUrl,
        updatedAt: nowIso,
        updatedBy: profile?.displayName || 'Admin SMK2',
      };

      const revIndex = nextVersion - 1;
      const versionLabel =
        nextVersion === 1 ? 'v1 (Awal)' : `v${nextVersion} (rev${revIndex})`;

      const newRev: ElementRevision = {
        id: generateId('rev'),
        elementId,
        versionNumber: nextVersion,
        versionLabel,
        fileName: versionedFileName,
        driveFileId: uploadRes.driveFileId,
        webViewLink: uploadRes.webViewLink,
        previewUrl: uploadRes.previewUrl,
        uploadedBy: profile?.displayName || 'Admin SMK2',
        uploadedByUid: profile?.uid || firebaseUser?.uid || '',
        uploadedAt: nowIso,
        checklist: [],
        reviewerNotes: adminNotes.slice(0, 3000) || (nextVersion === 1 ? 'Unggahan dokumen awal.' : `Unggahan perbaikan revisi rev${revIndex}.`),
        reviewerRole: UserRole.ADMIN,
        decision: 'UPLOADED',
      };

      const targetRole = isReuploadForPh ? UserRole.PLANT_HEAD : UserRole.PJK2;
      const notifMessage =
        isReuploadForPh || isReuploadForPjk2
          ? `Revisi masuk (rev${revIndex}) untuk elemen ${elementId} — file ${versionedFileName} siap direview.`
          : `File baru telah diunggah untuk elemen ${elementId} (${versionedFileName}) dan siap untuk direview.`;
      const notifTitle =
        isReuploadForPh || isReuploadForPjk2 ? `Revisi Masuk rev${revIndex}` : 'File Diunggah & Siap Review';
      const auditAction =
        isReuploadForPh || isReuploadForPjk2
          ? `Admin mengunggah revisi rev${revIndex} (Google Drive)`
          : 'Admin mengunggah dokumen awal (Google Drive)';
      const elementsPath = periodColPath(activePeriod, 'elements');
      const notifsPath = periodColPath(activePeriod, 'notifications');
      const auditPath = periodColPath(activePeriod, 'auditLogs');

      // Optimistic update
      setElements((prev) => prev.map((e) => (e.id === elementId ? updatedElement : e)));
      setRevisionsByElement((prev) => ({
        ...prev,
        [elementId]: [newRev, ...(prev[elementId] || [])],
      }));

      try {
        if (appMode === 'live' && firebaseUser) {
          const notifId = generateId('notif');
          const auditId = generateId('log');
          const batch = writeBatch(db);
          batch.update(doc(db, elementsPath, elementId), {
            status: updatedElement.status,
            currentVersion: updatedElement.currentVersion,
            driveFileId: updatedElement.driveFileId,
            webViewLink: updatedElement.webViewLink,
            previewUrl: updatedElement.previewUrl,
            fileName: updatedElement.fileName,
            baseFileName: updatedElement.baseFileName,
            attachmentSummary: updatedElement.attachmentSummary,
            adminNotes: updatedElement.adminNotes,
            updatedAt: serverTimestamp(),
            updatedBy: updatedElement.updatedBy,
          });
          batch.set(doc(db, elementsPath, elementId, 'revisions', newRev.id), {
            ...newRev,
            uploadedByUid: firebaseUser.uid,
            uploadedAt: serverTimestamp(),
          });
          batch.set(doc(db, notifsPath, notifId), {
            id: notifId,
            targetRole,
            elementId,
            title: notifTitle.slice(0, 160),
            message: notifMessage.slice(0, 500),
            readBy: [],
            severity: 'info',
            createdByUid: firebaseUser.uid,
            createdAt: serverTimestamp(),
          });
          batch.set(doc(db, auditPath, auditId), {
            id: auditId,
            action: auditAction.slice(0, 120),
            elementId,
            actorUid: firebaseUser.uid,
            actorName: (profile?.displayName || 'Admin SMK2').slice(0, 160),
            actorRole: activeRole,
            previousStatus: target.status,
            nextStatus,
            fileName: versionedFileName.slice(0, 260),
            note: adminNotes.slice(0, 3000),
            timestamp: serverTimestamp(),
          });
          await batch.commit();
        } else {
          await appendNotificationAndAudit({
            notif: {
              targetRole,
              elementId,
              title: notifTitle,
              message: notifMessage,
              severity: 'info',
            },
            audit: {
              action: auditAction,
              elementId,
              previousStatus: target.status,
              nextStatus,
              fileName: versionedFileName,
              note: adminNotes,
            },
          });
        }

        // Archive previous active master file under its own existing filename ONLY after Firestore commit succeeds
        if (target.driveFileId && target.currentVersion > 0) {
          const archiveName =
            target.fileName && /\.pdf$/i.test(target.fileName)
              ? target.fileName
              : buildVersionedFileName(cleanBase, target.currentVersion);
          await driveService
            .moveAndRenameFile({
              driveFileId: target.driveFileId,
              newName: archiveName,
              targetFolderId: archiveFolderId,
            })
            .catch(() => {});
        }

        pushToast({
          title: 'Berhasil diunggah ke Google Drive',
          message: `${versionedFileName} diteruskan ke antrean ${isReuploadForPh ? 'Plant Head' : 'PJK2'}.`,
          severity: 'success',
          elementId,
        });
      } catch (err) {
        setElements(prevElements);
        setRevisionsByElement(prevRevisions);
        // Best-effort cleanup of newly uploaded Drive file when Firestore commit fails
        await driveService.deleteFile(uploadRes.driveFileId).catch(() => {});
        if (appMode === 'live') {
          handleFirestoreError(err, OperationType.WRITE, `${elementsPath}/${elementId}`);
        }
        throw err;
      }
    },
    [
      activeRole,
      appendNotificationAndAudit,
      appMode,
      driveVaultRootName,
      elements,
      firebaseUser,
      profile,
      pushToast,
      revisionsByElement,
      settings,
    ]
  );

  // 2b. Delete uploaded PDF file from Google Drive (Admin only, unlocked elements)
  const deleteElementDriveFile = useCallback(
    async (elementId: string) => {
      if (activeRole !== UserRole.ADMIN) {
        throw new Error('Hanya peran Admin yang dapat menghapus dokumen dari Google Drive.');
      }
      const target = elements.find((e) => e.id === elementId);
      if (!target || target.locked) {
        throw new Error('Dokumen terkunci atau tidak ditemukan.');
      }
      if (!target.driveFileId) {
        throw new Error('Belum ada file di Google Drive untuk elemen ini.');
      }

      await driveService.deleteFile(target.driveFileId);

      const nextStatus =
        target.status === ElementStatus.PENDING_PJK2_REVIEW
          ? target.pjk2RevCount > 0
            ? ElementStatus.REVISION_REQUIRED_PJK2
            : ElementStatus.DRAFT_ATTACHMENT
          : target.status === ElementStatus.PENDING_PH_REVIEW
            ? ElementStatus.REVISION_REQUIRED_PH
            : target.status;

      const prevElements = elements;
      const nowIso = new Date().toISOString();
      const actorName = profile?.displayName || 'Admin SMK2';
      const updatedElement: Smk2Element = {
        ...target,
        status: nextStatus,
        driveFileId: undefined,
        webViewLink: undefined,
        previewUrl: undefined,
        updatedAt: nowIso,
        updatedBy: actorName,
      };

      setElements((prev) => prev.map((e) => (e.id === elementId ? updatedElement : e)));

      try {
        if (appMode === 'live' && firebaseUser) {
          const elementsPath = periodColPath(selectedPeriodRef.current, 'elements');
          await updateDoc(doc(db, elementsPath, elementId), {
            status: nextStatus,
            driveFileId: deleteField(),
            webViewLink: deleteField(),
            previewUrl: deleteField(),
            updatedAt: serverTimestamp(),
            updatedBy: actorName,
          });
        }

        await appendNotificationAndAudit({
          notif: {
            targetRole: UserRole.ADMIN,
            elementId,
            title: `File ${target.code} dihapus dari Drive`,
            message: `${target.fileName} telah dihapus dari Google Drive oleh ${actorName}.`,
            severity: 'info',
          },
          audit: {
            action: 'Hapus Dokumen Google Drive',
            elementId,
            previousStatus: target.status,
            nextStatus,
            fileName: target.fileName,
            note: 'File PDF dihapus dari Google Drive oleh Admin.',
          },
        });

        pushToast({
          title: 'Dokumen berhasil dihapus',
          message: `File ${target.fileName} telah dihapus dari Google Drive.`,
          severity: 'info',
          elementId,
        });
      } catch (err) {
        setElements(prevElements);
        if (appMode === 'live') {
          handleFirestoreError(
            err,
            OperationType.UPDATE,
            `${periodColPath(selectedPeriodRef.current, 'elements')}/${elementId}`
          );
        }
        throw err;
      }
    },
    [activeRole, appendNotificationAndAudit, appMode, elements, firebaseUser, profile, pushToast]
  );

  // 2c. Sync official PDF element titles/pillars to Firestore documents (Admin only)
  const syncOfficialElementTitles = useCallback(async () => {
    if (activeRole !== UserRole.ADMIN) {
      throw new Error('Hanya peran Admin yang dapat menyinkronkan nama elemen.');
    }
    const actorName = profile?.displayName || 'Admin SMK2';
    const targetIds = new Set(outdatedFirestoreIds);
    const toUpdate = elements
      .filter((el) => targetIds.has(el.id))
      .map((el) => {
        const official = getOfficialElementMeta(el.number);
        return official ? { el, official } : null;
      })
      .filter(
        (
          x
        ): x is {
          el: Smk2Element;
          official: NonNullable<ReturnType<typeof getOfficialElementMeta>>;
        } => Boolean(x)
      );

    if (toUpdate.length === 0) {
      pushToast({
        title: 'Nama elemen di database sudah sesuai',
        message: 'Seluruh elemen di Firestore sudah menggunakan penamaan resmi dari PDF.',
        severity: 'info',
      });
      return;
    }

    try {
      if (appMode === 'live' && firebaseUser) {
        const elementsPath = periodColPath(selectedPeriodRef.current, 'elements');
        const batch = writeBatch(db);
        for (const item of toUpdate) {
          batch.update(doc(db, elementsPath, item.el.id), {
            title: item.official.title,
            category: item.official.category,
            pillarIndex: item.official.pillarIndex,
            legalBasis: item.official.legalBasis,
            updatedAt: serverTimestamp(),
            updatedBy: actorName,
          });
        }
        await batch.commit();
      }
      setOutdatedFirestoreIds([]);
      pushToast({
        title: 'Database berhasil diperbarui',
        message: `${toUpdate.length} elemen di Firestore telah disinkronkan sesuai daftar resmi PDF SMK2.`,
        severity: 'success',
      });
    } catch (err) {
      if (appMode === 'live') {
        handleFirestoreError(err, OperationType.WRITE, periodColPath(selectedPeriodRef.current, 'elements'));
      }
      throw err;
    }
  }, [activeRole, appMode, elements, firebaseUser, outdatedFirestoreIds, profile, pushToast]);

  // 3. PJK2 Decision (ACC by PJK2 / Request Revision)
  const submitPjk2Decision = useCallback(
    async ({
      elementId,
      decision,
      checklist,
      notes,
      revisionFiles = [],
    }: {
      elementId: string;
      decision: 'ACC' | 'REVISION';
      checklist: ChecklistItem[];
      notes: string;
      revisionFiles?: File[];
    }) => {
      const target = elements.find((e) => e.id === elementId);
      if (!target || target.status !== ElementStatus.PENDING_PJK2_REVIEW || target.locked) {
        throw new Error('Elemen tidak berada pada status Menunggu Review PJK2.');
      }
      if (activeRole !== UserRole.PJK2) {
        throw new Error('Hanya peran PJK2 yang dapat memproses keputusan tahap ini.');
      }

      const prevElements = elements;
      const prevRevisions = revisionsByElement;
      const nowIso = new Date().toISOString();
      const actorName = (profile?.displayName || 'PJK2').trim().slice(0, 160);
      const actorUid = firebaseUser?.uid || profile?.uid || 'demo_pjk2';
      const isAcc = decision === 'ACC';
      const activePeriod = selectedPeriodRef.current;
      const knownRoot =
        settingsLoadedPeriodRef.current === activePeriod && settings.sharedDriveId
          ? settings.sharedDriveId
          : undefined;

      // Upload optional revision evidence files (images / PDF) into "2. File Review PJK2 / <elemen>"
      const uploadedAttachments: RevisionAttachment[] = [];
      if (revisionFiles.length > 0) {
        const { elementFolderId } = await driveService.resolveReviewElementFolder(
          'pjk2',
          target.number,
          knownRoot,
          driveVaultRootName
        );
        const spec = getElementFolderSpec(target.number);
        for (let i = 0; i < Math.min(revisionFiles.length, 15); i++) {
          const f = revisionFiles[i];
          const safeFileName = `${spec.shortCode}_PJK2_${Date.now()}_${i + 1}_${f.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
          const res = await driveService.uploadFile({
            blob: f,
            fileName: safeFileName,
            elementId,
            stage: 'pjk2',
            settings,
            parentFolderId: elementFolderId,
          });
          uploadedAttachments.push({
            id: generateId('att'),
            fileName: f.name,
            mimeType: f.type || (f.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream'),
            size: f.size,
            driveFileId: res.driveFileId,
            webViewLink: res.webViewLink,
            previewUrl: res.previewUrl,
            uploadedAt: nowIso,
          });
        }
      }

      let nextFileName = target.fileName;
      let didRenameOnDrive = false;
      if (isAcc) {
        nextFileName = buildApprovedFileName(target.fileName, 'PJK2');
        if (target.driveFileId) {
          await driveService.renameFile({
            driveFileId: target.driveFileId,
            newName: nextFileName,
            stage: 'ph',
            settings,
          });
          didRenameOnDrive = true;
        }
      }
      const safeFileNameVal = nextFileName.slice(0, 260);
      const safeNotes = notes.slice(0, 3000);

      const nextStatus = isAcc
        ? ElementStatus.PENDING_PH_REVIEW
        : ElementStatus.REVISION_REQUIRED_PJK2;

      const updated: Smk2Element = {
        ...target,
        status: nextStatus,
        fileName: safeFileNameVal,
        pjk2RevCount: isAcc ? target.pjk2RevCount : target.pjk2RevCount + 1,
        pjk2ApprovedAt: isAcc ? nowIso : target.pjk2ApprovedAt,
        pjk2ApprovedBy: isAcc ? actorName : target.pjk2ApprovedBy,
        updatedAt: nowIso,
        updatedBy: actorName,
      };

      const newRev: ElementRevision = {
        id: generateId('rev'),
        elementId,
        versionNumber: target.currentVersion,
        versionLabel: isAcc
          ? `v${target.currentVersion} (ACC PJK2)`
          : `v${target.currentVersion} (Revisi PJK2)`,
        fileName: safeFileNameVal,
        ...(target.driveFileId ? { driveFileId: target.driveFileId.slice(0, 200) } : {}),
        ...(target.webViewLink ? { webViewLink: target.webViewLink.slice(0, 500) } : {}),
        ...(target.previewUrl ? { previewUrl: target.previewUrl.slice(0, 500) } : {}),
        uploadedBy: actorName,
        uploadedByUid: actorUid,
        uploadedAt: nowIso,
        checklist: checklist.slice(0, 50),
        reviewerNotes: safeNotes,
        reviewerRole: UserRole.PJK2,
        decision: isAcc ? 'ACC_BY_PJK2' : 'REVISION_REQUESTED',
        ...(uploadedAttachments.length > 0 ? { attachments: uploadedAttachments } : {}),
      };

      setElements((prev) => prev.map((e) => (e.id === elementId ? updated : e)));
      setRevisionsByElement((prev) => ({
        ...prev,
        [elementId]: [newRev, ...(prev[elementId] || [])],
      }));

      let failedStep = `${periodColPath(activePeriod, 'elements')}/${elementId}`;
      try {
        if (appMode === 'live' && firebaseUser) {
          const notifId = generateId('notif');
          const auditId = generateId('log');
          const notifPayload = isAcc
            ? {
                id: notifId,
                targetRole: UserRole.PLANT_HEAD,
                elementId,
                title: 'Siap Review Plant Head',
                message: `Elemen ${elementId} telah di-ACC by PJK2 (${safeFileNameVal}) dan siap untuk persetujuan akhir.`.slice(0, 500),
                readBy: [],
                severity: 'info' as const,
                createdByUid: firebaseUser.uid,
                createdAt: serverTimestamp(),
              }
            : {
                id: notifId,
                targetRole: UserRole.ADMIN,
                elementId,
                title: 'Revisi Diminta oleh PJK2',
                message: `Elemen ${elementId} memerlukan revisi (diminta oleh PJK2). ${checklist.filter((c) => !c.completed).length} item checklist terbuka.`.slice(0, 500),
                readBy: [],
                severity: 'critical' as const,
                createdByUid: firebaseUser.uid,
                createdAt: serverTimestamp(),
              };
          const auditPayload: Record<string, unknown> = {
            id: auditId,
            action: isAcc
              ? 'PJK2 menyetujui dokumen (ACC by PJK2)'
              : 'PJK2 meminta revisi lampiran',
            elementId,
            actorUid: firebaseUser.uid,
            actorName,
            actorRole: UserRole.PJK2,
            previousStatus: target.status,
            nextStatus,
            fileName: safeFileNameVal,
            note: safeNotes,
            timestamp: serverTimestamp(),
          };

          const userRef = doc(db, 'users', firebaseUser.uid);
          const userSnap = await getDoc(userRef);
          if (!userSnap.exists() || userSnap.data()?.role !== UserRole.PJK2) {
            if (userSnap.exists()) {
              await updateDoc(userRef, {
                role: UserRole.PJK2,
                displayName: actorName.slice(0, 120),
                updatedAt: serverTimestamp(),
              });
            } else {
              await setDoc(userRef, {
                uid: firebaseUser.uid,
                email: (firebaseUser.email || '').trim().slice(0, 200),
                displayName: actorName.slice(0, 120),
                role: UserRole.PJK2,
                sidebarCollapsed: sidebarCollapsedRef.current,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          }

          const elementsPath = periodColPath(activePeriod, 'elements');
          const notifsPath = periodColPath(activePeriod, 'notifications');
          const auditPath = periodColPath(activePeriod, 'auditLogs');
          failedStep = `${elementsPath}/${elementId} (atomic batch)`;
          const batch = writeBatch(db);
          if (isAcc) {
            batch.update(doc(db, elementsPath, elementId), {
              status: nextStatus,
              fileName: safeFileNameVal,
              pjk2ApprovedAt: serverTimestamp(),
              pjk2ApprovedBy: actorName,
              updatedAt: serverTimestamp(),
              updatedBy: actorName,
            });
          } else {
            batch.update(doc(db, elementsPath, elementId), {
              status: nextStatus,
              pjk2RevCount: updated.pjk2RevCount,
              updatedAt: serverTimestamp(),
              updatedBy: actorName,
            });
          }
          batch.set(doc(db, elementsPath, elementId, 'revisions', newRev.id), {
            ...newRev,
            uploadedByUid: firebaseUser.uid,
            uploadedAt: serverTimestamp(),
          });
          batch.set(doc(db, notifsPath, notifId), notifPayload);
          batch.set(doc(db, auditPath, auditId), auditPayload);
          await batch.commit();
        } else {
          await appendNotificationAndAudit({
            notif: isAcc
              ? {
                  targetRole: UserRole.PLANT_HEAD,
                  elementId,
                  title: 'Siap Review Plant Head',
                  message: `Elemen ${elementId} telah di-ACC by PJK2 (${safeFileNameVal}) dan siap untuk persetujuan akhir.`,
                  severity: 'info',
                }
              : {
                  targetRole: UserRole.ADMIN,
                  elementId,
                  title: 'Revisi Diminta oleh PJK2',
                  message: `Elemen ${elementId} memerlukan revisi (diminta oleh PJK2). ${checklist.filter((c) => !c.completed).length} item checklist terbuka.`,
                  severity: 'critical',
                },
            audit: {
              action: isAcc
                ? 'PJK2 menyetujui dokumen (ACC by PJK2)'
                : 'PJK2 meminta revisi lampiran',
              elementId,
              previousStatus: target.status,
              nextStatus,
              fileName: safeFileNameVal,
              note: safeNotes,
            },
          });
        }

        pushToast({
          title: isAcc ? 'ACC by PJK2 berhasil' : 'Permintaan revisi terkirim',
          message: isAcc
            ? `File diganti nama ke "${safeFileNameVal}" dan diteruskan ke Plant Head.`
            : `Alert revisi untuk ${elementId} telah dikirim ke Admin.`,
          severity: isAcc ? 'success' : 'warning',
          elementId,
        });
      } catch (err) {
        setElements(prevElements);
        setRevisionsByElement(prevRevisions);
        if (didRenameOnDrive && target.driveFileId) {
          await driveService
            .renameFile({
              driveFileId: target.driveFileId,
              newName: target.fileName,
              stage: 'pjk2',
              settings,
            })
            .catch(() => {});
        }
        if (appMode === 'live') {
          let diagPath = failedStep;
          if (firebaseUser) {
            try {
              const elementsPath = periodColPath(activePeriod, 'elements');
              const [uSnap, eSnap] = await Promise.all([
                getDoc(doc(db, 'users', firebaseUser.uid)),
                getDoc(doc(db, elementsPath, elementId)),
              ]);
              const dbRole = uSnap.exists() ? String(uSnap.data()?.role || 'MISSING') : 'NO_PROFILE';
              const dbStatus = eSnap.exists() ? String(eSnap.data()?.status || 'MISSING') : 'NO_DOC';
              const dbLocked = eSnap.exists() ? String(Boolean(eSnap.data()?.locked)) : 'N/A';
              const issues = eSnap.exists()
                ? inspectElementSchema(eSnap.data() as Record<string, unknown>)
                : ['no_doc'];
              const issueStr = issues.length > 0 ? `, issues=${issues.join('|')}` : '';
              diagPath = `${failedStep} (action=${decision}, role=${dbRole}, status=${dbStatus}, locked=${dbLocked}${issueStr})`;
            } catch {
              // Ignore diagnostic read failure
            }
          }
          handleFirestoreError(err, OperationType.WRITE, diagPath);
        }
        throw err;
      }
    },
    [
      activeRole,
      appendNotificationAndAudit,
      appMode,
      driveVaultRootName,
      elements,
      firebaseUser,
      profile,
      pushToast,
      revisionsByElement,
      settings,
    ]
  );

  // 4. Plant Head Decision (ACC by PH Final Lock / Request Revision)
  const submitPlantHeadDecision = useCallback(
    async ({
      elementId,
      decision,
      checklist,
      notes,
      revisionFiles = [],
    }: {
      elementId: string;
      decision: 'ACC' | 'REVISION';
      checklist: ChecklistItem[];
      notes: string;
      revisionFiles?: File[];
    }) => {
      const target = elements.find((e) => e.id === elementId);
      if (!target || target.status !== ElementStatus.PENDING_PH_REVIEW || target.locked) {
        throw new Error('Elemen tidak berada pada status Menunggu Review Plant Head.');
      }
      if (activeRole !== UserRole.PLANT_HEAD) {
        throw new Error('Hanya peran Plant Head yang dapat memproses keputusan tahap akhir.');
      }

      const prevElements = elements;
      const prevRevisions = revisionsByElement;
      const nowIso = new Date().toISOString();
      const actorName = (profile?.displayName || 'Plant Head').trim().slice(0, 160);
      const actorUid = firebaseUser?.uid || profile?.uid || 'demo_ph';
      const isAcc = decision === 'ACC';
      const activePeriod = selectedPeriodRef.current;
      const knownRoot =
        settingsLoadedPeriodRef.current === activePeriod && settings.sharedDriveId
          ? settings.sharedDriveId
          : undefined;

      // Upload optional revision evidence files (images / PDF) into "3. File Review PH / <elemen>"
      const uploadedAttachments: RevisionAttachment[] = [];
      if (revisionFiles.length > 0) {
        const { elementFolderId } = await driveService.resolveReviewElementFolder(
          'ph',
          target.number,
          knownRoot,
          driveVaultRootName
        );
        const spec = getElementFolderSpec(target.number);
        for (let i = 0; i < Math.min(revisionFiles.length, 15); i++) {
          const f = revisionFiles[i];
          const safeFileName = `${spec.shortCode}_PH_${Date.now()}_${i + 1}_${f.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
          const res = await driveService.uploadFile({
            blob: f,
            fileName: safeFileName,
            elementId,
            stage: 'ph',
            settings,
            parentFolderId: elementFolderId,
          });
          uploadedAttachments.push({
            id: generateId('att'),
            fileName: f.name,
            mimeType: f.type || (f.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream'),
            size: f.size,
            driveFileId: res.driveFileId,
            webViewLink: res.webViewLink,
            previewUrl: res.previewUrl,
            uploadedAt: nowIso,
          });
        }
      }

      let nextFileName = target.fileName;
      let didRenameOnDrive = false;
      if (isAcc) {
        nextFileName = buildApprovedFileName(target.fileName, 'PH');
        if (target.driveFileId) {
          await driveService.renameFile({
            driveFileId: target.driveFileId,
            newName: nextFileName,
            stage: 'final',
            settings,
          });
          didRenameOnDrive = true;
        }
      }
      const safeFileNameVal = nextFileName.slice(0, 260);
      const safeNotes = notes.slice(0, 3000);

      const nextStatus = isAcc
        ? ElementStatus.APPROVED_FINAL
        : ElementStatus.REVISION_REQUIRED_PH;

      const updated: Smk2Element = {
        ...target,
        status: nextStatus,
        fileName: safeFileNameVal,
        phRevCount: isAcc ? target.phRevCount : target.phRevCount + 1,
        finalApprovedAt: isAcc ? nowIso : target.finalApprovedAt,
        finalApprovedBy: isAcc ? actorName : target.finalApprovedBy,
        locked: isAcc ? true : target.locked,
        updatedAt: nowIso,
        updatedBy: actorName,
      };

      const newRev: ElementRevision = {
        id: generateId('rev'),
        elementId,
        versionNumber: target.currentVersion,
        versionLabel: isAcc
          ? `v${target.currentVersion} (ACC Final)`
          : `v${target.currentVersion} (Revisi PH)`,
        fileName: safeFileNameVal,
        ...(target.driveFileId ? { driveFileId: target.driveFileId.slice(0, 200) } : {}),
        ...(target.webViewLink ? { webViewLink: target.webViewLink.slice(0, 500) } : {}),
        ...(target.previewUrl ? { previewUrl: target.previewUrl.slice(0, 500) } : {}),
        uploadedBy: actorName,
        uploadedByUid: actorUid,
        uploadedAt: nowIso,
        checklist: checklist.slice(0, 50),
        reviewerNotes: safeNotes,
        reviewerRole: UserRole.PLANT_HEAD,
        decision: isAcc ? 'ACC_BY_PH' : 'REVISION_REQUESTED',
        ...(uploadedAttachments.length > 0 ? { attachments: uploadedAttachments } : {}),
      };

      setElements((prev) => prev.map((e) => (e.id === elementId ? updated : e)));
      setRevisionsByElement((prev) => ({
        ...prev,
        [elementId]: [newRev, ...(prev[elementId] || [])],
      }));

      let failedStep = `${periodColPath(activePeriod, 'elements')}/${elementId}`;
      try {
        if (appMode === 'live' && firebaseUser) {
          const notifId = generateId('notif');
          const extraNotifId = isAcc ? generateId('notif') : null;
          const auditId = generateId('log');
          const notifPayload = isAcc
            ? {
                id: notifId,
                targetRole: UserRole.ADMIN,
                elementId,
                title: 'Dokumen ACC Final (Terkunci)',
                message: `Elemen ${elementId} telah di-ACC by PH (${safeFileNameVal}) dan dikunci permanen di Arsip ACC.`.slice(0, 500),
                readBy: [],
                severity: 'success' as const,
                createdByUid: firebaseUser.uid,
                createdAt: serverTimestamp(),
              }
            : {
                id: notifId,
                targetRole: UserRole.ADMIN,
                elementId,
                title: 'Revisi Diminta oleh Plant Head',
                message: `Elemen ${elementId} memerlukan revisi (diminta oleh Plant Head). ${checklist.filter((c) => !c.completed).length} item checklist terbuka.`.slice(0, 500),
                readBy: [],
                severity: 'critical' as const,
                createdByUid: firebaseUser.uid,
                createdAt: serverTimestamp(),
              };
          const auditPayload: Record<string, unknown> = {
            id: auditId,
            action: isAcc
              ? 'Plant Head menyetujui akhir (ACC by PH) & mengunci'
              : 'Plant Head meminta revisi akhir',
            elementId,
            actorUid: firebaseUser.uid,
            actorName,
            actorRole: UserRole.PLANT_HEAD,
            previousStatus: target.status,
            nextStatus,
            fileName: safeFileNameVal,
            note: safeNotes,
            timestamp: serverTimestamp(),
          };

          const userRef = doc(db, 'users', firebaseUser.uid);
          const userSnap = await getDoc(userRef);
          if (!userSnap.exists() || userSnap.data()?.role !== UserRole.PLANT_HEAD) {
            if (userSnap.exists()) {
              await updateDoc(userRef, {
                role: UserRole.PLANT_HEAD,
                displayName: actorName.slice(0, 120),
                updatedAt: serverTimestamp(),
              });
            } else {
              await setDoc(userRef, {
                uid: firebaseUser.uid,
                email: (firebaseUser.email || '').trim().slice(0, 200),
                displayName: actorName.slice(0, 120),
                role: UserRole.PLANT_HEAD,
                sidebarCollapsed: sidebarCollapsedRef.current,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          }

          const elementsPath = periodColPath(activePeriod, 'elements');
          const notifsPath = periodColPath(activePeriod, 'notifications');
          const auditPath = periodColPath(activePeriod, 'auditLogs');
          failedStep = `${elementsPath}/${elementId} (atomic batch)`;
          const batch = writeBatch(db);
          if (isAcc) {
            batch.update(doc(db, elementsPath, elementId), {
              status: nextStatus,
              fileName: safeFileNameVal,
              finalApprovedAt: serverTimestamp(),
              finalApprovedBy: actorName,
              locked: true,
              updatedAt: serverTimestamp(),
              updatedBy: actorName,
            });
          } else {
            batch.update(doc(db, elementsPath, elementId), {
              status: nextStatus,
              phRevCount: updated.phRevCount,
              updatedAt: serverTimestamp(),
              updatedBy: actorName,
            });
          }
          batch.set(doc(db, elementsPath, elementId, 'revisions', newRev.id), {
            ...newRev,
            uploadedByUid: firebaseUser.uid,
            uploadedAt: serverTimestamp(),
          });
          batch.set(doc(db, notifsPath, notifId), notifPayload);
          batch.set(doc(db, auditPath, auditId), auditPayload);
          await batch.commit();

          // Secondary informational alert to PJK2 runs outside the atomic approval batch
          // so it never blocks Plant Head's final approval or hits batch rule-read limits.
          if (extraNotifId) {
            await setDoc(doc(db, notifsPath, extraNotifId), {
              id: extraNotifId,
              targetRole: UserRole.PJK2,
              elementId,
              title: 'Dokumen ACC Final (Terkunci)',
              message: `Elemen ${elementId} telah memperoleh persetujuan akhir Plant Head (ACC by PH).`.slice(0, 500),
              readBy: [],
              severity: 'success' as const,
              createdByUid: firebaseUser.uid,
              createdAt: serverTimestamp(),
            }).catch(() => {});
          }
        } else {
          await appendNotificationAndAudit({
            notif: isAcc
              ? {
                  targetRole: UserRole.ADMIN,
                  elementId,
                  title: 'Dokumen ACC Final (Terkunci)',
                  message: `Elemen ${elementId} telah di-ACC by PH (${safeFileNameVal}) dan dikunci permanen di Arsip ACC.`,
                  severity: 'success',
                }
              : {
                  targetRole: UserRole.ADMIN,
                  elementId,
                  title: 'Revisi Diminta oleh Plant Head',
                  message: `Elemen ${elementId} memerlukan revisi (diminta oleh Plant Head). ${checklist.filter((c) => !c.completed).length} item checklist terbuka.`,
                  severity: 'critical',
                },
            extraNotif: isAcc
              ? {
                  targetRole: UserRole.PJK2,
                  elementId,
                  title: 'Dokumen ACC Final (Terkunci)',
                  message: `Elemen ${elementId} telah memperoleh persetujuan akhir Plant Head (ACC by PH).`,
                  severity: 'success',
                }
              : undefined,
            audit: {
              action: isAcc
                ? 'Plant Head menyetujui akhir (ACC by PH) & mengunci'
                : 'Plant Head meminta revisi akhir',
              elementId,
              previousStatus: target.status,
              nextStatus,
              fileName: safeFileNameVal,
              note: safeNotes,
            },
          });
        }

        pushToast({
          title: isAcc ? 'ACC Final selesai & terkunci' : 'Permintaan revisi PH terkirim',
          message: isAcc
            ? `${safeFileNameVal} diarsipkan permanen.`
            : `Alert revisi akhir untuk ${elementId} telah dikirim ke Admin.`,
          severity: isAcc ? 'success' : 'warning',
          elementId,
        });
      } catch (err) {
        setElements(prevElements);
        setRevisionsByElement(prevRevisions);
        if (didRenameOnDrive && target.driveFileId) {
          await driveService
            .renameFile({
              driveFileId: target.driveFileId,
              newName: target.fileName,
              stage: 'ph',
              settings,
            })
            .catch(() => {});
        }
        if (appMode === 'live') {
          let diagPath = failedStep;
          if (firebaseUser) {
            try {
              const elementsPath = periodColPath(activePeriod, 'elements');
              const [uSnap, eSnap] = await Promise.all([
                getDoc(doc(db, 'users', firebaseUser.uid)),
                getDoc(doc(db, elementsPath, elementId)),
              ]);
              const dbRole = uSnap.exists() ? String(uSnap.data()?.role || 'MISSING') : 'NO_PROFILE';
              const dbStatus = eSnap.exists() ? String(eSnap.data()?.status || 'MISSING') : 'NO_DOC';
              const dbLocked = eSnap.exists() ? String(Boolean(eSnap.data()?.locked)) : 'N/A';
              const issues = eSnap.exists()
                ? inspectElementSchema(eSnap.data() as Record<string, unknown>)
                : ['no_doc'];
              const issueStr = issues.length > 0 ? `, issues=${issues.join('|')}` : '';
              diagPath = `${failedStep} (action=${decision}, role=${dbRole}, status=${dbStatus}, locked=${dbLocked}${issueStr})`;
            } catch {
              // Ignore diagnostic read failure
            }
          }
          handleFirestoreError(err, OperationType.WRITE, diagPath);
        }
        throw err;
      }
    },
    [
      activeRole,
      appendNotificationAndAudit,
      appMode,
      driveVaultRootName,
      elements,
      firebaseUser,
      profile,
      pushToast,
      revisionsByElement,
      settings,
    ]
  );

  const markNotificationRead = useCallback(
    async (notifId: string) => {
      const uid = profile?.uid || 'demo_user';
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === notifId && !n.readBy.includes(uid)
            ? { ...n, readBy: [...n.readBy, uid] }
            : n
        )
      );
      if (appMode === 'live' && firebaseUser) {
        const notifsPath = periodColPath(selectedPeriodRef.current, 'notifications');
        await updateDoc(doc(db, notifsPath, notifId), {
          readBy: arrayUnion(uid),
        }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `${notifsPath}/${notifId}`));
      }
    },
    [appMode, firebaseUser, profile]
  );

  const markAllNotificationsRead = useCallback(async () => {
    const uid = profile?.uid || 'demo_user';
    const unread = notifications.filter(
      (n) => n.targetRole === activeRole && !n.readBy.includes(uid)
    );
    if (unread.length === 0) return;

    setNotifications((prev) =>
      prev.map((n) =>
        n.targetRole === activeRole && !n.readBy.includes(uid)
          ? { ...n, readBy: [...n.readBy, uid] }
          : n
      )
    );

    if (appMode === 'live' && firebaseUser) {
      const notifsPath = periodColPath(selectedPeriodRef.current, 'notifications');
      const batch = writeBatch(db);
      for (const n of unread.slice(0, 40)) {
        batch.update(doc(db, notifsPath, n.id), {
          readBy: arrayUnion(uid),
        });
      }
      await batch.commit().catch(() => {});
    }
  }, [activeRole, appMode, firebaseUser, notifications, profile]);

  const saveSettings = useCallback(
    async (nextPartial: Partial<PortalSettings>) => {
      const nowIso = new Date().toISOString();
      const updated: PortalSettings = {
        ...settings,
        ...nextPartial,
        driveMode: 'live',
        updatedAt: nowIso,
        updatedBy: profile?.displayName || 'Admin SMK2',
      };
      setSettings(updated);
      if (appMode === 'live' && firebaseUser && activeRole === UserRole.ADMIN) {
        const settingsPath = periodColPath(selectedPeriodRef.current, 'settings');
        await setDoc(doc(db, settingsPath, 'drive'), {
          ...updated,
          updatedAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.WRITE, `${settingsPath}/drive`));
      }
      pushToast({
        title: 'Pengaturan disimpan',
        message: 'Konfigurasi folder Google Drive API v3 berhasil diperbarui.',
        severity: 'success',
      });
    },
    [activeRole, appMode, firebaseUser, profile, pushToast, settings]
  );

  // Full period data wipe (old unsynced Drive references, revisions, notifications, audit logs, Drive folder settings)
  // followed by clean re-initialization of all 97 SMK2 draft elements.
  const resetPeriodData = useCallback(
    async (rawPeriod: string) => {
      const period = rawPeriod.trim();
      if (!firebaseUser || !canManageAccess) {
        throw new Error('Hanya Panel Admin yang dapat menghapus dan mereset data laporan.');
      }
      if (!isValidPeriodYear(period)) {
        throw new Error('Tahun periode tidak valid.');
      }

      const elementsPath = periodColPath(period, 'elements');
      const notifsPath = periodColPath(period, 'notifications');
      const auditPath = periodColPath(period, 'auditLogs');
      const settingsPath = periodColPath(period, 'settings');

      const commitDeletes = async (refs: ReturnType<typeof doc>[]) => {
        const CHUNK = 300;
        for (let i = 0; i < refs.length; i += CHUNK) {
          const batch = writeBatch(db);
          for (const r of refs.slice(i, i + CHUNK)) {
            batch.delete(r);
          }
          await batch.commit();
        }
      };

      let deletedRevisions = 0;
      let deletedNotifications = 0;
      let deletedAuditLogs = 0;

      // 1. Delete revisions subcollection & existing elements docs
      const elSnap = await getDocs(
        query(collection(db, elementsPath), where('pillarIndex', '>=', 1), limit(120))
      );
      const revRefs: ReturnType<typeof doc>[] = [];
      const elRefs: ReturnType<typeof doc>[] = [];
      for (const d of elSnap.docs) {
        elRefs.push(doc(db, elementsPath, d.id));
        let hasMoreRevs = true;
        while (hasMoreRevs) {
          const revSnap = await getDocs(
            query(
              collection(db, elementsPath, d.id, 'revisions'),
              where('elementId', '==', d.id),
              limit(300)
            )
          );
          if (revSnap.empty) {
            hasMoreRevs = false;
            break;
          }
          for (const r of revSnap.docs) {
            revRefs.push(doc(db, elementsPath, d.id, 'revisions', r.id));
          }
          await commitDeletes(revRefs.splice(0));
          deletedRevisions += revSnap.size;
          if (revSnap.size < 300) hasMoreRevs = false;
        }
      }
      if (elRefs.length > 0) {
        await commitDeletes(elRefs);
      }

      // 2. Delete all notifications for this period
      let hasMoreNotifs = true;
      while (hasMoreNotifs) {
        const nSnap = await getDocs(
          query(
            collection(db, notifsPath),
            where('createdAt', '>', Timestamp.fromDate(new Date('2000-01-01'))),
            limit(300)
          )
        );
        if (nSnap.empty) {
          hasMoreNotifs = false;
          break;
        }
        await commitDeletes(nSnap.docs.map((d) => doc(db, notifsPath, d.id)));
        deletedNotifications += nSnap.size;
        if (nSnap.size < 300) hasMoreNotifs = false;
      }

      // 3. Delete all auditLogs for this period
      let hasMoreAudit = true;
      while (hasMoreAudit) {
        const aSnap = await getDocs(
          query(
            collection(db, auditPath),
            where('timestamp', '>', Timestamp.fromDate(new Date('2000-01-01'))),
            limit(300)
          )
        );
        if (aSnap.empty) {
          hasMoreAudit = false;
          break;
        }
        await commitDeletes(aSnap.docs.map((d) => doc(db, auditPath, d.id)));
        deletedAuditLogs += aSnap.size;
        if (aSnap.size < 300) hasMoreAudit = false;
      }

      // 4. Delete Drive folder settings doc so next connect creates/binds "Web Report System SMK2" in smk2.slk@gmail.com
      await deleteDoc(doc(db, settingsPath, 'drive')).catch(() => {});

      // 5. Re-initialize 97 clean DRAFT_ATTACHMENT elements
      const fresh = createInitial97Elements('clean');
      const actorName = (profile?.displayName || firebaseUser.email || 'Admin SMK2').trim().slice(0, 160);
      const CHUNK = 50;
      for (let i = 0; i < fresh.length; i += CHUNK) {
        const batch = writeBatch(db);
        for (const el of fresh.slice(i, i + CHUNK)) {
          batch.set(doc(db, elementsPath, el.id), {
            id: el.id,
            number: el.number,
            code: el.code,
            title: el.title,
            category: el.category,
            pillarIndex: el.pillarIndex,
            legalBasis: el.legalBasis,
            status: el.status,
            currentVersion: 0,
            pjk2RevCount: 0,
            phRevCount: 0,
            fileName: el.fileName,
            baseFileName: el.baseFileName,
            attachmentSummary: el.attachmentSummary,
            adminNotes: '',
            locked: false,
            updatedAt: serverTimestamp(),
            updatedBy: actorName,
          });
        }
        await batch.commit();
      }

      // 6. Clear browser caches for drafts, revision responses, stamp status, and Drive folder cache
      clearDriveFolderCache();
      await clearAllUnstampedPdfBackups();
      try {
        const stampKey =
          period === DEFAULT_PERIOD ? 'smk2_ph_stamped_v1' : `smk2_ph_stamped_v1_${period}`;
        localStorage.removeItem(stampKey);
        const draftPrefix =
          period === DEFAULT_PERIOD ? 'smk2_review_draft_v1:' : `smk2_review_draft_v1:${period}:`;
        const respPrefix =
          period === DEFAULT_PERIOD
            ? 'smk2_admin_rev_response_v1:'
            : `smk2_admin_rev_response_v1:${period}:`;
        const keysToRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k) continue;
          if (period === DEFAULT_PERIOD) {
            if (
              (k.startsWith(draftPrefix) && !/^smk2_review_draft_v1:20[2-9][0-9]:/.test(k)) ||
              (k.startsWith(respPrefix) && !/^smk2_admin_rev_response_v1:20[2-9][0-9]:/.test(k))
            ) {
              keysToRemove.push(k);
            }
          } else if (k.startsWith(draftPrefix) || k.startsWith(respPrefix)) {
            keysToRemove.push(k);
          }
        }
        for (const k of keysToRemove) {
          localStorage.removeItem(k);
        }
      } catch {
        // Ignore storage errors
      }

      if (period === selectedPeriodRef.current) {
        settingsLoadedPeriodRef.current = null;
        setElements(fresh);
        setOutdatedFirestoreIds([]);
        setRevisionsByElement({});
        setNotifications([]);
        setAuditLogs([]);
        setSettings(DEFAULT_PORTAL_SETTINGS);
        setSelectedElementId('SMK2-01');
        setDrawerElementId(null);
      }

      pushToast({
        title: `Data periode ${period} berhasil dibersihkan`,
        message: `${fresh.length} elemen direset ke draf bersih (${deletedRevisions} revisi, ${deletedNotifications} notifikasi, ${deletedAuditLogs} log dihapus).`,
        severity: 'success',
      });

      return {
        deletedRevisions,
        deletedNotifications,
        deletedAuditLogs,
        resetElements: fresh.length,
      };
    },
    [canManageAccess, firebaseUser, profile?.displayName, pushToast]
  );

  const roleNotifications = useMemo(
    () => notifications.filter((n) => n.targetRole === activeRole),
    [notifications, activeRole]
  );

  const unreadCount = useMemo(() => {
    const uid = profile?.uid || '';
    return roleNotifications.filter((n) => !n.readBy.includes(uid)).length;
  }, [roleNotifications, profile]);

  const value: PortalContextValue = {
    isCheckingAuth,
    appMode,
    roleSelected,
    rolePasswordVerified,
    adminPanelPasswordVerified,
    accessPasswords,
    hasPasswordForRole,
    hasPersonalPasswordOverride: Boolean(!isOwner && personalPassHash),
    accessDenied,
    isOwner,
    canManageAccess,
    adminPanelOpen,
    openAdminPanel,
    closeAdminPanel,
    firebaseUser,
    profile,
    activeRole,
    hasDriveToken,
    vaultSyncStatus,
    productionRbacEnforced: PRODUCTION_RBAC_ENFORCED,
    firestoreStatus,
    activeTab,
    setActiveTab,
    selectedPeriod,
    availablePeriods,
    driveVaultRootName,
    setSelectedPeriod,
    addPeriod,
    resetPeriodData,
    selectedElementId,
    setSelectedElementId,
    sidebarCollapsed,
    toggleSidebar,
    drawerElementId,
    openElementDrawer,
    closeElementDrawer,
    jumpToElementByRole,
    elements,
    outdatedFirestoreCount: outdatedFirestoreIds.length,
    isLoadingData,
    revisionsByElement,
    notifications,
    roleNotifications,
    unreadCount,
    auditLogs,
    allowedEmails,
    isLoadingAllowedEmails,
    settings,
    toasts,
    dismissToast,
    pushToast,
    loginWithGoogle,
    connectGoogleDrive,
    loginWithEmailPassword,
    verifyAccessPassword,
    unlockPortalWithPassword,
    unlockAdminPanelWithPassword,
    saveRolePassword,
    selectPortalIdentity,
    openRoleSelector,
    signOutPortal,
    addAllowedEmail,
    updateAllowedEmail,
    deleteAllowedEmail,
    seedFirestore97Elements,
    loadRevisionsForElement,
    saveAttachmentDraft,
    uploadElementToDrive,
    deleteElementDriveFile,
    syncOfficialElementTitles,
    submitPjk2Decision,
    submitPlantHeadDecision,
    markNotificationRead,
    markAllNotificationsRead,
    saveSettings,
  };

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
};

export function usePortal(): PortalContextValue {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error('usePortal must be used inside PortalProvider');
  return ctx;
}
