import fs from 'node:fs';
import { Readable } from 'node:stream';
import type { Request, Response } from 'express';
import { google, type drive_v3 } from 'googleapis';
import { env } from '../config/env.js';
import { updateSessionTokens, type SessionData } from './session.js';
import type { MediaItem } from '../types/media.js';
import { detectMediaCategory, getExtension, resolveMimeType } from '../utils/mediaTypes.js';

const GALLERY_FOLDER_NAME = 'personal-gallery';
export const GALLERY_DATA_FILENAME = 'gallery-data.json';
const DRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{10,128}$/;

function createDriveClient(session: SessionData): {
  drive: drive_v3.Drive;
  oauth2Client: InstanceType<typeof google.auth.OAuth2>;
} {
  const oauth2Client = new google.auth.OAuth2(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    env.GOOGLE_REDIRECT_URI
  );
  oauth2Client.setCredentials(session.tokens);

  oauth2Client.on('tokens', (newTokens) => {
    updateSessionTokens(session.id, newTokens);
  });

  const drive = google.drive({ version: 'v3', auth: oauth2Client });
  return { drive, oauth2Client };
}

export function isValidDriveId(id: string): boolean {
  return DRIVE_ID_REGEX.test(id);
}

export function isGoogleAuthError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: number; status?: number; message?: string; response?: { status?: number } };
  const status = e.code ?? e.status ?? e.response?.status;
  if (status === 401) return true;
  const msg = (e.message ?? '').toLowerCase();
  return msg.includes('invalid_grant') || msg.includes('invalid credentials');
}

async function findOrCreateGalleryFolder(drive: drive_v3.Drive): Promise<string> {
  const searchRes = await drive.files.list({
    q: `name = '${GALLERY_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    fields: 'files(id, name, parents)',
    spaces: 'drive',
    pageSize: 10,
  });

  const existing = searchRes.data.files?.[0];
  if (existing?.id) {
    return existing.id;
  }

  const createRes = await drive.files.create({
    requestBody: {
      name: GALLERY_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    },
    fields: 'id',
  });

  if (!createRes.data.id) {
    throw new Error('Failed to create personal-gallery folder in Google Drive');
  }

  return createRes.data.id;
}

function mapDriveFileToMediaItem(file: drive_v3.Schema$File): MediaItem | null {
  if (!file.id || !file.name) return null;
  const mimeType = resolveMimeType(file.mimeType ?? undefined, file.name);
  const ext = getExtension(file.name);
  const category = detectMediaCategory(mimeType, file.name);

  const width =
    file.videoMediaMetadata?.width ??
    file.imageMediaMetadata?.width ??
    undefined;
  const height =
    file.videoMediaMetadata?.height ??
    file.imageMediaMetadata?.height ??
    undefined;

  return {
    id: file.id,
    name: file.name,
    mimeType,
    extension: ext,
    category,
    size: Number(file.size ?? 0),
    createdTime: file.createdTime ?? new Date().toISOString(),
    modifiedTime: file.modifiedTime ?? file.createdTime ?? new Date().toISOString(),
    hasThumbnail: Boolean(file.thumbnailLink) || category === 'image',
    durationMillis: file.videoMediaMetadata?.durationMillis
      ? Number(file.videoMediaMetadata.durationMillis)
      : undefined,
    width,
    height,
  };
}

export async function listDriveMedia(session: SessionData): Promise<MediaItem[]> {
  const { drive } = createDriveClient(session);
  const folderId = await findOrCreateGalleryFolder(drive);

  const items: MediaItem[] = [];
  let pageToken: string | undefined;

  do {
    const res = await drive.files.list({
      q: `'${folderId}' in parents and mimeType != 'application/vnd.google-apps.folder' and name != '${GALLERY_DATA_FILENAME}' and trashed = false`,
      fields:
        'nextPageToken, files(id, name, mimeType, size, createdTime, modifiedTime, thumbnailLink, videoMediaMetadata, imageMediaMetadata)',
      orderBy: 'createdTime desc',
      pageSize: 100,
      pageToken,
    });

    for (const file of res.data.files ?? []) {
      if (file.name === GALLERY_DATA_FILENAME) continue;
      const mapped = mapDriveFileToMediaItem(file);
      if (mapped) items.push(mapped);
    }

    pageToken = res.data.nextPageToken ?? undefined;
  } while (pageToken);

  return items;
}

export async function uploadDriveMedia(
  session: SessionData,
  filePath: string,
  fileName: string,
  mimeType: string
): Promise<MediaItem> {
  const { drive } = createDriveClient(session);
  const folderId = await findOrCreateGalleryFolder(drive);

  const res = await drive.files.create({
    requestBody: {
      name: fileName,
      parents: [folderId],
    },
    media: {
      mimeType,
      body: fs.createReadStream(filePath),
    },
    fields:
      'id, name, mimeType, size, createdTime, modifiedTime, thumbnailLink, videoMediaMetadata, imageMediaMetadata',
  });

  const mapped = mapDriveFileToMediaItem(res.data);
  if (!mapped) {
    throw new Error('Google Drive upload did not return file metadata');
  }

  return mapped;
}

export async function getDriveFileStream(
  session: SessionData,
  fileId: string
): Promise<{ name: string; mimeType: string; stream: NodeJS.ReadableStream } | null> {
  if (!isValidDriveId(fileId)) return null;
  const { drive } = createDriveClient(session);
  const folderId = await findOrCreateGalleryFolder(drive);

  const metaRes = await drive.files.get({
    fileId,
    fields: 'id, name, mimeType, parents, trashed',
  });

  const meta = metaRes.data;
  if (meta.trashed || !meta.parents?.includes(folderId) || !meta.name) {
    return null;
  }

  const mediaRes = await drive.files.get(
    { fileId, alt: 'media' },
    { responseType: 'stream' }
  );

  return {
    name: meta.name,
    mimeType: resolveMimeType(meta.mimeType ?? undefined, meta.name),
    stream: mediaRes.data,
  };
}

export async function streamDriveMedia(
  session: SessionData,
  fileId: string,
  req: Request,
  res: Response
): Promise<void> {
  if (!isValidDriveId(fileId)) {
    res.status(400).json({ error: 'Invalid Drive file ID' });
    return;
  }

  const { drive } = createDriveClient(session);
  const folderId = await findOrCreateGalleryFolder(drive);

  const metaRes = await drive.files.get({
    fileId,
    fields: 'id, name, mimeType, size, parents, trashed',
  });

  const meta = metaRes.data;
  if (meta.trashed || !meta.parents?.includes(folderId)) {
    res.status(404).json({ error: 'Media not found in personal-gallery' });
    return;
  }

  const fileSize = Number(meta.size ?? 0);
  const fileName = meta.name ?? 'media';
  const mimeType = resolveMimeType(meta.mimeType ?? undefined, fileName);
  const isDownload = req.query.download === '1';
  const range = req.headers.range;

  if (isDownload) {
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(fileName)}"`
    );
  }

  if (getExtension(fileName) === '.svg') {
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    res.setHeader('X-Content-Type-Options', 'nosniff');
  }

  if (range && fileSize > 0) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }

    const start = match[1] ? Number.parseInt(match[1], 10) : 0;
    const end = match[2] ? Math.min(Number.parseInt(match[2], 10), fileSize - 1) : fileSize - 1;

    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }

    const chunkSize = end - start + 1;
    const mediaRes = await drive.files.get(
      { fileId, alt: 'media' },
      {
        responseType: 'stream',
        headers: { Range: `bytes=${start}-${end}` },
      }
    );

    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Length', chunkSize);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'private, no-store');

    const stream = mediaRes.data;
    req.on('close', () => {
      if (!stream.destroyed) stream.destroy();
    });
    stream.pipe(res);
    return;
  }

  const mediaRes = await drive.files.get(
    { fileId, alt: 'media' },
    { responseType: 'stream' }
  );

  res.status(200);
  if (fileSize > 0) {
    res.setHeader('Content-Length', fileSize);
  }
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Cache-Control', isDownload ? 'private, no-store' : 'private, max-age=300');

  const stream = mediaRes.data;
  req.on('close', () => {
    if (!stream.destroyed) stream.destroy();
  });
  stream.pipe(res);
}

export async function proxyDriveThumbnail(
  session: SessionData,
  fileId: string,
  res: Response
): Promise<void> {
  if (!isValidDriveId(fileId)) {
    res.status(400).end();
    return;
  }

  const { drive, oauth2Client } = createDriveClient(session);
  const folderId = await findOrCreateGalleryFolder(drive);

  const metaRes = await drive.files.get({
    fileId,
    fields: 'thumbnailLink, mimeType, name, parents, trashed',
  });

  if (metaRes.data.trashed || !metaRes.data.parents?.includes(folderId)) {
    res.status(404).end();
    return;
  }

  const tokenResponse = await oauth2Client.getAccessToken();
  const authHeaders = tokenResponse.token
    ? { Authorization: `Bearer ${tokenResponse.token}` }
    : undefined;

  if (metaRes.data.thumbnailLink) {
    // Request a sharper thumbnail (s540) when Google's thumbnailLink uses s220
    const upgradedUrl = metaRes.data.thumbnailLink.replace(/=s\d+$/, '=s540');
    let imgRes = await fetch(upgradedUrl, { headers: authHeaders });
    if (!imgRes.ok && upgradedUrl !== metaRes.data.thumbnailLink) {
      imgRes = await fetch(metaRes.data.thumbnailLink, { headers: authHeaders });
    }

    if (imgRes.ok) {
      const contentType = imgRes.headers.get('content-type') ?? 'image/jpeg';
      const arrayBuffer = await imgRes.arrayBuffer();
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'private, max-age=600');
      res.send(Buffer.from(arrayBuffer));
      return;
    }
  }

  // Fallback for images without thumbnailLink yet: stream the image itself
  const category = detectMediaCategory(
    metaRes.data.mimeType ?? '',
    metaRes.data.name ?? ''
  );
  if (category === 'image') {
    const mediaRes = await drive.files.get(
      { fileId, alt: 'media' },
      { responseType: 'stream' }
    );
    const mimeType = resolveMimeType(
      metaRes.data.mimeType ?? undefined,
      metaRes.data.name ?? 'image.jpg'
    );
    if (getExtension(metaRes.data.name ?? '') === '.svg') {
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
      res.setHeader('X-Content-Type-Options', 'nosniff');
    }
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'private, max-age=300');
    mediaRes.data.pipe(res);
    return;
  }

  res.status(404).end();
}

export async function deleteDriveMedia(session: SessionData, fileId: string): Promise<boolean> {
  if (!isValidDriveId(fileId)) {
    return false;
  }

  const { drive } = createDriveClient(session);
  const folderId = await findOrCreateGalleryFolder(drive);

  const metaRes = await drive.files.get({
    fileId,
    fields: 'id, parents, trashed',
  });

  if (metaRes.data.trashed || !metaRes.data.parents?.includes(folderId)) {
    return false;
  }

  await drive.files.update({
    fileId,
    requestBody: { trashed: true },
  });

  return true;
}

export async function getDriveQuota(session: SessionData): Promise<{
  limit: number | null;
  usage: number | null;
}> {
  const { drive } = createDriveClient(session);
  const about = await drive.about.get({ fields: 'storageQuota' });
  const q = about.data.storageQuota;
  return {
    limit: q?.limit ? Number(q.limit) : null,
    usage: q?.usage ? Number(q.usage) : null,
  };
}

export async function readDriveMetadataFile<T>(
  session: SessionData
): Promise<{ fileId: string | null; data: T | null }> {
  const { drive } = createDriveClient(session);
  const folderId = await findOrCreateGalleryFolder(drive);

  const listRes = await drive.files.list({
    q: `'${folderId}' in parents and name = '${GALLERY_DATA_FILENAME}' and trashed = false`,
    fields: 'files(id)',
    spaces: 'drive',
    pageSize: 1,
  });

  const fileId = listRes.data.files?.[0]?.id ?? null;
  if (!fileId) {
    return { fileId: null, data: null };
  }

  const contentRes = await drive.files.get(
    { fileId, alt: 'media' },
    { responseType: 'text' }
  );

  try {
    const raw =
      typeof contentRes.data === 'string'
        ? contentRes.data
        : JSON.stringify(contentRes.data);
    return { fileId, data: JSON.parse(raw) as T };
  } catch {
    return { fileId, data: null };
  }
}

export async function writeDriveMetadataFile(
  session: SessionData,
  jsonText: string,
  existingFileId?: string | null
): Promise<string> {
  const { drive } = createDriveClient(session);
  const folderId = await findOrCreateGalleryFolder(drive);

  let targetFileId = existingFileId ?? null;
  if (!targetFileId) {
    const listRes = await drive.files.list({
      q: `'${folderId}' in parents and name = '${GALLERY_DATA_FILENAME}' and trashed = false`,
      fields: 'files(id)',
      spaces: 'drive',
      pageSize: 1,
    });
    targetFileId = listRes.data.files?.[0]?.id ?? null;
  }

  if (targetFileId) {
    try {
      await drive.files.update({
        fileId: targetFileId,
        media: {
          mimeType: 'application/json',
          body: Readable.from([jsonText]),
        },
      });
      return targetFileId;
    } catch {
      // File may have been deleted/trashed in Drive; fall through to re-create
    }
  }

  const created = await drive.files.create({
    requestBody: {
      name: GALLERY_DATA_FILENAME,
      parents: [folderId],
      mimeType: 'application/json',
    },
    media: {
      mimeType: 'application/json',
      body: Readable.from([jsonText]),
    },
    fields: 'id',
  });

  if (!created.data.id) {
    throw new Error('Failed to save gallery-data.json in Google Drive');
  }
  return created.data.id;
}

// Legacy aliases
export const listDriveVideos = listDriveMedia;
export const uploadDriveVideo = uploadDriveMedia;
export const streamDriveVideo = streamDriveMedia;
export const deleteDriveVideo = deleteDriveMedia;
