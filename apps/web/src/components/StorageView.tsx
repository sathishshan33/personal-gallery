import { useMemo } from 'react';
import { Cloud, FileText, Film, Image as ImageIcon, Music } from 'lucide-react';
import type { MediaCategory, MediaItem, StorageStats } from '../types';
import { formatBytes } from '../utils/format';

interface StorageViewProps {
  storage: StorageStats | null;
  items: MediaItem[];
}

export function StorageView({ storage, items }: StorageViewProps) {
  const distribution = useMemo(() => {
    const stats: Record<MediaCategory, { count: number; bytes: number }> = {
      image: { count: 0, bytes: 0 },
      video: { count: 0, bytes: 0 },
      audio: { count: 0, bytes: 0 },
      document: { count: 0, bytes: 0 },
    };
    let totalBytes = 0;
    for (const item of items) {
      stats[item.category].count += 1;
      stats[item.category].bytes += item.size;
      totalBytes += item.size;
    }
    return { stats, totalBytes };
  }, [items]);

  const driveUsage = storage?.drive?.usage ?? null;
  const driveLimit = storage?.drive?.limit ?? null;
  const driveAvailable =
    driveUsage !== null && driveLimit !== null ? Math.max(0, driveLimit - driveUsage) : null;
  const drivePct =
    driveUsage !== null && driveLimit ? Math.min(100, (driveUsage / driveLimit) * 100) : 0;

  const categories: Array<{
    key: MediaCategory;
    label: string;
    icon: typeof ImageIcon;
    color: string;
    bar: string;
  }> = [
    { key: 'image', label: 'Photos', icon: ImageIcon, color: 'text-emerald-400', bar: 'bg-emerald-400' },
    { key: 'video', label: 'Videos', icon: Film, color: 'text-sky-400', bar: 'bg-sky-400' },
    { key: 'audio', label: 'Audio', icon: Music, color: 'text-rose-400', bar: 'bg-rose-400' },
    { key: 'document', label: 'Documents', icon: FileText, color: 'text-amber-400', bar: 'bg-amber-400' },
  ];

  return (
    <div className="max-w-4xl space-y-5">
      {/* Google Drive Quota Card */}
      <div className="rounded-[10px] border border-[var(--border-subtle)] bg-white/[0.02] p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-[6px] bg-sky-500/15 text-sky-400">
              <Cloud className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">Google Drive</h2>
              <p className="text-xs text-zinc-500">personal-gallery/</p>
            </div>
          </div>
          {driveLimit !== null && (
            <span className="text-xs font-medium tabular-nums text-zinc-400">
              {drivePct.toFixed(1)}% used
            </span>
          )}
        </div>

        {driveUsage !== null ? (
          <>
            <div className="mt-4 h-1.5 w-full overflow-hidden rounded-[3px] bg-white/10">
              <div
                className="h-full bg-sky-400 transition-all"
                style={{ width: `${drivePct}%` }}
              />
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
              <div>
                <dt className="text-zinc-500">Drive Used</dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-zinc-200">
                  {formatBytes(driveUsage)}
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500">Available</dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-zinc-200">
                  {driveAvailable !== null ? formatBytes(driveAvailable) : 'Unlimited'}
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500">Total Capacity</dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-zinc-200">
                  {driveLimit !== null ? formatBytes(driveLimit) : 'Unlimited'}
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500">Gallery Items</dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-zinc-200">
                  {items.length} ({formatBytes(distribution.totalBytes)})
                </dd>
              </div>
            </dl>
          </>
        ) : (
          <p className="mt-4 text-xs text-zinc-500">
            Drive quota unavailable. Sign in again to refresh Google Drive permissions.
          </p>
        )}
      </div>

      {/* Media Distribution */}
      <div className="rounded-[10px] border border-[var(--border-subtle)] bg-white/[0.02] p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Media Distribution</h3>
          <span className="text-xs tabular-nums text-zinc-400">
            {items.length} {items.length === 1 ? 'file' : 'files'} ({formatBytes(distribution.totalBytes)})
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((cat) => {
            const Icon = cat.icon;
            const info = distribution.stats[cat.key];
            const pct =
              distribution.totalBytes > 0
                ? Math.round((info.bytes / distribution.totalBytes) * 100)
                : 0;
            return (
              <div
                key={cat.key}
                className="rounded-[8px] border border-[var(--border-subtle)] bg-white/[0.02] p-4"
              >
                <div className="flex items-center justify-between">
                  <Icon className={`h-4 w-4 ${cat.color}`} />
                  <span className="text-xs tabular-nums text-zinc-500">{pct}%</span>
                </div>
                <p className="mt-2.5 text-[13px] font-semibold text-white">{cat.label}</p>
                <p className="mt-0.5 text-xs tabular-nums text-zinc-400">
                  {info.count} {info.count === 1 ? 'file' : 'files'} ({formatBytes(info.bytes)})
                </p>
                <div className="mt-2.5 h-1 w-full overflow-hidden rounded-[2px] bg-white/10">
                  <div className={`h-full ${cat.bar}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
