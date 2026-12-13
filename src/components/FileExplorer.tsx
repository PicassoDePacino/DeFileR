import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  FileCode2,
  FilePlus2,
  FileText,
  Folder,
  FolderPlus,
  Home,
  PanelLeft,
  Pencil,
  Trash2,
} from 'lucide-react';
import { detectDocumentInfo } from '../utils/document';
import {
  getBreadcrumbTrail,
  getChildren,
  type ExplorerNode,
  type ExplorerNodeKind,
} from '../utils/explorer';
import type { NoteTab } from '../utils/storage';

interface FileExplorerProps {
  nodes: ExplorerNode[];
  currentFolderId: string | null;
  canGoBack: boolean;
  canGoForward: boolean;
  activeTab: NoteTab | null;
  tabs: NoteTab[];
  onNavigateFolder: (folderId: string | null) => void;
  onGoBack: () => void;
  onGoForward: () => void;
  onGoUp: () => void;
  onSelectFile: (node: ExplorerNode) => void;
  onCreateNode: (parentId: string | null, name: string, kind: ExplorerNodeKind) => void;
  onRenameNode: (nodeId: string, nextName: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onCollapseSidebar: () => void;
  onCloseMobileDrawer?: () => void;
}

interface PendingCreateState {
  kind: ExplorerNodeKind;
  value: string;
}

const ICON_TONE = 'text-zinc-500 dark:text-zinc-400';

export function FileExplorer({
  nodes,
  currentFolderId,
  canGoBack,
  canGoForward,
  activeTab,
  tabs,
  onNavigateFolder,
  onGoBack,
  onGoForward,
  onGoUp,
  onSelectFile,
  onCreateNode,
  onRenameNode,
  onDeleteNode,
  onCollapseSidebar,
  onCloseMobileDrawer,
}: FileExplorerProps) {
  const [renamingNodeId, setRenamingNodeId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [pendingCreate, setPendingCreate] = useState<PendingCreateState | null>(null);

  const breadcrumbs = useMemo(
    () => getBreadcrumbTrail(nodes, currentFolderId),
    [nodes, currentFolderId]
  );

  const placeFolders = useMemo(
    () => getChildren(nodes, null).filter((n) => n.kind === 'folder'),
    [nodes]
  );

  const currentEntries = useMemo(
    () => getChildren(nodes, currentFolderId),
    [nodes, currentFolderId]
  );

  const dirtyNodeIds = useMemo(() => {
    const set = new Set<string>();
    for (const tab of tabs) {
      if (tab.explorerNodeId && tab.content !== tab.savedContent) {
        set.add(tab.explorerNodeId);
      }
    }
    return set;
  }, [tabs]);

  const startCreate = (kind: ExplorerNodeKind) => {
    setPendingCreate({
      kind,
      value: kind === 'folder' ? 'New Folder' : 'untitled.md',
    });
  };

  const commitCreate = () => {
    if (!pendingCreate) return;
    const trimmed = pendingCreate.value.trim();
    if (trimmed) {
      onCreateNode(currentFolderId, trimmed, pendingCreate.kind);
    }
    setPendingCreate(null);
  };

  const beginRename = (node: ExplorerNode) => {
    setRenamingNodeId(node.id);
    setRenameDraft(node.name);
  };

  const commitRename = (nodeId: string) => {
    const trimmed = renameDraft.trim();
    if (trimmed) {
      onRenameNode(nodeId, trimmed);
    }
    setRenamingNodeId(null);
  };

  const currentLocationName = breadcrumbs[breadcrumbs.length - 1]?.name ?? 'Home';

  return (
    <aside
      aria-label="File Explorer"
      className="flex flex-col w-[264px] h-full bg-[#F3F3F6] dark:bg-[#18181B] border-r border-zinc-200 dark:border-[#28282D] select-none shrink-0"
    >
      {/* Classical File Explorer / Thunar Navigation Toolbar */}
      <div className="flex items-center justify-between gap-1 h-11 px-2 border-b border-zinc-200 dark:border-[#2A2A2F] shrink-0">
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onGoBack}
            disabled={!canGoBack}
            aria-label="Back"
            title="Back"
            className={`h-7 w-7 inline-flex items-center justify-center rounded-md ${ICON_TONE} hover:bg-zinc-200/70 dark:hover:bg-[#27272D] disabled:opacity-35 disabled:pointer-events-none transition-colors shrink-0`}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onGoForward}
            disabled={!canGoForward}
            aria-label="Forward"
            title="Forward"
            className={`h-7 w-7 inline-flex items-center justify-center rounded-md ${ICON_TONE} hover:bg-zinc-200/70 dark:hover:bg-[#27272D] disabled:opacity-35 disabled:pointer-events-none transition-colors shrink-0`}
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onGoUp}
            disabled={currentFolderId === null}
            aria-label="Up to parent folder"
            title="Up to parent folder"
            className={`h-7 w-7 inline-flex items-center justify-center rounded-md ${ICON_TONE} hover:bg-zinc-200/70 dark:hover:bg-[#27272D] disabled:opacity-35 disabled:pointer-events-none transition-colors shrink-0`}
          >
            <ArrowUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigateFolder(null)}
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
            onClick={() => startCreate('file')}
            aria-label="New file"
            title="New File"
            className={`h-7 w-7 inline-flex items-center justify-center rounded-md ${ICON_TONE} hover:bg-zinc-200/70 dark:hover:bg-[#27272D] transition-colors shrink-0`}
          >
            <FilePlus2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => startCreate('folder')}
            aria-label="New folder"
            title="New Folder"
            className={`h-7 w-7 inline-flex items-center justify-center rounded-md ${ICON_TONE} hover:bg-zinc-200/70 dark:hover:bg-[#27272D] transition-colors shrink-0`}
          >
            <FolderPlus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onCollapseSidebar}
            aria-label="Collapse sidebar"
            title="Collapse sidebar (Ctrl/Cmd + B)"
            className={`h-7 w-7 inline-flex items-center justify-center rounded-md ${ICON_TONE} hover:bg-zinc-200/70 dark:hover:bg-[#27272D] transition-colors shrink-0`}
          >
            <PanelLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Location / Path Breadcrumb Bar */}
      <nav
        aria-label="Directory path"
        className="flex items-center gap-1 px-2.5 py-1.5 border-b border-zinc-200/80 dark:border-[#25252B] bg-white/70 dark:bg-[#1C1C20] overflow-x-auto no-scrollbar"
      >
        {breadcrumbs.map((crumb, idx) => {
          const isLast = idx === breadcrumbs.length - 1;
          return (
            <div key={crumb.id ?? 'root'} className="flex items-center gap-1 shrink-0">
              {idx > 0 && (
                <ChevronRight className={`w-3 h-3 ${ICON_TONE} shrink-0`} />
              )}
              <button
                type="button"
                onClick={() => onNavigateFolder(crumb.id)}
                className={`px-1.5 py-0.5 rounded text-xs transition-colors whitespace-nowrap ${
                  isLast
                    ? 'font-semibold text-zinc-900 dark:text-zinc-100 bg-zinc-200/70 dark:bg-[#2A2A31]'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 hover:bg-zinc-200/50 dark:hover:bg-[#25252B]'
                }`}
              >
                {crumb.name}
              </button>
            </div>
          );
        })}
      </nav>

      {/* Scrollable Places + Current Folder Listing */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {/* Thunar / Windows Explorer Places Pane */}
        <section
          aria-label="Places"
          className="px-2 pt-2.5 pb-2 border-b border-zinc-200/70 dark:border-[#25252B]"
        >
          <h2 className="px-2 pb-1 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            Places
          </h2>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => onNavigateFolder(null)}
              className={`flex items-center gap-2 w-full px-2 h-7 rounded-md text-xs transition-colors ${
                currentFolderId === null
                  ? 'bg-[#6D5AE6]/12 dark:bg-[#8B7CF6]/18 text-zinc-950 dark:text-white font-medium'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-[#232329]'
              }`}
            >
              <Home className={`w-3.5 h-3.5 ${ICON_TONE} shrink-0`} />
              <span className="truncate">Home</span>
            </button>

            {placeFolders.map((folder) => {
              const isCurrent = currentFolderId === folder.id;
              return (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => onNavigateFolder(folder.id)}
                  className={`flex items-center gap-2 w-full px-2 h-7 rounded-md text-xs transition-colors ${
                    isCurrent
                      ? 'bg-[#6D5AE6]/12 dark:bg-[#8B7CF6]/18 text-zinc-950 dark:text-white font-medium'
                      : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-[#232329]'
                  }`}
                >
                  <Folder className={`w-3.5 h-3.5 ${ICON_TONE} shrink-0`} />
                  <span className="truncate">{folder.name}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Current Directory Contents */}
        <section aria-label={`${currentLocationName} contents`} className="px-2 py-2.5">
          <div className="flex items-center justify-between px-2 pb-1">
            <h2 className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 truncate">
              {currentLocationName}
            </h2>
            <span className="text-[11px] font-mono tabular-nums text-zinc-400 dark:text-zinc-500">
              {currentEntries.length} {currentEntries.length === 1 ? 'item' : 'items'}
            </span>
          </div>

          {pendingCreate && (
            <div className="flex items-center gap-2 px-2 py-1 mb-0.5">
              {pendingCreate.kind === 'folder' ? (
                <Folder className={`w-3.5 h-3.5 ${ICON_TONE} shrink-0`} />
              ) : (
                <FileText className={`w-3.5 h-3.5 ${ICON_TONE} shrink-0`} />
              )}
              <input
                type="text"
                value={pendingCreate.value}
                autoFocus
                aria-label={pendingCreate.kind === 'folder' ? 'New folder name' : 'New file name'}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) =>
                  setPendingCreate((prev) => (prev ? { ...prev, value: e.target.value } : null))
                }
                onBlur={commitCreate}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitCreate();
                  } else if (e.key === 'Escape') {
                    setPendingCreate(null);
                  }
                }}
                className="w-full min-w-0 bg-white dark:bg-[#1E1E22] px-1.5 py-0.5 rounded text-xs text-zinc-900 dark:text-zinc-100 border border-[#6D5AE6] dark:border-[#8B7CF6] outline-none"
              />
            </div>
          )}

          {currentEntries.length === 0 && !pendingCreate ? (
            <p className="px-2 py-3 text-xs text-zinc-500 dark:text-zinc-400">
              This folder is empty.
            </p>
          ) : (
            <div role="list" aria-label="Directory entries" className="space-y-0.5">
              {currentEntries.map((node) => {
                const isFolder = node.kind === 'folder';
                const isActiveFile = !isFolder && activeTab?.explorerNodeId === node.id;
                const isDirty = dirtyNodeIds.has(node.id);
                const info = !isFolder ? detectDocumentInfo(node.name) : null;
                const FileIcon = info?.kind === 'code' ? FileCode2 : FileText;

                return (
                  <div
                    key={node.id}
                    role="listitem"
                    className={`group flex items-center justify-between gap-1 px-2 h-7 rounded-md text-xs transition-colors ${
                      isActiveFile
                        ? 'bg-[#6D5AE6]/12 dark:bg-[#8B7CF6]/18 text-zinc-950 dark:text-white font-medium'
                        : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-[#232329]'
                    }`}
                  >
                    {renamingNodeId === node.id ? (
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        {isFolder ? (
                          <Folder className={`w-3.5 h-3.5 ${ICON_TONE} shrink-0`} />
                        ) : (
                          <FileIcon className={`w-3.5 h-3.5 ${ICON_TONE} shrink-0`} />
                        )}
                        <input
                          type="text"
                          value={renameDraft}
                          autoFocus
                          aria-label={`Rename ${node.name}`}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onBlur={() => commitRename(node.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              commitRename(node.id);
                            } else if (e.key === 'Escape') {
                              setRenamingNodeId(null);
                            }
                          }}
                          className="w-full min-w-0 bg-white dark:bg-[#1E1E22] px-1.5 py-0.5 rounded text-xs text-zinc-900 dark:text-zinc-100 border border-[#6D5AE6] dark:border-[#8B7CF6] outline-none"
                        />
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            if (isFolder) {
                              onNavigateFolder(node.id);
                            } else {
                              onSelectFile(node);
                              onCloseMobileDrawer?.();
                            }
                          }}
                          className="flex items-center gap-2 flex-1 min-w-0 h-full text-left focus-visible:outline-none focus-visible:underline"
                        >
                          {isFolder ? (
                            <Folder className={`w-3.5 h-3.5 ${ICON_TONE} shrink-0`} />
                          ) : (
                            <FileIcon className={`w-3.5 h-3.5 ${ICON_TONE} shrink-0`} />
                          )}
                          <span className="truncate">{node.name}</span>
                          {isDirty && (
                            <span
                              className="text-[#6D5AE6] dark:text-[#A89BFF] font-bold shrink-0"
                              aria-label="Unsaved changes"
                            >
                              *
                            </span>
                          )}
                        </button>

                        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity shrink-0">
                          <button
                            type="button"
                            onClick={() => beginRename(node)}
                            aria-label={`Rename ${node.name}`}
                            title={`Rename ${node.name}`}
                            className={`p-1 rounded ${ICON_TONE} hover:bg-zinc-300/60 dark:hover:bg-[#303038]`}
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteNode(node.id)}
                            aria-label={`Delete ${node.name}`}
                            title={`Delete ${node.name}`}
                            className={`p-1 rounded ${ICON_TONE} hover:bg-zinc-300/60 dark:hover:bg-[#303038]`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
}
