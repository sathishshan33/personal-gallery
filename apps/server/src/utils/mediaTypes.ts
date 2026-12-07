import path from 'node:path';
import type { MediaCategory } from '../types/media.js';

export const IMAGE_EXT_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
};

export const VIDEO_EXT_MIME: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.ogv': 'video/ogg',
};

export const AUDIO_EXT_MIME: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.aac': 'audio/aac',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/opus',
};

export const DOCUMENT_EXT_MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.csv': 'text/csv',
  '.json': 'application/json',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.zip': 'application/zip',
  '.rar': 'application/vnd.rar',
  '.7z': 'application/x-7z-compressed',
};

export const ALL_SUPPORTED_EXT_MIME: Record<string, string> = {
  ...IMAGE_EXT_MIME,
  ...VIDEO_EXT_MIME,
  ...AUDIO_EXT_MIME,
  ...DOCUMENT_EXT_MIME,
};

export function getExtension(filename: string): string {
  return path.extname(filename).toLowerCase();
}

export function isSupportedExtension(ext: string): boolean {
  return Object.prototype.hasOwnProperty.call(ALL_SUPPORTED_EXT_MIME, ext.toLowerCase());
}

export function getMimeFromExtension(ext: string): string | undefined {
  return ALL_SUPPORTED_EXT_MIME[ext.toLowerCase()];
}

export function detectMediaCategory(mimeType: string, filename: string): MediaCategory {
  const ext = getExtension(filename);
  if (IMAGE_EXT_MIME[ext]) return 'image';
  if (VIDEO_EXT_MIME[ext]) return 'video';
  if (AUDIO_EXT_MIME[ext]) return 'audio';
  if (DOCUMENT_EXT_MIME[ext]) return 'document';

  const lowerMime = mimeType.toLowerCase();
  if (lowerMime.startsWith('image/')) return 'image';
  if (lowerMime.startsWith('video/')) return 'video';
  if (lowerMime.startsWith('audio/')) return 'audio';
  return 'document';
}

export function resolveMimeType(providedMime: string | undefined, filename: string): string {
  const ext = getExtension(filename);
  if (ALL_SUPPORTED_EXT_MIME[ext]) {
    return ALL_SUPPORTED_EXT_MIME[ext];
  }
  if (providedMime && providedMime !== 'application/octet-stream') {
    return providedMime;
  }
  return 'application/octet-stream';
}
