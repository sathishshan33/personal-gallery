import { useState } from 'react';
import { Check, FolderPlus, Plus, X } from 'lucide-react';
import type { Album } from '../types';
import { Button } from './ui/Button';

interface AddToAlbumModalProps {
  open: boolean;
  albums: Album[];
  mediaKeys: string[];
  onClose: () => void;
  onAddToAlbum: (albumId: string, mediaKeys: string[]) => Promise<void>;
  onCreateAlbumWithItems: (name: string, mediaKeys: string[]) => Promise<void>;
}

export function AddToAlbumModal({
  open,
  albums,
  mediaKeys,
  onClose,
  onAddToAlbum,
  onCreateAlbumWithItems,
}: AddToAlbumModalProps) {
  const [newName, setNewName] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!open) return null;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusyId('__new__');
    try {
      await onCreateAlbumWithItems(newName.trim(), mediaKeys);
      setNewName('');
      onClose();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-popover)] p-5 shadow-[var(--shadow-dialog)]"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <div className="flex items-center gap-2">
            <FolderPlus className="h-4 w-4 text-sky-400" />
            <h3 className="text-sm font-semibold text-white">
              Add {mediaKeys.length} {mediaKeys.length === 1 ? 'item' : 'items'} to Album
            </h3>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="mt-3.5 max-h-60 overflow-y-auto space-y-1">
          {albums.length === 0 ? (
            <p className="py-5 text-center text-xs text-zinc-500">
              No albums yet. Create one below.
            </p>
          ) : (
            albums.map((album) => {
              const allPresent = mediaKeys.every((k) => album.mediaKeys.includes(k));
              return (
                <button
                  key={album.id}
                  type="button"
                  disabled={busyId !== null}
                  onClick={async () => {
                    setBusyId(album.id);
                    try {
                      await onAddToAlbum(album.id, mediaKeys);
                      onClose();
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  className="flex w-full items-center justify-between rounded-[6px] border border-[var(--border-subtle)] bg-white/[0.02] px-3 py-2 text-left transition-colors hover:bg-white/[0.06]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-zinc-100">{album.name}</p>
                    <p className="text-[11px] text-zinc-500 tabular-nums">
                      {album.mediaKeys.length} {album.mediaKeys.length === 1 ? 'item' : 'items'}
                    </p>
                  </div>
                  {allPresent && <Check className="h-3.5 w-3.5 shrink-0 text-sky-400" />}
                </button>
              );
            })
          )}
        </div>

        <form onSubmit={handleCreate} className="mt-3.5 flex gap-2 border-t border-[var(--border-subtle)] pt-3.5">
          <input
            type="text"
            placeholder="New album name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="h-8 flex-1 rounded-[6px] border border-[var(--border-subtle)] bg-white/[0.04] px-3 text-xs text-white placeholder-zinc-500 outline-none focus:border-sky-500/60"
          />
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={!newName.trim() || busyId !== null}
          >
            <Plus className="h-3.5 w-3.5" />
            Create
          </Button>
        </form>
      </div>
    </div>
  );
}
