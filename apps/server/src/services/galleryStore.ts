import crypto from 'node:crypto';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import type { Album, UserPreferences } from '../types/media.js';

const STORE_DIR = env.DATA_DIR;
const STORE_FILE = path.join(STORE_DIR, 'gallery-data.json');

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

interface StoreData {
  users: Record<string, UserGalleryState>;
}

let store: StoreData = { users: {} };
let loaded = false;
let writeQueue: Promise<void> = Promise.resolve();

function normalizeKey(raw: string): string {
  return raw.startsWith('drive:') ? raw.slice('drive:'.length) : raw;
}

async function loadStore(): Promise<void> {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await fsp.readFile(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as StoreData;
    if (parsed && typeof parsed === 'object' && parsed.users) {
      store = parsed;
      // Safely normalize legacy drive:<id> keys to <id> without touching local: entries
      for (const userState of Object.values(store.users)) {
        userState.favorites = Array.from(
          new Set((userState.favorites ?? []).map(normalizeKey))
        );
        const migratedViews: Record<string, string> = {};
        for (const [k, v] of Object.entries(userState.recentlyViewed ?? {})) {
          migratedViews[normalizeKey(k)] = v;
        }
        userState.recentlyViewed = migratedViews;
        for (const album of userState.albums ?? []) {
          album.mediaKeys = Array.from(new Set((album.mediaKeys ?? []).map(normalizeKey)));
          if (album.coverMediaKey) {
            album.coverMediaKey = normalizeKey(album.coverMediaKey);
          }
        }
      }
    }
  } catch {
    store = { users: {} };
  }
}

function persistStore(): Promise<void> {
  writeQueue = writeQueue.then(async () => {
    await fsp.mkdir(STORE_DIR, { recursive: true });
    const tmp = `${STORE_FILE}.tmp`;
    await fsp.writeFile(tmp, JSON.stringify(store, null, 2), 'utf8');
    await fsp.rename(tmp, STORE_FILE);
  });
  return writeQueue;
}

function getUserKey(email: string): string {
  return email.trim().toLowerCase() || 'default';
}

async function getOrCreateUserState(email: string): Promise<UserGalleryState> {
  await loadStore();
  const key = getUserKey(email);
  if (!store.users[key]) {
    store.users[key] = {
      favorites: [],
      recentlyViewed: {},
      albums: [],
      preferences: { ...DEFAULT_PREFERENCES },
    };
  } else {
    store.users[key].preferences = {
      ...DEFAULT_PREFERENCES,
      ...store.users[key].preferences,
    };
  }
  return store.users[key];
}

export async function getUserGalleryState(email: string): Promise<UserGalleryState> {
  return getOrCreateUserState(email);
}

export async function toggleFavorite(
  email: string,
  rawKey: string,
  favorite?: boolean
): Promise<boolean> {
  const mediaKey = normalizeKey(rawKey);
  const state = await getOrCreateUserState(email);
  const idx = state.favorites.indexOf(mediaKey);
  const shouldBeFav = favorite !== undefined ? favorite : idx === -1;

  if (shouldBeFav && idx === -1) {
    state.favorites.push(mediaKey);
  } else if (!shouldBeFav && idx !== -1) {
    state.favorites.splice(idx, 1);
  }

  await persistStore();
  return shouldBeFav;
}

export async function bulkSetFavorites(
  email: string,
  rawKeys: string[],
  favorite: boolean
): Promise<string[]> {
  const state = await getOrCreateUserState(email);
  const set = new Set(state.favorites);
  for (const raw of rawKeys) {
    const key = normalizeKey(raw);
    if (favorite) set.add(key);
    else set.delete(key);
  }
  state.favorites = Array.from(set);
  await persistStore();
  return state.favorites;
}

export async function recordMediaView(email: string, rawKey: string): Promise<string> {
  const mediaKey = normalizeKey(rawKey);
  const state = await getOrCreateUserState(email);
  const now = new Date().toISOString();
  state.recentlyViewed[mediaKey] = now;

  const entries = Object.entries(state.recentlyViewed);
  if (entries.length > 500) {
    entries.sort((a, b) => Date.parse(b[1]) - Date.parse(a[1]));
    state.recentlyViewed = Object.fromEntries(entries.slice(0, 500));
  }

  await persistStore();
  return now;
}

export async function cleanupDeletedMedia(email: string, rawKeys: string[]): Promise<void> {
  const state = await getOrCreateUserState(email);
  const removed = new Set(rawKeys.map(normalizeKey));
  state.favorites = state.favorites.filter((k) => !removed.has(k));
  for (const k of removed) {
    delete state.recentlyViewed[k];
  }
  for (const album of state.albums) {
    album.mediaKeys = album.mediaKeys.filter((k) => !removed.has(k));
    if (album.coverMediaKey && removed.has(album.coverMediaKey)) {
      album.coverMediaKey = album.mediaKeys[0];
    }
  }
  await persistStore();
}

export async function listAlbums(email: string): Promise<Album[]> {
  const state = await getOrCreateUserState(email);
  return state.albums;
}

export async function createAlbum(
  email: string,
  name: string,
  description?: string,
  rawKeys: string[] = []
): Promise<Album> {
  const state = await getOrCreateUserState(email);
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
  state.albums.unshift(album);
  await persistStore();
  return album;
}

export async function updateAlbum(
  email: string,
  albumId: string,
  updates: { name?: string; description?: string; coverMediaKey?: string | null }
): Promise<Album | null> {
  const state = await getOrCreateUserState(email);
  const album = state.albums.find((a) => a.id === albumId);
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
  await persistStore();
  return album;
}

export async function deleteAlbum(email: string, albumId: string): Promise<boolean> {
  const state = await getOrCreateUserState(email);
  const before = state.albums.length;
  state.albums = state.albums.filter((a) => a.id !== albumId);
  if (state.albums.length === before) return false;
  await persistStore();
  return true;
}

export async function addMediaToAlbum(
  email: string,
  albumId: string,
  rawKeys: string[]
): Promise<Album | null> {
  const state = await getOrCreateUserState(email);
  const album = state.albums.find((a) => a.id === albumId);
  if (!album) return null;

  const merged = new Set([...album.mediaKeys, ...rawKeys.map(normalizeKey)]);
  album.mediaKeys = Array.from(merged);
  if (!album.coverMediaKey && album.mediaKeys.length > 0) {
    album.coverMediaKey = album.mediaKeys[0];
  }
  album.updatedAt = new Date().toISOString();
  await persistStore();
  return album;
}

export async function removeMediaFromAlbum(
  email: string,
  albumId: string,
  rawKeys: string[]
): Promise<Album | null> {
  const state = await getOrCreateUserState(email);
  const album = state.albums.find((a) => a.id === albumId);
  if (!album) return null;

  const toRemove = new Set(rawKeys.map(normalizeKey));
  album.mediaKeys = album.mediaKeys.filter((k) => !toRemove.has(k));
  if (album.coverMediaKey && toRemove.has(album.coverMediaKey)) {
    album.coverMediaKey = album.mediaKeys[0];
  }
  album.updatedAt = new Date().toISOString();
  await persistStore();
  return album;
}

export async function getPreferences(email: string): Promise<UserPreferences> {
  const state = await getOrCreateUserState(email);
  return state.preferences;
}

export async function updatePreferences(
  email: string,
  partial: Partial<UserPreferences>
): Promise<UserPreferences> {
  const state = await getOrCreateUserState(email);
  state.preferences = {
    ...state.preferences,
    ...partial,
  };
  await persistStore();
  return state.preferences;
}
