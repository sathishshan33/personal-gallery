import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Download,
  FileText,
  FolderPlus,
  Heart,
  Info,
  Loader2,
  Maximize,
  Minimize,
  Music,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Scan,
  Trash2,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { mediaStreamUrl, mediaThumbnailUrl } from '../api';
import { mediaKey, type MediaItem } from '../types';
import { formatBytes, formatDateTime, formatSeconds } from '../utils/format';
import { Select } from './ui/Select';

interface MediaViewerProps {
  item: MediaItem;
  items: MediaItem[];
  videoAutoplay: boolean;
  onClose: () => void;
  onSelect: (item: MediaItem) => void;
  onToggleFavorite: (item: MediaItem) => void;
  onAddToAlbum: (item: MediaItem) => void;
  onRequestDelete: (item: MediaItem) => void;
}

const PLAYBACK_SPEEDS = [0.5, 1, 1.25, 1.5, 2];
const SPEED_OPTIONS = PLAYBACK_SPEEDS.map((r) => ({ value: String(r), label: `${r}x` }));

export function MediaViewer({
  item,
  items,
  videoAutoplay,
  onClose,
  onSelect,
  onToggleFavorite,
  onAddToAlbum,
  onRequestDelete,
}: MediaViewerProps) {
  const [showInfo, setShowInfo] = useState(false);
  const currentIndex = useMemo(
    () => items.findIndex((i) => i.id === item.id),
    [items, item]
  );

  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < items.length - 1;

  const goPrev = useCallback(() => {
    if (hasPrev) onSelect(items[currentIndex - 1]);
  }, [hasPrev, items, currentIndex, onSelect]);

  const goNext = useCallback(() => {
    if (hasNext) onSelect(items[currentIndex + 1]);
  }, [hasNext, items, currentIndex, onSelect]);

  // Image state
  const [zoom, setZoom] = useState(1);
  const [fitMode, setFitMode] = useState<'fit' | 'original'>('fit');
  const [rotation, setRotation] = useState(0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const [imgLoading, setImgLoading] = useState(true);
  const [imgError, setImgError] = useState(false);

  // Video / Audio state
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const playerContainerRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(videoAutoplay);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const hideControlsTimer = useRef<number | null>(null);

  // Text document preview state
  const [textPreview, setTextPreview] = useState<string | null>(null);
  const [textLoading, setTextLoading] = useState(false);

  // Touch swipe state for mobile navigation
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const key = mediaKey(item);
  const streamUrl = mediaStreamUrl(item.id);
  const downloadUrl = mediaStreamUrl(item.id, { download: true });

  // Reset per-item state when switching items
  useEffect(() => {
    setZoom(1);
    setFitMode('fit');
    setRotation(0);
    setPan({ x: 0, y: 0 });
    setImgLoading(true);
    setImgError(false);

    setPlaying(false);
    setBuffering(false);
    setMediaError(null);
    setCurrentTime(0);
    setDuration(0);
    setMuted(item.category === 'video' ? videoAutoplay : false);
    setControlsVisible(true);
    setTextPreview(null);

    const ext = item.extension.toLowerCase();
    if (
      item.category === 'document' &&
      ['.txt', '.md', '.csv', '.json'].includes(ext) &&
      item.size < 1024 * 1024
    ) {
      setTextLoading(true);
      fetch(mediaStreamUrl(item.id), { credentials: 'include' })
        .then((r) => (r.ok ? r.text() : Promise.reject(new Error('Failed to load'))))
        .then((txt) => setTextPreview(txt))
        .catch(() => setTextPreview(null))
        .finally(() => setTextLoading(false));
    } else {
      setTextLoading(false);
    }
  }, [key, item.category, item.extension, item.size, item.id, videoAutoplay]);

  const scheduleHideControls = useCallback(() => {
    if (hideControlsTimer.current) {
      window.clearTimeout(hideControlsTimer.current);
    }
    setControlsVisible(true);
    if (playing) {
      hideControlsTimer.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 2400);
    }
  }, [playing]);

  useEffect(() => {
    if (!playing) {
      setControlsVisible(true);
      if (hideControlsTimer.current) window.clearTimeout(hideControlsTimer.current);
    } else {
      scheduleHideControls();
    }
  }, [playing, scheduleHideControls]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const togglePlay = useCallback(() => {
    const el = item.category === 'video' ? videoRef.current : audioRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [item.category]);

  const seekBy = useCallback(
    (delta: number) => {
      const el = item.category === 'video' ? videoRef.current : audioRef.current;
      if (!el || !Number.isFinite(el.duration)) return;
      el.currentTime = Math.max(0, Math.min(el.duration, el.currentTime + delta));
    },
    [item.category]
  );

  const toggleMute = useCallback(() => {
    const el = item.category === 'video' ? videoRef.current : audioRef.current;
    if (!el) return;
    el.muted = !el.muted;
    setMuted(el.muted);
  }, [item.category]);

  const toggleFullscreen = useCallback(() => {
    const container = playerContainerRef.current;
    if (!container) return;
    if (!document.fullscreenElement) {
      container.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const togglePiP = useCallback(() => {
    const v = videoRef.current;
    if (!v || !document.pictureInPictureEnabled) return;
    if (document.pictureInPictureElement) {
      document.exitPictureInPicture?.().catch(() => {});
    } else {
      v.requestPictureInPicture?.().catch(() => {});
    }
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key.toLowerCase() === 'i') {
        setShowInfo((v) => !v);
        return;
      }

      if (item.category === 'video' || item.category === 'audio') {
        if (e.key === ' ' || e.key.toLowerCase() === 'k') {
          e.preventDefault();
          togglePlay();
        } else if (e.key.toLowerCase() === 'm') {
          toggleMute();
        } else if (e.key.toLowerCase() === 'f' && item.category === 'video') {
          toggleFullscreen();
        } else if (e.key.toLowerCase() === 'p' && item.category === 'video') {
          togglePiP();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          seekBy(-5);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          seekBy(5);
        } else if (e.key.toLowerCase() === 'j') {
          seekBy(-10);
        } else if (e.key.toLowerCase() === 'l') {
          seekBy(10);
        } else if (e.key === '[') {
          goPrev();
        } else if (e.key === ']') {
          goNext();
        }
      } else {
        if (e.key === 'ArrowLeft') goPrev();
        else if (e.key === 'ArrowRight') goNext();
        else if (e.key === '+' || e.key === '=') {
          setFitMode('fit');
          setZoom((z) => Math.min(5, +(z + 0.35).toFixed(2)));
        } else if (e.key === '-') {
          setFitMode('fit');
          setZoom((z) => {
            const next = Math.max(1, +(z - 0.35).toFixed(2));
            if (next === 1) setPan({ x: 0, y: 0 });
            return next;
          });
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    item.category,
    onClose,
    goPrev,
    goNext,
    togglePlay,
    toggleMute,
    toggleFullscreen,
    togglePiP,
    seekBy,
  ]);

  // Image pan & zoom handlers
  function handleImageWheel(e: ReactWheelEvent<HTMLDivElement>) {
    if (item.category !== 'image') return;
    e.preventDefault();
    setFitMode('fit');
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    setZoom((z) => {
      const next = Math.max(1, Math.min(5, +(z + delta).toFixed(2)));
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });
  }

  function handlePointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (zoom <= 1 && fitMode !== 'original') return;
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  }

  function handlePointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    setPan({
      x: dragStartRef.current.panX + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.panY + (e.clientY - dragStartRef.current.y),
    });
  }

  function handlePointerUp() {
    setDragging(false);
  }

  // Audio playlist items
  const audioPlaylist = useMemo(
    () => items.filter((i) => i.category === 'audio'),
    [items]
  );

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/95 text-zinc-100 backdrop-blur-2xl select-none"
      onTouchStart={(e) => {
        if (zoom > 1) return;
        const t = e.touches[0];
        touchStartRef.current = { x: t.clientX, y: t.clientY };
      }}
      onTouchEnd={(e) => {
        if (!touchStartRef.current || zoom > 1) return;
        const t = e.changedTouches[0];
        const dx = t.clientX - touchStartRef.current.x;
        const dy = Math.abs(t.clientY - touchStartRef.current.y);
        touchStartRef.current = null;
        if (Math.abs(dx) > 65 && dy < 80) {
          if (dx > 0) goPrev();
          else goNext();
        }
      }}
    >
      {/* Top Bar */}
      <div className="z-20 flex items-center justify-between gap-3 border-b border-white/[0.08] bg-black/60 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Close viewer"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-white">{item.name}</p>
            <p className="text-[11px] text-zinc-400 tabular-nums">
              {currentIndex >= 0 ? `${currentIndex + 1} of ${items.length} • ` : ''}
              {formatBytes(item.size)}
              {item.width && item.height ? ` • ${item.width}×${item.height}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {item.category === 'image' && (
            <div className="hidden sm:flex items-center gap-1 mr-1 rounded-xl border border-white/10 bg-white/[0.04] p-1">
              <button
                type="button"
                onClick={() => {
                  setFitMode('fit');
                  setZoom((z) => {
                    const next = Math.max(1, +(z - 0.5).toFixed(2));
                    if (next === 1) setPan({ x: 0, y: 0 });
                    return next;
                  });
                }}
                title="Zoom out"
                className="rounded-lg p-1.5 text-zinc-300 hover:bg-white/10"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="w-11 text-center text-xs tabular-nums text-zinc-300">
                {fitMode === 'original' ? '1:1' : `${Math.round(zoom * 100)}%`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setFitMode('fit');
                  setZoom((z) => Math.min(5, +(z + 0.5).toFixed(2)));
                }}
                title="Zoom in"
                className="rounded-lg p-1.5 text-zinc-300 hover:bg-white/10"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPan({ x: 0, y: 0 });
                  if (fitMode === 'fit') {
                    setFitMode('original');
                    setZoom(1);
                  } else {
                    setFitMode('fit');
                    setZoom(1);
                  }
                }}
                title={fitMode === 'fit' ? 'Original size (1:1)' : 'Fit to screen'}
                className={`rounded-lg p-1.5 ${
                  fitMode === 'original'
                    ? 'bg-sky-500/20 text-sky-400'
                    : 'text-zinc-300 hover:bg-white/10'
                }`}
              >
                <Scan className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setRotation((r) => (r - 90) % 360)}
                title="Rotate left"
                className="rounded-lg p-1.5 text-zinc-300 hover:bg-white/10"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                title="Rotate right"
                className="rounded-lg p-1.5 text-zinc-300 hover:bg-white/10"
              >
                <RotateCw className="h-4 w-4" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => onToggleFavorite(item)}
            title={item.isFavorite ? 'Remove favorite' : 'Favorite'}
            className={`rounded-xl p-2 transition-colors hover:bg-white/10 ${
              item.isFavorite ? 'text-rose-400' : 'text-zinc-300'
            }`}
          >
            <Heart className={`h-4 w-4 ${item.isFavorite ? 'fill-rose-400' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => onAddToAlbum(item)}
            title="Add to album"
            className="rounded-xl p-2 text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <FolderPlus className="h-4 w-4" />
          </button>

          <a
            href={downloadUrl}
            download={item.name}
            title="Download original"
            className="rounded-xl p-2 text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Download className="h-4 w-4" />
          </a>

          <button
            type="button"
            onClick={() => setShowInfo((v) => !v)}
            title="File info (I)"
            className={`rounded-xl p-2 transition-colors hover:bg-white/10 ${
              showInfo ? 'bg-white/10 text-sky-400' : 'text-zinc-300'
            }`}
          >
            <Info className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => onRequestDelete(item)}
            title="Delete"
            className="rounded-xl p-2 text-zinc-300 transition-colors hover:bg-rose-500/20 hover:text-rose-400"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Viewer Area + Optional Info Sidebar */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* Prev / Next Navigation Buttons */}
        {hasPrev && (
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous item"
            className="absolute left-3 top-1/2 z-20 -translate-y-1/2 rounded-full border border-white/10 bg-black/60 p-2.5 text-white/90 backdrop-blur-md transition-all hover:scale-105 hover:bg-black/80"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        {hasNext && (
          <button
            type="button"
            onClick={goNext}
            aria-label="Next item"
            className="absolute right-3 top-1/2 z-20 -translate-y-1/2 rounded-full border border-white/10 bg-black/60 p-2.5 text-white/90 backdrop-blur-md transition-all hover:scale-105 hover:bg-black/80"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}

        {/* Content Stage */}
        <div className="relative flex flex-1 items-center justify-center overflow-hidden">
          {/* IMAGE VIEWER */}
          {item.category === 'image' && (
            <div
              onWheel={handleImageWheel}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              onDoubleClick={() => {
                setFitMode('fit');
                if (zoom > 1) {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                } else {
                  setZoom(2.2);
                }
              }}
              className={`flex h-full w-full items-center justify-center overflow-hidden ${
                zoom > 1 || fitMode === 'original' ? 'cursor-grab active:cursor-grabbing' : ''
              }`}
            >
              {imgLoading && !imgError && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <Loader2 className="h-8 w-8 animate-spin text-sky-400" />
                </div>
              )}

              {imgError ? (
                <div className="flex flex-col items-center gap-3 text-center p-6">
                  <AlertCircle className="h-10 w-10 text-rose-400" />
                  <p className="text-sm text-zinc-300">
                    Unable to preview this image format in your browser.
                  </p>
                  <a
                    href={downloadUrl}
                    download={item.name}
                    className="rounded-xl bg-white/10 px-4 py-2 text-sm font-medium text-white hover:bg-white/15"
                  >
                    Download Original
                  </a>
                </div>
              ) : (
                <img
                  src={streamUrl}
                  alt={item.name}
                  draggable={false}
                  onLoad={() => setImgLoading(false)}
                  onError={() => {
                    setImgLoading(false);
                    setImgError(true);
                  }}
                  style={{
                    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rotation}deg)`,
                    transition: dragging ? 'none' : 'transform 0.16s ease-out',
                  }}
                  className={
                    fitMode === 'original'
                      ? 'max-h-none max-w-none'
                      : 'max-h-[calc(100vh-88px)] max-w-[calc(100vw-32px)] object-contain'
                  }
                />
              )}
            </div>
          )}

          {/* CUSTOM VIDEO PLAYER */}
          {item.category === 'video' && (
            <div
              ref={playerContainerRef}
              onMouseMove={scheduleHideControls}
              onClick={togglePlay}
              className="relative flex h-full w-full items-center justify-center bg-black"
            >
              <video
                ref={videoRef}
                key={key}
                src={streamUrl}
                autoPlay={videoAutoplay}
                muted={muted}
                playsInline
                preload="metadata"
                onLoadedMetadata={(e) => {
                  const v = e.currentTarget;
                  setDuration(v.duration || 0);
                  v.volume = volume;
                  v.playbackRate = playbackRate;
                  // Restore saved playback position for longer videos
                  try {
                    const saved = Number(localStorage.getItem(`pg_resume_${key}`) ?? 0);
                    if (saved > 5 && v.duration > 30 && saved < v.duration - 5) {
                      v.currentTime = saved;
                    }
                  } catch {
                    // Ignore storage errors
                  }
                }}
                onTimeUpdate={(e) => {
                  const t = e.currentTarget.currentTime;
                  setCurrentTime(t);
                  if (e.currentTarget.duration > 30) {
                    try {
                      localStorage.setItem(`pg_resume_${key}`, String(Math.floor(t)));
                    } catch {
                      // Ignore
                    }
                  }
                }}
                onPlay={() => {
                  setPlaying(true);
                  setBuffering(false);
                }}
                onPause={() => setPlaying(false)}
                onWaiting={() => setBuffering(true)}
                onCanPlay={() => setBuffering(false)}
                onEnded={() => {
                  setPlaying(false);
                  try {
                    localStorage.removeItem(`pg_resume_${key}`);
                  } catch {
                    // Ignore
                  }
                }}
                onError={() => {
                  setBuffering(false);
                  setMediaError(
                    'Unable to play this video directly from Google Drive. Your session may have expired or the format is unsupported in this browser.'
                  );
                }}
                className="max-h-full max-w-full"
              />

              {buffering && !mediaError && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="rounded-full bg-black/60 p-4 backdrop-blur-md">
                    <Loader2 className="h-8 w-8 animate-spin text-sky-400" />
                  </div>
                </div>
              )}

              {mediaError && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 p-6 text-center"
                >
                  <AlertCircle className="h-10 w-10 text-rose-400" />
                  <p className="max-w-md text-sm text-zinc-300">{mediaError}</p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <a
                      href={downloadUrl}
                      download={item.name}
                      className="rounded-[6px] border border-white/15 bg-white/10 px-4 py-2 text-sm font-medium text-white hover:bg-white/15"
                    >
                      Download Video
                    </a>
                  </div>
                </div>
              )}

              {/* Custom Video Controls Overlay */}
              <div
                onClick={(e) => e.stopPropagation()}
                className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-4 pb-4 pt-12 transition-opacity duration-200 sm:px-6 ${
                  controlsVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
                }`}
              >
                {/* Seek Bar */}
                <input
                  type="range"
                  min={0}
                  max={duration || 0}
                  step={0.1}
                  value={currentTime}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (videoRef.current) videoRef.current.currentTime = val;
                    setCurrentTime(val);
                  }}
                  className="mb-3 h-1.5 w-full cursor-pointer accent-sky-400"
                  aria-label="Seek video"
                />

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 sm:gap-3">
                    <button
                      type="button"
                      onClick={togglePlay}
                      className="rounded-lg p-1.5 text-white hover:bg-white/10"
                      aria-label={playing ? 'Pause' : 'Play'}
                    >
                      {playing ? (
                        <Pause className="h-5 w-5 fill-white" />
                      ) : (
                        <Play className="h-5 w-5 fill-white" />
                      )}
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={toggleMute}
                        className="rounded-lg p-1.5 text-zinc-200 hover:bg-white/10"
                        aria-label={muted ? 'Unmute' : 'Mute'}
                      >
                        {muted || volume === 0 ? (
                          <VolumeX className="h-4 w-4" />
                        ) : (
                          <Volume2 className="h-4 w-4" />
                        )}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={muted ? 0 : volume}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setVolume(v);
                          if (videoRef.current) {
                            videoRef.current.volume = v;
                            videoRef.current.muted = v === 0;
                          }
                          setMuted(v === 0);
                        }}
                        className="hidden w-20 cursor-pointer accent-sky-400 sm:block"
                        aria-label="Volume"
                      />
                    </div>

                    <span className="text-xs tabular-nums text-zinc-300">
                      {formatSeconds(currentTime)} / {formatSeconds(duration)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2">
                    <Select
                      value={String(playbackRate)}
                      onValueChange={(val) => {
                        const rate = Number(val);
                        setPlaybackRate(rate);
                        if (videoRef.current) videoRef.current.playbackRate = rate;
                      }}
                      options={SPEED_OPTIONS}
                      ariaLabel="Playback speed"
                      size="sm"
                      align="end"
                    />

                    {typeof document !== 'undefined' && document.pictureInPictureEnabled && (
                      <button
                        type="button"
                        onClick={togglePiP}
                        title="Picture-in-Picture (P)"
                        className="rounded-lg p-1.5 text-zinc-200 hover:bg-white/10"
                      >
                        <PictureInPicture2 className="h-4 w-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={toggleFullscreen}
                      title="Fullscreen (F)"
                      className="rounded-lg p-1.5 text-zinc-200 hover:bg-white/10"
                    >
                      {isFullscreen ? (
                        <Minimize className="h-4 w-4" />
                      ) : (
                        <Maximize className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* AUDIO PLAYER */}
          {item.category === 'audio' && (
            <div className="flex h-full w-full max-w-2xl flex-col items-center justify-center px-6 py-8">
              <div className="w-full rounded-3xl border border-white/10 bg-[#121216] p-6 shadow-2xl sm:p-8">
                <div className="flex flex-col items-center text-center sm:flex-row sm:items-center sm:text-left gap-6">
                  <div className="relative h-36 w-36 shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-rose-500/20 via-zinc-900 to-sky-500/20 flex items-center justify-center">
                    {item.hasThumbnail ? (
                      <img
                        src={mediaThumbnailUrl(item.id)}
                        alt=""
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className="h-full w-full object-cover"
                      />
                    ) : null}
                    <Music className="h-12 w-12 text-rose-400/80" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <span className="inline-block rounded-[4px] bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                      {item.extension.replace('.', '') || 'AUDIO'}
                    </span>
                    <h2 className="mt-2 truncate text-lg font-semibold text-white">
                      {item.name}
                    </h2>
                    <p className="mt-1 text-xs text-zinc-400">
                      Google Drive ({formatBytes(item.size)})
                    </p>
                  </div>
                </div>

                <audio
                  ref={audioRef}
                  key={key}
                  src={streamUrl}
                  onLoadedMetadata={(e) => {
                    setDuration(e.currentTarget.duration || 0);
                    e.currentTarget.volume = volume;
                    e.currentTarget.playbackRate = playbackRate;
                  }}
                  onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onEnded={() => {
                    setPlaying(false);
                    const idx = audioPlaylist.findIndex((a) => a.id === item.id);
                    if (idx >= 0 && idx < audioPlaylist.length - 1) {
                      onSelect(audioPlaylist[idx + 1]);
                    }
                  }}
                />

                <div className="mt-6">
                  <input
                    type="range"
                    min={0}
                    max={duration || 0}
                    step={0.1}
                    value={currentTime}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (audioRef.current) audioRef.current.currentTime = val;
                      setCurrentTime(val);
                    }}
                    className="h-1.5 w-full cursor-pointer accent-rose-400"
                  />
                  <div className="mt-1.5 flex justify-between text-xs tabular-nums text-zinc-400">
                    <span>{formatSeconds(currentTime)}</span>
                    <span>{formatSeconds(duration)}</span>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={toggleMute}
                      className="rounded-lg p-1.5 text-zinc-300 hover:bg-white/10"
                    >
                      {muted || volume === 0 ? (
                        <VolumeX className="h-4 w-4" />
                      ) : (
                        <Volume2 className="h-4 w-4" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={muted ? 0 : volume}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setVolume(v);
                        if (audioRef.current) {
                          audioRef.current.volume = v;
                          audioRef.current.muted = v === 0;
                        }
                        setMuted(v === 0);
                      }}
                      className="w-20 cursor-pointer accent-rose-400"
                    />
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={goPrev}
                      disabled={!hasPrev}
                      className="rounded-full p-2 text-zinc-300 hover:bg-white/10 disabled:opacity-30"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={togglePlay}
                      className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-zinc-950 transition-transform hover:scale-105"
                    >
                      {playing ? (
                        <Pause className="h-5 w-5 fill-zinc-950" />
                      ) : (
                        <Play className="ml-0.5 h-5 w-5 fill-zinc-950" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={goNext}
                      disabled={!hasNext}
                      className="rounded-full p-2 text-zinc-300 hover:bg-white/10 disabled:opacity-30"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </div>

                  <Select
                    value={String(playbackRate)}
                    onValueChange={(val) => {
                      const rate = Number(val);
                      setPlaybackRate(rate);
                      if (audioRef.current) audioRef.current.playbackRate = rate;
                    }}
                    options={SPEED_OPTIONS}
                    ariaLabel="Playback speed"
                    size="sm"
                    align="end"
                  />
                </div>

                {/* Playlist Strip */}
                {audioPlaylist.length > 1 && (
                  <div className="mt-6 border-t border-white/[0.08] pt-4">
                    <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                      Audio Queue ({audioPlaylist.length})
                    </p>
                    <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                      {audioPlaylist.map((track) => {
                        const active = track.id === item.id;
                        return (
                          <button
                            key={mediaKey(track)}
                            type="button"
                            onClick={() => onSelect(track)}
                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                              active
                                ? 'bg-rose-500/15 font-medium text-rose-300'
                                : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
                            }`}
                          >
                            <span className="truncate">{track.name}</span>
                            <span className="ml-2 shrink-0 tabular-nums text-[11px] text-zinc-500">
                              {track.durationMillis
                                ? formatSeconds(track.durationMillis / 1000)
                                : formatBytes(track.size)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* DOCUMENT VIEWER */}
          {item.category === 'document' && (
            <div className="flex h-full w-full items-center justify-center p-4 sm:p-8">
              {item.extension.toLowerCase() === '.pdf' ? (
                <iframe
                  src={streamUrl}
                  title={item.name}
                  className="h-full w-full max-w-5xl rounded-2xl border border-white/10 bg-zinc-900"
                />
              ) : textLoading ? (
                <Loader2 className="h-8 w-8 animate-spin text-sky-400" />
              ) : textPreview !== null ? (
                <div className="h-full w-full max-w-4xl overflow-auto rounded-2xl border border-white/10 bg-[#121216] p-6">
                  <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-zinc-200">
                    {textPreview}
                  </pre>
                </div>
              ) : (
                <div className="flex max-w-md flex-col items-center rounded-3xl border border-white/10 bg-[#121216] p-8 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
                    <FileText className="h-8 w-8" />
                  </div>
                  <h3 className="mt-4 break-all text-base font-semibold text-white">
                    {item.name}
                  </h3>
                  <p className="mt-1.5 text-xs text-zinc-400">
                    {item.mimeType} • {formatBytes(item.size)}
                  </p>
                  <a
                    href={downloadUrl}
                    download={item.name}
                    className="mt-6 inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-medium text-zinc-950 hover:bg-sky-400"
                  >
                    <Download className="h-4 w-4" />
                    Download File
                  </a>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Collapsible Info Panel */}
        {showInfo && (
          <aside className="z-20 w-72 shrink-0 overflow-y-auto border-l border-white/10 bg-[#101013]/95 p-5 backdrop-blur-xl">
            <h3 className="text-sm font-semibold text-white">Details</h3>
            <dl className="mt-4 space-y-3.5 text-xs">
              <div>
                <dt className="text-zinc-500">Filename</dt>
                <dd className="mt-0.5 break-all font-medium text-zinc-200">{item.name}</dd>
              </div>
              <div>
                <dt className="text-zinc-500">Storage</dt>
                <dd className="mt-0.5 inline-flex items-center gap-1.5 font-medium text-zinc-200">
                  <Cloud className="h-3.5 w-3.5 text-sky-400" />
                  Google Drive (personal-gallery/)
                </dd>
              </div>
              <div>
                <dt className="text-zinc-500">Type</dt>
                <dd className="mt-0.5 text-zinc-200">{item.mimeType}</dd>
              </div>
              <div>
                <dt className="text-zinc-500">Size</dt>
                <dd className="mt-0.5 tabular-nums text-zinc-200">
                  {formatBytes(item.size)}
                </dd>
              </div>
              {item.width && item.height && (
                <div>
                  <dt className="text-zinc-500">Dimensions</dt>
                  <dd className="mt-0.5 tabular-nums text-zinc-200">
                    {item.width} × {item.height}
                  </dd>
                </div>
              )}
              {item.durationMillis && (
                <div>
                  <dt className="text-zinc-500">Duration</dt>
                  <dd className="mt-0.5 tabular-nums text-zinc-200">
                    {formatSeconds(item.durationMillis / 1000)}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-zinc-500">Created</dt>
                <dd className="mt-0.5 text-zinc-200">{formatDateTime(item.createdTime)}</dd>
              </div>
              <div>
                <dt className="text-zinc-500">Modified</dt>
                <dd className="mt-0.5 text-zinc-200">{formatDateTime(item.modifiedTime)}</dd>
              </div>
            </dl>
          </aside>
        )}
      </div>
    </div>
  );
}
