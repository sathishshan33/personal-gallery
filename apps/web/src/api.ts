import type {
  Album,
  AuthState,
  MediaItem,
  StorageStats,
  UserPreferences,
} from './types';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export function mediaStreamUrl(
  id: string,
  options?: { download?: boolean }
): string {
  const qs = options?.download ? '?download=1' : '';
  return apiUrl(`/api/media/stream/${encodeURIComponent(id)}${qs}`);
}

export function mediaThumbnailUrl(id: string): string {
  return apiUrl(`/api/media/thumbnail/${encodeURIComponent(id)}`);
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(apiUrl(path), {
    ...init,
    credentials: 'include',
    headers: {
      ...(init?.body && !(init.body instanceof FormData)
        ? { 'Content-Type': 'application/json' }
        : {}),
      ...init?.headers,
    },
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      // Ignore JSON parse failure
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

export async function fetchAuthState(): Promise<AuthState> {
  const res = await fetch(apiUrl('/api/auth/me'), {
    credentials: 'include',
  });
  if (res.status === 401) {
    const data = (await res.json().catch(() => ({}))) as { googleConfigured?: boolean };
    return {
      authenticated: false,
      googleConfigured: data.googleConfigured ?? true,
    };
  }
  if (!res.ok) {
    throw new Error('Failed to check authentication state');
  }
  return (await res.json()) as AuthState;
}

export async function logout(): Promise<void> {
  await requestJson<{ ok: boolean }>('/api/auth/logout', {
    method: 'POST',
  });
}

export async function fetchMedia(): Promise<{
  items: MediaItem[];
  errors: { source: string; message: string }[];
}> {
  return requestJson('/api/media');
}

export async function fetchStorageStats(): Promise<StorageStats> {
  return requestJson('/api/media/storage');
}

export async function deleteMedia(id: string): Promise<void> {
  await requestJson<{ ok: boolean }>(`/api/media/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function bulkDeleteMedia(
  ids: string[]
): Promise<{ deletedKeys: string[]; failedKeys: string[] }> {
  return requestJson('/api/media/bulk-delete', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  });
}

export async function bulkDownloadMedia(ids: string[]): Promise<void> {
  const res = await fetch(apiUrl('/api/media/bulk-download'), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
  });
  if (!res.ok) {
    throw new Error('Failed to download selected files');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `personal-gallery-${new Date().toISOString().slice(0, 10)}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function toggleFavorite(key: string, favorite?: boolean): Promise<boolean> {
  const data = await requestJson<{ isFavorite: boolean }>('/api/media/favorite', {
    method: 'POST',
    body: JSON.stringify({ key, favorite }),
  });
  return data.isFavorite;
}

export async function bulkSetFavorites(keys: string[], favorite: boolean): Promise<string[]> {
  const data = await requestJson<{ favorites: string[] }>('/api/media/bulk-favorite', {
    method: 'POST',
    body: JSON.stringify({ keys, favorite }),
  });
  return data.favorites;
}

export async function recordMediaView(key: string): Promise<string> {
  const data = await requestJson<{ lastViewedAt: string }>('/api/media/view', {
    method: 'POST',
    body: JSON.stringify({ key }),
  });
  return data.lastViewedAt;
}

export interface UploadHandle {
  promise: Promise<MediaItem>;
  abort: () => void;
}

export function uploadMedia(
  file: File,
  onProgress: (percent: number) => void
): UploadHandle {
  const xhr = new XMLHttpRequest();

  const promise = new Promise<MediaItem>((resolve, reject) => {
    xhr.open('POST', apiUrl('/api/media/upload'));
    xhr.withCredentials = true;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        const percent = Math.round((event.loaded / event.total) * 100);
        onProgress(percent);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const parsed = JSON.parse(xhr.responseText) as { item: MediaItem };
          resolve(parsed.item);
        } catch {
          reject(new Error('Invalid server response'));
        }
      } else {
        try {
          const parsed = JSON.parse(xhr.responseText) as { error?: string };
          reject(new Error(parsed.error || `Upload failed (${xhr.status})`));
        } catch {
          reject(new Error(`Upload failed (${xhr.status})`));
        }
      }
    };

    xhr.onerror = () => reject(new Error('Network error during upload'));
    xhr.onabort = () => reject(new Error('Upload cancelled'));

    const formData = new FormData();
    formData.append('file', file);
    xhr.send(formData);
  });

  return {
    promise,
    abort: () => xhr.abort(),
  };
}

// Albums API
export async function fetchAlbums(): Promise<Album[]> {
  const data = await requestJson<{ albums: Album[] }>('/api/albums');
  return data.albums;
}

export async function createAlbum(
  name: string,
  description?: string,
  mediaKeys?: string[]
): Promise<Album> {
  const data = await requestJson<{ album: Album }>('/api/albums', {
    method: 'POST',
    body: JSON.stringify({ name, description, mediaKeys }),
  });
  return data.album;
}

export async function updateAlbum(
  id: string,
  updates: { name?: string; description?: string; coverMediaKey?: string | null }
): Promise<Album> {
  const data = await requestJson<{ album: Album }>(`/api/albums/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  return data.album;
}

export async function deleteAlbum(id: string): Promise<void> {
  await requestJson<{ ok: boolean }>(`/api/albums/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function addMediaToAlbum(albumId: string, mediaKeys: string[]): Promise<Album> {
  const data = await requestJson<{ album: Album }>(
    `/api/albums/${encodeURIComponent(albumId)}/items`,
    {
      method: 'POST',
      body: JSON.stringify({ mediaKeys }),
    }
  );
  return data.album;
}

export async function removeMediaFromAlbum(albumId: string, mediaKeys: string[]): Promise<Album> {
  const data = await requestJson<{ album: Album }>(
    `/api/albums/${encodeURIComponent(albumId)}/items`,
    {
      method: 'DELETE',
      body: JSON.stringify({ mediaKeys }),
    }
  );
  return data.album;
}

// Preferences API
export async function fetchPreferences(): Promise<UserPreferences> {
  const data = await requestJson<{ preferences: UserPreferences }>('/api/preferences');
  return data.preferences;
}

export async function updatePreferences(
  partial: Partial<UserPreferences>
): Promise<UserPreferences> {
  const data = await requestJson<{ preferences: UserPreferences }>('/api/preferences', {
    method: 'PATCH',
    body: JSON.stringify(partial),
  });
  return data.preferences;
}
