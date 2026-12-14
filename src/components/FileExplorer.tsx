import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  ChevronRight,
  Clock,
  CornerUpRight,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  File,
  FileArchive,
  FileCode2,
  FilePlus2,
  FileText,
  Folder,
  FolderPlus,
  Globe,
  HardDrive,
  Home,
  Image,
  LayoutGrid,
  LayoutList,
  List,
  LogOut,
  Monitor,
  Music,
  PanelLeft,
  PanelRight,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Usb,
  Video,
  X,
} from 'lucide-react';
import { detectDocumentInfo, getFileExtension } from '../utils/document';
import {
  ARCHIVE_EXTENSIONS,
  AUDIO_EXTENSIONS,
  formatFileSize,
  formatFullTimestamp,
  formatModifiedDate,
  IMAGE_EXTENSIONS,
  MODEL_3D_EXTENSIONS,
  shouldOpenExternally,
  sortNativeEntries,
  VIDEO_EXTENSIONS,
  type ExplorerSortDir,
  type ExplorerSortKey,
  type ExplorerViewType,
} from '../utils/explorerFormat';
import {
  copyPaths,
  createPath,
  deletePath,
  emptyTrash,
  getThunarPlaces,
  isTauriRuntime,
  listDir,
  mountDevice,
  movePaths,
  onDirChanged,
  onPlacesChanged,
  openTerminalHere,
  openWithSystem,
  readFile,
  renamePath,
  trashPath,
  unmountDevice,
  type FsEntry,
  type ThunarPlace,
} from '../utils/nativeFs';
import type { NoteTab } from '../utils/storage';
import { ConfirmDeleteDialog, type DeleteDialogMode } from './ConfirmDeleteDialog';
import { ExplorerContextMenu, type ContextMenuState } from './ExplorerContextMenu';

interface FileExplorerProps {
  activeTab: NoteTab | null;
  tabs: NoteTab[];
  navigateTarget?: { path: string; tick: number } | null;
  fullWidth?: boolean;
  notepadOpen?: boolean;
  onShowNotepad?: () => void;
  onOpenNativeFile: (title: string, path: string, content: string) => void;
  onFocusTab: (tabId: string) => void;
  onPathRenamed?: (oldPath: string, newPath: string, newName: string) => void;
  onPathDeleted?: (path: string, isDir: boolean) => void;
  onCollapseSidebar: () => void;
  onCloseMobileDrawer?: () => void;
}

interface PendingCreateState {
  isDir: boolean;
  value: string;
}

interface PendingDeleteState {
  entry: FsEntry | null;
  mode: DeleteDialogMode;
}

interface ClipboardState {
  mode: 'copy' | 'cut';
  paths: string[];
}

const WIDTH_STORAGE_KEY = 'thefiler.explorer.width';
const VIEW_STORAGE_KEY = 'thefiler.explorer.view';
const DEFAULT_EXPLORER_WIDTH = 460;
const MIN_EXPLORER_WIDTH = 368;
const MAX_EXPLORER_WIDTH = 960;

const ICON_TONE = 'text-zinc-500 dark:text-zinc-400';

function isVirtualLocation(path: string): boolean {
  return path === 'recent' || path === 'trash' || path === 'network';
}

function getPlaceIcon(iconName: string) {
  switch (iconName) {
    case 'computer':
    case 'desktop':
      return Monitor;
    case 'home':
      return Home;
    case 'recent':
      return Clock;
    case 'trash':
      return Trash2;
    case 'documents':
    case 'pictures':
    case 'videos':
    case 'music':
      return Folder;
    case 'downloads':
      return Download;
    case 'filesystem':
    case 'hdd':
      return HardDrive;
    case 'usb':
      return Usb;
    case 'network':
      return Globe;
    default:
      return Folder;
  }
}

function getEntryIcon(entry: FsEntry) {
  if (entry.is_dir) {
    return Folder;
  }
  const ext = getFileExtension(entry.name);
  if (IMAGE_EXTENSIONS.has(ext)) return Image;
  if (AUDIO_EXTENSIONS.has(ext)) return Music;
  if (VIDEO_EXTENSIONS.has(ext)) return Video;
  if (MODEL_3D_EXTENSIONS.has(ext)) return Box;
  if (ARCHIVE_EXTENSIONS.has(ext)) return FileArchive;
  const info = detectDocumentInfo(entry.name);
  if (info.kind === 'code') return FileCode2;
  if (info.kind === 'markdown' || ext === 'txt' || ext === 'log') return FileText;
  return File;
}

function joinPath(dir: string, name: string): string {
  if (dir === '/') return `/${name}`;
  return `${dir.replace(/\/+$/, '')}/${name}`;
}

function loadSavedWidth(): number {
  try {
    const raw = localStorage.getItem(WIDTH_STORAGE_KEY);
    if (!raw) return DEFAULT_EXPLORER_WIDTH;
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      return Math.max(MIN_EXPLORER_WIDTH, Math.min(MAX_EXPLORER_WIDTH, parsed));
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_EXPLORER_WIDTH;
}

function loadSavedView(): ExplorerViewType {
  try {
    const raw = localStorage.getItem(VIEW_STORAGE_KEY);
    if (raw === 'details' || raw === 'list' || raw === 'grid') {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return 'details';
}

export function FileExplorer({
  activeTab,
  tabs,
  navigateTarget = null,
  fullWidth = false,
  notepadOpen = true,
  onShowNotepad,
  onOpenNativeFile,
  onFocusTab,
  onPathRenamed,
  onPathDeleted,
  onCollapseSidebar,
  onCloseMobileDrawer,
}: FileExplorerProps) {
  const [explorerWidth, setExplorerWidth] = useState<number>(loadSavedWidth);
  const [viewType, setViewType] = useState<ExplorerViewType>(loadSavedView);
  const [sortBy, setSortBy] = useState<ExplorerSortKey>('name');
  const [sortDir, setSortDir] = useState<ExplorerSortDir>('asc');

  const [currentPath, setCurrentPath] = useState<string>('');
  const [homePath, setHomePath] = useState<string>('');
  const [homeLabel, setHomeLabel] = useState<string>('Home');
  const [entries, setEntries] = useState<FsEntry[]>([]);
  const [places, setPlaces] = useState<ThunarPlace[]>([]);
  const [selectedPlaceKey, setSelectedPlaceKey] = useState<string | null>(null);
  const [selectedEntryPath, setSelectedEntryPath] = useState<string | null>(null);
  const [navHistory, setNavHistory] = useState<string[]>([]);
  const [navIndex, setNavIndex] = useState<number>(-1);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState<boolean>(false);
  const [filterOpen, setFilterOpen] = useState<boolean>(false);
  const [filterQuery, setFilterQuery] = useState<string>('');

  const [editingLocation, setEditingLocation] = useState<boolean>(false);
  const [locationDraft, setLocationDraft] = useState<string>('');

  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [pendingCreate, setPendingCreate] = useState<PendingCreateState | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteState | null>(null);
  const [clipboard, setClipboard] = useState<ClipboardState | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [isResizing, setIsResizing] = useState(false);

  const isResizingRef = useRef(false);
  const breadcrumbNavRef = useRef<HTMLElement>(null);
  const mountingDeviceRef = useRef<string | null>(null);
  const currentPathRef = useRef<string>('');
  currentPathRef.current = currentPath;

  const showExplorerNotice = useCallback((msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => {
      setStatusNotice((prev) => (prev === msg ? null : prev));
    }, 2200);
  }, []);

  const cycleViewType = () => {
    const order: ExplorerViewType[] = ['details', 'list', 'grid'];
    const next = order[(order.indexOf(viewType) + 1) % order.length];
    setViewType(next);
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  const toggleSort = (column: ExplorerSortKey) => {
    if (sortBy === column) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(column);
      setSortDir('asc');
    }
  };

  // Scroll the breadcrumb address bar horizontally on mouse wheel hover
  useEffect(() => {
    if (editingLocation) return;
    const nav = breadcrumbNavRef.current;
    if (!nav) return;

    const onWheel = (e: WheelEvent) => {
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (delta !== 0) {
        e.preventDefault();
        nav.scrollLeft += delta;
      }
    };

    nav.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      nav.removeEventListener('wheel', onWheel);
    };
  }, [editingLocation]);

  // Keep the active (rightmost) breadcrumb visible after navigating
  useEffect(() => {
    if (editingLocation) return;
    const nav = breadcrumbNavRef.current;
    if (nav) {
      nav.scrollLeft = nav.scrollWidth;
    }
  }, [currentPath, editingLocation]);

  const loadDirectory = useCallback(
    async (
      targetPath: string,
      pushHistory: boolean,
      placeKey?: string | null,
      silent = false
    ) => {
      if (!isTauriRuntime()) {
        setIsLoading(false);
        setErrorMessage('Native file browsing requires running the Tauri desktop app.');
        setEntries([]);
        return;
      }

      if (!silent) {
        setIsLoading(true);
        setErrorMessage(null);
      }
      try {
        const res = await listDir(targetPath);
        const resolved = res.resolved_path;
        setEntries(res.entries);
        setCurrentPath(resolved);
        if (!homePath && (targetPath === '' || targetPath === 'home')) {
          setHomePath(resolved);
        }

        if (placeKey !== undefined) {
          setSelectedPlaceKey(placeKey);
        } else if (!silent) {
          setSelectedPlaceKey(null);
        }

        if (pushHistory) {
          setNavHistory((prev) => {
            const base = prev.slice(0, navIndex + 1);
            if (base[base.length - 1] === resolved) {
              return base;
            }
            const next = [...base, resolved];
            setNavIndex(next.length - 1);
            return next;
          });
        }
      } catch (err) {
        if (!silent) {
          const message = err instanceof Error ? err.message : String(err);
          setErrorMessage(message || 'Unable to open this location.');
        }
      } finally {
        if (!silent) {
          setIsLoading(false);
        }
      }
    },
    [homePath, navIndex]
  );

  // Load Thunar places + subscribe to real-time device & active directory changes
  useEffect(() => {
    let active = true;
    let unlistenPlaces: (() => void) | undefined;
    let unlistenDir: (() => void) | undefined;

    const applyPlaces = (loadedPlaces: ThunarPlace[]) => {
      if (!active) return;
      setPlaces(loadedPlaces);
      const homePlace = loadedPlaces.find((p) => p.icon === 'home');
      if (homePlace) {
        setHomePath((prev) => prev || homePlace.path);
        setHomeLabel(homePlace.name);
        setSelectedPlaceKey((prev) => prev ?? `${homePlace.category}:${homePlace.name}`);
      }
    };

    getThunarPlaces().then(applyPlaces);

    if (isTauriRuntime()) {
      onPlacesChanged(applyPlaces)
        .then((fn) => {
          if (active) unlistenPlaces = fn;
          else fn();
        })
        .catch(() => {});

      onDirChanged(() => {
        if (!active) return;
        const cp = currentPathRef.current;
        if (cp) {
          void loadDirectory(cp, false, undefined, true);
        }
      })
        .then((fn) => {
          if (active) unlistenDir = fn;
          else fn();
        })
        .catch(() => {});
    }

    const handleFocus = () => {
      getThunarPlaces().then(applyPlaces);
      const cp = currentPathRef.current;
      if (cp) {
        void loadDirectory(cp, false, undefined, true);
      }
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      active = false;
      window.removeEventListener('focus', handleFocus);
      unlistenPlaces?.();
      unlistenDir?.();
    };
  }, [loadDirectory]);

  // Refresh current directory when another part of the app saves a file to disk
  useEffect(() => {
    const onFsChanged = () => {
      if (currentPath) {
        void loadDirectory(currentPath, false, selectedPlaceKey, true);
      }
    };
    window.addEventListener('thefiler:fs-changed', onFsChanged);
    return () => window.removeEventListener('thefiler:fs-changed', onFsChanged);
  }, [currentPath, loadDirectory, selectedPlaceKey]);

  // Initial directory load (Home)
  useEffect(() => {
    void loadDirectory('', true);
    // Run only once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const navigateTo = useCallback(
    async (targetPath: string, placeKey?: string | null) => {
      if (targetPath.startsWith('mount:')) {
        const devicePath = targetPath.slice('mount:'.length);
        if (mountingDeviceRef.current === devicePath) {
          return;
        }
        mountingDeviceRef.current = devicePath;
        setErrorMessage(null);
        setIsLoading(true);
        try {
          const mountpoint = await mountDevice(devicePath);
          const refreshed = await getThunarPlaces();
          setPlaces(refreshed);
          setPendingCreate(null);
          setRenamingPath(null);
          setFilterQuery('');
          setSelectedEntryPath(null);
          void loadDirectory(mountpoint, true, placeKey);
        } catch (err) {
          setIsLoading(false);
          setErrorMessage(err instanceof Error ? err.message : String(err));
        } finally {
          if (mountingDeviceRef.current === devicePath) {
            mountingDeviceRef.current = null;
          }
        }
        return;
      }

      if (targetPath === currentPath && !isVirtualLocation(targetPath)) {
        if (placeKey !== undefined) setSelectedPlaceKey(placeKey);
        return;
      }
      setPendingCreate(null);
      setRenamingPath(null);
      setFilterQuery('');
      setSelectedEntryPath(null);
      void loadDirectory(targetPath, true, placeKey);
    },
    [currentPath, loadDirectory]
  );

  // External navigation requests (e.g., CLI directory argument or dropped folder)
  useEffect(() => {
    if (navigateTarget?.path) {
      void navigateTo(navigateTarget.path);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigateTarget?.tick]);

  const handleGoBack = useCallback(() => {
    if (navIndex > 0) {
      const nextIdx = navIndex - 1;
      setNavIndex(nextIdx);
      setPendingCreate(null);
      setRenamingPath(null);
      setSelectedEntryPath(null);
      void loadDirectory(navHistory[nextIdx], false);
    }
  }, [navIndex, navHistory, loadDirectory]);

  const handleGoForward = useCallback(() => {
    if (navIndex < navHistory.length - 1) {
      const nextIdx = navIndex + 1;
      setNavIndex(nextIdx);
      setPendingCreate(null);
      setRenamingPath(null);
      setSelectedEntryPath(null);
      void loadDirectory(navHistory[nextIdx], false);
    }
  }, [navIndex, navHistory, loadDirectory]);

  const canGoUp = Boolean(
    currentPath && currentPath !== '/' && !isVirtualLocation(currentPath)
  );

  const handleGoUp = useCallback(() => {
    if (!canGoUp) return;
    const trimmed = currentPath.replace(/\/+$/, '');
    const slashIdx = trimmed.lastIndexOf('/');
    const parent = slashIdx <= 0 ? '/' : trimmed.slice(0, slashIdx);
    void navigateTo(parent);
  }, [canGoUp, currentPath, navigateTo]);

  const handleRefresh = useCallback(() => {
    getThunarPlaces().then(setPlaces);
    void loadDirectory(currentPath || '', false, selectedPlaceKey);
  }, [currentPath, loadDirectory, selectedPlaceKey]);

  const handleUnmountPlace = async (place: ThunarPlace) => {
    setErrorMessage(null);
    try {
      await unmountDevice(place.path);
      showExplorerNotice(`Unmounted ${place.name}`);
      const refreshed = await getThunarPlaces();
      setPlaces(refreshed);
      if (
        currentPath === place.path ||
        currentPath.startsWith(`${place.path}/`)
      ) {
        const homePlace = refreshed.find((p) => p.icon === 'home');
        void navigateTo(
          homePath || '',
          homePlace ? `${homePlace.category}:${homePlace.name}` : null
        );
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  };

  const canModifyCurrentDir = Boolean(currentPath && !isVirtualLocation(currentPath));

  const startCreate = (isDir: boolean) => {
    if (!canModifyCurrentDir) return;
    setErrorMessage(null);
    setPendingCreate({
      isDir,
      value: isDir ? 'New Folder' : 'untitled.md',
    });
  };

  const commitCreate = async () => {
    if (!pendingCreate || !canModifyCurrentDir) {
      setPendingCreate(null);
      return;
    }
    const name = pendingCreate.value.trim();
    const isDir = pendingCreate.isDir;
    setPendingCreate(null);

    if (!name || name.includes('/')) {
      if (name.includes('/')) {
        setErrorMessage('Names cannot contain "/".');
      }
      return;
    }

    const newFullPath = joinPath(currentPath, name);
    try {
      await createPath(newFullPath, isDir);
      const res = await listDir(currentPath);
      setEntries(res.entries);
      if (!isDir) {
        onOpenNativeFile(name, newFullPath, '');
        onCloseMobileDrawer?.();
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  };

  const beginRename = (entry: FsEntry) => {
    setErrorMessage(null);
    setRenamingPath(entry.path);
    setRenameDraft(entry.name);
  };

  const commitRename = async (entry: FsEntry) => {
    const newName = renameDraft.trim();
    setRenamingPath(null);
    if (!newName || newName === entry.name) return;
    if (newName.includes('/')) {
      setErrorMessage('Names cannot contain "/".');
      return;
    }

    const lastSlash = entry.path.lastIndexOf('/');
    const parent = lastSlash <= 0 ? '/' : entry.path.slice(0, lastSlash);
    const newPath = joinPath(parent, newName);

    try {
      await renamePath(entry.path, newPath);
      onPathRenamed?.(entry.path, newPath, newName);
      setSelectedEntryPath(newPath);
      const res = await listDir(currentPath);
      setEntries(res.entries);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  };

  const requestTrashOrDelete = (entry: FsEntry, forcePermanent = false) => {
    const isTrashDir = currentPath === 'trash';
    const mode: DeleteDialogMode =
      forcePermanent || isTrashDir ? 'permanent' : 'trash';
    setPendingDelete({ entry, mode });
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const { entry, mode } = pendingDelete;
    setPendingDelete(null);

    try {
      if (mode === 'empty-trash') {
        await emptyTrash();
        showExplorerNotice('Trash emptied');
      } else if (entry) {
        if (mode === 'trash') {
          await trashPath(entry.path);
          showExplorerNotice(`Moved ${entry.name} to Trash`);
        } else {
          await deletePath(entry.path, entry.is_dir && !entry.is_symlink);
          showExplorerNotice(`Deleted ${entry.name}`);
        }
        onPathDeleted?.(entry.path, entry.is_dir && !entry.is_symlink);
        if (selectedEntryPath === entry.path) {
          setSelectedEntryPath(null);
        }
      }
      const res = await listDir(currentPath);
      setEntries(res.entries);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  };

  const handlePaste = useCallback(async () => {
    if (!clipboard || !canModifyCurrentDir) return;
    setErrorMessage(null);
    try {
      if (clipboard.mode === 'copy') {
        await copyPaths(clipboard.paths, currentPath);
        showExplorerNotice(
          `Copied ${clipboard.paths.length} ${clipboard.paths.length === 1 ? 'item' : 'items'}`
        );
      } else {
        const movedTargets = await movePaths(clipboard.paths, currentPath);
        for (let i = 0; i < clipboard.paths.length; i += 1) {
          const oldPath = clipboard.paths[i];
          const newPath = movedTargets[i];
          if (newPath && newPath !== oldPath) {
            const newName = newPath.split('/').pop() || '';
            onPathRenamed?.(oldPath, newPath, newName);
          }
        }
        setClipboard(null);
        showExplorerNotice(
          `Moved ${clipboard.paths.length} ${clipboard.paths.length === 1 ? 'item' : 'items'}`
        );
      }
      const res = await listDir(currentPath);
      setEntries(res.entries);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    }
  }, [clipboard, canModifyCurrentDir, currentPath, onPathRenamed, showExplorerNotice]);

  const launchWithSystemApp = useCallback(
    async (entry: FsEntry) => {
      try {
        await openWithSystem(entry.path);
        showExplorerNotice(`Opened ${entry.name}`);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : String(err));
      }
    },
    [showExplorerNotice]
  );

  const handleOpenEntry = useCallback(
    async (entry: FsEntry) => {
      if (renamingPath === entry.path) return;
      setErrorMessage(null);
      setSelectedEntryPath(entry.path);

      if (entry.is_dir) {
        void navigateTo(entry.path);
        return;
      }

      if (shouldOpenExternally(entry.name)) {
        await launchWithSystemApp(entry);
        return;
      }

      const existing = tabs.find((t) => t.filePath === entry.path);
      if (existing) {
        onFocusTab(existing.id);
        onCloseMobileDrawer?.();
        return;
      }

      try {
        const content = await readFile(entry.path);
        onOpenNativeFile(entry.name, entry.path, content);
        onCloseMobileDrawer?.();
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (message.includes('Binary or non-UTF-8')) {
          await launchWithSystemApp(entry);
        } else {
          setErrorMessage(message);
        }
      }
    },
    [
      renamingPath,
      navigateTo,
      launchWithSystemApp,
      tabs,
      onFocusTab,
      onCloseMobileDrawer,
      onOpenNativeFile,
    ]
  );

  const handleOpenLocationEditor = () => {
    setLocationDraft(currentPath || homePath || '/');
    setEditingLocation(true);
  };

  const handleCommitLocation = () => {
    const raw = locationDraft.trim();
    setEditingLocation(false);
    if (!raw) return;

    let target = raw;
    if (target === '~' && homePath) {
      target = homePath;
    } else if (target.startsWith('~/') && homePath) {
      target = joinPath(homePath, target.slice(2));
    }
    void navigateTo(target);
  };

  // Drag-to-resize right edge on desktop
  const handleStartResize = (e: ReactMouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    isResizingRef.current = true;
    setIsResizing(true);
    const startX = e.clientX;
    const startWidth = explorerWidth;

    const onMouseMove = (moveEvent: MouseEvent) => {
      if (!isResizingRef.current) return;
      const delta = moveEvent.clientX - startX;
      const next = Math.max(
        MIN_EXPLORER_WIDTH,
        Math.min(MAX_EXPLORER_WIDTH, startWidth + delta)
      );
      setExplorerWidth(next);
    };

    const onMouseUp = (upEvent: MouseEvent) => {
      if (!isResizingRef.current) return;
      isResizingRef.current = false;
      setIsResizing(false);
      const delta = upEvent.clientX - startX;
      const finalWidth = Math.max(
        MIN_EXPLORER_WIDTH,
        Math.min(MAX_EXPLORER_WIDTH, startWidth + delta)
      );
      try {
        localStorage.setItem(WIDTH_STORAGE_KEY, String(finalWidth));
      } catch {
        // Ignore storage errors
      }
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const breadcrumbParts = useMemo(() => {
    if (currentPath === 'recent') return [{ name: 'Recent', path: 'recent', isHome: false }];
    if (currentPath === 'trash') return [{ name: 'Trash', path: 'trash', isHome: false }];
    if (currentPath === 'network') return [{ name: 'Browse Network', path: 'network', isHome: false }];
    if (!currentPath) return [{ name: homeLabel, path: homePath || '', isHome: true }];

    if (homePath && (currentPath === homePath || currentPath.startsWith(`${homePath}/`))) {
      const relative = currentPath.slice(homePath.length).split('/').filter(Boolean);
      const parts: Array<{ name: string; path: string; isHome: boolean }> = [
        { name: homeLabel, path: homePath, isHome: true },
      ];
      let acc = homePath;
      for (const seg of relative) {
        acc = joinPath(acc, seg);
        parts.push({ name: seg, path: acc, isHome: false });
      }
      return parts;
    }

    const parts: Array<{ name: string; path: string; isHome: boolean }> = [
      { name: 'File System', path: '/', isHome: false },
    ];
    const segments = currentPath.split('/').filter(Boolean);
    let accumulated = '';
    for (const seg of segments) {
      accumulated += `/${seg}`;
      parts.push({ name: seg, path: accumulated, isHome: false });
    }
    return parts;
  }, [currentPath, homeLabel, homePath]);

  const visibleEntries = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    const filtered = entries.filter((entry) => {
      if (!showHidden && entry.is_hidden) return false;
      if (q && !entry.name.toLowerCase().includes(q)) return false;
      return true;
    });
    return sortNativeEntries(filtered, sortBy, sortDir);
  }, [entries, showHidden, filterQuery, sortBy, sortDir]);

  const selectedEntry = useMemo(
    () => visibleEntries.find((e) => e.path === selectedEntryPath) ?? null,
    [visibleEntries, selectedEntryPath]
  );

  // Keyboard navigation inside Explorer
  const handleExplorerKeyDown = (e: ReactKeyboardEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
    ) {
      return;
    }

    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();

    if (mod && key === 'h') {
      e.preventDefault();
      setShowHidden((prev) => !prev);
      return;
    }

    if (e.altKey && e.key === 'ArrowLeft') {
      e.preventDefault();
      handleGoBack();
      return;
    }

    if (e.altKey && e.key === 'ArrowRight') {
      e.preventDefault();
      handleGoForward();
      return;
    }

    if (e.key === 'Backspace' && !mod && !e.altKey) {
      e.preventDefault();
      handleGoUp();
      return;
    }

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (visibleEntries.length === 0) return;
      e.preventDefault();
      const idx = visibleEntries.findIndex((item) => item.path === selectedEntryPath);
      const nextIdx =
        idx === -1
          ? 0
          : e.key === 'ArrowDown'
          ? Math.min(visibleEntries.length - 1, idx + 1)
          : Math.max(0, idx - 1);
      setSelectedEntryPath(visibleEntries[nextIdx].path);
      return;
    }

    if (e.key === 'Enter' && selectedEntry) {
      e.preventDefault();
      void handleOpenEntry(selectedEntry);
      return;
    }

    if (e.key === 'F2' && selectedEntry && canModifyCurrentDir) {
      e.preventDefault();
      beginRename(selectedEntry);
      return;
    }

    if (e.key === 'Delete' && selectedEntry && (canModifyCurrentDir || currentPath === 'trash')) {
      e.preventDefault();
      requestTrashOrDelete(selectedEntry, e.shiftKey);
      return;
    }

    if (mod && key === 'c' && selectedEntry && canModifyCurrentDir) {
      e.preventDefault();
      setClipboard({ mode: 'copy', paths: [selectedEntry.path] });
      showExplorerNotice(`Copied ${selectedEntry.name}`);
      return;
    }

    if (mod && key === 'x' && selectedEntry && canModifyCurrentDir) {
      e.preventDefault();
      setClipboard({ mode: 'cut', paths: [selectedEntry.path] });
      showExplorerNotice(`Cut ${selectedEntry.name}`);
      return;
    }

    if (mod && key === 'v' && clipboard && canModifyCurrentDir) {
      e.preventDefault();
      void handlePaste();
    }
  };

  const folderCount = useMemo(
    () => visibleEntries.filter((e) => e.is_dir).length,
    [visibleEntries]
  );
  const fileCount = visibleEntries.length - folderCount;
  const hiddenCount = useMemo(
    () => (showHidden ? 0 : entries.filter((e) => e.is_hidden).length),
    [entries, showHidden]
  );

  const placesGroup = places.filter((p) => p.category === 'Places');
  const devicesGroup = places.filter((p) => p.category === 'Devices');
  const networkGroup = places.filter((p) => p.category === 'Network');

  const isPlaceActive = (place: ThunarPlace) => {
    const key = `${place.category}:${place.name}`;
    if (selectedPlaceKey) {
      return selectedPlaceKey === key;
    }
    if (place.path === '/') {
      return currentPath === '/' && place.name === 'File System';
    }
    return currentPath === place.path;
  };

  const statusSummary = useMemo(() => {
    const parts: string[] = [];
    if (folderCount > 0) parts.push(`${folderCount} ${folderCount === 1 ? 'folder' : 'folders'}`);
    if (fileCount > 0) parts.push(`${fileCount} ${fileCount === 1 ? 'file' : 'files'}`);
    if (parts.length === 0) parts.push('0 items');
    return parts.join(', ');
  }, [folderCount, fileCount]);

  const cutPathsSet = useMemo(
    () => new Set(clipboard?.mode === 'cut' ? clipboard.paths : []),
    [clipboard]
  );

  const ViewIcon =
    viewType === 'details' ? LayoutList : viewType === 'list' ? List : LayoutGrid;
  const viewTitle =
    viewType === 'details'
      ? 'View: Details (Name, Size, Type, Date) — click to switch'
      : viewType === 'list'
      ? 'View: Compact List — click to switch'
      : 'View: Icon Grid — click to switch';

  const renderSortArrow = (key: ExplorerSortKey) => {
    if (sortBy !== key) return null;
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 shrink-0" />
    ) : (
      <ArrowDown className="w-3 h-3 shrink-0" />
    );
  };

  return (
    <aside
      aria-label="File Explorer"
      tabIndex={0}
      onKeyDown={handleExplorerKeyDown}
      style={{
        width: onCloseMobileDrawer
          ? 'min(92vw, 460px)'
          : fullWidth
          ? '100%'
          : `${explorerWidth}px`,
      }}
      className={`relative flex flex-col h-full bg-[#F3F3F6] dark:bg-[#18181B] border-zinc-200 dark:border-[#28282D] select-none outline-none ${
        fullWidth && !onCloseMobileDrawer
          ? 'flex-1 min-w-0'
          : 'border-r shrink-0'
      }`}
    >
      {/* Thunar Navigation Toolbar */}
      <div className="flex items-center justify-between gap-1 h-11 px-2 border-b border-zinc-200 dark:border-[#2A2A2F] shrink-0">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={handleGoBack}
            disabled={navIndex <= 0}
            aria-label="Back"
            title="Back (Alt + Left)"
            className={`h-7 w-7 inline-flex items-center justify-center rounded-md ${ICON_TONE} hover:bg-zinc-200/70 dark:hover:bg-[#27272D] disabled:opacity-35 disabled:pointer-events-none transition-colors shrink-0`}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleGoForward}
            disabled={navIndex >= navHistory.length - 1}
            aria-label="Forward"
            title="Forward (Alt + Right)"
            className={`h-7 w-7 inline-flex items-center justify-center rounded-md ${ICON_TONE} hover:bg-zinc-200/70 dark:hover:bg-[#27272D] disabled:opacity-35 disabled:pointer-events-none transition-colors shrink-0`}
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleGoUp}
            disabled={!canGoUp}
            aria-label="Up to parent folder"
            title="Up to parent folder (Backspace)"
            className={`h-7 w-7 inline-flex items-center justify-center rounded-md ${ICON_TONE} hover:bg-zinc-200/70 dark:hover:bg-[#27272D] disabled:opacity-35 disabled:pointer-events-none transition-colors shrink-0`}
          >
            <ArrowUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              const homePlace = places.find((p) => p.icon === 'home');
              void navigateTo(
                homePath || '',
                homePlace ? `${homePlace.category}:${homePlace.name}` : null
              );
            }}
            aria-label="Go to Home"
            title="Home"
            className={`h-7 w-7 inline-flex items-center justify-center rounded-md ${ICON_TONE} hover:bg-zinc-200/70 dark:hover:bg-[#27272D] transition-colors shrink-0`}
          >
            <Home className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={cycleViewType}
            aria-label="Switch explorer view type"
            title={viewTitle}
            className={`h-7 w-7 inline-flex items-center justify-center rounded-md ${ICON_TONE} hover:bg-zinc-200/70 dark:hover:bg-[#27272D] transition-colors shrink-0`}
          >
            <ViewIcon className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setFilterOpen((prev) => !prev);
              if (filterOpen) setFilterQuery('');
            }}
            aria-label="Filter files"
            aria-pressed={filterOpen}
            title="Filter current folder"
            className={`h-7 w-7 inline-flex items-center justify-center rounded-md transition-colors shrink-0 ${
              filterOpen
                ? 'bg-[#6D5AE6]/15 text-[#6D5AE6] dark:text-[#A89BFF]'
                : `${ICON_TONE} hover:bg-zinc-200/70 dark:hover:bg-[#27272D]`
            }`}
          >
            <Search className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowHidden((prev) => !prev)}
            aria-label={showHidden ? 'Hide hidden files' : 'Show hidden files'}
            aria-pressed={showHidden}
            title={`${showHidden ? 'Hide' : 'Show'} hidden files (Ctrl+H)`}
            className={`h-7 w-7 inline-flex items-center justify-center rounded-md transition-colors shrink-0 ${
              showHidden
                ? 'bg-[#6D5AE6]/15 text-[#6D5AE6] dark:text-[#A89BFF]'
                : `${ICON_TONE} hover:bg-zinc-200/70 dark:hover:bg-[#27272D]`
            }`}
          >
            {showHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={handleRefresh}
            aria-label="Refresh folder"
            title="Refresh"
            className={`h-7 w-7 inline-flex items-center justify-center rounded-md ${ICON_TONE} hover:bg-zinc-200/70 dark:hover:bg-[#27272D] transition-colors shrink-0`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => startCreate(false)}
            disabled={!canModifyCurrentDir}
            aria-label="New file"
            title="New File"
            className={`h-7 w-7 inline-flex items-center justify-center rounded-md ${ICON_TONE} hover:bg-zinc-200/70 dark:hover:bg-[#27272D] disabled:opacity-35 disabled:pointer-events-none transition-colors shrink-0`}
          >
            <FilePlus2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => startCreate(true)}
            disabled={!canModifyCurrentDir}
            aria-label="New folder"
            title="New Folder"
            className={`h-7 w-7 inline-flex items-center justify-center rounded-md ${ICON_TONE} hover:bg-zinc-200/70 dark:hover:bg-[#27272D] disabled:opacity-35 disabled:pointer-events-none transition-colors shrink-0`}
          >
            <FolderPlus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onCollapseSidebar}
            aria-label="Collapse sidebar"
            title={
              notepadOpen
                ? 'Collapse file explorer (Ctrl/Cmd + B)'
                : 'Switch to notepad (Ctrl/Cmd + B)'
            }
            className={`h-7 w-7 inline-flex items-center justify-center rounded-md ${ICON_TONE} hover:bg-zinc-200/70 dark:hover:bg-[#27272D] transition-colors shrink-0`}
          >
            <PanelLeft className="w-4 h-4" />
          </button>
          {!notepadOpen && onShowNotepad && !onCloseMobileDrawer && (
            <button
              type="button"
              onClick={onShowNotepad}
              aria-label="Show notepad"
              title="Show notepad"
              className={`h-7 w-7 inline-flex items-center justify-center rounded-md ${ICON_TONE} hover:bg-zinc-200/70 dark:hover:bg-[#27272D] transition-colors shrink-0`}
            >
              <PanelRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Thunar Breadcrumb / Editable Location Bar */}
      <div className="flex items-center gap-1 px-2 py-1.5 border-b border-zinc-200/80 dark:border-[#25252B] bg-white/70 dark:bg-[#1C1C20] shrink-0">
        {editingLocation ? (
          <input
            type="text"
            value={locationDraft}
            autoFocus
            aria-label="Enter directory path"
            onChange={(e) => setLocationDraft(e.target.value)}
            onBlur={() => setEditingLocation(false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                handleCommitLocation();
              } else if (e.key === 'Escape') {
                setEditingLocation(false);
              }
            }}
            className="flex-1 min-w-0 bg-zinc-100 dark:bg-[#27272C] px-2 py-0.5 rounded text-xs font-mono text-zinc-900 dark:text-zinc-100 outline-none border border-[#6D5AE6] dark:border-[#8B7CF6]"
          />
        ) : (
          <>
            <nav
              ref={breadcrumbNavRef}
              aria-label="Directory path"
              className="flex flex-1 min-w-0 items-center gap-0.5 overflow-x-auto no-scrollbar"
            >
              {breadcrumbParts.map((crumb, idx) => {
                const isLast = idx === breadcrumbParts.length - 1;
                return (
                  <div key={`${crumb.path}-${idx}`} className="flex items-center gap-0.5 shrink-0">
                    {idx > 0 && <ChevronRight className={`w-3 h-3 ${ICON_TONE} shrink-0`} />}
                    <button
                      type="button"
                      onClick={() => void navigateTo(crumb.path)}
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs transition-colors whitespace-nowrap ${
                        isLast
                          ? 'font-semibold text-zinc-900 dark:text-zinc-100 bg-zinc-200/70 dark:bg-[#2A2A31]'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-200/50 dark:hover:bg-[#25252B]'
                      }`}
                    >
                      {crumb.isHome && <Home className="w-3 h-3 shrink-0" />}
                      <span>{crumb.name}</span>
                    </button>
                  </div>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={handleOpenLocationEditor}
              aria-label="Edit path"
              title="Type path (e.g. /etc or ~/Projects)"
              className={`h-6 w-6 inline-flex items-center justify-center rounded ${ICON_TONE} hover:bg-zinc-200/70 dark:hover:bg-[#2A2A31] transition-colors shrink-0`}
            >
              <Pencil className="w-3 h-3" />
            </button>
          </>
        )}
      </div>

      {/* Thunar Two-Pane Body: Left Places/Devices/Network + Right Folder/File Browser */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Thunar Places Sidebar */}
        <div className="w-[144px] shrink-0 border-r border-zinc-200/80 dark:border-[#26262C] overflow-y-auto py-2 space-y-3 bg-[#EFEFF3] dark:bg-[#161619]">
          {placesGroup.length > 0 && (
            <section aria-label="Places" className="px-1.5">
              <h2 className="px-2 pb-1 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                Places
              </h2>
              <div className="space-y-0.5">
                {placesGroup.map((place) => {
                  const key = `${place.category}:${place.name}`;
                  const isCurrent = isPlaceActive(place);
                  const IconComponent = getPlaceIcon(place.icon);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => void navigateTo(place.path, key)}
                      title={place.path}
                      className={`flex items-center gap-2 w-full px-2 h-7 rounded-md text-xs transition-colors ${
                        isCurrent
                          ? 'bg-[#6D5AE6]/15 dark:bg-[#8B7CF6]/20 text-zinc-950 dark:text-white font-medium'
                          : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-[#232329]'
                      }`}
                    >
                      <IconComponent className={`w-3.5 h-3.5 ${ICON_TONE} shrink-0`} />
                      <span className="truncate">{place.name}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {devicesGroup.length > 0 && (
            <section aria-label="Devices" className="px-1.5">
              <h2 className="px-2 pb-1 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                Devices
              </h2>
              <div className="space-y-0.5">
                {devicesGroup.map((device) => {
                  const key = `${device.category}:${device.name}`;
                  const isCurrent = isPlaceActive(device);
                  const IconComponent = getPlaceIcon(device.icon);
                  return (
                    <div
                      key={key}
                      className={`group flex items-center gap-1 w-full rounded-md transition-colors ${
                        isCurrent
                          ? 'bg-[#6D5AE6]/15 dark:bg-[#8B7CF6]/20 text-zinc-950 dark:text-white font-medium'
                          : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-[#232329]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void navigateTo(device.path, key)}
                        title={device.path}
                        className="flex items-center gap-2 flex-1 min-w-0 px-2 h-7 text-xs text-left"
                      >
                        <IconComponent className={`w-3.5 h-3.5 ${ICON_TONE} shrink-0`} />
                        <span className="truncate">{device.name}</span>
                      </button>
                      {device.ejectable && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleUnmountPlace(device);
                          }}
                          aria-label={`Unmount ${device.name}`}
                          title={`Unmount / Eject ${device.name}`}
                          className="opacity-70 hover:opacity-100 p-1 mr-1 rounded text-zinc-500 dark:text-zinc-400 hover:bg-zinc-300/60 dark:hover:bg-[#32323B] shrink-0"
                        >
                          <LogOut className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {networkGroup.length > 0 && (
            <section aria-label="Network" className="px-1.5">
              <h2 className="px-2 pb-1 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                Network
              </h2>
              <div className="space-y-0.5">
                {networkGroup.map((net) => {
                  const key = `${net.category}:${net.name}`;
                  const isCurrent = isPlaceActive(net);
                  const IconComponent = getPlaceIcon(net.icon);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => void navigateTo(net.path, key)}
                      className={`flex items-center gap-2 w-full px-2 h-7 rounded-md text-xs transition-colors ${
                        isCurrent
                          ? 'bg-[#6D5AE6]/15 dark:bg-[#8B7CF6]/20 text-zinc-950 dark:text-white font-medium'
                          : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-[#232329]'
                      }`}
                    >
                      <IconComponent className={`w-3.5 h-3.5 ${ICON_TONE} shrink-0`} />
                      <span className="truncate">{net.name}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Right Directory Contents Browser */}
        <div
          onContextMenu={(e) => {
            if (e.target === e.currentTarget) {
              e.preventDefault();
              setContextMenu({ x: e.clientX, y: e.clientY, entry: null });
            }
          }}
          className="flex flex-col flex-1 min-w-0 min-h-0 bg-white/75 dark:bg-[#1B1B1F]"
        >
          {filterOpen && (
            <div className="flex items-center gap-1.5 px-2 py-1.5 border-b border-zinc-200/80 dark:border-[#26262C] shrink-0">
              <Search className={`w-3.5 h-3.5 ${ICON_TONE} shrink-0`} />
              <input
                type="text"
                value={filterQuery}
                autoFocus
                placeholder="Filter current folder..."
                aria-label="Filter current folder"
                onChange={(e) => setFilterQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setFilterQuery('');
                    setFilterOpen(false);
                  }
                }}
                className="flex-1 min-w-0 bg-transparent text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none"
              />
              {filterQuery && (
                <button
                  type="button"
                  onClick={() => setFilterQuery('')}
                  aria-label="Clear filter"
                  className="p-0.5 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          {currentPath === 'trash' && entries.length > 0 && (
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 border-b border-zinc-200/80 dark:border-[#26262C] bg-zinc-50 dark:bg-[#19191D] shrink-0">
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Trash items
              </span>
              <button
                type="button"
                onClick={() => setPendingDelete({ entry: null, mode: 'empty-trash' })}
                className="px-2 py-0.5 rounded text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors"
              >
                Empty Trash
              </button>
            </div>
          )}

          {errorMessage && (
            <div className="flex items-start justify-between gap-2 px-2.5 py-2 bg-rose-500/10 border-b border-rose-500/20 text-[11px] text-rose-700 dark:text-rose-300 shrink-0">
              <span className="leading-snug break-words">{errorMessage}</span>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                aria-label="Dismiss error"
                className="p-0.5 rounded hover:bg-rose-500/15 shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          <div
            onContextMenu={(e) => {
              if (e.target === e.currentTarget) {
                e.preventDefault();
                setContextMenu({ x: e.clientX, y: e.clientY, entry: null });
              }
            }}
            className="flex-1 min-h-0 overflow-auto"
          >
            {viewType === 'details' && (
              <div className="min-w-[440px]">
                {/* Thunar Details Column Headers */}
                <div className="sticky top-0 z-10 grid grid-cols-[minmax(150px,1.5fr)_68px_minmax(100px,1fr)_88px] items-center gap-2 px-2.5 h-7 border-b border-zinc-200/80 dark:border-[#26262C] bg-[#F6F6F8] dark:bg-[#1E1E23] text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                  <button
                    type="button"
                    onClick={() => toggleSort('name')}
                    className="flex items-center gap-1 text-left hover:text-zinc-800 dark:hover:text-zinc-200 truncate"
                  >
                    <span>Name</span>
                    {renderSortArrow('name')}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSort('size')}
                    className="flex items-center justify-end gap-1 text-right hover:text-zinc-800 dark:hover:text-zinc-200"
                  >
                    <span>Size</span>
                    {renderSortArrow('size')}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSort('type')}
                    className="flex items-center gap-1 text-left hover:text-zinc-800 dark:hover:text-zinc-200 truncate"
                  >
                    <span>Type</span>
                    {renderSortArrow('type')}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSort('modified')}
                    className="flex items-center justify-end gap-1 text-right hover:text-zinc-800 dark:hover:text-zinc-200 truncate"
                  >
                    <span>Date Modified</span>
                    {renderSortArrow('modified')}
                  </button>
                </div>

                <div
                  onContextMenu={(e) => {
                    if (e.target === e.currentTarget) {
                      e.preventDefault();
                      setContextMenu({ x: e.clientX, y: e.clientY, entry: null });
                    }
                  }}
                  className="p-1.5 space-y-0.5"
                >
                  {pendingCreate && (
                    <div className="flex items-center gap-2 px-2 h-7 rounded-md bg-zinc-100 dark:bg-[#25252B] border border-[#6D5AE6] dark:border-[#8B7CF6]">
                      {pendingCreate.isDir ? (
                        <Folder className={`w-3.5 h-3.5 ${ICON_TONE} shrink-0`} />
                      ) : (
                        <FileText className={`w-3.5 h-3.5 ${ICON_TONE} shrink-0`} />
                      )}
                      <input
                        type="text"
                        value={pendingCreate.value}
                        autoFocus
                        aria-label={pendingCreate.isDir ? 'New folder name' : 'New file name'}
                        onChange={(e) =>
                          setPendingCreate((prev) =>
                            prev ? { ...prev, value: e.target.value } : null
                          )
                        }
                        onFocus={(e) => {
                          const dotIdx = pendingCreate.isDir
                            ? -1
                            : e.target.value.lastIndexOf('.');
                          if (dotIdx > 0) e.target.setSelectionRange(0, dotIdx);
                          else e.target.select();
                        }}
                        onBlur={() => void commitCreate()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void commitCreate();
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            setPendingCreate(null);
                          }
                        }}
                        className="flex-1 min-w-0 bg-transparent text-xs text-zinc-900 dark:text-zinc-100 outline-none"
                      />
                    </div>
                  )}

                  {isLoading && entries.length === 0 ? (
                    <div className="px-3 py-8 text-center text-xs text-zinc-400 dark:text-zinc-500">
                      Loading folder...
                    </div>
                  ) : visibleEntries.length === 0 && !pendingCreate ? (
                    <div className="px-3 py-8 text-center text-xs text-zinc-400 dark:text-zinc-500">
                      {filterQuery
                        ? 'No matching files or folders'
                        : currentPath === 'trash'
                        ? 'Trash is empty'
                        : currentPath === 'network'
                        ? 'No mounted network shares found'
                        : currentPath === 'recent'
                        ? 'No recent files found'
                        : 'This folder is empty'}
                    </div>
                  ) : (
                    visibleEntries.map((entry) => {
                      const isActiveFile = !entry.is_dir && activeTab?.filePath === entry.path;
                      const isSelected = selectedEntryPath === entry.path;
                      const isOpenInTab =
                        !entry.is_dir && tabs.some((t) => t.filePath === entry.path);
                      const isRenaming = renamingPath === entry.path;
                      const isCut = cutPathsSet.has(entry.path);
                      const Icon = getEntryIcon(entry);

                      return (
                        <div
                          key={entry.path}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setSelectedEntryPath(entry.path);
                            setContextMenu({ x: e.clientX, y: e.clientY, entry });
                          }}
                          className={`group grid grid-cols-[minmax(150px,1.5fr)_68px_minmax(100px,1fr)_88px] items-center gap-2 px-1.5 h-7 rounded-md transition-colors ${
                            isCut ? 'opacity-50' : ''
                          } ${
                            isActiveFile || isSelected
                              ? 'bg-[#6D5AE6]/15 dark:bg-[#8B7CF6]/20 text-zinc-950 dark:text-white font-medium'
                              : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-[#25252C]'
                          }`}
                        >
                          {isRenaming ? (
                            <div className="col-span-4 flex items-center gap-2 min-w-0">
                              <Icon className={`w-3.5 h-3.5 ${ICON_TONE} shrink-0`} />
                              <input
                                type="text"
                                value={renameDraft}
                                autoFocus
                                aria-label={`Rename ${entry.name}`}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                onFocus={(e) => e.target.select()}
                                onBlur={() => void commitRename(entry)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void commitRename(entry);
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    setRenamingPath(null);
                                  }
                                }}
                                className="flex-1 min-w-0 bg-zinc-100 dark:bg-[#2C2C34] px-1.5 py-0.5 rounded text-xs text-zinc-900 dark:text-zinc-100 outline-none border border-[#6D5AE6] dark:border-[#8B7CF6]"
                              />
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleOpenEntry(entry)}
                                title={entry.path}
                                className="flex items-center gap-2 min-w-0 text-left text-xs focus-visible:outline-none"
                              >
                                <span className="relative shrink-0">
                                  <Icon className={`w-3.5 h-3.5 ${ICON_TONE}`} />
                                  {entry.is_symlink && (
                                    <CornerUpRight
                                      aria-hidden="true"
                                      className={`w-2.5 h-2.5 ${ICON_TONE} bg-white dark:bg-[#1B1B1F] rounded-[2px] absolute -bottom-0.5 -right-0.5`}
                                    />
                                  )}
                                </span>
                                <span className="truncate">{entry.name}</span>
                                {isOpenInTab && !isActiveFile && (
                                  <span
                                    title="Open in tab"
                                    className="w-1.5 h-1.5 rounded-full bg-[#6D5AE6] dark:bg-[#8B7CF6] shrink-0"
                                  />
                                )}
                              </button>

                              <span className="text-[11px] font-mono tabular-nums text-right text-zinc-500 dark:text-zinc-400 truncate">
                                {formatFileSize(entry.size)}
                              </span>

                              <span
                                title={entry.file_type}
                                className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate"
                              >
                                {entry.file_type}
                              </span>

                              <div className="flex items-center justify-end min-w-0">
                                <span
                                  title={formatFullTimestamp(entry.modified_ms)}
                                  className="text-[11px] tabular-nums text-right text-zinc-500 dark:text-zinc-400 truncate group-hover:hidden"
                                >
                                  {formatModifiedDate(entry.modified_ms)}
                                </span>
                                <div className="hidden group-hover:flex group-focus-within:flex items-center gap-0.5 shrink-0">
                                  {!entry.is_dir && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void launchWithSystemApp(entry);
                                      }}
                                      aria-label={`Open ${entry.name} with default app`}
                                      title="Open with default app"
                                      className="p-1 rounded text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-300/60 dark:hover:bg-[#32323B]"
                                    >
                                      <ExternalLink className="w-3 h-3" />
                                    </button>
                                  )}
                                  {canModifyCurrentDir && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          beginRename(entry);
                                        }}
                                        aria-label={`Rename ${entry.name}`}
                                        title="Rename (F2)"
                                        className="p-1 rounded text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-300/60 dark:hover:bg-[#32323B]"
                                      >
                                        <Pencil className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          requestTrashOrDelete(entry, e.shiftKey);
                                        }}
                                        aria-label={`Move ${entry.name} to Trash`}
                                        title="Move to Trash (Del)"
                                        className="p-1 rounded text-zinc-500 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-zinc-300/60 dark:hover:bg-[#32323B]"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {viewType === 'list' && (
              <div
                onContextMenu={(e) => {
                  if (e.target === e.currentTarget) {
                    e.preventDefault();
                    setContextMenu({ x: e.clientX, y: e.clientY, entry: null });
                  }
                }}
                className="p-1.5 space-y-0.5"
              >
                {pendingCreate && (
                  <div className="flex items-center gap-2 px-2 h-7 rounded-md bg-zinc-100 dark:bg-[#25252B] border border-[#6D5AE6] dark:border-[#8B7CF6]">
                    {pendingCreate.isDir ? (
                      <Folder className={`w-3.5 h-3.5 ${ICON_TONE} shrink-0`} />
                    ) : (
                      <FileText className={`w-3.5 h-3.5 ${ICON_TONE} shrink-0`} />
                    )}
                    <input
                      type="text"
                      value={pendingCreate.value}
                      autoFocus
                      aria-label={pendingCreate.isDir ? 'New folder name' : 'New file name'}
                      onChange={(e) =>
                        setPendingCreate((prev) =>
                          prev ? { ...prev, value: e.target.value } : null
                        )
                      }
                      onBlur={() => void commitCreate()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void commitCreate();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setPendingCreate(null);
                        }
                      }}
                      className="flex-1 min-w-0 bg-transparent text-xs text-zinc-900 dark:text-zinc-100 outline-none"
                    />
                  </div>
                )}

                {visibleEntries.length === 0 && !pendingCreate ? (
                  <div className="px-3 py-8 text-center text-xs text-zinc-400 dark:text-zinc-500">
                    {isLoading ? 'Loading folder...' : 'This folder is empty'}
                  </div>
                ) : (
                  visibleEntries.map((entry) => {
                    const isActiveFile = !entry.is_dir && activeTab?.filePath === entry.path;
                    const isSelected = selectedEntryPath === entry.path;
                    const isRenaming = renamingPath === entry.path;
                    const isCut = cutPathsSet.has(entry.path);
                    const Icon = getEntryIcon(entry);

                    return (
                      <div
                        key={entry.path}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setSelectedEntryPath(entry.path);
                          setContextMenu({ x: e.clientX, y: e.clientY, entry });
                        }}
                        className={`group flex items-center gap-1.5 px-2 h-7 rounded-md transition-colors ${
                          isCut ? 'opacity-50' : ''
                        } ${
                          isActiveFile || isSelected
                            ? 'bg-[#6D5AE6]/15 dark:bg-[#8B7CF6]/20 text-zinc-950 dark:text-white font-medium'
                            : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-[#25252C]'
                        }`}
                      >
                        {isRenaming ? (
                          <div className="flex items-center gap-2 flex-1 min-w-0">
                            <Icon className={`w-3.5 h-3.5 ${ICON_TONE} shrink-0`} />
                            <input
                              type="text"
                              value={renameDraft}
                              autoFocus
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onFocus={(e) => e.target.select()}
                              onBlur={() => void commitRename(entry)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void commitRename(entry);
                                } else if (e.key === 'Escape') {
                                  e.preventDefault();
                                  setRenamingPath(null);
                                }
                              }}
                              className="flex-1 min-w-0 bg-zinc-100 dark:bg-[#2C2C34] px-1.5 py-0.5 rounded text-xs text-zinc-900 dark:text-zinc-100 outline-none border border-[#6D5AE6] dark:border-[#8B7CF6]"
                            />
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleOpenEntry(entry)}
                              title={`${entry.name} • ${formatFileSize(entry.size)} • ${entry.file_type}`}
                              className="flex items-center gap-2 flex-1 min-w-0 text-left text-xs focus-visible:outline-none"
                            >
                              <span className="relative shrink-0">
                                <Icon className={`w-3.5 h-3.5 ${ICON_TONE}`} />
                                {entry.is_symlink && (
                                  <CornerUpRight
                                    aria-hidden="true"
                                    className={`w-2.5 h-2.5 ${ICON_TONE} bg-white dark:bg-[#1B1B1F] rounded-[2px] absolute -bottom-0.5 -right-0.5`}
                                  />
                                )}
                              </span>
                              <span className="truncate">{entry.name}</span>
                            </button>
                            <span className="text-[10px] font-mono tabular-nums text-zinc-400 dark:text-zinc-500 group-hover:hidden shrink-0">
                              {formatFileSize(entry.size)} · {formatModifiedDate(entry.modified_ms)}
                            </span>
                            <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                              {!entry.is_dir && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void launchWithSystemApp(entry);
                                  }}
                                  title="Open with default app"
                                  className="p-1 rounded text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-300/60 dark:hover:bg-[#32323B]"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              )}
                              {canModifyCurrentDir && (
                                <>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      beginRename(entry);
                                    }}
                                    title="Rename"
                                    className="p-1 rounded text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-300/60 dark:hover:bg-[#32323B]"
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      requestTrashOrDelete(entry, e.shiftKey);
                                    }}
                                    title="Move to Trash"
                                    className="p-1 rounded text-zinc-500 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-zinc-300/60 dark:hover:bg-[#32323B]"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {viewType === 'grid' && (
              <div
                onContextMenu={(e) => {
                  if (e.target === e.currentTarget) {
                    e.preventDefault();
                    setContextMenu({ x: e.clientX, y: e.clientY, entry: null });
                  }
                }}
                className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-1.5 p-2"
              >
                {pendingCreate && (
                  <div className="col-span-full flex items-center gap-2 px-2 h-7 rounded-md bg-zinc-100 dark:bg-[#25252B] border border-[#6D5AE6] dark:border-[#8B7CF6]">
                    {pendingCreate.isDir ? (
                      <Folder className={`w-3.5 h-3.5 ${ICON_TONE} shrink-0`} />
                    ) : (
                      <FileText className={`w-3.5 h-3.5 ${ICON_TONE} shrink-0`} />
                    )}
                    <input
                      type="text"
                      value={pendingCreate.value}
                      autoFocus
                      aria-label={pendingCreate.isDir ? 'New folder name' : 'New file name'}
                      onChange={(e) =>
                        setPendingCreate((prev) =>
                          prev ? { ...prev, value: e.target.value } : null
                        )
                      }
                      onBlur={() => void commitCreate()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void commitCreate();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setPendingCreate(null);
                        }
                      }}
                      className="flex-1 min-w-0 bg-transparent text-xs text-zinc-900 dark:text-zinc-100 outline-none"
                    />
                  </div>
                )}

                {visibleEntries.length === 0 && !pendingCreate ? (
                  <div className="col-span-full px-3 py-8 text-center text-xs text-zinc-400 dark:text-zinc-500">
                    {isLoading ? 'Loading folder...' : 'This folder is empty'}
                  </div>
                ) : (
                  visibleEntries.map((entry) => {
                    const isActiveFile = !entry.is_dir && activeTab?.filePath === entry.path;
                    const isSelected = selectedEntryPath === entry.path;
                    const isRenaming = renamingPath === entry.path;
                    const isCut = cutPathsSet.has(entry.path);
                    const Icon = getEntryIcon(entry);

                    if (isRenaming) {
                      return (
                        <div
                          key={entry.path}
                          className="col-span-full flex items-center gap-2 px-2 h-7 rounded-md bg-zinc-100 dark:bg-[#2C2C34] border border-[#6D5AE6] dark:border-[#8B7CF6]"
                        >
                          <Icon className={`w-3.5 h-3.5 ${ICON_TONE} shrink-0`} />
                          <input
                            type="text"
                            value={renameDraft}
                            autoFocus
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onFocus={(e) => e.target.select()}
                            onBlur={() => void commitRename(entry)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void commitRename(entry);
                              } else if (e.key === 'Escape') {
                                e.preventDefault();
                                setRenamingPath(null);
                              }
                            }}
                            className="flex-1 min-w-0 bg-transparent text-xs text-zinc-900 dark:text-zinc-100 outline-none"
                          />
                        </div>
                      );
                    }

                    return (
                      <button
                        key={entry.path}
                        type="button"
                        onClick={() => void handleOpenEntry(entry)}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setSelectedEntryPath(entry.path);
                          setContextMenu({ x: e.clientX, y: e.clientY, entry });
                        }}
                        title={`${entry.name}\n${entry.file_type} • ${formatFileSize(
                          entry.size
                        )} • ${formatModifiedDate(entry.modified_ms)}`}
                        className={`flex flex-col items-center gap-1.5 p-2 rounded-lg text-center transition-colors ${
                          isCut ? 'opacity-50' : ''
                        } ${
                          isActiveFile || isSelected
                            ? 'bg-[#6D5AE6]/15 dark:bg-[#8B7CF6]/20 text-zinc-950 dark:text-white font-medium'
                            : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-[#25252C]'
                        }`}
                      >
                        <span className="relative">
                          <Icon className={`w-7 h-7 ${ICON_TONE}`} />
                          {entry.is_symlink && (
                            <CornerUpRight
                              aria-hidden="true"
                              className={`w-3 h-3 ${ICON_TONE} bg-white dark:bg-[#1B1B1F] rounded-[2px] absolute -bottom-0.5 -right-0.5`}
                            />
                          )}
                        </span>
                        <span className="text-[11px] leading-tight line-clamp-2 break-all w-full">
                          {entry.name}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Thunar Status Footer */}
      <div className="flex items-center justify-between gap-2 border-t border-zinc-200 dark:border-[#28282D] px-2.5 h-7 bg-[#EFEFF3] dark:bg-[#141416] shrink-0">
        <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400 truncate">
          {statusNotice ?? statusSummary}
        </span>
        {!statusNotice && hiddenCount > 0 && (
          <span className="text-[11px] text-zinc-400 dark:text-zinc-500 whitespace-nowrap shrink-0">
            {hiddenCount} hidden
          </span>
        )}
      </div>

      {/* Desktop Drag Resize Handle */}
      {!onCloseMobileDrawer && !fullWidth && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize file explorer"
          onMouseDown={handleStartResize}
          className={`hidden md:block absolute top-0 right-0 z-30 w-1 h-full cursor-col-resize transition-colors ${
            isResizing
              ? 'bg-[#6D5AE6] dark:bg-[#8B7CF6]'
              : 'hover:bg-[#6D5AE6]/60 dark:hover:bg-[#8B7CF6]/60'
          }`}
        />
      )}

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <ExplorerContextMenu
          menu={contextMenu}
          canModifyDir={canModifyCurrentDir}
          isTrashDir={currentPath === 'trash'}
          hasClipboard={Boolean(clipboard && clipboard.paths.length > 0)}
          onClose={() => setContextMenu(null)}
          onOpen={(entry) => void handleOpenEntry(entry)}
          onOpenWithSystem={(entry) => void launchWithSystemApp(entry)}
          onCut={(entry) => {
            setClipboard({ mode: 'cut', paths: [entry.path] });
            showExplorerNotice(`Cut ${entry.name}`);
          }}
          onCopy={(entry) => {
            setClipboard({ mode: 'copy', paths: [entry.path] });
            showExplorerNotice(`Copied ${entry.name}`);
          }}
          onPaste={() => void handlePaste()}
          onCopyPath={(entry) => {
            void navigator.clipboard?.writeText(entry.path).then(() => {
              showExplorerNotice('Path copied');
            });
          }}
          onOpenTerminal={(dirPath) => {
            void openTerminalHere(dirPath || currentPath || homePath).catch((err) => {
              setErrorMessage(err instanceof Error ? err.message : String(err));
            });
          }}
          onRename={beginRename}
          onTrash={(entry) => requestTrashOrDelete(entry, false)}
          onDeletePermanent={(entry) => requestTrashOrDelete(entry, true)}
          onNewFile={() => startCreate(false)}
          onNewFolder={() => startCreate(true)}
          onRefresh={handleRefresh}
        />
      )}

      {/* Trash / Permanent Delete Confirmation Dialog */}
      {pendingDelete && (
        <ConfirmDeleteDialog
          name={pendingDelete.entry?.name ?? 'Trash'}
          kind={
            pendingDelete.entry &&
            pendingDelete.entry.is_dir &&
            !pendingDelete.entry.is_symlink
              ? 'folder'
              : 'file'
          }
          mode={pendingDelete.mode}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => void confirmDelete()}
        />
      )}
    </aside>
  );
}
