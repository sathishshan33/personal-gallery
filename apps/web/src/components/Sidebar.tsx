import {
  ChevronsUpDown,
  Clock,
  Cloud,
  FileText,
  Film,
  FolderHeart,
  Heart,
  Image as ImageIcon,
  LayoutGrid,
  LogOut,
  Music,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  X,
} from 'lucide-react';
import type { NavSection, StorageStats, UserProfile } from '../types';
import { formatBytes } from '../utils/format';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/DropdownMenu';
import { Tooltip } from './ui/Tooltip';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  counts: {
    all: number;
    image: number;
    video: number;
    audio: number;
    document: number;
    favorites: number;
    albums: number;
  };
  storage: StorageStats | null;
  user: UserProfile;
  onLogout: () => void;
}

interface NavItem {
  id: NavSection;
  label: string;
  icon: typeof LayoutGrid;
  count?: number;
}

export function Sidebar({
  activeSection,
  onSelectSection,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  counts,
  storage,
  user,
  onLogout,
}: SidebarProps) {
  const libraryItems: NavItem[] = [
    { id: 'gallery', label: 'All Media', icon: LayoutGrid, count: counts.all },
    { id: 'photos', label: 'Photos', icon: ImageIcon, count: counts.image },
    { id: 'videos', label: 'Videos', icon: Film, count: counts.video },
    { id: 'audio', label: 'Audio', icon: Music, count: counts.audio },
    { id: 'documents', label: 'Documents', icon: FileText, count: counts.document },
  ];

  const organizeItems: NavItem[] = [
    { id: 'favorites', label: 'Favorites', icon: Heart, count: counts.favorites },
    { id: 'recent', label: 'Recently Added', icon: Clock },
    { id: 'albums', label: 'Albums', icon: FolderHeart, count: counts.albums },
  ];

  const drivePct =
    storage?.drive?.limit && storage.drive.usage !== null
      ? Math.min(100, Math.round((storage.drive.usage / storage.drive.limit) * 100))
      : null;

  const handleNav = (id: NavSection) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const renderNavButton = (item: NavItem, isCompact: boolean) => {
    const Icon = item.icon;
    const active = activeSection === item.id;
    const btn = (
      <button
        key={item.id}
        type="button"
        onClick={() => handleNav(item.id)}
        className={`group flex h-8 w-full items-center gap-2.5 rounded-[6px] px-2.5 text-[13px] transition-colors duration-150 ${
          isCompact ? 'justify-center px-0' : ''
        } ${
          active
            ? 'bg-white/[0.08] font-medium text-white'
            : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
        }`}
      >
        <Icon
          className={`h-4 w-4 shrink-0 ${
            active ? 'text-sky-400' : 'text-zinc-500 group-hover:text-zinc-300'
          }`}
        />
        {!isCompact && (
          <>
            <span className="flex-1 truncate text-left">{item.label}</span>
            {item.count !== undefined && (
              <span className="text-[11px] tabular-nums text-zinc-500">
                {item.count}
              </span>
            )}
          </>
        )}
      </button>
    );

    if (isCompact) {
      return (
        <Tooltip key={item.id} content={item.label} side="right">
          {btn}
        </Tooltip>
      );
    }
    return btn;
  };

  const renderNavContent = (isMobile: boolean) => {
    const isCompact = collapsed && !isMobile;

    return (
      <div className="flex h-full flex-col bg-[var(--bg-surface)] text-zinc-200">
        {/* Brand Header (aligned 56px height) */}
        <div
          className={`flex h-14 shrink-0 items-center border-b border-[var(--border-subtle)] px-3.5 ${
            isCompact ? 'justify-center' : 'justify-between'
          }`}
        >
          {!isCompact && (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-sky-500/15 text-sky-400">
                <LayoutGrid className="h-3.5 w-3.5" />
              </div>
              <span className="truncate text-[13px] font-semibold tracking-tight text-white">
                Personal Gallery
              </span>
            </div>
          )}

          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              className="rounded-[6px] p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-white"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <Tooltip content={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} side="right">
              <button
                type="button"
                onClick={onToggleCollapse}
                className="rounded-[6px] p-1.5 text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-white"
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                {collapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>
            </Tooltip>
          )}
        </div>

        {/* Navigation Links */}
        <div className="flex-1 overflow-y-auto px-2.5 py-3.5 space-y-5">
          <div>
            {!isCompact && (
              <p className="mb-1.5 px-2.5 text-[11px] font-medium text-zinc-500">
                Library
              </p>
            )}
            <nav className="space-y-0.5">
              {libraryItems.map((item) => renderNavButton(item, isCompact))}
            </nav>
          </div>

          <div>
            {!isCompact && (
              <p className="mb-1.5 px-2.5 text-[11px] font-medium text-zinc-500">
                Collections
              </p>
            )}
            <nav className="space-y-0.5">
              {organizeItems.map((item) => renderNavButton(item, isCompact))}
            </nav>
          </div>
        </div>

        {/* Bottom Storage + Account Menu */}
        <div className="shrink-0 border-t border-[var(--border-subtle)] p-2.5 space-y-1.5">
          {!isCompact ? (
            <button
              type="button"
              onClick={() => handleNav('storage')}
              className={`w-full rounded-[8px] border border-[var(--border-subtle)] p-2.5 text-left transition-colors duration-150 ${
                activeSection === 'storage'
                  ? 'bg-white/[0.08]'
                  : 'bg-white/[0.02] hover:bg-white/[0.05]'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-medium text-zinc-300">
                <span>Google Drive</span>
                <span className="text-[11px] text-zinc-400">Storage</span>
              </div>
              {storage?.drive && storage.drive.usage !== null ? (
                <div className="mt-2">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Cloud className="h-3 w-3 text-sky-400" /> Used
                    </span>
                    <span className="tabular-nums">
                      {formatBytes(storage.drive.usage)}
                      {storage.drive.limit ? ` / ${formatBytes(storage.drive.limit)}` : ''}
                    </span>
                  </div>
                  {drivePct !== null && (
                    <div className="mt-1.5 h-1 w-full overflow-hidden rounded-[2px] bg-white/10">
                      <div
                        className="h-full bg-sky-400"
                        style={{ width: `${drivePct}%` }}
                      />
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-1.5 text-[11px] text-zinc-500">Quota unavailable</p>
              )}
            </button>
          ) : (
            <Tooltip content="Storage" side="right">
              <button
                type="button"
                onClick={() => handleNav('storage')}
                className={`flex h-8 w-full items-center justify-center rounded-[6px] transition-colors ${
                  activeSection === 'storage'
                    ? 'bg-white/[0.08] text-sky-400'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                <Cloud className="h-4 w-4" />
              </button>
            </Tooltip>
          )}

          {/* User Account Dropdown Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className={`flex w-full items-center gap-2.5 rounded-[6px] px-2 py-1.5 text-left transition-colors duration-150 hover:bg-white/[0.05] outline-none focus-visible:ring-2 focus-visible:ring-sky-500/50 ${
                  isCompact ? 'justify-center px-0' : ''
                }`}
              >
                {user.picture ? (
                  <img
                    src={user.picture}
                    alt={user.name}
                    className="h-6 w-6 shrink-0 rounded-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-[11px] font-semibold text-sky-400">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                )}
                {!isCompact && (
                  <>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-zinc-200">{user.name}</p>
                      <p className="truncate text-[11px] text-zinc-500">{user.email}</p>
                    </div>
                    <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                  </>
                )}
              </button>
            </DropdownMenuTrigger>

            <DropdownMenuContent side="top" align="start" sideOffset={8} className="w-56">
              <DropdownMenuLabel>
                <p className="truncate text-xs font-medium text-zinc-200">{user.name}</p>
                <p className="truncate text-[11px] font-normal text-zinc-500">{user.email}</p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                icon={<Cloud className="h-3.5 w-3.5" />}
                onSelect={() => handleNav('storage')}
              >
                Storage
              </DropdownMenuItem>
              <DropdownMenuItem
                icon={<Settings className="h-3.5 w-3.5" />}
                onSelect={() => handleNav('settings')}
              >
                Settings
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                icon={<LogOut className="h-3.5 w-3.5" />}
                destructive
                onSelect={onLogout}
              >
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:block shrink-0 border-r border-[var(--border-subtle)] transition-[width] duration-150 ${
          collapsed ? 'w-[60px]' : 'w-[228px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderNavContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full w-64 border-r border-[var(--border-default)] shadow-2xl">
            {renderNavContent(true)}
          </div>
        </div>
      )}

      {/* Mobile Bottom Bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-1.5 backdrop-blur-xl md:hidden">
        {(
          [
            { id: 'gallery', label: 'All', icon: LayoutGrid },
            { id: 'photos', label: 'Photos', icon: ImageIcon },
            { id: 'videos', label: 'Videos', icon: Film },
            { id: 'favorites', label: 'Favorites', icon: Heart },
            { id: 'albums', label: 'Albums', icon: FolderHeart },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`flex flex-col items-center gap-0.5 rounded-[6px] px-3 py-1 text-[10px] font-medium transition-colors ${
                active ? 'text-sky-400' : 'text-zinc-400'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
