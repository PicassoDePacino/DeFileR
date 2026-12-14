import type { ViewMode } from './document';
import { sortExplorerNodes, type ExplorerNode } from './explorer';

export interface NoteTab {
  id: string;
  title: string;
  content: string;
  savedContent: string;
  viewMode: ViewMode;
  explorerNodeId?: string;
  filePath?: string;
  fileHandle?: FileSystemFileHandle;
}

export type ThemeMode = 'dark' | 'light';

interface PersistedWorkspace {
  tabs: Array<{
    id: string;
    title: string;
    content: string;
    savedContent: string;
    viewMode: ViewMode;
    explorerNodeId?: string;
    filePath?: string;
  }>;
  activeTabId: string | null;
  theme: ThemeMode;
  explorerNodes: Array<{
    id: string;
    name: string;
    path: string;
    kind: 'file' | 'folder';
    parentId: string | null;
    content?: string;
    savedContent?: string;
  }>;
  currentFolderId: string | null;
  sidebarOpen: boolean;
  notepadOpen?: boolean;
}

const STORAGE_KEY = 'thefiler.workspace.v3';
const LEGACY_STORAGE_KEY = 'thefiler.workspace.v2';

const WELCOME_MARKDOWN = `# Welcome to The File R

A calm, distraction-free notepad for reading and writing **Markdown**, **code**, and **plain text** files—with clean multi-tab editing and a classical directory explorer.

## What You Can Do Here

- **Browse folders & files** in the left sidebar—jump between **Places** (**Home**, **Documents**, **Notes**, **Projects**), step **Back**, **Forward**, or **Up**, and create new files or folders.
- **Open any text file** via **Open File** or by dragging a file directly onto the window.
- **Edit or read cleanly** using the **Editing**, **Split**, or **Reading** toggle above.
- **Save anytime** with \`Ctrl/Cmd + S\`—writes straight back to local files when supported, or downloads cleanly.

### Quick Checklist

- [x] Tabbed multi-document notepad
- [x] Human-readable Markdown formatting
- [x] Classical directory navigation sidebar
- [ ] Write your own notes or organize folders

---

## Syntax-Highlighted Code Blocks

\`\`\`typescript
interface DocumentTab {
  id: string;
  filename: string;
  modified: boolean;
}

export function formatTabLabel(tab: DocumentTab): string {
  return tab.modified ? \`\${tab.filename} (unsaved)\` : tab.filename;
}
\`\`\`

\`\`\`python
def word_count(text: str) -> int:
    """Count non-empty words in a plain text or markdown buffer."""
    return len([token for token in text.split() if token.strip()])
\`\`\`

> Tip: Double-click any tab title—or use the folder sidebar—to rename files, create directories, and switch syntax highlighting immediately.

| Shortcut | Action |
| :--- | :--- |
| \`Ctrl/Cmd + B\` | Toggle file explorer sidebar |
| \`Alt + N\` | Open a new tab |
| \`Ctrl/Cmd + O\` | Open file from disk |
| \`Ctrl/Cmd + S\` | Save active document |
| \`Ctrl/Cmd + F\` | Find and replace |
| \`Ctrl/Cmd + E\` | Cycle Editing / Split / Reading |
`;

const SCRATCHPAD_TEXT = `Quick Scratchpad
================

Use this plain-text tab for fast notes, pasted logs, JSON snippets, or daily TODOs.

- Drag & drop any .md, .txt, .json, .py, .ts, .sh, or .yaml file into the window.
- Use the left directory sidebar to browse Documents, Notes, and Projects.
`;

const EXAMPLE_TS = `export interface FileEntry {
  name: string;
  kind: 'file' | 'folder';
  lines: number;
}

export function summarizeEntries(entries: FileEntry[]): string {
  const files = entries.filter((entry) => entry.kind === 'file');
  const totalLines = files.reduce((sum, file) => sum + file.lines, 0);
  return \`\${files.length} files (\${totalLines} lines)\`;
}
`;

const NOTES_CHECKLIST_MD = `# Weekly Checklist

- [x] Review Markdown notes
- [ ] Draft release summary
- [ ] Clean up temporary files
`;

const SCRIPT_PY = `def list_text_files(names: list[str]) -> list[str]:
    """Return sorted markdown and plain text filenames."""
    return sorted(n for n in names if n.endswith((".md", ".txt")))
`;

export function getDefaultExplorerNodes(): ExplorerNode[] {
  return sortExplorerNodes([
    {
      id: 'dir-documents',
      name: 'Documents',
      path: 'Documents',
      kind: 'folder',
      parentId: null,
    },
    {
      id: 'dir-notes',
      name: 'Notes',
      path: 'Notes',
      kind: 'folder',
      parentId: null,
    },
    {
      id: 'dir-projects',
      name: 'Projects',
      path: 'Projects',
      kind: 'folder',
      parentId: null,
    },
    {
      id: 'file-welcome',
      name: 'Welcome.md',
      path: 'Documents/Welcome.md',
      kind: 'file',
      parentId: 'dir-documents',
      content: WELCOME_MARKDOWN,
      savedContent: WELCOME_MARKDOWN,
    },
    {
      id: 'file-scratchpad',
      name: 'Scratchpad.txt',
      path: 'Documents/Scratchpad.txt',
      kind: 'file',
      parentId: 'dir-documents',
      content: SCRATCHPAD_TEXT,
      savedContent: SCRATCHPAD_TEXT,
    },
    {
      id: 'file-checklist',
      name: 'checklist.md',
      path: 'Notes/checklist.md',
      kind: 'file',
      parentId: 'dir-notes',
      content: NOTES_CHECKLIST_MD,
      savedContent: NOTES_CHECKLIST_MD,
    },
    {
      id: 'file-example-ts',
      name: 'example.ts',
      path: 'Projects/example.ts',
      kind: 'file',
      parentId: 'dir-projects',
      content: EXAMPLE_TS,
      savedContent: EXAMPLE_TS,
    },
    {
      id: 'file-script-py',
      name: 'script.py',
      path: 'Projects/script.py',
      kind: 'file',
      parentId: 'dir-projects',
      content: SCRIPT_PY,
      savedContent: SCRIPT_PY,
    },
  ]);
}

export function getDefaultTabs(): NoteTab[] {
  return [
    {
      id: 'tab-welcome',
      title: 'Welcome.md',
      content: WELCOME_MARKDOWN,
      savedContent: WELCOME_MARKDOWN,
      viewMode: 'reading',
      explorerNodeId: 'file-welcome',
    },
    {
      id: 'tab-scratchpad',
      title: 'Scratchpad.txt',
      content: SCRATCHPAD_TEXT,
      savedContent: SCRATCHPAD_TEXT,
      viewMode: 'editing',
      explorerNodeId: 'file-scratchpad',
    },
  ];
}

export function loadWorkspace(): {
  tabs: NoteTab[];
  activeTabId: string | null;
  theme: ThemeMode;
  explorerNodes: ExplorerNode[];
  currentFolderId: string | null;
  sidebarOpen: boolean;
  notepadOpen: boolean;
} {
  const defaultState = () => {
    const defaults = getDefaultTabs();
    return {
      tabs: defaults,
      activeTabId: defaults[0].id,
      theme: 'dark' as ThemeMode,
      explorerNodes: getDefaultExplorerNodes(),
      currentFolderId: null,
      sidebarOpen: true,
      notepadOpen: true,
    };
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) {
      return defaultState();
    }
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspace>;
    const tabs: NoteTab[] = Array.isArray(parsed.tabs)
      ? parsed.tabs.map((t) => ({
          id: String(t.id),
          title: String(t.title || 'Untitled.md'),
          content: String(t.content ?? ''),
          savedContent: String(t.savedContent ?? ''),
          viewMode:
            t.viewMode === 'editing' || t.viewMode === 'split' || t.viewMode === 'reading'
              ? t.viewMode
              : 'editing',
          explorerNodeId: t.explorerNodeId ? String(t.explorerNodeId) : undefined,
          filePath: t.filePath ? String(t.filePath) : undefined,
        }))
      : getDefaultTabs();

    const activeTabId =
      parsed.activeTabId && tabs.some((t) => t.id === parsed.activeTabId)
        ? parsed.activeTabId
        : tabs[0]?.id ?? null;

    const theme: ThemeMode = parsed.theme === 'light' ? 'light' : 'dark';

    const explorerNodes: ExplorerNode[] =
      Array.isArray(parsed.explorerNodes) && parsed.explorerNodes.length > 0
        ? sortExplorerNodes(
            parsed.explorerNodes.map((n) => ({
              id: String(n.id),
              name: String(n.name),
              path: String(n.path),
              kind: n.kind === 'folder' ? 'folder' : 'file',
              parentId: n.parentId ? String(n.parentId) : null,
              content: n.content !== undefined ? String(n.content) : undefined,
              savedContent: n.savedContent !== undefined ? String(n.savedContent) : undefined,
            }))
          )
        : getDefaultExplorerNodes();

    const currentFolderId =
      typeof parsed.currentFolderId === 'string' &&
      explorerNodes.some((n) => n.id === parsed.currentFolderId && n.kind === 'folder')
        ? parsed.currentFolderId
        : null;

    const rawSidebarOpen = typeof parsed.sidebarOpen === 'boolean' ? parsed.sidebarOpen : true;
    const rawNotepadOpen = typeof parsed.notepadOpen === 'boolean' ? parsed.notepadOpen : true;
    const sidebarOpen = !rawSidebarOpen && !rawNotepadOpen ? true : rawSidebarOpen;
    const notepadOpen = rawNotepadOpen;

    return {
      tabs,
      activeTabId,
      theme,
      explorerNodes,
      currentFolderId,
      sidebarOpen,
      notepadOpen,
    };
  } catch {
    return defaultState();
  }
}

export function saveWorkspace(state: {
  tabs: NoteTab[];
  activeTabId: string | null;
  theme: ThemeMode;
  explorerNodes: ExplorerNode[];
  currentFolderId: string | null;
  sidebarOpen: boolean;
  notepadOpen?: boolean;
}): void {
  try {
    const payload: PersistedWorkspace = {
      tabs: state.tabs.map(({ id, title, content, savedContent, viewMode, explorerNodeId, filePath }) => ({
        id,
        title,
        content,
        savedContent,
        viewMode,
        explorerNodeId,
        filePath,
      })),
      activeTabId: state.activeTabId,
      theme: state.theme,
      explorerNodes: state.explorerNodes.map(
        ({ id, name, path, kind, parentId, content, savedContent }) => ({
          id,
          name,
          path,
          kind,
          parentId,
          content,
          savedContent,
        })
      ),
      currentFolderId: state.currentFolderId,
      sidebarOpen: state.sidebarOpen,
      notepadOpen: state.notepadOpen,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors silently
  }
}
