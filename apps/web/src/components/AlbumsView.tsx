import { useState } from 'react';
import {
  ArrowLeft,
  Edit3,
  FolderHeart,
  Image as ImageIcon,
  Plus,
  Trash2,
} from 'lucide-react';
import { mediaThumbnailUrl } from '../api';
import { mediaKey, type Album, type MediaItem } from '../types';
import { formatDate } from '../utils/format';
import { MediaCard } from './MediaCard';

interface AlbumsViewProps {
  albums: Album[];
  allItems: MediaItem[];
  activeAlbumId: string | null;
  onSelectAlbum: (id: string | null) => void;
  onCreateAlbum: (name: string, description?: string) => Promise<void>;
  onRenameAlbum: (id: string, name: string) => Promise<void>;
  onDeleteAlbum: (album: Album) => void;
  onRemoveFromAlbum: (albumId: string, key: string) => Promise<void>;
  onSetAlbumCover: (albumId: string, key: string) => Promise<void>;
  onOpenMedia: (item: MediaItem, scopeItems: MediaItem[]) => void;
  onToggleFavorite: (item: MediaItem) => void;
}

export function AlbumsView({
  albums,
  allItems,
  activeAlbumId,
  onSelectAlbum,
  onCreateAlbum,
  onRenameAlbum,
  onDeleteAlbum,
  onRemoveFromAlbum,
  onSetAlbumCover,
  onOpenMedia,
  onToggleFavorite,
}: AlbumsViewProps) {
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  const itemMap = new Map<string, MediaItem>();
  for (const item of allItems) {
    itemMap.set(mediaKey(item), item);
  }

  const activeAlbum = activeAlbumId
    ? albums.find((a) => a.id === activeAlbumId) ?? null
    : null;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim() || creating) return;
    setCreating(true);
    try {
      await onCreateAlbum(newName.trim(), newDesc.trim() || undefined);
      setNewName('');
      setNewDesc('');
      setShowCreate(false);
    } finally {
      setCreating(false);
    }
  }

  async function handleRename(id: string) {
    if (!editName.trim()) {
      setEditingId(null);
      return;
    }
    await onRenameAlbum(id, editName.trim());
    setEditingId(null);
  }

  if (activeAlbum) {
    const albumItems = activeAlbum.mediaKeys
      .map((k) => itemMap.get(k))
      .filter((x): x is MediaItem => Boolean(x));

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onSelectAlbum(null)}
              className="rounded-xl border border-white/10 bg-white/[0.04] p-2 text-zinc-300 hover:bg-white/10 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              {editingId === activeAlbum.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleRename(activeAlbum.id);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    autoFocus
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    onBlur={() => handleRename(activeAlbum.id)}
                    className="rounded-lg border border-sky-500/60 bg-white/5 px-2.5 py-1 text-base font-semibold text-white outline-none"
                  />
                </form>
              ) : (
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-semibold text-white">{activeAlbum.name}</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(activeAlbum.id);
                      setEditName(activeAlbum.name);
                    }}
                    className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                    title="Rename album"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              <p className="text-xs text-zinc-400">
                {albumItems.length} {albumItems.length === 1 ? 'item' : 'items'} • Created{' '}
                {formatDate(activeAlbum.createdAt)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onDeleteAlbum(activeAlbum)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Album
          </button>
        </div>

        {albumItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.06] bg-white/[0.02] px-6 py-16 text-center">
            <FolderHeart className="h-10 w-10 text-zinc-500" />
            <p className="mt-3 text-sm font-medium text-zinc-200">This album is empty</p>
            <p className="mt-1 text-xs text-zinc-500">
              Open any photo, video, audio, or document and click &ldquo;Add to album&rdquo; or use
              multi-select in the gallery.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {albumItems.map((item) => {
              const key = mediaKey(item);
              const isCover = activeAlbum.coverMediaKey === key;
              return (
                <div key={key} className="space-y-1.5">
                  <MediaCard
                    item={item}
                    selected={false}
                    selectionMode={false}
                    onOpen={(clicked) => onOpenMedia(clicked, albumItems)}
                    onToggleSelect={() => {}}
                    onToggleFavorite={onToggleFavorite}
                  />
                  <div className="flex items-center justify-between px-1 text-[11px] text-zinc-500">
                    <button
                      type="button"
                      onClick={() => onSetAlbumCover(activeAlbum.id, key)}
                      className={`hover:text-sky-400 ${
                        isCover ? 'font-medium text-sky-400' : ''
                      }`}
                    >
                      {isCover ? 'Album cover' : 'Set as cover'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveFromAlbum(activeAlbum.id, key)}
                      className="hover:text-rose-400"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-white">Albums</h2>
          <p className="text-xs text-zinc-400">
            Organize media into collections without duplicating files
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-3.5 py-2 text-sm font-medium text-zinc-950 hover:bg-sky-400"
        >
          <Plus className="h-4 w-4" />
          New Album
        </button>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-3 max-w-md"
        >
          <h3 className="text-sm font-semibold text-white">Create Album</h3>
          <input
            autoFocus
            type="text"
            placeholder="Album name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-sky-500/60"
          />
          <input
            type="text"
            placeholder="Description (optional)"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-sky-500/60"
          />
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-xl px-3 py-1.5 text-xs font-medium text-zinc-400 hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!newName.trim() || creating}
              className="rounded-xl bg-sky-500 px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-sky-400 disabled:opacity-40"
            >
              {creating ? 'Creating...' : 'Create'}
            </button>
          </div>
        </form>
      )}

      {albums.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-[10px] border border-[var(--border-subtle)] bg-white/[0.02] px-6 py-20 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-[8px] bg-white/[0.05] text-sky-400">
            <FolderHeart className="h-5 w-5" />
          </div>
          <h3 className="mt-4 text-sm font-semibold text-white">No albums yet</h3>
          <p className="mt-1 max-w-sm text-[13px] text-zinc-400">
            Create an album to group photos, videos, and audio tracks.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {albums.map((album) => {
            const coverItem =
              (album.coverMediaKey && itemMap.get(album.coverMediaKey)) ||
              album.mediaKeys.map((k) => itemMap.get(k)).find(Boolean);

            return (
              <div
                key={album.id}
                onClick={() => onSelectAlbum(album.id)}
                className="group cursor-pointer overflow-hidden rounded-[8px] border border-[var(--border-subtle)] bg-white/[0.02] transition-colors hover:border-[var(--border-default)] hover:bg-white/[0.04]"
              >
                <div className="aspect-[16/10] w-full overflow-hidden bg-zinc-900 flex items-center justify-center">
                  {coverItem && coverItem.hasThumbnail ? (
                    <img
                      src={mediaThumbnailUrl(coverItem.id)}
                      alt={album.name}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <ImageIcon className="h-8 w-8 text-zinc-600" />
                  )}
                </div>
                <div className="flex items-center justify-between p-4">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-white">
                      {album.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-zinc-500 tabular-nums">
                      {album.mediaKeys.length}{' '}
                      {album.mediaKeys.length === 1 ? 'item' : 'items'} •{' '}
                      {formatDate(album.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteAlbum(album);
                    }}
                    title="Delete album"
                    className="rounded-lg p-1.5 text-zinc-500 opacity-0 transition-all group-hover:opacity-100 hover:bg-rose-500/15 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
