import { useMemo, useRef, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  FileText,
  Film,
  Image as ImageIcon,
  Music,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { uploadMedia, type UploadHandle } from '../api';
import type { MediaItem } from '../types';
import { formatBytes } from '../utils/format';
import { Button } from './ui/Button';

interface UploadModalProps {
  maxUploadMb: number;
  existingNames: Set<string>;
  onClose: () => void;
  onUploaded: (item: MediaItem) => void;
}

type QueueStatus = 'queued' | 'uploading' | 'done' | 'error' | 'cancelled';

interface QueuedFile {
  id: string;
  file: File;
  status: QueueStatus;
  progress: number;
  error?: string;
  isDuplicate: boolean;
}

const SUPPORTED_EXTS = new Set([
  '.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg', '.avif', '.heic', '.heif',
  '.mp4', '.m4v', '.webm', '.mov', '.mkv', '.avi', '.ogv',
  '.mp3', '.wav', '.flac', '.aac', '.m4a', '.ogg', '.opus',
  '.pdf', '.txt', '.md', '.csv', '.json', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.zip', '.rar', '.7z',
]);

function getExt(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx).toLowerCase() : '';
}

function FileIcon({ name }: { name: string }) {
  const ext = getExt(name);
  if (['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg', '.avif', '.heic', '.heif'].includes(ext)) {
    return <ImageIcon className="h-4 w-4 text-emerald-400" />;
  }
  if (['.mp4', '.m4v', '.webm', '.mov', '.mkv', '.avi', '.ogv'].includes(ext)) {
    return <Film className="h-4 w-4 text-sky-400" />;
  }
  if (['.mp3', '.wav', '.flac', '.aac', '.m4a', '.ogg', '.opus'].includes(ext)) {
    return <Music className="h-4 w-4 text-rose-400" />;
  }
  return <FileText className="h-4 w-4 text-amber-400" />;
}

export function UploadModal({
  maxUploadMb,
  existingNames,
  onClose,
  onUploaded,
}: UploadModalProps) {
  const [queue, setQueue] = useState<QueuedFile[]>([]);
  const [dragging, setDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const activeHandleRef = useRef<UploadHandle | null>(null);
  const activeIdRef = useRef<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const maxBytes = maxUploadMb * 1024 * 1024;

  function addFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const additions: QueuedFile[] = [];

    for (const file of Array.from(fileList)) {
      const ext = getExt(file.name);
      const id = `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 7)}`;

      if (!SUPPORTED_EXTS.has(ext)) {
        additions.push({
          id,
          file,
          status: 'error',
          progress: 0,
          error: `Unsupported format (${ext || 'unknown'})`,
          isDuplicate: false,
        });
        continue;
      }

      if (file.size > maxBytes) {
        additions.push({
          id,
          file,
          status: 'error',
          progress: 0,
          error: `Exceeds ${maxUploadMb} MB limit`,
          isDuplicate: false,
        });
        continue;
      }

      additions.push({
        id,
        file,
        status: 'queued',
        progress: 0,
        isDuplicate: existingNames.has(file.name.toLowerCase()),
      });
    }

    setQueue((prev) => [...prev, ...additions]);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    addFiles(e.dataTransfer.files);
  }

  function updateItem(id: string, patch: Partial<QueuedFile>) {
    setQueue((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  }

  async function startUpload() {
    if (isUploading) return;
    const pending = queue.filter((q) => q.status === 'queued');
    if (pending.length === 0) return;

    setIsUploading(true);
    for (const entry of pending) {
      activeIdRef.current = entry.id;
      updateItem(entry.id, { status: 'uploading', progress: 0, error: undefined });
      const handle = uploadMedia(entry.file, (pct) => {
        updateItem(entry.id, { progress: pct });
      });
      activeHandleRef.current = handle;

      try {
        const created = await handle.promise;
        updateItem(entry.id, { status: 'done', progress: 100 });
        onUploaded(created);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Upload failed';
        updateItem(entry.id, {
          status: msg === 'Upload cancelled' ? 'cancelled' : 'error',
          error: msg,
        });
      } finally {
        activeHandleRef.current = null;
        activeIdRef.current = null;
      }
    }
    setIsUploading(false);
  }

  function cancelActive(id: string) {
    if (activeIdRef.current === id && activeHandleRef.current) {
      activeHandleRef.current.abort();
    } else {
      setQueue((prev) => prev.filter((q) => q.id !== id));
    }
  }

  function retryFailed() {
    setQueue((prev) =>
      prev.map((q) =>
        q.status === 'error' || q.status === 'cancelled'
          ? { ...q, status: 'queued', progress: 0, error: undefined }
          : q
      )
    );
  }

  function clearFinished() {
    setQueue((prev) => prev.filter((q) => q.status === 'queued' || q.status === 'uploading'));
  }

  const stats = useMemo(() => {
    const total = queue.length;
    const done = queue.filter((q) => q.status === 'done').length;
    const queued = queue.filter((q) => q.status === 'queued').length;
    const failed = queue.filter((q) => q.status === 'error' || q.status === 'cancelled').length;
    const overallProgress =
      total === 0
        ? 0
        : Math.round(
            queue.reduce((acc, q) => acc + (q.status === 'done' ? 100 : q.progress), 0) /
              total
          );
    return { total, done, queued, failed, overallProgress };
  }, [queue]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-popover)] shadow-[var(--shadow-dialog)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-white">Upload to Google Drive</h2>
            <p className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
              <Cloud className="h-3 w-3 text-sky-400" />
              personal-gallery/ (Max {maxUploadMb} MB per file)
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            disabled={isUploading}
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => !isUploading && inputRef.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-[8px] border border-dashed px-6 py-7 text-center transition-colors ${
              dragging
                ? 'border-sky-400 bg-sky-500/10'
                : 'border-white/15 bg-white/[0.02] hover:border-white/25 hover:bg-white/[0.04]'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              multiple
              accept="image/*,video/*,audio/*,.pdf,.txt,.md,.csv,.json,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.7z,.mkv,.heic,.heif"
              className="hidden"
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <div className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-white/[0.06] text-sky-400">
              <Upload className="h-4 w-4" />
            </div>
            <p className="mt-2.5 text-[13px] font-medium text-zinc-200">
              Drop files here or <span className="text-sky-400">browse</span>
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Photos, videos, audio, and documents
            </p>
          </div>

          {/* Queue List */}
          {queue.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-300 tabular-nums">
                  {stats.done}/{stats.total} uploaded ({stats.overallProgress}%)
                </span>
                <div className="flex items-center gap-2">
                  {stats.failed > 0 && !isUploading && (
                    <button
                      type="button"
                      onClick={retryFailed}
                      className="inline-flex items-center gap-1 text-sky-400 hover:underline"
                    >
                      <RotateCcw className="h-3 w-3" /> Retry failed
                    </button>
                  )}
                  {(stats.done > 0 || stats.failed > 0) && !isUploading && (
                    <button
                      type="button"
                      onClick={clearFinished}
                      className="text-zinc-400 hover:text-zinc-200"
                    >
                      Clear finished
                    </button>
                  )}
                </div>
              </div>

              {/* Overall progress bar */}
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-sky-400 transition-all duration-200"
                  style={{ width: `${stats.overallProgress}%` }}
                />
              </div>

              <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                {queue.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 rounded-[6px] border border-[var(--border-subtle)] bg-white/[0.02] px-3 py-2"
                  >
                    <FileIcon name={item.file.name} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-xs font-medium text-zinc-200">
                          {item.file.name}
                        </p>
                        {item.isDuplicate && item.status === 'queued' && (
                          <span className="shrink-0 rounded-[4px] bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                            Duplicate
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-zinc-500">
                        <span className="tabular-nums">{formatBytes(item.file.size)}</span>
                        {item.status === 'uploading' && (
                          <span className="text-sky-400 tabular-nums">{item.progress}%</span>
                        )}
                        {item.error && (
                          <span className="truncate text-rose-400">{item.error}</span>
                        )}
                      </div>
                      {item.status === 'uploading' && (
                        <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-sky-400 transition-all"
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                      )}
                    </div>

                    {item.status === 'done' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                    ) : item.status === 'error' || item.status === 'cancelled' ? (
                      <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                    ) : (
                      <button
                        type="button"
                        onClick={() => cancelActive(item.id)}
                        title={item.status === 'uploading' ? 'Cancel upload' : 'Remove'}
                        className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] px-5 py-3.5">
          <Button variant="secondary" onClick={onClose} disabled={isUploading}>
            {stats.done > 0 && stats.queued === 0 ? 'Done' : 'Close'}
          </Button>
          <Button
            variant="primary"
            onClick={startUpload}
            disabled={isUploading || stats.queued === 0}
          >
            <Upload className="h-3.5 w-3.5" />
            {isUploading
              ? 'Uploading...'
              : `Upload${stats.queued > 0 ? ` (${stats.queued})` : ''}`}
          </Button>
        </div>
      </div>
    </div>
  );
}
