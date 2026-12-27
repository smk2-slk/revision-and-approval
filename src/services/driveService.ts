import { DriveMode, DriveVersionItem, PortalSettings } from '../types/smk2';
import { getAccessToken, invalidateAccessToken } from '../lib/firebase';
import {
  DRIVE_ARCHIVE_FOLDER_NAME,
  DRIVE_DOCS_FOLDER_NAME,
  DRIVE_REVIEW_PH_FOLDER_NAME,
  DRIVE_REVIEW_PJK2_FOLDER_NAME,
  DRIVE_VAULT_ROOT_NAME,
  getAll97FolderSpecs,
  getElementFolderSpec,
} from '../data/smk2Elements';

export type DriveStageFolder = 'draft' | 'pjk2' | 'ph' | 'final';

export interface DriveUploadResult {
  driveFileId: string;
  fileName: string;
  webViewLink: string;
  previewUrl: string;
  modeUsed: DriveMode;
}

export interface VaultProvisionResult {
  rootFolderId: string;
  archiveFolderId: string;
  totalElementFolders: number;
  createdCount: number;
}

export interface DriveService {
  uploadFile(params: {
    blob: Blob;
    fileName: string;
    elementId: string;
    stage: DriveStageFolder;
    settings: PortalSettings;
    parentFolderId?: string;
  }): Promise<DriveUploadResult>;
  renameFile(params: {
    driveFileId: string;
    newName: string;
    stage: DriveStageFolder;
    settings: PortalSettings;
  }): Promise<{ driveFileId: string; fileName: string; webViewLink: string }>;
  moveAndRenameFile(params: {
    driveFileId: string;
    newName: string;
    targetFolderId: string;
  }): Promise<void>;
  ensureVaultStructure(params?: {
    knownRootFolderId?: string;
    rootFolderName?: string;
    onProgress?: (done: number, total: number, label: string) => void;
  }): Promise<VaultProvisionResult>;
  resolveElementFolders(
    elementNumber: number,
    knownRootFolderId?: string,
    rootFolderName?: string
  ): Promise<{ rootFolderId: string; docsFolderId: string; elementFolderId: string; archiveFolderId: string }>;
  resolveReviewElementFolder(
    stage: 'pjk2' | 'ph',
    elementNumber: number,
    knownRootFolderId?: string,
    rootFolderName?: string
  ): Promise<{ rootFolderId: string; categoryFolderId: string; elementFolderId: string; folderPath: string }>;
  downloadFileBlob(driveFileId: string): Promise<Blob>;
  updateFileContent(params: {
    driveFileId: string;
    blob: Blob;
  }): Promise<{ driveFileId: string; webViewLink: string }>;
  deleteFile(driveFileId: string): Promise<void>;
  getPreviewUrl(driveFileId: string): string;
  listVersions(driveFileId: string, settings: PortalSettings): Promise<DriveVersionItem[]>;
}

// In-memory cache of live Drive PDF/image binaries for instant preview rendering right after upload
const cachedDriveBlobs = new Map<string, Blob>();

// In-memory cache of Google Drive vault folder IDs scoped per rootFolderName (period isolation)
const cachedRootFolderIds = new Map<string, string>(); // rootFolderName -> driveFolderId
const cachedArchiveFolderIds = new Map<string, string>(); // rootFolderName -> driveFolderId
const cachedCategoryFolderIds = new Map<string, string>(); // `${rootFolderName}/${categoryFolderName}` -> driveFolderId
const cachedElementFolderIds = new Map<string, string>(); // `${rootFolderName}/${categoryFolderName}/${elementFolderName}` -> driveFolderId

export function getCachedDriveBlob(driveFileId?: string): Blob | undefined {
  if (!driveFileId) return undefined;
  return cachedDriveBlobs.get(driveFileId);
}

export function setCachedDriveBlob(driveFileId: string, blob: Blob): void {
  cachedDriveBlobs.set(driveFileId, blob);
}

export function clearDriveFolderCache(): void {
  cachedRootFolderIds.clear();
  cachedArchiveFolderIds.clear();
  cachedCategoryFolderIds.clear();
  cachedElementFolderIds.clear();
  cachedDriveBlobs.clear();
}

function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function requireToken(): string {
  const token = getAccessToken();
  if (!token) {
    throw new Error(
      'Sesi akses Google Drive belum aktif. Klik "Hubungkan Google Drive" terlebih dahulu.'
    );
  }
  return token;
}

async function verifyFolderExists(
  folderId: string,
  token: string,
  expectedName?: string
): Promise<boolean> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?fields=id,name,trashed,mimeType&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (res.status === 401) {
    invalidateAccessToken();
    throw new Error('Token akses Google Drive telah kedaluwarsa (401). Silakan hubungkan ulang.');
  }
  if (!res.ok) return false;
  const data = (await res.json()) as {
    id?: string;
    name?: string;
    trashed?: boolean;
    mimeType?: string;
  };
  const nameMatches = expectedName ? data.name === expectedName : true;
  return Boolean(
    data.id &&
      !data.trashed &&
      data.mimeType === 'application/vnd.google-apps.folder' &&
      nameMatches
  );
}

async function findFolderByName(
  name: string,
  token: string,
  parentId?: string
): Promise<string | null> {
  const safeName = escapeDriveQueryValue(name);
  const parentClause = parentId ? ` and '${escapeDriveQueryValue(parentId)}' in parents` : '';
  const q = `name = '${safeName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false${parentClause}`;
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=5&supportsAllDrives=true&includeItemsFromAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (res.status === 401) {
    invalidateAccessToken();
    throw new Error('Token akses Google Drive telah kedaluwarsa (401). Silakan hubungkan ulang.');
  }
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Gagal mencari folder "${name}" di Google Drive (${res.status}): ${body.slice(0, 160)}`);
  }
  const data = (await res.json()) as { files?: Array<{ id: string; name: string }> };
  return data.files?.[0]?.id || null;
}

async function createFolder(
  name: string,
  token: string,
  parentId?: string
): Promise<string> {
  const metadata: Record<string, unknown> = {
    name,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) {
    metadata.parents = [parentId];
  }
  const res = await fetch(
    'https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id,name',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(metadata),
    }
  );
  if (res.status === 401) {
    invalidateAccessToken();
    throw new Error('Token akses Google Drive telah kedaluwarsa (401). Silakan hubungkan ulang.');
  }
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Gagal membuat folder "${name}" di Google Drive (${res.status}): ${body.slice(0, 160)}`);
  }
  const data = (await res.json()) as { id: string };
  return data.id;
}

async function findOrCreateFolder(
  name: string,
  token: string,
  parentId?: string
): Promise<{ id: string; created: boolean }> {
  const existing = await findFolderByName(name, token, parentId);
  if (existing) return { id: existing, created: false };
  const id = await createFolder(name, token, parentId);
  return { id, created: true };
}

async function listChildFolders(parentId: string, token: string): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  let pageToken: string | undefined;

  do {
    const q = `'${escapeDriveQueryValue(parentId)}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
    const url =
      `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}` +
      `&fields=nextPageToken,files(id,name)&pageSize=200&supportsAllDrives=true&includeItemsFromAllDrives=true` +
      (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '');
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) {
      invalidateAccessToken();
      throw new Error('Token akses Google Drive telah kedaluwarsa (401). Silakan hubungkan ulang.');
    }
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Gagal membaca isi folder Google Drive (${res.status}): ${body.slice(0, 160)}`);
    }
    const data = (await res.json()) as {
      nextPageToken?: string;
      files?: Array<{ id: string; name: string }>;
    };
    for (const f of data.files || []) {
      if (!map.has(f.name)) map.set(f.name, f.id);
    }
    pageToken = data.nextPageToken;
  } while (pageToken);

  return map;
}

async function ensureRootFolderId(
  token: string,
  knownRootFolderId?: string,
  rootFolderName: string = DRIVE_VAULT_ROOT_NAME
): Promise<string> {
  const cached = cachedRootFolderIds.get(rootFolderName);
  if (cached && (await verifyFolderExists(cached, token, rootFolderName))) {
    return cached;
  }
  if (cached) {
    cachedRootFolderIds.delete(rootFolderName);
  }
  if (knownRootFolderId && (await verifyFolderExists(knownRootFolderId, token, rootFolderName))) {
    cachedRootFolderIds.set(rootFolderName, knownRootFolderId);
    return knownRootFolderId;
  }
  const { id } = await findOrCreateFolder(rootFolderName, token);
  cachedRootFolderIds.set(rootFolderName, id);
  return id;
}

export const driveService: DriveService = {
  async ensureVaultStructure(params) {
    const token = requireToken();
    const rootName = params?.rootFolderName || DRIVE_VAULT_ROOT_NAME;
    const rootFolderId = await ensureRootFolderId(token, params?.knownRootFolderId, rootName);

    const rootChildren = await listChildFolders(rootFolderId, token);
    let createdCount = 0;

    // Ensure the 3 main category folders + archive folder exist under rootName
    const ensureCategory = async (name: string): Promise<string> => {
      const catKey = `${rootName}/${name}`;
      const existing = rootChildren.get(name) || null;
      if (existing) {
        cachedCategoryFolderIds.set(catKey, existing);
        return existing;
      }
      const id = await createFolder(name, token, rootFolderId);
      cachedCategoryFolderIds.set(catKey, id);
      createdCount += 1;
      return id;
    };

    const docsFolderId = await ensureCategory(DRIVE_DOCS_FOLDER_NAME);
    await ensureCategory(DRIVE_REVIEW_PJK2_FOLDER_NAME);
    await ensureCategory(DRIVE_REVIEW_PH_FOLDER_NAME);
    const archiveFolderId = await ensureCategory(DRIVE_ARCHIVE_FOLDER_NAME);
    cachedArchiveFolderIds.set(rootName, archiveFolderId);

    // Pre-create all 97 element subfolders inside "1. File Dokumen"
    // ("2. File Review PJK2" and "3. File Review PH" element subfolders are created on demand when files are uploaded)
    const existingDocsChildren = await listChildFolders(docsFolderId, token);
    for (const [name, id] of existingDocsChildren.entries()) {
      cachedElementFolderIds.set(`${rootName}/${DRIVE_DOCS_FOLDER_NAME}/${name}`, id);
    }

    const specs = getAll97FolderSpecs();
    const missing = specs.filter((spec) => !existingDocsChildren.has(spec.folderName));
    const total = missing.length;

    const BATCH_SIZE = 6;
    let done = 0;
    for (let i = 0; i < missing.length; i += BATCH_SIZE) {
      const batch = missing.slice(i, i + BATCH_SIZE);
      await Promise.all(
        batch.map(async (spec) => {
          const id = await createFolder(spec.folderName, token, docsFolderId);
          cachedElementFolderIds.set(`${rootName}/${DRIVE_DOCS_FOLDER_NAME}/${spec.folderName}`, id);
          createdCount += 1;
          done += 1;
          params?.onProgress?.(done, total, `${rootName} / ${DRIVE_DOCS_FOLDER_NAME} / ${spec.folderName}`);
        })
      );
    }

    return {
      rootFolderId,
      archiveFolderId,
      totalElementFolders: specs.length,
      createdCount,
    };
  },

  async resolveElementFolders(elementNumber, knownRootFolderId, rootFolderName) {
    const token = requireToken();
    const rootName = rootFolderName || DRIVE_VAULT_ROOT_NAME;
    const spec = getElementFolderSpec(elementNumber);
    const rootFolderId = await ensureRootFolderId(token, knownRootFolderId, rootName);

    let archiveFolderId = cachedArchiveFolderIds.get(rootName) || null;
    if (!archiveFolderId) {
      const arch = await findOrCreateFolder(DRIVE_ARCHIVE_FOLDER_NAME, token, rootFolderId);
      archiveFolderId = arch.id;
      cachedArchiveFolderIds.set(rootName, arch.id);
    }

    const docsKey = `${rootName}/${DRIVE_DOCS_FOLDER_NAME}`;
    let docsFolderId = cachedCategoryFolderIds.get(docsKey) || null;
    if (!docsFolderId) {
      const docs = await findOrCreateFolder(DRIVE_DOCS_FOLDER_NAME, token, rootFolderId);
      docsFolderId = docs.id;
      cachedCategoryFolderIds.set(docsKey, docs.id);
    }

    const cacheKey = `${rootName}/${DRIVE_DOCS_FOLDER_NAME}/${spec.folderName}`;
    let elementFolderId = cachedElementFolderIds.get(cacheKey) || null;
    if (!elementFolderId) {
      const elem = await findOrCreateFolder(spec.folderName, token, docsFolderId);
      elementFolderId = elem.id;
      cachedElementFolderIds.set(cacheKey, elem.id);
    }

    return { rootFolderId, docsFolderId, elementFolderId, archiveFolderId };
  },

  async resolveReviewElementFolder(stage, elementNumber, knownRootFolderId, rootFolderName) {
    const token = requireToken();
    const rootName = rootFolderName || DRIVE_VAULT_ROOT_NAME;
    const spec = getElementFolderSpec(elementNumber);
    const rootFolderId = await ensureRootFolderId(token, knownRootFolderId, rootName);
    const categoryName =
      stage === 'pjk2' ? DRIVE_REVIEW_PJK2_FOLDER_NAME : DRIVE_REVIEW_PH_FOLDER_NAME;

    const catKey = `${rootName}/${categoryName}`;
    let categoryFolderId = cachedCategoryFolderIds.get(catKey) || null;
    if (!categoryFolderId) {
      const cat = await findOrCreateFolder(categoryName, token, rootFolderId);
      categoryFolderId = cat.id;
      cachedCategoryFolderIds.set(catKey, cat.id);
    }

    const cacheKey = `${rootName}/${categoryName}/${spec.folderName}`;
    let elementFolderId = cachedElementFolderIds.get(cacheKey) || null;
    if (!elementFolderId) {
      const elem = await findOrCreateFolder(spec.folderName, token, categoryFolderId);
      elementFolderId = elem.id;
      cachedElementFolderIds.set(cacheKey, elem.id);
    }

    return {
      rootFolderId,
      categoryFolderId,
      elementFolderId,
      folderPath: `${rootName} / ${categoryName} / ${spec.folderName}`,
    };
  },

  async uploadFile(params) {
    const token = requireToken();
    const resolvedMimeType =
      params.blob.type ||
      (params.fileName.toLowerCase().endsWith('.pdf')
        ? 'application/pdf'
        : 'application/octet-stream');
    const metadata: Record<string, unknown> = {
      name: params.fileName,
      mimeType: resolvedMimeType,
      appProperties: { smk2ElementId: params.elementId, stage: params.stage },
    };
    if (params.parentFolderId) {
      metadata.parents = [params.parentFolderId];
    }

    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
    form.append('file', params.blob, params.fileName);

    const res = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,webViewLink',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      }
    );

    if (res.status === 401) {
      invalidateAccessToken();
      throw new Error(
        'Token akses Google Drive telah kedaluwarsa (401). Klik "Hubungkan Google Drive" untuk masuk ulang.'
      );
    }
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Upload ke Google Drive gagal (${res.status}): ${body.slice(0, 200)}`);
    }

    const data = (await res.json()) as { id: string; name: string; webViewLink?: string };
    cachedDriveBlobs.set(data.id, params.blob);

    return {
      driveFileId: data.id,
      fileName: data.name,
      webViewLink: data.webViewLink || `https://drive.google.com/file/d/${data.id}/view`,
      previewUrl: `https://drive.google.com/file/d/${data.id}/preview`,
      modeUsed: 'live',
    };
  },

  async renameFile({ driveFileId, newName }) {
    const token = requireToken();
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?supportsAllDrives=true&fields=id,name,webViewLink`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: newName }),
      }
    );
    if (res.status === 401) {
      invalidateAccessToken();
      throw new Error(
        'Token akses Google Drive telah kedaluwarsa (401). Klik "Hubungkan Google Drive" untuk masuk ulang.'
      );
    }
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Rename file di Google Drive gagal (${res.status}): ${body.slice(0, 180)}`);
    }
    const data = (await res.json()) as { id: string; name: string; webViewLink?: string };
    return {
      driveFileId: data.id,
      fileName: data.name,
      webViewLink: data.webViewLink || `https://drive.google.com/file/d/${data.id}/view`,
    };
  },

  async moveAndRenameFile({ driveFileId, newName, targetFolderId }) {
    const token = requireToken();
    const getRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?fields=parents&supportsAllDrives=true`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (getRes.status === 404) return;
    if (getRes.status === 401) {
      invalidateAccessToken();
      throw new Error('Token akses Google Drive telah kedaluwarsa (401). Silakan hubungkan ulang.');
    }
    const meta = getRes.ok ? ((await getRes.json()) as { parents?: string[] }) : {};
    const prevParents = (meta.parents || []).filter((p) => p !== targetFolderId).join(',');

    const patchUrl =
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}` +
      `?addParents=${encodeURIComponent(targetFolderId)}` +
      (prevParents ? `&removeParents=${encodeURIComponent(prevParents)}` : '') +
      `&supportsAllDrives=true&fields=id,name`;

    const res = await fetch(patchUrl, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: newName }),
    });
    if (res.status === 401) {
      invalidateAccessToken();
      throw new Error('Token akses Google Drive telah kedaluwarsa (401). Silakan hubungkan ulang.');
    }
    if (!res.ok && res.status !== 404) {
      const body = await res.text();
      throw new Error(`Gagal memindahkan revisi lama ke arsip Drive (${res.status}): ${body.slice(0, 160)}`);
    }
  },

  async downloadFileBlob(driveFileId: string): Promise<Blob> {
    const cached = cachedDriveBlobs.get(driveFileId);
    if (cached) return cached;

    const token = requireToken();
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?alt=media&supportsAllDrives=true`,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (res.status === 401) {
      invalidateAccessToken();
      throw new Error(
        'Token akses Google Drive telah kedaluwarsa (401). Klik "Hubungkan Google Drive" untuk memuat ulang dokumen.'
      );
    }
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Gagal mengunduh dokumen dari Google Drive (${res.status}): ${body.slice(0, 180)}`);
    }

    const blob = await res.blob();
    cachedDriveBlobs.set(driveFileId, blob);
    return blob;
  },

  async updateFileContent({ driveFileId, blob }) {
    const token = requireToken();
    const res = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(driveFileId)}?uploadType=media&supportsAllDrives=true&fields=id,name,webViewLink`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': blob.type || 'application/pdf',
        },
        body: blob,
      }
    );
    if (res.status === 401) {
      invalidateAccessToken();
      throw new Error(
        'Token akses Google Drive telah kedaluwarsa (401). Klik "Hubungkan Google Drive" untuk masuk ulang.'
      );
    }
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Gagal memperbarui file PDF berstempel di Drive (${res.status}): ${body.slice(0, 180)}`);
    }
    const data = (await res.json()) as { id: string; webViewLink?: string };
    cachedDriveBlobs.set(driveFileId, blob);
    return {
      driveFileId: data.id,
      webViewLink: data.webViewLink || `https://drive.google.com/file/d/${data.id}/view`,
    };
  },

  async deleteFile(driveFileId: string): Promise<void> {
    const token = requireToken();
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?supportsAllDrives=true`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    if (res.status === 401) {
      invalidateAccessToken();
      throw new Error(
        'Token akses Google Drive telah kedaluwarsa (401). Klik "Hubungkan Google Drive" untuk masuk ulang.'
      );
    }
    if (!res.ok && res.status !== 404) {
      const body = await res.text();
      throw new Error(`Gagal menghapus file dari Google Drive (${res.status}): ${body.slice(0, 180)}`);
    }

    cachedDriveBlobs.delete(driveFileId);
  },

  getPreviewUrl(driveFileId: string) {
    return `https://drive.google.com/file/d/${driveFileId}/preview`;
  },

  async listVersions(driveFileId: string): Promise<DriveVersionItem[]> {
    const token = getAccessToken();
    if (!token) return [];
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}/revisions?fields=revisions(id,modifiedTime,lastModifyingUser(displayName),originalFilename,size)`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (res.status === 401) {
      invalidateAccessToken();
      return [];
    }
    if (!res.ok) return [];
    const data = (await res.json()) as {
      revisions?: Array<{
        id: string;
        modifiedTime: string;
        lastModifyingUser?: { displayName?: string };
        originalFilename?: string;
        size?: string;
      }>;
    };
    return (data.revisions || []).map((r) => ({
      id: r.id,
      modifiedTime: r.modifiedTime,
      lastModifyingUser: r.lastModifyingUser?.displayName,
      originalFilename: r.originalFilename,
      size: r.size ? `${Math.max(1, Math.round(Number(r.size) / 1024))} KB` : undefined,
    }));
  },
};
