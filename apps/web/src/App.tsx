import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addMediaToAlbum,
  bulkDeleteMedia,
  bulkDownloadMedia,
  bulkSetFavorites,
  createAlbum,
  deleteAlbum,
  deleteMedia,
  fetchAlbums,
  fetchAuthState,
  fetchMedia,
  fetchPreferences,
  fetchStorageStats,
  logout,
  recordMediaView,
  removeMediaFromAlbum,
  toggleFavorite,
  updateAlbum,
  updatePreferences,
} from './api';
import { AddToAlbumModal } from './components/AddToAlbumModal';
import { AlbumsView } from './components/AlbumsView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { LoginGate } from './components/LoginGate';
import { MediaGallery } from './components/MediaGallery';
import { MediaViewer } from './components/MediaViewer';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { StorageView } from './components/StorageView';
import { useToast } from './components/ToastContext';
import { TopBar } from './components/TopBar';
import { UploadModal } from './components/UploadModal';
import {
  mediaKey,
  type Album,
  type AuthState,
  type MediaItem,
  type NavSection,
  type SortOption,
  type UserPreferences,
  type ViewMode,
} from './types';

const DEFAULT_PREFS: UserPreferences = {
  theme: 'obsidian',
  gridDensity: 'comfortable',
  defaultView: 'grid',
  defaultSort: 'newest',
  videoAutoplay: false,
};

const SECTION_TITLES: Record<NavSection, { title: string; subtitle: string }> = {
  gallery: { title: 'All Media', subtitle: 'Your complete multimedia library' },
  photos: { title: 'Photos', subtitle: 'Images across Drive & Self-Hosted' },
  videos: { title: 'Videos', subtitle: 'Movies, clips, and recordings' },
  audio: { title: 'Audio', subtitle: 'Music, podcasts, and voice memos' },
  documents: { title: 'Documents', subtitle: 'PDFs, notes, and archives' },
  favorites: { title: 'Favorites', subtitle: 'Starred media items' },
  recent: { title: 'Recently Added', subtitle: 'Newest uploads and recently viewed' },
  albums: { title: 'Albums', subtitle: 'Curated collections' },
  storage: { title: 'Storage', subtitle: 'Google Drive capacity and usage' },
  settings: { title: 'Settings', subtitle: 'Preferences and connection' },
};

export function App() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [auth, setAuth] = useState<AuthState | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<NavSection>('gallery');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortOption>('newest');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [prefsApplied, setPrefsApplied] = useState(false);

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());

  const [showUpload, setShowUpload] = useState(false);
  const [activeAlbumId, setActiveAlbumId] = useState<string | null>(null);
  const [viewerState, setViewerState] = useState<{
    item: MediaItem;
    scopeItems: MediaItem[];
  } | null>(null);
  const [albumModalKeys, setAlbumModalKeys] = useState<string[] | null>(null);

  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err = params.get('auth_error');
    if (err) {
      setAuthError(err);
      window.history.replaceState({}, '', window.location.pathname);
    }

    fetchAuthState()
      .then(setAuth)
      .catch(() => setAuth({ authenticated: false, googleConfigured: true }));
  }, []);

  const isAuthenticated = Boolean(auth?.authenticated && auth.user);

  const mediaQuery = useQuery({
    queryKey: ['media'],
    queryFn: () => fetchMedia(),
    enabled: isAuthenticated,
  });

  const storageQuery = useQuery({
    queryKey: ['storage'],
    queryFn: fetchStorageStats,
    enabled: isAuthenticated,
  });

  const albumsQuery = useQuery({
    queryKey: ['albums'],
    queryFn: fetchAlbums,
    enabled: isAuthenticated,
  });

  const prefsQuery = useQuery({
    queryKey: ['preferences'],
    queryFn: fetchPreferences,
    enabled: isAuthenticated,
  });

  const preferences = prefsQuery.data ?? DEFAULT_PREFS;

  // Apply theme attribute to root html element
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', preferences.theme);
  }, [preferences.theme]);

  // Apply initial default view & sort from saved preferences once
  useEffect(() => {
    if (prefsQuery.data && !prefsApplied) {
      setViewMode(prefsQuery.data.defaultView);
      setSort(prefsQuery.data.defaultSort);
      setPrefsApplied(true);
    }
  }, [prefsQuery.data, prefsApplied]);

  const allItems = mediaQuery.data?.items ?? [];
  const sourceWarnings = mediaQuery.data?.errors.map((e) => e.message) ?? [];
  const albums = albumsQuery.data ?? [];
  const storage = storageQuery.data ?? null;

  const counts = useMemo(() => {
    let image = 0;
    let video = 0;
    let audio = 0;
    let document = 0;
    let favorites = 0;

    for (const item of allItems) {
      if (item.category === 'image') image += 1;
      else if (item.category === 'video') video += 1;
      else if (item.category === 'audio') audio += 1;
      else document += 1;
      if (item.isFavorite) favorites += 1;
    }

    return {
      all: allItems.length,
      image,
      video,
      audio,
      document,
      favorites,
      albums: albums.length,
    };
  }, [allItems, albums.length]);

  const existingNames = useMemo(
    () => new Set(allItems.map((i) => i.name.toLowerCase())),
    [allItems]
  );

  // Filter & sort gallery items for the active section
  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const albumNameMap = new Map<string, string>();
    for (const a of albums) {
      albumNameMap.set(a.id, a.name.toLowerCase());
    }

    const filtered = allItems.filter((item) => {
      if (activeSection === 'photos' && item.category !== 'image') return false;
      if (activeSection === 'videos' && item.category !== 'video') return false;
      if (activeSection === 'audio' && item.category !== 'audio') return false;
      if (activeSection === 'documents' && item.category !== 'document') return false;
      if (activeSection === 'favorites' && !item.isFavorite) return false;

      if (q) {
        const matchesName = item.name.toLowerCase().includes(q);
        const matchesExt = item.extension.toLowerCase().includes(q);
        const matchesCategory = item.category.toLowerCase().includes(q);
        const matchesDate = item.createdTime.slice(0, 10).includes(q);
        const matchesAlbum = (item.albumIds ?? []).some((aid) =>
          albumNameMap.get(aid)?.includes(q)
        );
        if (
          !matchesName &&
          !matchesExt &&
          !matchesCategory &&
          !matchesDate &&
          !matchesAlbum
        ) {
          return false;
        }
      }

      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sort === 'oldest') {
        return Date.parse(a.createdTime) - Date.parse(b.createdTime);
      }
      if (sort === 'name') {
        return a.name.localeCompare(b.name);
      }
      if (sort === 'size') {
        return b.size - a.size;
      }
      if (sort === 'duration') {
        return (b.durationMillis ?? 0) - (a.durationMillis ?? 0);
      }
      // newest
      return Date.parse(b.createdTime) - Date.parse(a.createdTime);
    });

    return sorted;
  }, [allItems, albums, activeSection, search, sort]);

  async function handleLogout() {
    await logout().catch(() => {});
    setAuth({ authenticated: false, googleConfigured: auth?.googleConfigured ?? true });
    queryClient.clear();
    setViewerState(null);
  }

  function handleOpenItem(item: MediaItem, scopeItems?: MediaItem[]) {
    setViewerState({ item, scopeItems: scopeItems ?? filteredItems });
    const key = mediaKey(item);
    recordMediaView(key).catch(() => {});
  }

  async function handleToggleFavorite(item: MediaItem) {
    const key = mediaKey(item);
    const nextFav = !item.isFavorite;

    // Optimistic update
    queryClient.setQueryData<{ items: MediaItem[]; errors: { source: string; message: string }[] }>(
      ['media'],
      (old) =>
        old
          ? {
              ...old,
              items: old.items.map((i) =>
                mediaKey(i) === key ? { ...i, isFavorite: nextFav } : i
              ),
            }
          : old
    );

    if (viewerState && mediaKey(viewerState.item) === key) {
      setViewerState((prev) =>
        prev
          ? {
              ...prev,
              item: { ...prev.item, isFavorite: nextFav },
              scopeItems: prev.scopeItems.map((i) =>
                mediaKey(i) === key ? { ...i, isFavorite: nextFav } : i
              ),
            }
          : null
      );
    }

    try {
      await toggleFavorite(key, nextFav);
    } catch {
      queryClient.invalidateQueries({ queryKey: ['media'] });
      toast({ title: 'Could not update favorite', variant: 'error' });
    }
  }

  function handleRequestDeleteSingle(item: MediaItem) {
    const key = mediaKey(item);
    setConfirmState({
      title: 'Delete file?',
      description: `Move "${item.name}" to Google Drive trash?`,
      confirmLabel: 'Delete',
      onConfirm: async () => {
        await deleteMedia(item.id);
        queryClient.setQueryData<{
          items: MediaItem[];
          errors: { source: string; message: string }[];
        }>(['media'], (old) =>
          old
            ? { ...old, items: old.items.filter((i) => mediaKey(i) !== key) }
            : old
        );
        if (viewerState && mediaKey(viewerState.item) === key) {
          setViewerState(null);
        }
        queryClient.invalidateQueries({ queryKey: ['storage'] });
        queryClient.invalidateQueries({ queryKey: ['albums'] });
        toast({ title: 'File deleted', variant: 'success' });
      },
    });
  }

  function handleBulkDelete() {
    const targets = allItems.filter((i) => selectedKeys.has(mediaKey(i)));
    if (targets.length === 0) return;

    setConfirmState({
      title: `Delete ${targets.length} files?`,
      description:
        'Selected files will be moved to Google Drive trash.',
      confirmLabel: `Delete ${targets.length}`,
      onConfirm: async () => {
        const res = await bulkDeleteMedia(targets.map((t) => t.id));
        const deletedSet = new Set(res.deletedKeys);
        queryClient.setQueryData<{
          items: MediaItem[];
          errors: { source: string; message: string }[];
        }>(['media'], (old) =>
          old
            ? {
                ...old,
                items: old.items.filter((i) => !deletedSet.has(mediaKey(i))),
              }
            : old
        );
        setSelectedKeys(new Set());
        setSelectionMode(false);
        queryClient.invalidateQueries({ queryKey: ['storage'] });
        queryClient.invalidateQueries({ queryKey: ['albums'] });
        toast({
          title: `Deleted ${res.deletedKeys.length} file(s)`,
          variant: res.failedKeys.length > 0 ? 'info' : 'success',
        });
      },
    });
  }

  async function handleBulkFavorite(favorite: boolean) {
    const keys = Array.from(selectedKeys);
    if (keys.length === 0) return;
    try {
      await bulkSetFavorites(keys, favorite);
      const keySet = new Set(keys);
      queryClient.setQueryData<{
        items: MediaItem[];
        errors: { source: string; message: string }[];
      }>(['media'], (old) =>
        old
          ? {
              ...old,
              items: old.items.map((i) =>
                keySet.has(mediaKey(i)) ? { ...i, isFavorite: favorite } : i
              ),
            }
          : old
      );
      toast({
        title: favorite ? 'Added to favorites' : 'Removed from favorites',
        variant: 'success',
      });
    } catch {
      toast({ title: 'Failed to update favorites', variant: 'error' });
    }
  }

  async function handleBulkDownload() {
    const targets = allItems.filter((i) => selectedKeys.has(mediaKey(i)));
    if (targets.length === 0) return;
    toast({ title: `Preparing ${targets.length} file(s) for download...`, variant: 'info' });
    try {
      await bulkDownloadMedia(targets.map((t) => t.id));
    } catch {
      toast({ title: 'Bulk download failed', variant: 'error' });
    }
  }

  async function handleUpdatePreferences(patch: Partial<UserPreferences>) {
    queryClient.setQueryData<UserPreferences>(['preferences'], (old) => ({
      ...(old ?? DEFAULT_PREFS),
      ...patch,
    }));
    try {
      await updatePreferences(patch);
      toast({ title: 'Preferences saved', variant: 'success' });
    } catch {
      toast({ title: 'Failed to save preferences', variant: 'error' });
    }
  }

  if (!auth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-app)]">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-zinc-800 border-t-sky-400" />
      </div>
    );
  }

  if (!auth.authenticated || !auth.user) {
    return <LoginGate googleConfigured={auth.googleConfigured} authError={authError} />;
  }

  const isGallerySection = [
    'gallery',
    'photos',
    'videos',
    'audio',
    'documents',
    'favorites',
    'recent',
  ].includes(activeSection);

  const headerInfo = SECTION_TITLES[activeSection];

  return (
    <div className="flex min-h-screen bg-[var(--bg-app)] text-zinc-100">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={(sec) => {
          setActiveSection(sec);
          if (sec !== 'albums') setActiveAlbumId(null);
        }}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        counts={counts}
        storage={storage}
        user={auth.user}
        onLogout={handleLogout}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          title={headerInfo.title}
          subtitle={
            isGallerySection
              ? `${filteredItems.length} ${filteredItems.length === 1 ? 'item' : 'items'}`
              : headerInfo.subtitle
          }
          search={search}
          onSearchChange={(val) => {
            setSearch(val);
            if (!isGallerySection && val.trim()) {
              setActiveSection('gallery');
            }
          }}
          sort={sort}
          onSortChange={setSort}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          selectionMode={selectionMode}
          onToggleSelectionMode={() => {
            setSelectionMode((prev) => {
              if (prev) setSelectedKeys(new Set());
              return !prev;
            });
          }}
          onOpenUpload={() => setShowUpload(true)}
          onRefresh={() => {
            mediaQuery.refetch();
            storageQuery.refetch();
            albumsQuery.refetch();
          }}
          refreshing={mediaQuery.isFetching}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          allItems={allItems}
          albums={albums}
          showGalleryControls={isGallerySection}
        />

        <main className="flex-1 px-4 py-6 pb-20 sm:px-6 md:pb-8">
          {sourceWarnings.length > 0 && (
            <div className="mb-5 space-y-2">
              {sourceWarnings.map((msg, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
                >
                  {msg}
                </div>
              ))}
            </div>
          )}

          {isGallerySection && (
            <MediaGallery
              items={filteredItems}
              loading={mediaQuery.isLoading}
              viewMode={viewMode}
              density={preferences.gridDensity}
              selectionMode={selectionMode}
              selectedKeys={selectedKeys}
              searchActive={Boolean(search.trim())}
              emptyTitle={
                search.trim()
                  ? 'No matching media'
                  : activeSection === 'favorites'
                    ? 'No favorites yet'
                    : 'Your gallery is empty'
              }
              emptyDescription={
                search.trim()
                  ? 'Try a different filename, format, or clear your search filter.'
                  : 'Upload photos, videos, audio, or documents to your Google Drive personal-gallery/ folder.'
              }
              onOpenItem={(item) => handleOpenItem(item, filteredItems)}
              onToggleSelect={(item) => {
                const key = mediaKey(item);
                setSelectedKeys((prev) => {
                  const next = new Set(prev);
                  if (next.has(key)) next.delete(key);
                  else next.add(key);
                  return next;
                });
              }}
              onSelectAll={() => {
                setSelectedKeys(new Set(filteredItems.map(mediaKey)));
              }}
              onClearSelection={() => {
                setSelectedKeys(new Set());
                setSelectionMode(false);
              }}
              onToggleFavorite={handleToggleFavorite}
              onAddSingleToAlbum={(item) => setAlbumModalKeys([mediaKey(item)])}
              onDeleteSingle={handleRequestDeleteSingle}
              onBulkFavorite={handleBulkFavorite}
              onBulkAddToAlbum={() => setAlbumModalKeys(Array.from(selectedKeys))}
              onBulkDownload={handleBulkDownload}
              onBulkDelete={handleBulkDelete}
              onOpenUpload={() => setShowUpload(true)}
              onClearSearch={() => setSearch('')}
            />
          )}

          {activeSection === 'albums' && (
            <AlbumsView
              albums={albums}
              allItems={allItems}
              activeAlbumId={activeAlbumId}
              onSelectAlbum={setActiveAlbumId}
              onCreateAlbum={async (name, description) => {
                const album = await createAlbum(name, description);
                queryClient.setQueryData<Album[]>(['albums'], (old) => [
                  album,
                  ...(old ?? []),
                ]);
                toast({ title: `Album "${album.name}" created`, variant: 'success' });
              }}
              onRenameAlbum={async (id, name) => {
                const updated = await updateAlbum(id, { name });
                queryClient.setQueryData<Album[]>(['albums'], (old) =>
                  (old ?? []).map((a) => (a.id === id ? updated : a))
                );
              }}
              onDeleteAlbum={(album) => {
                setConfirmState({
                  title: `Delete album "${album.name}"?`,
                  description:
                    'This removes the album collection. Original media files will NOT be deleted.',
                  confirmLabel: 'Delete Album',
                  onConfirm: async () => {
                    await deleteAlbum(album.id);
                    queryClient.setQueryData<Album[]>(['albums'], (old) =>
                      (old ?? []).filter((a) => a.id !== album.id)
                    );
                    if (activeAlbumId === album.id) setActiveAlbumId(null);
                    toast({ title: 'Album deleted', variant: 'success' });
                  },
                });
              }}
              onRemoveFromAlbum={async (albumId, key) => {
                const updated = await removeMediaFromAlbum(albumId, [key]);
                queryClient.setQueryData<Album[]>(['albums'], (old) =>
                  (old ?? []).map((a) => (a.id === albumId ? updated : a))
                );
              }}
              onSetAlbumCover={async (albumId, key) => {
                const updated = await updateAlbum(albumId, { coverMediaKey: key });
                queryClient.setQueryData<Album[]>(['albums'], (old) =>
                  (old ?? []).map((a) => (a.id === albumId ? updated : a))
                );
                toast({ title: 'Album cover updated', variant: 'success' });
              }}
              onOpenMedia={(item, scopeItems) => handleOpenItem(item, scopeItems)}
              onToggleFavorite={handleToggleFavorite}
            />
          )}

          {activeSection === 'storage' && (
            <StorageView storage={storage} items={allItems} />
          )}

          {activeSection === 'settings' && (
            <SettingsView
              user={auth.user}
              googleConfigured={auth.googleConfigured}
              storage={storage}
              preferences={preferences}
              onUpdatePreferences={handleUpdatePreferences}
              onLogout={handleLogout}
            />
          )}
        </main>
      </div>

      {showUpload && (
        <UploadModal
          maxUploadMb={storage?.maxUploadMb ?? 500}
          existingNames={existingNames}
          onClose={() => setShowUpload(false)}
          onUploaded={(newItem) => {
            queryClient.setQueryData<{
              items: MediaItem[];
              errors: { source: string; message: string }[];
            }>(['media'], (old) =>
              old ? { ...old, items: [newItem, ...old.items] } : { items: [newItem], errors: [] }
            );
            queryClient.invalidateQueries({ queryKey: ['storage'] });
          }}
        />
      )}

      {viewerState && (
        <MediaViewer
          item={viewerState.item}
          items={viewerState.scopeItems}
          videoAutoplay={preferences.videoAutoplay}
          onClose={() => setViewerState(null)}
          onSelect={(next) => {
            setViewerState((prev) =>
              prev ? { ...prev, item: next } : { item: next, scopeItems: filteredItems }
            );
            recordMediaView(mediaKey(next)).catch(() => {});
          }}
          onToggleFavorite={handleToggleFavorite}
          onAddToAlbum={(item) => setAlbumModalKeys([mediaKey(item)])}
          onRequestDelete={handleRequestDeleteSingle}
        />
      )}

      <AddToAlbumModal
        open={Boolean(albumModalKeys)}
        albums={albums}
        mediaKeys={albumModalKeys ?? []}
        onClose={() => setAlbumModalKeys(null)}
        onAddToAlbum={async (albumId, keys) => {
          const updated = await addMediaToAlbum(albumId, keys);
          queryClient.setQueryData<Album[]>(['albums'], (old) =>
            (old ?? []).map((a) => (a.id === albumId ? updated : a))
          );
          toast({ title: `Added to "${updated.name}"`, variant: 'success' });
        }}
        onCreateAlbumWithItems={async (name, keys) => {
          const created = await createAlbum(name, undefined, keys);
          queryClient.setQueryData<Album[]>(['albums'], (old) => [
            created,
            ...(old ?? []),
          ]);
          toast({ title: `Created album "${created.name}"`, variant: 'success' });
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title ?? ''}
        description={confirmState?.description ?? ''}
        confirmLabel={confirmState?.confirmLabel}
        destructive
        loading={confirmBusy}
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          if (!confirmState) return;
          setConfirmBusy(true);
          try {
            await confirmState.onConfirm();
            setConfirmState(null);
          } catch (err) {
            toast({
              title: err instanceof Error ? err.message : 'Action failed',
              variant: 'error',
            });
          } finally {
            setConfirmBusy(false);
          }
        }}
      />
    </div>
  );
}

export default App;
