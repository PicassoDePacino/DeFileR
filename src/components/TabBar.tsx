import { useEffect, useRef, useState } from 'react';
import { FileCode2, FileText, FolderOpen, Moon, Plus, Sun, X } from 'lucide-react';
import { detectDocumentInfo } from '../utils/document';
import type { NoteTab, ThemeMode } from '../utils/storage';

interface TabBarProps {
  tabs: NoteTab[];
  activeTabId: string | null;
  theme: ThemeMode;
  onSelectTab: (id: string) => void;
  onNewTab: () => void;
  onRequestCloseTab: (id: string) => void;
  onRenameTab: (id: string, nextTitle: string) => void;
  onOpenFiles: () => void;
  onToggleTheme: () => void;
}

export function TabBar({
  tabs,
  activeTabId,
  theme,
  onSelectTab,
  onNewTab,
  onRequestCloseTab,
  onRenameTab,
  onOpenFiles,
  onToggleTheme,
}: TabBarProps) {
  const [editingTabId, setEditingTabId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const tabRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (!activeTabId) return;
    const el = tabRefs.current[activeTabId];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [activeTabId]);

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
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActive
                          ? 'text-[#6D5AE6] dark:text-[#9D8FFF]'
                          : 'text-zinc-400 dark:text-zinc-500'
                      }`}
                    />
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
                  className="p-0.5 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-[#32323A] transition-colors shrink-0"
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
          title="New tab (Ctrl/Cmd + N)"
          className="h-8 w-8 inline-flex items-center justify-center rounded-md text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-[#26262B] transition-colors shrink-0"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenFiles}
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-[#26262B] transition-colors whitespace-nowrap shrink-0"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Open File</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="h-8 w-8 inline-flex items-center justify-center rounded-md text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-[#26262B] transition-colors shrink-0"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
}
