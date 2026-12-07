import { CheckCircle2, Cloud, LogOut, ShieldCheck } from 'lucide-react';
import type { StorageStats, UserPreferences, UserProfile } from '../types';
import { Button } from './ui/Button';
import { Select } from './ui/Select';

interface SettingsViewProps {
  user: UserProfile;
  googleConfigured: boolean;
  storage: StorageStats | null;
  preferences: UserPreferences;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onLogout: () => void;
}

export function SettingsView({
  user,
  googleConfigured,
  storage,
  preferences,
  onUpdatePreferences,
  onLogout,
}: SettingsViewProps) {
  return (
    <div className="max-w-3xl space-y-5">
      {/* Appearance & Gallery */}
      <section className="rounded-[10px] border border-[var(--border-subtle)] bg-white/[0.02] p-5 space-y-4">
        <h2 className="text-sm font-semibold text-white">Appearance & Browsing</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-400">Theme</label>
            <Select
              value={preferences.theme}
              onValueChange={(theme) => onUpdatePreferences({ theme })}
              options={[
                { value: 'obsidian', label: 'Obsidian' },
                { value: 'midnight', label: 'Midnight' },
                { value: 'graphite', label: 'Graphite' },
              ]}
              ariaLabel="Theme"
              className="w-full"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-400">Grid Density</label>
            <Select
              value={preferences.gridDensity}
              onValueChange={(gridDensity) => onUpdatePreferences({ gridDensity })}
              options={[
                { value: 'compact', label: 'Compact' },
                { value: 'comfortable', label: 'Comfortable' },
                { value: 'spacious', label: 'Spacious' },
              ]}
              ariaLabel="Grid Density"
              className="w-full"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-400">Default View</label>
            <Select
              value={preferences.defaultView}
              onValueChange={(defaultView) => onUpdatePreferences({ defaultView })}
              options={[
                { value: 'grid', label: 'Grid' },
                { value: 'list', label: 'List' },
              ]}
              ariaLabel="Default View"
              className="w-full"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-400">Default Sort</label>
            <Select
              value={preferences.defaultSort}
              onValueChange={(defaultSort) => onUpdatePreferences({ defaultSort })}
              options={[
                { value: 'newest', label: 'Newest first' },
                { value: 'oldest', label: 'Oldest first' },
                { value: 'name', label: 'Name (A-Z)' },
                { value: 'size', label: 'File size' },
                { value: 'duration', label: 'Duration' },
              ]}
              ariaLabel="Default Sort"
              className="w-full"
            />
          </div>
        </div>

        <label className="flex cursor-pointer items-center justify-between rounded-[8px] border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3">
          <div>
            <p className="text-[13px] font-medium text-zinc-200">Muted video autoplay</p>
            <p className="text-xs text-zinc-500">
              Start videos muted when opened in the viewer
            </p>
          </div>
          <input
            type="checkbox"
            checked={preferences.videoAutoplay}
            onChange={(e) => onUpdatePreferences({ videoAutoplay: e.target.checked })}
            className="h-4 w-4 accent-sky-400"
          />
        </label>
      </section>

      {/* Connections */}
      <section className="rounded-[10px] border border-[var(--border-subtle)] bg-white/[0.02] p-5 space-y-3">
        <h2 className="text-sm font-semibold text-white">Storage Connection</h2>

        <div className="flex items-center justify-between rounded-[8px] border border-[var(--border-subtle)] bg-white/[0.02] px-4 py-3">
          <div className="flex items-center gap-3">
            <Cloud className="h-4 w-4 text-sky-400" />
            <div>
              <p className="text-[13px] font-medium text-white">Google Drive (personal-gallery/)</p>
              <p className="text-xs text-zinc-500">
                {googleConfigured
                  ? `OAuth configured • Max upload ${storage?.maxUploadMb ?? 500} MB`
                  : 'OAuth not configured'}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Connected
          </span>
        </div>
      </section>

      {/* Account */}
      <section className="rounded-[10px] border border-[var(--border-subtle)] bg-white/[0.02] p-5">
        <h2 className="text-sm font-semibold text-white">Account</h2>
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {user.picture ? (
              <img
                src={user.picture}
                alt={user.name}
                className="h-10 w-10 rounded-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-500/20 text-sm font-semibold text-sky-400">
                {user.name.charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <p className="text-[13px] font-medium text-white">{user.name}</p>
              <p className="text-xs text-zinc-400">{user.email}</p>
              <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-emerald-400">
                <ShieldCheck className="h-3 w-3" /> Private authenticated session
              </p>
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={onLogout}
            className="border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </Button>
        </div>
      </section>
    </div>
  );
}
