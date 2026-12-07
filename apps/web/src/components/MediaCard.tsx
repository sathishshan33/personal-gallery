import { useState } from 'react';
import {
  Check,
  Download,
  ExternalLink,
  FileText,
  Film,
  FolderPlus,
  Heart,
  Image as ImageIcon,
  Music,
  Play,
  Trash2,
} from 'lucide-react';
import { mediaStreamUrl, mediaThumbnailUrl } from '../api';
import { mediaKey, type MediaItem } from '../types';
import { formatBytes, formatDuration } from '../utils/format';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from './ui/ContextMenu';

interface MediaCardProps {
  item: MediaItem;
  selected: boolean;
  selectionMode: boolean;
  onOpen: (item: MediaItem) => void;
  onToggleSelect: (item: MediaItem) => void;
  onToggleFavorite: (item: MediaItem) => void;
  onAddToAlbum?: (item: MediaItem) => void;
  onDelete?: (item: MediaItem) => void;
}

export function MediaCard({
  item,
  selected,
  selectionMode,
  onOpen,
  onToggleSelect,
  onToggleFavorite,
  onAddToAlbum,
  onDelete,
}: MediaCardProps) {
  const [thumbFailed, setThumbFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const duration = formatDuration(item.durationMillis);
  const key = mediaKey(item);
  const showThumb = item.hasThumbnail && !thumbFailed;

  function handleCardClick() {
    if (selectionMode) {
      onToggleSelect(item);
    } else {
      onOpen(item);
    }
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          role="button"
          tabIndex={0}
          onClick={handleCardClick}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleCardClick();
            }
          }}
          className={`group relative aspect-[4/3] w-full cursor-pointer overflow-hidden rounded-[6px] bg-zinc-900 outline-none transition-all duration-150 focus-visible:ring-2 focus-visible:ring-sky-400 ${
            selected
              ? 'ring-2 ring-sky-400 ring-offset-2 ring-offset-[var(--bg-app)]'
              : ''
          }`}
        >
          {/* Thumbnail or Category Surface */}
          {showThumb ? (
            <>
              {!loaded && <div className="absolute inset-0 animate-pulse bg-zinc-800/60" />}
              <img
                src={mediaThumbnailUrl(item.id)}
                alt={item.name}
                loading="lazy"
                decoding="async"
                onLoad={() => setLoaded(true)}
                onError={() => setThumbFailed(true)}
                className={`h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02] ${
                  loaded ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </>
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-[var(--bg-elevated)] p-4 text-center">
              {item.category === 'video' && <Film className="h-7 w-7 text-sky-400/80" />}
              {item.category === 'image' && <ImageIcon className="h-7 w-7 text-emerald-400/80" />}
              {item.category === 'audio' && (
                <div className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-rose-500/15 text-rose-400">
                  <Music className="h-5 w-5" />
                </div>
              )}
              {item.category === 'document' && (
                <div className="flex flex-col items-center gap-1.5">
                  <FileText className="h-7 w-7 text-amber-400/85" />
                  <span className="rounded-[4px] bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-zinc-300">
                    {item.extension.replace('.', '') || 'FILE'}
                  </span>
                </div>
              )}
              <p className="mt-2 max-w-full truncate text-xs font-medium text-zinc-300">
                {item.name}
              </p>
            </div>
          )}

          {/* Subtle Hover Scrim */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25 opacity-0 transition-opacity duration-150 group-hover:opacity-100" />

          {/* Top Left: Selection Checkbox */}
          <button
            type="button"
            aria-label={selected ? 'Deselect item' : 'Select item'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect(item);
            }}
            className={`absolute left-2 top-2 flex h-5 w-5 items-center justify-center rounded-[5px] border transition-all duration-150 ${
              selected
                ? 'border-sky-400 bg-sky-500 text-zinc-950 opacity-100'
                : selectionMode
                  ? 'border-white/50 bg-black/55 text-transparent opacity-100 hover:border-white'
                  : 'border-white/40 bg-black/50 text-transparent opacity-0 group-hover:opacity-100 hover:border-white'
            }`}
          >
            <Check className="h-3 w-3 stroke-[2.5]" />
          </button>

          {/* Top Right: Favorite */}
          <button
            type="button"
            aria-label={item.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(item);
            }}
            className={`absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-[5px] backdrop-blur-sm transition-all duration-150 ${
              item.isFavorite
                ? 'bg-black/60 text-rose-400 opacity-100'
                : 'bg-black/45 text-white/80 opacity-0 group-hover:opacity-100 hover:text-rose-400'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${item.isFavorite ? 'fill-rose-400' : ''}`} />
          </button>

          {/* Center Play Indicator for Videos */}
          {item.category === 'video' && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white/95 backdrop-blur-sm transition-transform duration-150 group-hover:scale-105">
                <Play className="ml-0.5 h-4 w-4 fill-white" />
              </div>
            </div>
          )}

          {/* Bottom Right: Duration or Format */}
          {(duration || item.category === 'audio') && (
            <div className="pointer-events-none absolute bottom-2 right-2 rounded-[4px] bg-black/75 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-white">
              {duration ?? item.extension.replace('.', '').toUpperCase()}
            </div>
          )}

          {/* Bottom Left: Hover Metadata */}
          <div className="pointer-events-none absolute inset-x-2 bottom-2 flex items-center gap-1.5 pr-12 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
            <span className="truncate text-xs font-medium text-white drop-shadow">
              {item.name}
            </span>
            <span className="shrink-0 text-[10px] text-zinc-300 tabular-nums">
              {formatBytes(item.size)}
            </span>
          </div>

          <span className="sr-only">{key}</span>
        </div>
      </ContextMenuTrigger>

      <ContextMenuContent>
        <ContextMenuItem
          icon={<ExternalLink className="h-3.5 w-3.5" />}
          onSelect={() => onOpen(item)}
        >
          Open
        </ContextMenuItem>
        <ContextMenuItem
          icon={
            <Heart
              className={`h-3.5 w-3.5 ${item.isFavorite ? 'fill-rose-400 text-rose-400' : ''}`}
            />
          }
          onSelect={() => onToggleFavorite(item)}
        >
          {item.isFavorite ? 'Remove favorite' : 'Favorite'}
        </ContextMenuItem>
        {onAddToAlbum && (
          <ContextMenuItem
            icon={<FolderPlus className="h-3.5 w-3.5" />}
            onSelect={() => onAddToAlbum(item)}
          >
            Add to album
          </ContextMenuItem>
        )}
        <ContextMenuItem
          icon={<Download className="h-3.5 w-3.5" />}
          onSelect={() => {
            const a = document.createElement('a');
            a.href = mediaStreamUrl(item.id, { download: true });
            a.download = item.name;
            document.body.appendChild(a);
            a.click();
            a.remove();
          }}
        >
          Download
        </ContextMenuItem>
        {onDelete && (
          <>
            <ContextMenuSeparator />
            <ContextMenuItem
              icon={<Trash2 className="h-3.5 w-3.5" />}
              destructive
              onSelect={() => onDelete(item)}
            >
              Delete
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}
