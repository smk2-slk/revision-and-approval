/**
 * Reference Cloud Functions / Backend Proxy Template for Google Drive API v3
 * Supports Shared Drives (supportsAllDrives=true), stage folders, versioned uploads,
 * auto-rename for ACC approvals, and read-only permission enforcement for reviewers.
 *
 * Environment Variables required in Cloud Functions / Cloud Run:
 * - GOOGLE_APPLICATION_CREDENTIALS or Service Account JSON via Secret Manager
 * - DRIVE_FOLDER_DRAFT
 * - DRIVE_FOLDER_PJK2_REVIEW
 * - DRIVE_FOLDER_PH_REVIEW
 * - DRIVE_FOLDER_FINAL_ACC
 * - DRIVE_SHARED_DRIVE_ID
 */

export const DRIVE_PROXY_TEMPLATE = `import express from 'express';
import multer from 'multer';
import { google } from 'googleapis';

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });

function getDriveClient() {
  const auth = new google.auth.GoogleAuth({
    scopes: ['https://www.googleapis.com/auth/drive'],
  });
  return google.drive({ version: 'v3', auth });
}

// POST /api/drive/upload
app.post('/api/drive/upload', upload.single('file'), async (req, res) => {
  try {
    const { fileName, folderId, elementId } = req.body;
    const drive = getDriveClient();

    const response = await drive.files.create({
      supportsAllDrives: true,
      requestBody: {
        name: fileName,
        parents: folderId ? [folderId] : undefined,
        appProperties: { elementId },
      },
      media: {
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        body: req.file.buffer,
      },
      fields: 'id, name, webViewLink, webContentLink',
    });

    const fileId = response.data.id;
    // Set view-only copy/download protection for reviewers via Drive permissions
    await drive.files.update({
      fileId,
      supportsAllDrives: true,
      requestBody: { copyRequiresWriterPermission: true },
    });

    res.json({
      driveFileId: fileId,
      fileName: response.data.name,
      webViewLink: response.data.webViewLink,
      previewUrl: \`https://drive.google.com/file/d/\${fileId}/preview\`,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/drive/rename
app.patch('/api/drive/rename', express.json(), async (req, res) => {
  try {
    const { fileId, newName, targetFolderId, addParents, removeParents } = req.body;
    const drive = getDriveClient();
    const response = await drive.files.update({
      fileId,
      supportsAllDrives: true,
      addParents: addParents || targetFolderId,
      removeParents,
      requestBody: { name: newName },
      fields: 'id, name, webViewLink',
    });
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});`;
