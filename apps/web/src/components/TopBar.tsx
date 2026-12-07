import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  CheckSquare,
  LayoutGrid,
  List,
  Menu,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import type { Album, MediaItem, SortOption, ViewMode } from '../types';
import { Button } from './ui/Button';
import { Select } from './ui/Select';
import { Tooltip } from './ui/Tooltip';

interface TopBarProps {
  title: string;
  subtitle?: string;
  search: string;
  onSearchChange: (value: string) => void;
  sort: SortOption;
  onSortChange: (sort: SortOption) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  selectionMode: boolean;
  onToggleSelectionMode: () => void;
  onOpenUpload: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  onOpenMobileNav: () => void;
  allItems: MediaItem[];
  albums: Album[];
  showGalleryControls: boolean;
}

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'name', label: 'Name (A-Z)' },
  { value: 'size', label: 'File size' },
  { value: 'duration', label: 'Duration' },
];

export function TopBar({
  title,
  subtitle,
  search,
  onSearchChange,
  sort,
  onSortChange,
  viewMode,
  onViewModeChange,
  selectionMode,
  onToggleSelectionMode,
  onOpenUpload,
  onRefresh,
  refreshing,
  onOpenMobileNav,
  allItems,
  albums,
  showGalleryControls,
}: TopBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const suggestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!focused) return [];
    const results: Array<{ label: string; kind: string; value: string }> = [];
    const seen = new Set<string>();

    const add = (label: string, kind: string, value: string) => {
      const k = `${kind}:${value}`;
      if (seen.has(k)) return;
      seen.add(k);
      results.push({ label, kind, value });
    };

    if (!q) {
      const exts = Array.from(new Set(allItems.map((i) => i.extension).filter(Boolean))).slice(0, 4);
      for (const ext of exts) {
        add(ext.toUpperCase().replace('.', ''), 'Format', ext);
      }
      for (const album of albums.slice(0, 3)) {
        add(album.name, 'Album', album.name);
      }
      return results;
    }

    for (const album of albums) {
      if (album.name.toLowerCase().includes(q)) {
        add(album.name, 'Album', album.name);
      }
    }
    for (const item of allItems) {
      if (results.length >= 7) break;
      if (item.name.toLowerCase().includes(q)) {
        add(item.name, item.category, item.name);
      }
    }
    return results.slice(0, 7);
  }, [search, focused, allItems, albums]);

  return (
    <header className="sticky top-0 z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-app)]/90 backdrop-blur-xl">
      {/* Primary Toolbar (56px height matching sidebar header) */}
      <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-5">
        <div className="flex items-center gap-2.5 min-w-0">
          <Button
            variant="ghost"
            size="icon"
            onClick={onOpenMobileNav}
            className="md:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-4 w-4" />
          </Button>
          <div className="flex items-baseline gap-2.5 min-w-0">
            <h1 className="truncate text-[15px] font-semibold tracking-tight text-white">
              {title}
            </h1>
            {subtitle && (
              <span className="hidden sm:inline truncate text-xs text-zinc-500 tabular-nums">
                {subtitle}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-1 items-center justify-end gap-2 min-w-[200px]">
          {/* Search Input */}
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              ref={inputRef}
              type="text"
              value={search}
              onFocus={() => setFocused(true)}
              onBlur={() => setTimeout(() => setFocused(false), 150)}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search files, formats, albums..."
              className="h-8 w-full rounded-[6px] border border-[var(--border-subtle)] bg-white/[0.04] pl-8 pr-12 text-[13px] text-zinc-100 placeholder-zinc-500 outline-none transition-colors focus:border-sky-500/60 focus:bg-white/[0.06]"
            />
            <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center">
              {search ? (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="rounded-[4px] p-0.5 text-zinc-400 hover:bg-white/10 hover:text-white"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : (
                <kbd className="hidden rounded-[4px] border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 sm:inline-block">
                  Ctrl K
                </kbd>
              )}
            </div>

            {focused && suggestions.length > 0 && (
              <div className="ui-popover-motion absolute left-0 right-0 top-full mt-1.5 z-50 overflow-hidden rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-popover)] p-1 shadow-[var(--shadow-popover)]">
                {suggestions.map((s) => (
                  <button
                    key={`${s.kind}:${s.value}`}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onSearchChange(s.value);
                      setFocused(false);
                    }}
                    className="flex w-full items-center justify-between rounded-[5px] px-2.5 py-1.5 text-left text-xs text-zinc-300 transition-colors hover:bg-white/[0.07] hover:text-white"
                  >
                    <span className="truncate font-medium">{s.label}</span>
                    <span className="ml-2 shrink-0 text-[11px] capitalize text-zinc-500">
                      {s.kind}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <Button variant="primary" size="md" onClick={onOpenUpload}>
            <Upload className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Upload</span>
          </Button>

          <Tooltip content="Refresh library">
            <Button
              variant="secondary"
              size="icon"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label="Refresh library"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </Button>
          </Tooltip>
        </div>
      </div>

      {/* Secondary Filter & View Bar */}
      {showGalleryControls && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-subtle)] px-4 py-2 sm:px-5">
          {/* Sort, Select, View Mode */}
          <div className="flex items-center gap-2">
            <Select
              value={sort}
              onValueChange={onSortChange}
              options={SORT_OPTIONS}
              icon={<ArrowUpDown className="h-3 w-3" />}
              ariaLabel="Sort media"
              size="sm"
              align="end"
            />

            <Button
              variant="secondary"
              size="sm"
              onClick={onToggleSelectionMode}
              className={
                selectionMode
                  ? 'border-sky-500/50 bg-sky-500/15 text-sky-300 hover:bg-sky-500/20'
                  : ''
              }
            >
              <CheckSquare className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Select</span>
            </Button>

            <div className="flex items-center rounded-[6px] border border-[var(--border-subtle)] bg-white/[0.02] p-0.5">
              <Tooltip content="Grid view">
                <button
                  type="button"
                  onClick={() => onViewModeChange('grid')}
                  aria-label="Grid view"
                  className={`rounded-[4px] p-1 transition-colors ${
                    viewMode === 'grid'
                      ? 'bg-white/[0.1] text-white'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
              <Tooltip content="List view">
                <button
                  type="button"
                  onClick={() => onViewModeChange('list')}
                  aria-label="List view"
                  className={`rounded-[4px] p-1 transition-colors ${
                    viewMode === 'list'
                      ? 'bg-white/[0.1] text-white'
                      : 'text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
