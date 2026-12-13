import { useCallback, useEffect, useMemo, useState, type DragEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  BookOpen,
  Columns2,
  Download,
  FilePlus2,
  FolderOpen,
  PanelLeft,
  Pencil,
  Save,
  Search,
} from 'lucide-react';
import { CodeBlock } from './components/CodeBlock';
import { ConfirmCloseDialog } from './components/ConfirmCloseDialog';
import { ConfirmDeleteDialog } from './components/ConfirmDeleteDialog';
import { FileExplorer } from './components/FileExplorer';
import { FindReplaceBar } from './components/FindReplaceBar';
import { MarkdownViewer } from './components/MarkdownViewer';
import { TabBar } from './components/TabBar';
import { TextEditor } from './components/TextEditor';
import {
  computeDocumentStats,
  createNewTabTitle,
  detectDocumentInfo,
  findMatches,
  replaceAllMatches,
  sanitizeFilename,
  toggleMarkdownTaskByIndex,
  type ViewMode,
} from './utils/document';
import {
  buildNodePath,
  createUniqueChildName,
  deleteExplorerSubtree,
  getParentFolderId,
  renameExplorerNode,
  sortExplorerNodes,
  type ExplorerNode,
  type ExplorerNodeKind,
} from './utils/explorer';
import { openTextFilesFromDisk, saveTextFileToDisk } from './utils/fileSystem';
import { loadWorkspace, saveWorkspace, type NoteTab, type ThemeMode } from './utils/storage';

function generateId(prefix = 'tab'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const initial = useMemo(() => loadWorkspace(), []);
  const [tabs, setTabs] = useState<NoteTab[]>(initial.tabs);
  const [activeTabId, setActiveTabId] = useState<string | null>(initial.activeTabId);
  const [theme, setTheme] = useState<ThemeMode>(initial.theme);
  const [explorerNodes, setExplorerNodes] = useState<ExplorerNode[]>(initial.explorerNodes);
  const [navHistory, setNavHistory] = useState<Array<string | null>>([initial.currentFolderId]);
  const [navIndex, setNavIndex] = useState<number>(0);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(initial.sidebarOpen);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const [cursorOffset, setCursorOffset] = useState(0);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [pendingCloseTabId, setPendingCloseTabId] = useState<string | null>(null);
  const [pendingDeleteNodeId, setPendingDeleteNodeId] = useState<string | null>(null);

  // Find & Replace state
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const [selectionRange, setSelectionRange] = useState<{ start: number; end: number } | null>(null);

  const currentFolderId = navHistory[navIndex] ?? null;

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? null,
    [tabs, activeTabId]
  );

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      document.body.className =
        'bg-[#161618] text-[#DADADA] antialiased selection:bg-[#7C6AF2]/30 selection:text-white';
    } else {
      root.classList.remove('dark');
      document.body.className =
        'bg-[#F5F5F7] text-zinc-900 antialiased selection:bg-[#6D5AE6]/20 selection:text-zinc-950';
    }
  }, [theme]);

  // Persist workspace to localStorage
  useEffect(() => {
    saveWorkspace({
      tabs,
      activeTabId,
      theme,
      explorerNodes,
      currentFolderId,
      sidebarOpen,
    });
  }, [tabs, activeTabId, theme, explorerNodes, currentFolderId, sidebarOpen]);

  const docInfo = useMemo(
    () => (activeTab ? detectDocumentInfo(activeTab.title) : null),
    [activeTab]
  );

  const stats = useMemo(
    () => (activeTab ? computeDocumentStats(activeTab.content, cursorOffset) : null),
    [activeTab, cursorOffset]
  );

  const matches = useMemo(
    () => (activeTab && findOpen ? findMatches(activeTab.content, findQuery, caseSensitive) : []),
    [activeTab, findOpen, findQuery, caseSensitive]
  );

  useEffect(() => {
    if (matches.length === 0) {
      setActiveMatchIndex(0);
    } else if (activeMatchIndex >= matches.length) {
      setActiveMatchIndex(0);
    }
  }, [matches.length, activeMatchIndex]);

  const showNotice = useCallback((message: string) => {
    setSaveNotice(message);
    setTimeout(() => {
      setSaveNotice((prev) => (prev === message ? null : prev));
    }, 2000);
  }, []);

  const updateTab = useCallback((id: string, updater: (tab: NoteTab) => NoteTab) => {
    setTabs((prev) => prev.map((t) => (t.id === id ? updater(t) : t)));
  }, []);

  const handleToggleSidebar = useCallback(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setMobileDrawerOpen((prev) => !prev);
    } else {
      setSidebarOpen((prev) => !prev);
    }
  }, []);

  const handleNavigateFolder = useCallback(
    (folderId: string | null) => {
      if (folderId === currentFolderId) return;
      const truncated = navHistory.slice(0, navIndex + 1);
      setNavHistory([...truncated, folderId]);
      setNavIndex(truncated.length);
    },
    [currentFolderId, navHistory, navIndex]
  );

  const handleGoBack = useCallback(() => {
    if (navIndex > 0) {
      setNavIndex((i) => i - 1);
    }
  }, [navIndex]);

  const handleGoForward = useCallback(() => {
    if (navIndex < navHistory.length - 1) {
      setNavIndex((i) => i + 1);
    }
  }, [navIndex, navHistory.length]);

  const handleGoUp = useCallback(() => {
    if (currentFolderId === null) return;
    const parentId = getParentFolderId(explorerNodes, currentFolderId);
    handleNavigateFolder(parentId);
  }, [currentFolderId, explorerNodes, handleNavigateFolder]);

  const handleTabContentChange = useCallback((tabId: string, nextContent: string) => {
    let linkedNodeId: string | undefined;
    setTabs((prev) =>
      prev.map((t) => {
        if (t.id !== tabId) return t;
        linkedNodeId = t.explorerNodeId;
        return { ...t, content: nextContent };
      })
    );
    if (linkedNodeId) {
      setExplorerNodes((prev) =>
        prev.map((n) => (n.id === linkedNodeId ? { ...n, content: nextContent } : n))
      );
    }
  }, []);

  const handleNewTab = useCallback(() => {
    setTabs((prev) => {
      const title = createNewTabTitle(prev.map((t) => t.title));
      const newTab: NoteTab = {
        id: generateId('tab'),
        title,
        content: '',
        savedContent: '',
        viewMode: 'editing',
      };
      setActiveTabId(newTab.id);
      setCursorOffset(0);
      return [...prev, newTab];
    });
  }, []);

  const handleOpenFiles = useCallback(async () => {
    const files = await openTextFilesFromDisk();
    if (files.length === 0) return;

    setTabs((prev) => {
      const next = [...prev];
      let lastId = activeTabId;

      for (const file of files) {
        const info = detectDocumentInfo(file.name);
        const newTab: NoteTab = {
          id: generateId('tab'),
          title: file.name,
          content: file.content,
          savedContent: file.content,
          viewMode: info.kind === 'markdown' ? 'reading' : 'editing',
          fileHandle: file.handle,
        };
        next.push(newTab);
        lastId = newTab.id;
      }
      if (lastId) setActiveTabId(lastId);
      return next;
    });
  }, [activeTabId]);

  const handleSelectExplorerFile = useCallback(
    (node: ExplorerNode) => {
      if (node.kind !== 'file') return;

      const existing = tabs.find((t) => t.explorerNodeId === node.id);
      if (existing) {
        setActiveTabId(existing.id);
        setCursorOffset(0);
        return;
      }

      const info = detectDocumentInfo(node.name);
      const newTab: NoteTab = {
        id: generateId('tab'),
        title: node.name,
        content: node.content ?? '',
        savedContent: node.savedContent ?? node.content ?? '',
        viewMode: info.kind === 'markdown' ? 'reading' : 'editing',
        explorerNodeId: node.id,
        fileHandle: node.fileHandle,
      };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabId(newTab.id);
      setCursorOffset(0);
    },
    [tabs]
  );

  const handleCreateExplorerNode = useCallback(
    (parentId: string | null, desiredName: string, kind: ExplorerNodeKind) => {
      const uniqueName = createUniqueChildName(explorerNodes, parentId, desiredName, kind);
      const path = buildNodePath(explorerNodes, parentId, uniqueName);
      const newNode: ExplorerNode = {
        id: generateId(kind === 'folder' ? 'dir' : 'file'),
        name: uniqueName,
        path,
        kind,
        parentId,
        ...(kind === 'file' ? { content: '', savedContent: '' } : {}),
      };

      setExplorerNodes((prev) => sortExplorerNodes([...prev, newNode]));

      if (kind === 'file') {
        const newTab: NoteTab = {
          id: generateId('tab'),
          title: newNode.name,
          content: '',
          savedContent: '',
          viewMode: 'editing',
          explorerNodeId: newNode.id,
        };
        setTabs((prev) => [...prev, newTab]);
        setActiveTabId(newTab.id);
        setCursorOffset(0);
      }
    },
    [explorerNodes]
  );

  const handleRenameExplorerNode = useCallback(
    (nodeId: string, nextName: string) => {
      const updated = renameExplorerNode(explorerNodes, nodeId, nextName);
      setExplorerNodes(sortExplorerNodes(updated));

      const renamed = updated.find((n) => n.id === nodeId);
      if (renamed && renamed.kind === 'file') {
        setTabs((prev) =>
          prev.map((t) => (t.explorerNodeId === nodeId ? { ...t, title: renamed.name } : t))
        );
      }
    },
    [explorerNodes]
  );

  const handleDeleteExplorerNode = useCallback(
    (nodeId: string) => {
      const { nextNodes, removedFileIds, removedFolderIds } = deleteExplorerSubtree(
        explorerNodes,
        nodeId
      );
      const removedFileSet = new Set(removedFileIds);
      const removedFolderSet = new Set(removedFolderIds);

      setExplorerNodes(nextNodes);

      if (removedFolderSet.size > 0) {
        setNavHistory((prev) => {
          const cleaned = prev.filter((id) => id === null || !removedFolderSet.has(id));
          return cleaned.length > 0 ? cleaned : [null];
        });
        setNavIndex((prev) => Math.max(0, Math.min(prev, 0)));
      }

      if (removedFileSet.size > 0) {
        setTabs((prev) => {
          const remaining = prev.filter(
            (t) => !t.explorerNodeId || !removedFileSet.has(t.explorerNodeId)
          );
          if (activeTabId && !remaining.some((t) => t.id === activeTabId)) {
            setActiveTabId(remaining[0]?.id ?? null);
          }
          return remaining;
        });
      }
    },
    [explorerNodes, activeTabId]
  );

  const handleSaveTab = useCallback(
    async (tab: NoteTab, forceSaveAs = false): Promise<boolean> => {
      const result = await saveTextFileToDisk({
        filename: tab.title,
        content: tab.content,
        handle: tab.fileHandle,
        forceSaveAs,
      });
      if (!result.saved) return false;

      updateTab(tab.id, (t) => ({
        ...t,
        title: result.filename,
        savedContent: t.content,
        fileHandle: result.handle ?? t.fileHandle,
      }));

      if (tab.explorerNodeId) {
        setExplorerNodes((prev) =>
          prev.map((n) =>
            n.id === tab.explorerNodeId
              ? {
                  ...n,
                  name: result.filename,
                  content: tab.content,
                  savedContent: tab.content,
                  fileHandle: result.handle ?? n.fileHandle,
                }
              : n
          )
        );
      }

      showNotice(result.method === 'handle' ? 'Saved' : 'Downloaded');
      return true;
    },
    [updateTab, showNotice]
  );

  const closeTabImmediately = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        const idx = prev.findIndex((t) => t.id === tabId);
        const next = prev.filter((t) => t.id !== tabId);
        if (activeTabId === tabId) {
          const fallback = next[Math.min(idx, next.length - 1)] ?? null;
          setActiveTabId(fallback ? fallback.id : null);
        }
        return next;
      });
      setPendingCloseTabId(null);
    },
    [activeTabId]
  );

  const handleRequestCloseTab = useCallback(
    (tabId: string) => {
      const target = tabs.find((t) => t.id === tabId);
      if (!target) return;
      if (target.content !== target.savedContent) {
        setPendingCloseTabId(tabId);
      } else {
        closeTabImmediately(tabId);
      }
    },
    [tabs, closeTabImmediately]
  );

  const handleRenameTab = useCallback(
    (tabId: string, rawTitle: string) => {
      const clean = sanitizeFilename(rawTitle);
      const tab = tabs.find((t) => t.id === tabId);
      updateTab(tabId, (t) => ({ ...t, title: clean }));
      if (tab?.explorerNodeId) {
        setExplorerNodes((prev) =>
          sortExplorerNodes(renameExplorerNode(prev, tab.explorerNodeId!, clean))
        );
      }
    },
    [tabs, updateTab]
  );

  const handleCycleViewMode = useCallback(() => {
    if (!activeTab) return;
    const order: ViewMode[] = ['editing', 'split', 'reading'];
    const next = order[(order.indexOf(activeTab.viewMode) + 1) % order.length];
    updateTab(activeTab.id, (t) => ({ ...t, viewMode: next }));
  }, [activeTab, updateTab]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleNewTab();
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;

      const key = e.key.toLowerCase();
      if (key === 'b') {
        e.preventDefault();
        handleToggleSidebar();
      } else if (key === 's') {
        e.preventDefault();
        if (activeTab) {
          void handleSaveTab(activeTab, e.shiftKey);
        }
      } else if (key === 'o') {
        e.preventDefault();
        void handleOpenFiles();
      } else if (key === 'f') {
        if (activeTab) {
          e.preventDefault();
          setFindOpen(true);
        }
      } else if (key === 'e') {
        if (activeTab) {
          e.preventDefault();
          handleCycleViewMode();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    handleSaveTab,
    handleOpenFiles,
    handleCycleViewMode,
    handleNewTab,
    handleToggleSidebar,
  ]);

  // Drag and drop file import
  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDraggingOver) setIsDraggingOver(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (e.currentTarget === e.target) {
      setIsDraggingOver(false);
    }
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const droppedFiles = Array.from(e.dataTransfer.files);
    if (droppedFiles.length === 0) return;

    const loaded = await Promise.all(
      droppedFiles.map(async (f) => ({
        name: f.name,
        content: await f.text(),
      }))
    );

    setTabs((prev) => {
      const next = [...prev];
      let lastId = activeTabId;
      for (const file of loaded) {
        const info = detectDocumentInfo(file.name);
        const tab: NoteTab = {
          id: generateId('tab'),
          title: file.name,
          content: file.content,
          savedContent: file.content,
          viewMode: info.kind === 'markdown' ? 'reading' : 'editing',
        };
        next.push(tab);
        lastId = tab.id;
      }
      if (lastId) setActiveTabId(lastId);
      return next;
    });
  };

  const jumpToMatch = (index: number) => {
    if (matches.length === 0 || !activeTab) return;
    const wrapped = ((index % matches.length) + matches.length) % matches.length;
    setActiveMatchIndex(wrapped);
    if (activeTab.viewMode === 'reading') {
      updateTab(activeTab.id, (t) => ({ ...t, viewMode: 'editing' }));
    }
    setSelectionRange(matches[wrapped]);
  };

  const handleReplaceCurrent = () => {
    if (!activeTab || matches.length === 0) return;
    const match = matches[activeMatchIndex];
    if (!match) return;
    const nextContent =
      activeTab.content.slice(0, match.start) +
      replaceQuery +
      activeTab.content.slice(match.end);
    handleTabContentChange(activeTab.id, nextContent);
    setSelectionRange({
      start: match.start,
      end: match.start + replaceQuery.length,
    });
  };

  const handleReplaceAll = () => {
    if (!activeTab || !findQuery) return;
    const { nextContent, count } = replaceAllMatches(
      activeTab.content,
      findQuery,
      replaceQuery,
      caseSensitive
    );
    if (count > 0) {
      handleTabContentChange(activeTab.id, nextContent);
      showNotice(`Replaced ${count}`);
    }
  };

  const pendingCloseTab = pendingCloseTabId
    ? tabs.find((t) => t.id === pendingCloseTabId) ?? null
    : null;

  const pendingDeleteInfo = useMemo(() => {
    if (!pendingDeleteNodeId) return null;
    const node = explorerNodes.find((n) => n.id === pendingDeleteNodeId);
    if (!node) return null;
    const subtree = deleteExplorerSubtree(explorerNodes, node.id);
    const totalRemoved = subtree.removedFileIds.length + subtree.removedFolderIds.length;
    return {
      node,
      nestedItemCount: Math.max(0, totalRemoved - 1),
    };
  }, [pendingDeleteNodeId, explorerNodes]);

  const renderPreview = (tab: NoteTab) => {
    const info = detectDocumentInfo(tab.title);
    if (info.kind === 'markdown') {
      return (
        <MarkdownViewer
          content={tab.content}
          onToggleTask={(taskIndex) => {
            handleTabContentChange(tab.id, toggleMarkdownTaskByIndex(tab.content, taskIndex));
          }}
        />
      );
    }

    if (info.kind === 'code') {
      return (
        <div className="p-5 sm:p-8 max-w-5xl mx-auto">
          <CodeBlock code={tab.content} language={info.language} showLineNumbers />
        </div>
      );
    }

    return (
      <div className="max-w-[760px] mx-auto px-6 sm:px-10 py-8 sm:py-10">
        {tab.content.trim().length === 0 ? (
          <p className="text-zinc-400 dark:text-zinc-500 text-[15px]">
            This plain text document is empty.
          </p>
        ) : (
          <pre className="whitespace-pre-wrap break-words font-sans text-[15.5px] leading-[1.72] text-zinc-800 dark:text-[#DADADA]">
            {tab.content}
          </pre>
        )}
      </div>
    );
  };

  const explorerComponent = (isMobileDrawer = false) => (
    <FileExplorer
      nodes={explorerNodes}
      currentFolderId={currentFolderId}
      canGoBack={navIndex > 0}
      canGoForward={navIndex < navHistory.length - 1}
      activeTab={activeTab}
      tabs={tabs}
      onNavigateFolder={handleNavigateFolder}
      onGoBack={handleGoBack}
      onGoForward={handleGoForward}
      onGoUp={handleGoUp}
      onSelectFile={handleSelectExplorerFile}
      onCreateNode={handleCreateExplorerNode}
      onRenameNode={handleRenameExplorerNode}
      onDeleteNode={(nodeId) => setPendingDeleteNodeId(nodeId)}
      onCollapseSidebar={() =>
        isMobileDrawer ? setMobileDrawerOpen(false) : setSidebarOpen(false)
      }
      onCloseMobileDrawer={isMobileDrawer ? () => setMobileDrawerOpen(false) : undefined}
    />
  );

  const sidebarTransition = prefersReducedMotion
    ? { duration: 0.01 }
    : { duration: 0.2, ease: [0.16, 1, 0.3, 1] as const };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="relative flex flex-col h-screen w-full bg-white dark:bg-[#1E1E21] text-zinc-900 dark:text-[#DADADA] overflow-hidden"
    >
      {/* Top Window Tab Bar */}
      <TabBar
        tabs={tabs}
        activeTabId={activeTabId}
        theme={theme}
        onSelectTab={(id) => {
          setActiveTabId(id);
          setCursorOffset(0);
        }}
        onNewTab={handleNewTab}
        onRequestCloseTab={handleRequestCloseTab}
        onRenameTab={handleRenameTab}
        onOpenFiles={() => void handleOpenFiles()}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
      />

      {/* Workspace Body: Left Classical File Explorer + Right Document Pane */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* Desktop Persistent Left Sidebar (draws smoothly from left) */}
        <AnimatePresence mode="popLayout" initial={false}>
          {sidebarOpen && (
            <motion.div
              key="desktop-explorer"
              initial={{ x: -264, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -264, opacity: 0 }}
              transition={sidebarTransition}
              className="hidden md:flex h-full shrink-0 z-10"
            >
              {explorerComponent(false)}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Mobile Slide-Over Explorer Drawer */}
        <AnimatePresence>
          {mobileDrawerOpen && (
            <motion.div
              key="mobile-explorer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={sidebarTransition}
              className="fixed inset-0 top-11 z-40 flex md:hidden"
            >
              <motion.div
                initial={{ x: -264 }}
                animate={{ x: 0 }}
                exit={{ x: -264 }}
                transition={sidebarTransition}
                className="h-full shadow-2xl"
              >
                {explorerComponent(true)}
              </motion.div>
              <button
                type="button"
                aria-label="Close explorer drawer"
                onClick={() => setMobileDrawerOpen(false)}
                className="flex-1 bg-black/45"
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Right Document Column */}
        <div className="flex flex-col flex-1 min-w-0 min-h-0 overflow-hidden">
          {/* Active Document Header & View Switcher */}
          {activeTab && docInfo ? (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-3 px-3 sm:px-4 py-2 sm:py-0 sm:h-11 bg-white dark:bg-[#1E1E21] border-b border-zinc-200 dark:border-[#2A2A2F] shrink-0">
              <div className="flex items-center justify-between sm:justify-start gap-2.5 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={handleToggleSidebar}
                    aria-label="Toggle file explorer"
                    aria-expanded={sidebarOpen}
                    title="Toggle Explorer (Ctrl/Cmd + B)"
                    className={`${
                      sidebarOpen ? 'inline-flex md:hidden' : 'inline-flex'
                    } h-7 w-7 items-center justify-center rounded-md text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-[#26262B] transition-colors shrink-0`}
                  >
                    <PanelLeft className="w-4 h-4" />
                  </button>
                  <input
                    type="text"
                    value={activeTab.title}
                    size={Math.max(8, Math.min(30, activeTab.title.length + 1))}
                    aria-label="Document filename"
                    onChange={(e) =>
                      updateTab(activeTab.id, (t) => ({ ...t, title: e.target.value }))
                    }
                    onBlur={(e) => handleRenameTab(activeTab.id, e.target.value)}
                    className="min-w-0 max-w-[260px] bg-transparent text-sm font-semibold text-zinc-900 dark:text-zinc-100 px-1.5 py-0.5 rounded hover:bg-zinc-100 dark:hover:bg-[#27272C] focus:bg-zinc-100 dark:focus:bg-[#27272C] focus:outline-none focus:ring-1 focus:ring-[#6D5AE6] dark:focus:ring-[#8B7CF6] truncate"
                  />
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 whitespace-nowrap shrink-0">
                  <span>{docInfo.label}</span>
                  {stats && (
                    <>
                      <span aria-hidden="true" className="hidden md:inline">
                        ·
                      </span>
                      <span className="hidden md:inline tabular-nums">{stats.words} words</span>
                    </>
                  )}
                  {activeTab.content !== activeTab.savedContent && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Unsaved</span>
                    </>
                  )}
                </span>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                {/* Obsidian-style 3-way View Switcher */}
                <div
                  role="group"
                  aria-label="Document view mode"
                  className="flex items-center p-0.5 rounded-lg bg-zinc-100 dark:bg-[#161618] border border-zinc-200 dark:border-[#2B2B31]"
                >
                  <button
                    type="button"
                    onClick={() => updateTab(activeTab.id, (t) => ({ ...t, viewMode: 'editing' }))}
                    aria-pressed={activeTab.viewMode === 'editing'}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      activeTab.viewMode === 'editing'
                        ? 'bg-white dark:bg-[#2A2A31] text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    <Pencil className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                    <span>Editing</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateTab(activeTab.id, (t) => ({ ...t, viewMode: 'split' }))}
                    aria-pressed={activeTab.viewMode === 'split'}
                    className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      activeTab.viewMode === 'split'
                        ? 'bg-white dark:bg-[#2A2A31] text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    <Columns2 className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                    <span>Split</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateTab(activeTab.id, (t) => ({ ...t, viewMode: 'reading' }))}
                    aria-pressed={activeTab.viewMode === 'reading'}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      activeTab.viewMode === 'reading'
                        ? 'bg-white dark:bg-[#2A2A31] text-zinc-900 dark:text-white shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                    <span>Reading</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setFindOpen((prev) => !prev)}
                  aria-label="Find and replace"
                  aria-expanded={findOpen}
                  title="Find & Replace (Ctrl/Cmd + F)"
                  className={`h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    findOpen
                      ? 'border-[#6D5AE6] dark:border-[#8B7CF6] bg-[#6D5AE6]/10 dark:bg-[#8B7CF6]/15 text-[#6D5AE6] dark:text-[#A89BFF]'
                      : 'border-zinc-200 dark:border-[#2F2F36] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#27272D]'
                  }`}
                >
                  <Search className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                  <span className="hidden md:inline">Find</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleSaveTab(activeTab, false)}
                  title="Save file (Ctrl/Cmd + S)"
                  className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md text-xs font-medium bg-[#6D5AE6] dark:bg-[#7C6AF2] text-white hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
                >
                  <Save className="w-3.5 h-3.5 text-zinc-100 dark:text-zinc-200" />
                  <span>{saveNotice ?? 'Save'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleSaveTab(activeTab, true)}
                  aria-label="Save as new file"
                  title="Save As (Ctrl/Cmd + Shift + S)"
                  className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-zinc-200 dark:border-[#2F2F36] text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-[#27272D] transition-colors shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <div
              className={`${
                sidebarOpen ? 'flex md:hidden' : 'flex'
              } items-center px-3 sm:px-4 h-11 bg-white dark:bg-[#1E1E21] border-b border-zinc-200 dark:border-[#2A2A2F] shrink-0`}
            >
              <button
                type="button"
                onClick={handleToggleSidebar}
                aria-label="Toggle file explorer"
                aria-expanded={sidebarOpen}
                title="Toggle Explorer (Ctrl/Cmd + B)"
                className="h-7 w-7 inline-flex items-center justify-center rounded-md text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-[#26262B] transition-colors shrink-0"
              >
                <PanelLeft className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* In-Document Find & Replace Bar */}
          {activeTab && findOpen && (
            <FindReplaceBar
              query={findQuery}
              replacement={replaceQuery}
              caseSensitive={caseSensitive}
              matches={matches}
              activeMatchIndex={activeMatchIndex}
              onQueryChange={(q) => {
                setFindQuery(q);
                setActiveMatchIndex(0);
              }}
              onReplacementChange={setReplaceQuery}
              onToggleCaseSensitive={() => setCaseSensitive((v) => !v)}
              onNextMatch={() => jumpToMatch(activeMatchIndex + 1)}
              onPrevMatch={() => jumpToMatch(activeMatchIndex - 1)}
              onReplaceCurrent={handleReplaceCurrent}
              onReplaceAll={handleReplaceAll}
              onClose={() => setFindOpen(false)}
            />
          )}

          {/* Main Document Canvas */}
          <main className="flex-1 min-h-0 overflow-hidden bg-white dark:bg-[#1E1E21]">
            {!activeTab ? (
              <div className="h-full flex flex-col items-center justify-center px-6 text-center">
                <h1 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                  No file is open
                </h1>
                <p className="mt-2 max-w-sm text-sm text-zinc-500 dark:text-zinc-400">
                  Select a file from the Explorer sidebar, create a new note, or open a file from your computer.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleNewTab}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-[#6D5AE6] dark:bg-[#7C6AF2] text-white hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
                  >
                    <FilePlus2 className="w-4 h-4 text-zinc-200" />
                    <span>Create new note</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleOpenFiles()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium border border-zinc-200 dark:border-[#32323A] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-[#27272D] transition-colors whitespace-nowrap shrink-0"
                  >
                    <FolderOpen className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
                    <span>Open file</span>
                  </button>
                </div>
              </div>
            ) : activeTab.viewMode === 'editing' ? (
              <div className="h-full overflow-y-auto">
                <TextEditor
                  content={activeTab.content}
                  onChange={(nextContent) => handleTabContentChange(activeTab.id, nextContent)}
                  onCursorChange={setCursorOffset}
                  isCodeLike={docInfo?.kind === 'code'}
                  selectionRange={selectionRange}
                />
              </div>
            ) : activeTab.viewMode === 'reading' ? (
              <div className="h-full overflow-y-auto">{renderPreview(activeTab)}</div>
            ) : (
              <div className="h-full grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-zinc-200 dark:divide-[#2A2A2F]">
                <div className="h-full overflow-y-auto">
                  <TextEditor
                    content={activeTab.content}
                    onChange={(nextContent) => handleTabContentChange(activeTab.id, nextContent)}
                    onCursorChange={setCursorOffset}
                    isCodeLike={docInfo?.kind === 'code'}
                    isSplit
                    selectionRange={selectionRange}
                  />
                </div>
                <div className="h-full overflow-y-auto bg-zinc-50/40 dark:bg-[#1B1B1E]">
                  {renderPreview(activeTab)}
                </div>
              </div>
            )}
          </main>
        </div>
      </div>

      {/* Subtle Bottom Document Metrics Bar */}
      {activeTab && docInfo && stats && (
        <footer className="flex items-center justify-between gap-2 px-3 sm:px-4 h-7 bg-[#F3F3F6] dark:bg-[#161618] border-t border-zinc-200 dark:border-[#28282D] text-[11px] text-zinc-500 dark:text-zinc-400 select-none overflow-hidden">
          <div className="flex items-center gap-2 whitespace-nowrap min-w-0 truncate">
            <span>{docInfo.label}</span>
            <span aria-hidden="true" className="hidden sm:inline">
              ·
            </span>
            <span className="hidden sm:inline">UTF-8</span>
          </div>
          <div className="flex items-center gap-2 font-mono tabular-nums whitespace-nowrap shrink-0">
            {activeTab.viewMode !== 'reading' && (
              <>
                <span>
                  Ln {stats.line}, Col {stats.column}
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span className="hidden sm:inline">{stats.lines} lines</span>
            <span aria-hidden="true" className="hidden sm:inline">
              ·
            </span>
            <span>{stats.words} words</span>
            <span aria-hidden="true" className="hidden sm:inline">
              ·
            </span>
            <span className="hidden sm:inline">{stats.chars} chars</span>
          </div>
        </footer>
      )}

      {/* Drag & Drop File Overlay */}
      {isDraggingOver && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 backdrop-blur-[2px] pointer-events-none">
          <div className="rounded-xl border border-dashed border-[#8B7CF6] bg-white dark:bg-[#1E1E22] px-8 py-6 text-center shadow-2xl">
            <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Drop text or Markdown file to open in a new tab
            </p>
          </div>
        </div>
      )}

      {/* Unsaved Changes Confirmation Dialog */}
      {pendingCloseTab && (
        <ConfirmCloseDialog
          filename={pendingCloseTab.title}
          onCancel={() => setPendingCloseTabId(null)}
          onDiscard={() => closeTabImmediately(pendingCloseTab.id)}
          onSaveAndClose={async () => {
            const ok = await handleSaveTab(pendingCloseTab, false);
            if (ok) {
              closeTabImmediately(pendingCloseTab.id);
            }
          }}
        />
      )}

      {/* Explorer File / Folder Delete Confirmation Dialog */}
      {pendingDeleteInfo && (
        <ConfirmDeleteDialog
          name={pendingDeleteInfo.node.name}
          kind={pendingDeleteInfo.node.kind}
          nestedItemCount={pendingDeleteInfo.nestedItemCount}
          onCancel={() => setPendingDeleteNodeId(null)}
          onConfirm={() => {
            handleDeleteExplorerNode(pendingDeleteInfo.node.id);
            setPendingDeleteNodeId(null);
          }}
        />
      )}
    </div>
  );
}
