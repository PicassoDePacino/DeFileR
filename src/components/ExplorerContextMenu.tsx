import { useEffect, useRef } from 'react';
import {
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  ExternalLink,
  FilePlus2,
  FolderOpen,
  FolderPlus,
  Pencil,
  RefreshCw,
  Scissors,
  Terminal,
  Trash2,
} from 'lucide-react';
import type { FsEntry } from '../utils/nativeFs';

export interface ContextMenuState {
  x: number;
  y: number;
  entry: FsEntry | null;
}

interface ExplorerContextMenuProps {
  menu: ContextMenuState;
  canModifyDir: boolean;
  isTrashDir: boolean;
  hasClipboard: boolean;
  onClose: () => void;
  onOpen: (entry: FsEntry) => void;
  onOpenWithSystem: (entry: FsEntry) => void;
  onCut: (entry: FsEntry) => void;
  onCopy: (entry: FsEntry) => void;
  onPaste: () => void;
  onCopyPath: (entry: FsEntry) => void;
  onOpenTerminal: (dirPath: string) => void;
  onRename: (entry: FsEntry) => void;
  onTrash: (entry: FsEntry) => void;
  onDeletePermanent: (entry: FsEntry) => void;
  onNewFile: () => void;
  onNewFolder: () => void;
  onRefresh: () => void;
}

export function ExplorerContextMenu({
  menu,
  canModifyDir,
  isTrashDir,
  hasClipboard,
  onClose,
  onOpen,
  onOpenWithSystem,
  onCut,
  onCopy,
  onPaste,
  onCopyPath,
  onOpenTerminal,
  onRename,
  onTrash,
  onDeletePermanent,
  onNewFile,
  onNewFolder,
  onRefresh,
}: ExplorerContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const menuWidth = 216;
  const menuHeight = menu.entry ? 320 : 190;
  const left =
    typeof window !== 'undefined' ? Math.min(menu.x, window.innerWidth - menuWidth - 8) : menu.x;
  const top =
    typeof window !== 'undefined' ? Math.min(menu.y, window.innerHeight - menuHeight - 8) : menu.y;

  const entry = menu.entry;
  const itemClass =
    'flex items-center justify-between gap-3 w-full px-2.5 py-1.5 rounded-md text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-[#2C2C34] transition-colors text-left';
  const iconClass = 'w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 shrink-0';

  return (
    <div
      ref={menuRef}
      role="menu"
      style={{ left: Math.max(8, left), top: Math.max(8, top), width: `${menuWidth}px` }}
      className="fixed z-50 rounded-lg border border-zinc-200 dark:border-[#32323A] bg-white dark:bg-[#202025] p-1 shadow-xl select-none"
    >
      {entry ? (
        <>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              onOpen(entry);
            }}
            className={itemClass}
          >
            <span className="flex items-center gap-2">
              <FolderOpen className={iconClass} />
              <span>Open</span>
            </span>
            <span className="text-[10px] font-mono text-zinc-400">Enter</span>
          </button>

          {!entry.is_dir && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onClose();
                onOpenWithSystem(entry);
              }}
              className={itemClass}
            >
              <span className="flex items-center gap-2">
                <ExternalLink className={iconClass} />
                <span>Open with Default App</span>
              </span>
            </button>
          )}

          <div className="my-1 border-t border-zinc-200/80 dark:border-[#2C2C34]" />

          {canModifyDir && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onClose();
                  onCut(entry);
                }}
                className={itemClass}
              >
                <span className="flex items-center gap-2">
                  <Scissors className={iconClass} />
                  <span>Cut</span>
                </span>
                <span className="text-[10px] font-mono text-zinc-400">Ctrl+X</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onClose();
                  onCopy(entry);
                }}
                className={itemClass}
              >
                <span className="flex items-center gap-2">
                  <Copy className={iconClass} />
                  <span>Copy</span>
                </span>
                <span className="text-[10px] font-mono text-zinc-400">Ctrl+C</span>
              </button>
            </>
          )}

          {canModifyDir && hasClipboard && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onClose();
                onPaste();
              }}
              className={itemClass}
            >
              <span className="flex items-center gap-2">
                <ClipboardPaste className={iconClass} />
                <span>Paste Here</span>
              </span>
              <span className="text-[10px] font-mono text-zinc-400">Ctrl+V</span>
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              onCopyPath(entry);
            }}
            className={itemClass}
          >
            <span className="flex items-center gap-2">
              <ClipboardCopy className={iconClass} />
              <span>Copy Path</span>
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              onOpenTerminal(entry.path);
            }}
            className={itemClass}
          >
            <span className="flex items-center gap-2">
              <Terminal className={iconClass} />
              <span>Open Terminal Here</span>
            </span>
          </button>

          {(canModifyDir || isTrashDir) && (
            <div className="my-1 border-t border-zinc-200/80 dark:border-[#2C2C34]" />
          )}

          {canModifyDir && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onClose();
                onRename(entry);
              }}
              className={itemClass}
            >
              <span className="flex items-center gap-2">
                <Pencil className={iconClass} />
                <span>Rename</span>
              </span>
              <span className="text-[10px] font-mono text-zinc-400">F2</span>
            </button>
          )}

          {canModifyDir && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onClose();
                onTrash(entry);
              }}
              className={itemClass}
            >
              <span className="flex items-center gap-2">
                <Trash2 className={iconClass} />
                <span>Move to Trash</span>
              </span>
              <span className="text-[10px] font-mono text-zinc-400">Del</span>
            </button>
          )}

          {(canModifyDir || isTrashDir) && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onClose();
                onDeletePermanent(entry);
              }}
              className="flex items-center justify-between gap-3 w-full px-2.5 py-1.5 rounded-md text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors text-left"
            >
              <span className="flex items-center gap-2">
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Delete Permanently</span>
              </span>
              <span className="text-[10px] font-mono opacity-75">Shift+Del</span>
            </button>
          )}
        </>
      ) : (
        <>
          {canModifyDir && (
            <>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onClose();
                  onNewFile();
                }}
                className={itemClass}
              >
                <span className="flex items-center gap-2">
                  <FilePlus2 className={iconClass} />
                  <span>New File...</span>
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onClose();
                  onNewFolder();
                }}
                className={itemClass}
              >
                <span className="flex items-center gap-2">
                  <FolderPlus className={iconClass} />
                  <span>New Folder...</span>
                </span>
              </button>
              {hasClipboard && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onClose();
                    onPaste();
                  }}
                  className={itemClass}
                >
                  <span className="flex items-center gap-2">
                    <ClipboardPaste className={iconClass} />
                    <span>Paste</span>
                  </span>
                  <span className="text-[10px] font-mono text-zinc-400">Ctrl+V</span>
                </button>
              )}
              <div className="my-1 border-t border-zinc-200/80 dark:border-[#2C2C34]" />
            </>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              onOpenTerminal('');
            }}
            className={itemClass}
          >
            <span className="flex items-center gap-2">
              <Terminal className={iconClass} />
              <span>Open Terminal Here</span>
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              onRefresh();
            }}
            className={itemClass}
          >
            <span className="flex items-center gap-2">
              <RefreshCw className={iconClass} />
              <span>Refresh</span>
            </span>
          </button>
        </>
      )}
    </div>
  );
}
