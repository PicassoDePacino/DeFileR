import type { ViewMode } from './document';

export interface NoteTab {
  id: string;
  title: string;
  content: string;
  savedContent: string;
  viewMode: ViewMode;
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
  }>;
  activeTabId: string | null;
  theme: ThemeMode;
}

const STORAGE_KEY = 'thefiler.workspace.v1';

const WELCOME_MARKDOWN = `# Welcome to The File R

A calm, distraction-free notepad for reading and writing **Markdown**, **code**, and **plain text** files—with clean multi-tab editing and zero workspace clutter.

## What You Can Do Here

- **Open any text file** via **Open File** or by dragging a file directly onto the window.
- **Edit or read cleanly** using the **Editing**, **Split**, or **Reading** toggle above.
- **Save anytime** with \`Ctrl/Cmd + S\`—writes straight back to local files when supported, or downloads cleanly.
- **Keep multiple documents open** in tabs across a single window.

### Quick Checklist

- [x] Tabbed multi-document workspace
- [x] Human-readable Markdown formatting
- [ ] Write your own notes or drop a file here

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

> Tip: Double-click any tab title—or edit the filename directly in the document header—to rename a file and switch its syntax highlighting immediately.

| Shortcut | Action |
| :--- | :--- |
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
- Rename this tab to "config.json" or "script.py" to see automatic syntax highlighting.
`;

export function getDefaultTabs(): NoteTab[] {
  return [
    {
      id: 'tab-welcome',
      title: 'Welcome.md',
      content: WELCOME_MARKDOWN,
      savedContent: WELCOME_MARKDOWN,
      viewMode: 'reading',
    },
    {
      id: 'tab-scratchpad',
      title: 'Scratchpad.txt',
      content: SCRATCHPAD_TEXT,
      savedContent: SCRATCHPAD_TEXT,
      viewMode: 'editing',
    },
  ];
}

export function loadWorkspace(): {
  tabs: NoteTab[];
  activeTabId: string | null;
  theme: ThemeMode;
} {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const defaults = getDefaultTabs();
      return { tabs: defaults, activeTabId: defaults[0].id, theme: 'dark' };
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
        }))
      : getDefaultTabs();

    const activeTabId =
      parsed.activeTabId && tabs.some((t) => t.id === parsed.activeTabId)
        ? parsed.activeTabId
        : tabs[0]?.id ?? null;

    const theme: ThemeMode = parsed.theme === 'light' ? 'light' : 'dark';
    return { tabs, activeTabId, theme };
  } catch {
    const defaults = getDefaultTabs();
    return { tabs: defaults, activeTabId: defaults[0].id, theme: 'dark' };
  }
}

export function saveWorkspace(state: {
  tabs: NoteTab[];
  activeTabId: string | null;
  theme: ThemeMode;
}): void {
  try {
    const payload: PersistedWorkspace = {
      tabs: state.tabs.map(({ id, title, content, savedContent, viewMode }) => ({
        id,
        title,
        content,
        savedContent,
        viewMode,
      })),
      activeTabId: state.activeTabId,
      theme: state.theme,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors silently
  }
}
