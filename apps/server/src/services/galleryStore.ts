import crypto from 'node:crypto';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import type { Album, UserPreferences } from '../types/media.js';
import { readDriveMetadataFile, writeDriveMetadataFile } from './drive.js';
import type { SessionData } from './session.js';

const LEGACY_LOCAL_STORE_FILE = path.join(env.DATA_DIR, 'gallery-data.json');

export interface UserGalleryState {
  favorites: string[];
  recentlyViewed: Record<string, string>;
  albums: Album[];
  preferences: UserPreferences;
}

const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'obsidian',
  gridDensity: 'comfortable',
  defaultView: 'grid',
  defaultSort: 'newest',
  videoAutoplay: false,
};

interface UserCacheEntry {
  state: UserGalleryState;
  driveFileId: string | null;
  writeQueue: Promise<void>;
  viewSyncTimer: NodeJS.Timeout | null;
}

const userCache = new Map<string, UserCacheEntry>();
const pendingLoads = new Map<string, Promise<UserCacheEntry>>();

function normalizeKey(raw: string): string {
  return raw.startsWith('drive:') ? raw.slice('drive:'.length) : raw;
}

function normalizeUserState(raw?: Partial<UserGalleryState> | null): UserGalleryState {
  const favorites = Array.from(new Set((raw?.favorites ?? []).map(normalizeKey)));
  const recentlyViewed: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw?.recentlyViewed ?? {})) {
    if (typeof v === 'string') {
      recentlyViewed[normalizeKey(k)] = v;
    }
  }
  const albums: Album[] = (raw?.albums ?? []).map((a) => ({
    ...a,
    mediaKeys: Array.from(new Set((a.mediaKeys ?? []).map(normalizeKey))),
    coverMediaKey: a.coverMediaKey ? normalizeKey(a.coverMediaKey) : undefined,
  }));

  return {
    favorites,
    recentlyViewed,
    albums,
    preferences: {
      ...DEFAULT_PREFERENCES,
      ...(raw?.preferences ?? {}),
    },
  };
}

function getUserKey(session: SessionData): string {
  return session.user.email.trim().toLowerCase() || 'default';
}

async function readLegacyLocalUserState(emailKey: string): Promise<UserGalleryState | null> {
  try {
    const raw = await fsp.readFile(LEGACY_LOCAL_STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as { users?: Record<string, Partial<UserGalleryState>> };
    const found = parsed?.users?.[emailKey];
    return found ? normalizeUserState(found) : null;
  } catch {
    return null;
  }
}

async function getOrLoadEntry(session: SessionData): Promise<UserCacheEntry> {
  const key = getUserKey(session);
  const cached = userCache.get(key);
  if (cached) return cached;

  const inflight = pendingLoads.get(key);
  if (inflight) return inflight;

  const loadPromise = (async (): Promise<UserCacheEntry> => {
    const { fileId, data } = await readDriveMetadataFile<Partial<UserGalleryState>>(session);

    let state: UserGalleryState;
    let needsInitialWrite = false;

    if (data) {
      state = normalizeUserState(data);
    } else {
      const legacy = await readLegacyLocalUserState(key);
      if (legacy) {
        state = legacy;
        needsInitialWrite = true;
      } else {
        state = normalizeUserState(null);
      }
    }

    const entry: UserCacheEntry = {
      state,
      driveFileId: fileId,
      writeQueue: Promise.resolve(),
      viewSyncTimer: null,
    };

    userCache.set(key, entry);

    if (needsInitialWrite) {
      await persistEntryToDrive(session, entry);
    }

    return entry;
  })().finally(() => {
    pendingLoads.delete(key);
  });

  pendingLoads.set(key, loadPromise);
  return loadPromise;
}

function persistEntryToDrive(session: SessionData, entry: UserCacheEntry): Promise<void> {
  const snapshot = JSON.stringify(entry.state, null, 2);
  entry.writeQueue = entry.writeQueue.then(async () => {
    const updatedId = await writeDriveMetadataFile(session, snapshot, entry.driveFileId);
    entry.driveFileId = updatedId;
  });
  return entry.writeQueue;
}

export function clearUserGalleryCache(email: string): void {
  const key = email.trim().toLowerCase() || 'default';
  const entry = userCache.get(key);
  if (entry?.viewSyncTimer) {
    clearTimeout(entry.viewSyncTimer);
  }
  userCache.delete(key);
}

export async function getUserGalleryState(session: SessionData): Promise<UserGalleryState> {
  const entry = await getOrLoadEntry(session);
  return entry.state;
}

export async function toggleFavorite(
  session: SessionData,
  rawKey: string,
  favorite?: boolean
): Promise<boolean> {
  const mediaKey = normalizeKey(rawKey);
  const entry = await getOrLoadEntry(session);
  const idx = entry.state.favorites.indexOf(mediaKey);
  const shouldBeFav = favorite !== undefined ? favorite : idx === -1;

  if (shouldBeFav && idx === -1) {
    entry.state.favorites.push(mediaKey);
  } else if (!shouldBeFav && idx !== -1) {
    entry.state.favorites.splice(idx, 1);
  }

  await persistEntryToDrive(session, entry);
  return shouldBeFav;
}

export async function bulkSetFavorites(
  session: SessionData,
  rawKeys: string[],
  favorite: boolean
): Promise<string[]> {
  const entry = await getOrLoadEntry(session);
  const set = new Set(entry.state.favorites);
  for (const raw of rawKeys) {
    const key = normalizeKey(raw);
    if (favorite) set.add(key);
    else set.delete(key);
  }
  entry.state.favorites = Array.from(set);
  await persistEntryToDrive(session, entry);
  return entry.state.favorites;
}

export async function recordMediaView(session: SessionData, rawKey: string): Promise<string> {
  const mediaKey = normalizeKey(rawKey);
  const entry = await getOrLoadEntry(session);
  const now = new Date().toISOString();
  entry.state.recentlyViewed[mediaKey] = now;

  const entries = Object.entries(entry.state.recentlyViewed);
  if (entries.length > 500) {
    entries.sort((a, b) => Date.parse(b[1]) - Date.parse(a[1]));
    entry.state.recentlyViewed = Object.fromEntries(entries.slice(0, 500));
  }

  // Debounce Drive writes for view tracking so rapid navigation stays fast
  if (entry.viewSyncTimer) {
    clearTimeout(entry.viewSyncTimer);
  }
  entry.viewSyncTimer = setTimeout(() => {
    entry.viewSyncTimer = null;
    persistEntryToDrive(session, entry).catch((err) => {
      console.error('[STORE] Failed to sync view history to Drive:', err);
    });
  }, 1500);
  entry.viewSyncTimer.unref();

  return now;
}

export async function cleanupDeletedMedia(
  session: SessionData,
  rawKeys: string[]
): Promise<void> {
  const entry = await getOrLoadEntry(session);
  const removed = new Set(rawKeys.map(normalizeKey));
  entry.state.favorites = entry.state.favorites.filter((k) => !removed.has(k));
  for (const k of removed) {
    delete entry.state.recentlyViewed[k];
  }
  for (const album of entry.state.albums) {
    album.mediaKeys = album.mediaKeys.filter((k) => !removed.has(k));
    if (album.coverMediaKey && removed.has(album.coverMediaKey)) {
      album.coverMediaKey = album.mediaKeys[0];
    }
  }
  await persistEntryToDrive(session, entry);
}

export async function listAlbums(session: SessionData): Promise<Album[]> {
  const entry = await getOrLoadEntry(session);
  return entry.state.albums;
}

export async function createAlbum(
  session: SessionData,
  name: string,
  description?: string,
  rawKeys: string[] = []
): Promise<Album> {
  const entry = await getOrLoadEntry(session);
  const now = new Date().toISOString();
  const uniqueKeys = Array.from(new Set(rawKeys.map(normalizeKey)));
  const album: Album = {
    id: crypto.randomBytes(8).toString('hex'),
    name: name.trim(),
    description: description?.trim() || undefined,
    coverMediaKey: uniqueKeys[0],
    mediaKeys: uniqueKeys,
    createdAt: now,
    updatedAt: now,
  };
  entry.state.albums.unshift(album);
  await persistEntryToDrive(session, entry);
  return album;
}

export async function updateAlbum(
  session: SessionData,
  albumId: string,
  updates: { name?: string; description?: string; coverMediaKey?: string | null }
): Promise<Album | null> {
  const entry = await getOrLoadEntry(session);
  const album = entry.state.albums.find((a) => a.id === albumId);
  if (!album) return null;

  if (updates.name !== undefined) {
    album.name = updates.name.trim();
  }
  if (updates.description !== undefined) {
    album.description = updates.description.trim() || undefined;
  }
  if (updates.coverMediaKey !== undefined) {
    album.coverMediaKey = updates.coverMediaKey
      ? normalizeKey(updates.coverMediaKey)
      : undefined;
  }
  album.updatedAt = new Date().toISOString();
  await persistEntryToDrive(session, entry);
  return album;
}

export async function deleteAlbum(session: SessionData, albumId: string): Promise<boolean> {
  const entry = await getOrLoadEntry(session);
  const before = entry.state.albums.length;
  entry.state.albums = entry.state.albums.filter((a) => a.id !== albumId);
  if (entry.state.albums.length === before) return false;
  await persistEntryToDrive(session, entry);
  return true;
}

export async function addMediaToAlbum(
  session: SessionData,
  albumId: string,
  rawKeys: string[]
): Promise<Album | null> {
  const entry = await getOrLoadEntry(session);
  const album = entry.state.albums.find((a) => a.id === albumId);
  if (!album) return null;

  const merged = new Set([...album.mediaKeys, ...rawKeys.map(normalizeKey)]);
  album.mediaKeys = Array.from(merged);
  if (!album.coverMediaKey && album.mediaKeys.length > 0) {
    album.coverMediaKey = album.mediaKeys[0];
  }
  album.updatedAt = new Date().toISOString();
  await persistEntryToDrive(session, entry);
  return album;
}

export async function removeMediaFromAlbum(
  session: SessionData,
  albumId: string,
  rawKeys: string[]
): Promise<Album | null> {
  const entry = await getOrLoadEntry(session);
  const album = entry.state.albums.find((a) => a.id === albumId);
  if (!album) return null;

  const toRemove = new Set(rawKeys.map(normalizeKey));
  album.mediaKeys = album.mediaKeys.filter((k) => !toRemove.has(k));
  if (album.coverMediaKey && toRemove.has(album.coverMediaKey)) {
    album.coverMediaKey = album.mediaKeys[0];
  }
  album.updatedAt = new Date().toISOString();
  await persistEntryToDrive(session, entry);
  return album;
}

export async function getPreferences(session: SessionData): Promise<UserPreferences> {
  const entry = await getOrLoadEntry(session);
  return entry.state.preferences;
}

export async function updatePreferences(
  session: SessionData,
  partial: Partial<UserPreferences>
): Promise<UserPreferences> {
  const entry = await getOrLoadEntry(session);
  entry.state.preferences = {
    ...entry.state.preferences,
    ...partial,
  };
  await persistEntryToDrive(session, entry);
  return entry.state.preferences;
}
