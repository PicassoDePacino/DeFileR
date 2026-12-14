import { useEffect, useRef, useState } from 'react';
import { FileCode2, FileText, Moon, Plus, Sun, X, ZoomIn, ZoomOut } from 'lucide-react';
import { detectDocumentInfo } from '../utils/document';
import type { NoteTab, ThemeMode } from '../utils/storage';

interface TabBarProps {
  tabs: NoteTab[];
  activeTabId: string | null;
  theme: ThemeMode;
  zoom: number;
  minZoom?: number;
  maxZoom?: number;
  onSelectTab: (id: string) => void;
  onNewTab: () => void;
  onRequestCloseTab: (id: string) => void;
  onRenameTab: (id: string, nextTitle: string) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onToggleTheme: () => void;
}

export function TabBar({
  tabs,
  activeTabId,
  theme,
  zoom,
  minZoom = 0.7,
  maxZoom = 2.0,
  onSelectTab,
  onNewTab,
  onRequestCloseTab,
  onRenameTab,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onToggleTheme,
}: TabBarProps) {
  const [editingTabId, setEditingTabId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const tabRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const tabListRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!activeTabId) return;
    const el = tabRefs.current[activeTabId];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [activeTabId]);

  // Scroll the top tab bar horizontally when mouse wheel hovers over it
  useEffect(() => {
    const el = tabListRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (delta !== 0) {
        e.preventDefault();
        el.scrollLeft += delta;
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const beginRename = (tab: NoteTab) => {
    setEditingTabId(tab.id);
    setDraftTitle(tab.title);
  };

  const commitRename = (tabId: string) => {
    if (draftTitle.trim()) {
      onRenameTab(tabId, draftTitle.trim());
    }
    setEditingTabId(null);
  };

  return (
    <header className="flex items-center justify-between gap-3 h-11 px-2.5 bg-[#EAEAEF] dark:bg-[#161618] border-b border-zinc-200 dark:border-[#28282D] select-none">
      <div className="flex items-center min-w-0 flex-1 gap-1">
        <span className="px-2 text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 whitespace-nowrap shrink-0 mr-1">
          The File R
        </span>

        <div
          ref={tabListRef}
          role="tablist"
          aria-label="Open documents"
          className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0 py-1"
        >
          {tabs.map((tab) => {
            const isActive = tab.id === activeTabId;
            const isDirty = tab.content !== tab.savedContent;
            const info = detectDocumentInfo(tab.title);
            const Icon = info.kind === 'code' ? FileCode2 : FileText;

            return (
              <div
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                onAuxClick={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    onRequestCloseTab(tab.id);
                  }
                }}
                className={`group flex items-center gap-1.5 h-8 pl-2.5 pr-1.5 rounded-md border transition-colors shrink-0 ${
                  isActive
                    ? 'bg-white dark:bg-[#1E1E21] border-zinc-200 dark:border-[#2F2F36] text-zinc-900 dark:text-zinc-100'
                    : 'bg-transparent border-transparent text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-[#222226] hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                {editingTabId === tab.id ? (
                  <input
                    type="text"
                    value={draftTitle}
                    autoFocus
                    aria-label="Rename tab"
                    onChange={(e) => setDraftTitle(e.target.value)}
                    onBlur={() => commitRename(tab.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        commitRename(tab.id);
                      } else if (e.key === 'Escape') {
                        setEditingTabId(null);
                      }
                    }}
                    className="w-32 bg-zinc-100 dark:bg-[#2A2A30] px-1.5 py-0.5 rounded text-xs font-medium text-zinc-900 dark:text-zinc-100 outline-none border border-[#6D5AE6] dark:border-[#8B7CF6]"
                  />
                ) : (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => onSelectTab(tab.id)}
                    onDoubleClick={() => beginRename(tab)}
                    title={`${tab.title}${isDirty ? ' (unsaved)' : ''} — double-click to rename`}
                    className="flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:underline"
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
                    <span className="max-w-[150px] truncate">{tab.title}</span>
                    {isDirty && (
                      <span
                        className="text-[#6D5AE6] dark:text-[#A89BFF] font-bold leading-none"
                        aria-label="Unsaved changes"
                      >
                        *
                      </span>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onRequestCloseTab(tab.id)}
                  aria-label={`Close ${tab.title}`}
                  className="p-0.5 rounded text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-[#32323A] transition-colors shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onNewTab}
          aria-label="New tab"
          title="New tab (Alt + N)"
          className="h-8 w-8 inline-flex items-center justify-center rounded-md text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-[#26262B] transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onZoomOut}
          disabled={zoom <= minZoom + 0.001}
          aria-label="Zoom out"
          title="Zoom out (Ctrl + -)"
          className="h-8 w-8 inline-flex items-center justify-center rounded-md text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-[#26262B] disabled:opacity-35 disabled:pointer-events-none transition-colors shrink-0"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onZoomIn}
          disabled={zoom >= maxZoom - 0.001}
          aria-label="Zoom in"
          title="Zoom in (Ctrl + +)"
          className="h-8 w-8 inline-flex items-center justify-center rounded-md text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-[#26262B] disabled:opacity-35 disabled:pointer-events-none transition-colors shrink-0"
        >
          <ZoomIn className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="h-8 w-8 inline-flex items-center justify-center rounded-md text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-[#26262B] transition-colors shrink-0"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
}
