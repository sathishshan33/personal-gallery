import { useEffect, useRef, useState } from 'react';
import { useWindowVirtualizer } from '@tanstack/react-virtual';
import {
  Check,
  Download,
  FileText,
  Film,
  FolderPlus,
  Heart,
  Image as ImageIcon,
  Music,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { mediaThumbnailUrl } from '../api';
import {
  mediaKey,
  type MediaItem,
  type UserPreferences,
  type ViewMode,
} from '../types';
import { formatBytes, formatDate, formatDuration } from '../utils/format';
import { MediaCard } from './MediaCard';
import { Button } from './ui/Button';
import { Tooltip } from './ui/Tooltip';

interface MediaGalleryProps {
  items: MediaItem[];
  loading: boolean;
  viewMode: ViewMode;
  density: UserPreferences['gridDensity'];
  selectionMode: boolean;
  selectedKeys: Set<string>;
  searchActive: boolean;
  emptyTitle: string;
  emptyDescription: string;
  onOpenItem: (item: MediaItem) => void;
  onToggleSelect: (item: MediaItem) => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onToggleFavorite: (item: MediaItem) => void;
  onAddSingleToAlbum?: (item: MediaItem) => void;
  onDeleteSingle?: (item: MediaItem) => void;
  onBulkFavorite: (favorite: boolean) => void;
  onBulkAddToAlbum: () => void;
  onBulkDownload: () => void;
  onBulkDelete: () => void;
  onOpenUpload: () => void;
  onClearSearch?: () => void;
}

function getColumnCount(width: number, density: UserPreferences['gridDensity']): number {
  if (width < 520) return density === 'compact' ? 3 : 2;
  if (width < 820) return density === 'compact' ? 4 : 3;
  if (width < 1180) return density === 'compact' ? 5 : density === 'spacious' ? 3 : 4;
  if (width < 1560) return density === 'compact' ? 6 : density === 'spacious' ? 4 : 5;
  return density === 'compact' ? 7 : density === 'spacious' ? 5 : 6;
}

export function MediaGallery({
  items,
  loading,
  viewMode,
  density,
  selectionMode,
  selectedKeys,
  searchActive,
  emptyTitle,
  emptyDescription,
  onOpenItem,
  onToggleSelect,
  onSelectAll,
  onClearSelection,
  onToggleFavorite,
  onAddSingleToAlbum,
  onDeleteSingle,
  onBulkFavorite,
  onBulkAddToAlbum,
  onBulkDownload,
  onBulkDelete,
  onOpenUpload,
  onClearSearch,
}: MediaGalleryProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(1200);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setContainerWidth(el.clientWidth || 1200);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const cols = viewMode === 'list' ? 1 : getColumnCount(containerWidth, density);
  const gap = density === 'compact' ? 8 : density === 'spacious' ? 16 : 12;
  const rowCount = Math.ceil(items.length / cols);

  const estimatedRowHeight =
    viewMode === 'list'
      ? 56
      : Math.max(120, Math.round(((containerWidth - gap * (cols - 1)) / cols) * 0.75) + gap);

  const virtualizer = useWindowVirtualizer({
    count: rowCount,
    estimateSize: () => estimatedRowHeight,
    overscan: 4,
  });

  if (loading && items.length === 0) {
    return (
      <div
        ref={containerRef}
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
      >
        {Array.from({ length: 15 }).map((_, idx) => (
          <div
            key={idx}
            className="aspect-[4/3] animate-pulse rounded-[6px] bg-white/[0.04]"
          />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div
        ref={containerRef}
        className="flex flex-col items-center justify-center rounded-[10px] border border-[var(--border-subtle)] bg-white/[0.02] px-6 py-20 text-center"
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-[8px] bg-white/[0.05] text-sky-400">
          <ImageIcon className="h-5 w-5" />
        </div>
        <h2 className="mt-4 text-sm font-semibold text-white">{emptyTitle}</h2>
        <p className="mt-1 max-w-sm text-[13px] text-zinc-400">{emptyDescription}</p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          {searchActive && onClearSearch && (
            <Button variant="secondary" onClick={onClearSearch}>
              Clear search
            </Button>
          )}
          <Button variant="primary" onClick={onOpenUpload}>
            <Upload className="h-3.5 w-3.5" />
            Upload Media
          </Button>
        </div>
      </div>
    );
  }

  const virtualRows = virtualizer.getVirtualItems();

  return (
    <div ref={containerRef} className="relative pb-24">
      <div
        style={{
          height: `${virtualizer.getTotalSize()}px`,
          width: '100%',
          position: 'relative',
        }}
      >
        {virtualRows.map((virtualRow) => {
          const startIdx = virtualRow.index * cols;
          const rowItems = items.slice(startIdx, startIdx + cols);

          if (viewMode === 'list') {
            const item = rowItems[0];
            if (!item) return null;
            const key = mediaKey(item);
            const isSelected = selectedKeys.has(key);
            const duration = formatDuration(item.durationMillis);

            return (
              <div
                key={virtualRow.key}
                data-index={virtualRow.index}
                ref={virtualizer.measureElement}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  transform: `translateY(${virtualRow.start}px)`,
                }}
                className="pb-1"
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => (selectionMode ? onToggleSelect(item) : onOpenItem(item))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      if (selectionMode) onToggleSelect(item);
                      else onOpenItem(item);
                    }
                  }}
                  className={`flex items-center gap-3 rounded-[6px] border px-3 py-1.5 transition-colors duration-150 cursor-pointer ${
                    isSelected
                      ? 'border-sky-500/60 bg-sky-500/10'
                      : 'border-[var(--border-subtle)] bg-white/[0.02] hover:bg-white/[0.05]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleSelect(item);
                    }}
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors ${
                      isSelected
                        ? 'border-sky-400 bg-sky-500 text-zinc-950'
                        : 'border-white/25 text-transparent hover:border-white/50'
                    }`}
                  >
                    <Check className="h-2.5 w-2.5 stroke-[2.5]" />
                  </button>

                  <div className="h-9 w-12 shrink-0 overflow-hidden rounded-[4px] bg-zinc-900 flex items-center justify-center">
                    {item.hasThumbnail ? (
                      <img
                        src={mediaThumbnailUrl(item.id)}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : item.category === 'audio' ? (
                      <Music className="h-4 w-4 text-rose-400" />
                    ) : item.category === 'video' ? (
                      <Film className="h-4 w-4 text-sky-400" />
                    ) : (
                      <FileText className="h-4 w-4 text-amber-400" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-zinc-100">{item.name}</p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                      <span className="uppercase">{item.extension.replace('.', '') || item.category}</span>
                      {item.width && item.height && (
                        <span className="tabular-nums">
                          {item.width}x{item.height}
                        </span>
                      )}
                      {duration && <span className="tabular-nums">{duration}</span>}
                    </div>
                  </div>

                  <div className="hidden sm:flex items-center gap-4 text-xs text-zinc-400 tabular-nums">
                    <span className="w-16 text-right">{formatBytes(item.size)}</span>
                    <span className="w-24 text-right">{formatDate(item.createdTime)}</span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(item);
                    }}
                    className="rounded-[5px] p-1.5 text-zinc-400 hover:bg-white/[0.08] hover:text-rose-400"
                    aria-label="Toggle favorite"
                  >
                    <Heart
                      className={`h-3.5 w-3.5 ${
                        item.isFavorite ? 'fill-rose-400 text-rose-400' : ''
                      }`}
                    />
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div
              key={virtualRow.key}
              data-index={virtualRow.index}
              ref={virtualizer.measureElement}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                transform: `translateY(${virtualRow.start}px)`,
                display: 'grid',
                gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                gap: `${gap}px`,
                paddingBottom: `${gap}px`,
              }}
            >
              {rowItems.map((item) => {
                const key = mediaKey(item);
                return (
                  <MediaCard
                    key={key}
                    item={item}
                    selected={selectedKeys.has(key)}
                    selectionMode={selectionMode}
                    onOpen={onOpenItem}
                    onToggleSelect={onToggleSelect}
                    onToggleFavorite={onToggleFavorite}
                    onAddToAlbum={onAddSingleToAlbum}
                    onDelete={onDeleteSingle}
                  />
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Floating Bulk Action Bar */}
      {selectedKeys.size > 0 && (
        <div className="fixed bottom-16 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-popover)]/95 px-3 py-2 shadow-[var(--shadow-popover)] backdrop-blur-xl md:bottom-5">
          <span className="px-1.5 text-xs font-medium tabular-nums text-white">
            {selectedKeys.size} selected
          </span>
          <Button variant="ghost" size="sm" onClick={onSelectAll}>
            Select all
          </Button>
          <div className="mx-0.5 h-4 w-px bg-white/10" />
          <Tooltip content="Favorite selected">
            <Button variant="ghost" size="icon" onClick={() => onBulkFavorite(true)}>
              <Heart className="h-3.5 w-3.5" />
            </Button>
          </Tooltip>
          <Tooltip content="Add to album">
            <Button variant="ghost" size="icon" onClick={onBulkAddToAlbum}>
              <FolderPlus className="h-3.5 w-3.5" />
            </Button>
          </Tooltip>
          <Tooltip content="Download ZIP">
            <Button variant="ghost" size="icon" onClick={onBulkDownload}>
              <Download className="h-3.5 w-3.5" />
            </Button>
          </Tooltip>
          <Tooltip content="Delete selected">
            <Button
              variant="ghost"
              size="icon"
              onClick={onBulkDelete}
              className="text-rose-400 hover:bg-rose-500/15 hover:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </Tooltip>
          <Tooltip content="Clear selection">
            <Button variant="ghost" size="icon" onClick={onClearSelection}>
              <X className="h-3.5 w-3.5" />
            </Button>
          </Tooltip>
        </div>
      )}
    </div>
  );
}
