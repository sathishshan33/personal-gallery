export type MediaCategory = 'image' | 'video' | 'audio' | 'document';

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
  defaultView: 'grid' | 'list';
  defaultSort: 'newest' | 'oldest' | 'name' | 'size' | 'duration';
  videoAutoplay: boolean;
}

// Legacy aliases
export type VideoSource = 'drive';
export type VideoItem = MediaItem;
