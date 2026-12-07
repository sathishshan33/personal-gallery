export type MediaCategory = 'image' | 'video' | 'audio' | 'document';

export type NavSection =
  | 'gallery'
  | 'photos'
  | 'videos'
  | 'audio'
  | 'documents'
  | 'favorites'
  | 'recent'
  | 'albums'
  | 'storage'
  | 'settings';

export type SortOption = 'newest' | 'oldest' | 'name' | 'size' | 'duration';
export type ViewMode = 'grid' | 'list';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  picture?: string;
}

export interface AuthState {
  authenticated: boolean;
  googleConfigured: boolean;
  user?: UserProfile;
}

export interface MediaItem {
  id: string;
  name: string;
  mimeType: string;
  extension: string;
  category: MediaCategory;
  size: number;
  createdTime: string;
  modifiedTime: string;
  hasThumbnail: boolean;
  durationMillis?: number;
  width?: number;
  height?: number;
  isFavorite?: boolean;
  albumIds?: string[];
  lastViewedAt?: string;
}

export interface Album {
  id: string;
  name: string;
  description?: string;
  coverMediaKey?: string;
  mediaKeys: string[];
  createdAt: string;
  updatedAt: string;
}

export interface UserPreferences {
  theme: 'obsidian' | 'midnight' | 'graphite';
  gridDensity: 'compact' | 'comfortable' | 'spacious';
  defaultView: ViewMode;
  defaultSort: SortOption;
  videoAutoplay: boolean;
}

export interface StorageStats {
  drive: {
    limit: number | null;
    usage: number | null;
  } | null;
  maxUploadMb: number;
}

export function mediaKey(item: Pick<MediaItem, 'id'>): string {
  return item.id;
}
