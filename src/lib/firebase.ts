import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
  setPersistence,
  signInWithPopup,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

// Use provisioned database ID explicitly; fall back safely if omitted
const FIRESTORE_DATABASE_ID =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-remixsmk2revisio-045c4432-5055-4672-bf63-d39c4816a2c6';

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, FIRESTORE_DATABASE_ID);
export const auth = getAuth(app);

// Isolated in-memory Auth instance strictly for connecting Google Drive (smk2.slk@gmail.com)
// without overwriting the active Firebase Auth web portal user session.
const driveApp = initializeApp(firebaseConfig, 'smk2-drive-auth');
const driveAuth = getAuth(driveApp);
void setPersistence(driveAuth, inMemoryPersistence).catch(() => {});

export const DEFAULT_DRIVE_ACCOUNT_EMAIL = 'smk2.slk@gmail.com';
export const GOOGLE_DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'];

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const driveGoogleProvider = new GoogleAuthProvider();
for (const scope of GOOGLE_DRIVE_SCOPES) {
  driveGoogleProvider.addScope(scope);
}

// In-memory cache ONLY for Google Drive OAuth access token (never localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
let cachedDriveEmail: string | null = null;
let isSigningIn = false;
const tokenListeners = new Set<(token: string | null) => void>();

const notifyTokenListeners = (token: string | null) => {
  for (const listener of tokenListeners) {
    try {
      listener(token);
    } catch {
      // Ignore listener error
    }
  }
};

export const getAccessToken = (): string | null => cachedAccessToken;
export const getConnectedDriveEmail = (): string | null => cachedDriveEmail;
export const setAccessToken = (token: string | null, email: string | null = null): void => {
  cachedAccessToken = token;
  cachedDriveEmail = token ? email : null;
  notifyTokenListeners(token);
};
export const invalidateAccessToken = (): void => {
  if (cachedAccessToken !== null || cachedDriveEmail !== null) {
    cachedAccessToken = null;
    cachedDriveEmail = null;
    notifyTokenListeners(null);
  }
};
export const onAccessTokenChange = (listener: (token: string | null) => void): (() => void) => {
  tokenListeners.add(listener);
  return () => {
    tokenListeners.delete(listener);
  };
};

export const initAuthListener = (
  onUserChange: (user: User | null, accessToken: string | null) => void
) => {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedAccessToken = null;
      cachedDriveEmail = null;
      notifyTokenListeners(null);
      onUserChange(null, null);
      return;
    }
    if (!isSigningIn) {
      onUserChange(user, cachedAccessToken);
    }
  });
};

export const signInWithGoogleDrive = async (
  loginHint?: string
): Promise<{
  user: User;
  accessToken: string | null;
}> => {
  isSigningIn = true;
  try {
    const cleanHint = loginHint?.trim().toLowerCase();
    if (cleanHint) {
      googleProvider.setCustomParameters({
        prompt: 'select_account',
        login_hint: cleanHint,
      });
    } else {
      googleProvider.setCustomParameters({ prompt: 'select_account' });
    }
    const result = await signInWithPopup(auth, googleProvider);
    // Basic portal login does not request Drive scopes; Drive access is connected separately via connectDriveAccount().
    cachedAccessToken = null;
    cachedDriveEmail = null;
    notifyTokenListeners(null);
    return { user: result.user, accessToken: null };
  } finally {
    isSigningIn = false;
  }
};

export const connectDriveAccount = async (
  expectedEmail: string = DEFAULT_DRIVE_ACCOUNT_EMAIL
): Promise<{ email: string; accessToken: string }> => {
  const normalizedExpected = expectedEmail.trim().toLowerCase();
  driveGoogleProvider.setCustomParameters({
    prompt: 'select_account',
    login_hint: normalizedExpected,
  });
  try {
    const result = await signInWithPopup(driveAuth, driveGoogleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const pickedEmail = (result.user.email || '').trim().toLowerCase();
    const token = credential?.accessToken || null;
    if (!token) {
      throw new Error('Izin Google Drive belum diterima. Silakan coba lagi dan izinkan akses Google Drive.');
    }
    if (pickedEmail !== normalizedExpected) {
      throw new Error(
        `Akun yang dipilih (${pickedEmail || 'tidak diketahui'}) bukan ${normalizedExpected}. Silakan pilih akun Google Drive ${normalizedExpected}.`
      );
    }
    cachedAccessToken = token;
    cachedDriveEmail = pickedEmail;
    notifyTokenListeners(cachedAccessToken);
    return { email: pickedEmail, accessToken: token };
  } finally {
    await driveAuth.signOut().catch(() => {});
  }
};

export const signInWithEmail = async (email: string, password: string): Promise<User> => {
  isSigningIn = true;
  try {
    const result = await signInWithEmailAndPassword(auth, email, password);
    return result.user;
  } finally {
    isSigningIn = false;
  }
};

export const logoutFirebase = async (): Promise<void> => {
  cachedAccessToken = null;
  cachedDriveEmail = null;
  notifyTokenListeners(null);
  await driveAuth.signOut().catch(() => {});
  await auth.signOut();
};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<{
  connected: boolean;
  offline: boolean;
  projectId: string;
  databaseId: string;
  message: string;
}> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return {
      connected: true,
      offline: false,
      projectId: firebaseConfig.projectId,
      databaseId: FIRESTORE_DATABASE_ID,
      message: 'Terhubung ke Firestore server.',
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const offline = msg.toLowerCase().includes('client is offline');
    if (offline) {
      console.error('Please check your Firebase configuration.', msg);
      return {
        connected: false,
        offline: true,
        projectId: firebaseConfig.projectId,
        databaseId: FIRESTORE_DATABASE_ID,
        message: 'Klien Firestore sedang offline. Periksa konfigurasi Firebase.',
      };
    }
    // Permission denied on test/connection still confirms server reachability
    return {
      connected: true,
      offline: false,
      projectId: firebaseConfig.projectId,
      databaseId: FIRESTORE_DATABASE_ID,
      message: 'Server Firestore dapat dijangkau (proteksi rules aktif).',
    };
  }
}

export const FIREBASE_META = {
  projectId: firebaseConfig.projectId,
  databaseId: FIRESTORE_DATABASE_ID,
  authDomain: firebaseConfig.authDomain,
  storageBucket: firebaseConfig.storageBucket,
};
