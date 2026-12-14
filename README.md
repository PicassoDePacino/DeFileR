# The File R

A Linux-native **File Explorer** and **Markdown / Code / Plain Text Notepad** built with **Tauri 2 (Rust)**, **React 19**, **TypeScript**, and **Tailwind CSS**.

Designed to combine an XFCE Thunar–style file browser with a calm, multi-tabbed document editor in a single native desktop window.

---

## Features

### Thunar-Style File Explorer
- **Places, Devices & Network Sidebar**:
  - **Places**: `Computer` (`/`), Home (`~`), `Desktop`, `Recent` (`~/.local/share/recently-used.xbel`), `Trash` (`~/.local/share/Trash/files`), `Documents`, `Music`, `Pictures`, `Videos`, and `Downloads`.
  - **Devices**: `File System`, `HDD`, and live-updating USB / removable drives (`lsblk`) and GVFS USB devices (`mtp:`, `gphoto2:`, `afc:`) with one-click mounting and **Unmount / Eject** (`udisksctl` / `gio`).
  - **Network**: Mounted GVFS network shares (`$XDG_RUNTIME_DIR/gvfs`).
- **Three View Modes**:
  - **Details**: Sortable `Name`, `Size`, `Type` (including symlink targets), and `Date Modified` columns.
  - **Compact List**: Single-column list with inline size and modified date.
  - **Icon Grid**: Responsive icon grid view.
- **Full File Management**:
  - Back, Forward, Up, Home, breadcrumb path bar with hover wheel scrolling, and editable location input (supports `~/` expansion).
  - Live directory & device monitoring (`places-changed` and `dir-changed` events).
  - Quick folder filter, hidden dotfiles toggle (`Ctrl+H`), inline file/folder creation and rename (`F2`).
  - Safe **Move to Trash** (`gio trash`), **Empty Trash**, and permanent delete (`Shift+Delete`).
  - Right-click context menu: **Open**, **Open with Default App**, **Cut**, **Copy**, **Paste** (cross-filesystem supported), **Copy Path**, **Open Terminal Here** (`xfce4-terminal`), **Rename**, **Move to Trash**, and **Delete Permanently**.
  - Opens text, code, and Markdown files in notepad tabs, and launches images, music, videos, Blender (`.blend`), PDFs, archives, and other binary/program files in their default Linux desktop application via `xdg-open` / `gio open`.

### Multi-Tab Notepad & Code Editor
- **Three Document View Modes**: **Editing**, **Split**, and **Reading** (`Ctrl/Cmd + E`).
- **Syntax-Highlighted Code Editing**: Live syntax highlighting (`highlight.js`) with a synchronized line-number gutter and active-line indicator in Editing and Split modes.
- **Rich Markdown Preview**: GitHub-Flavored Markdown (`remark-gfm`) with tables, syntax-highlighted code blocks, and interactive task checkboxes.
- **Chrome-Style Find & Replace**: Live amber/orange match highlighting and auto-scrolling across **Editing**, **Split**, and **Reading** modes (`Ctrl/Cmd + F`).
- **Native Disk Saving & Sync**:
  - `Ctrl/Cmd + S` writes directly to files on disk, or opens a native Linux Save File dialog (`zenity` / `kdialog`) for new/untitled tabs.
  - Clean disk-backed tabs sync automatically from disk on startup and window focus.
  - Native Tauri drag-and-drop (`onDragDropEvent`) and CLI file/directory arguments (`get_launch_args`).

### Workspace & UI Controls
- **Symmetrical Pane Collapsing**: Collapse the File Explorer (`PanelLeft`) or Notepad (`PanelRight`) independently—collapsing the only open pane automatically switches to the other so one pane is always visible.
- **Resizable Explorer**: Drag the vertical separator between the File Explorer and Notepad (persisted in `localStorage`).
- **Top Tab Bar**: Hover wheel scrolling, middle-click to close tabs, double-click to rename, **Dark / Light** theme toggle, and native WebView **Zoom In / Zoom Out** controls.

---

## Keyboard Shortcuts

### Global & Editor
| Shortcut | Action |
| :--- | :--- |
| `Ctrl/Cmd + B` | Toggle / switch File Explorer sidebar |
| `Alt + N` | Open a new tab |
| `Ctrl/Cmd + W` | Close active tab |
| `Ctrl/Cmd + Tab` / `Ctrl/Cmd + Shift + Tab` | Next / previous tab |
| `Ctrl/Cmd + S` | Save active document (`Ctrl/Cmd + Shift + S` for Save As) |
| `Ctrl/Cmd + F` | Find & Replace |
| `Ctrl/Cmd + E` | Cycle Editing / Split / Reading view |
| `Ctrl/Cmd + +` / `-` / `0` | Zoom in / Zoom out / Reset zoom (100%) |

### File Explorer (when focused)
| Shortcut | Action |
| :--- | :--- |
| `ArrowUp` / `ArrowDown` | Move selection |
| `Enter` | Open selected folder or file |
| `Backspace` | Go up to parent folder |
| `Alt + Left` / `Alt + Right` | Navigate Back / Forward |
| `Ctrl + H` | Show / hide hidden files |
| `F2` | Rename selected item |
| `Delete` / `Shift + Delete` | Move to Trash / Delete permanently |
| `Ctrl + C` / `Ctrl + X` / `Ctrl + V` | Copy / Cut / Paste |

---

## Tech Stack & Structure

- **Backend**: Rust + Tauri 2 (`src-tauri/src/lib.rs`, `src-tauri/src/main.rs`)
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide icons, Motion, `highlight.js`, `react-markdown`

```text
The_File_R/
├── src/
│   ├── App.tsx                       # Main workspace, tabs, shortcuts, Tauri drag-drop & sync
│   ├── index.css                     # Tailwind CSS & syntax highlighting theme
│   ├── components/
│   │   ├── FileExplorer.tsx          # Two-pane Thunar-style file browser
│   │   ├── ExplorerContextMenu.tsx   # Right-click file/directory context menu
│   │   ├── TextEditor.tsx            # Code editor (syntax colors + line numbers) & prose editor
│   │   ├── MarkdownViewer.tsx        # GFM Markdown reader with search highlighting
│   │   ├── CodeBlock.tsx             # Highlighted code block viewer
│   │   ├── FindReplaceBar.tsx        # Find & Replace bar
│   │   ├── TabBar.tsx                # Top tab strip, zoom & theme controls
│   │   ├── ConfirmCloseDialog.tsx    # Unsaved changes prompt
│   │   └── ConfirmDeleteDialog.tsx   # Trash / permanent delete confirmation
│   └── utils/
│       ├── nativeFs.ts               # Tauri IPC wrappers & event listeners
│       ├── explorerFormat.ts         # Size, date, external-app detection & sorting
│       ├── highlighter.ts            # highlight.js token parser & search splitter
│       ├── document.ts               # Document stats, language detection & search helpers
│       └── storage.ts                # Workspace persistence
└── src-tauri/
    ├── src/lib.rs                    # Filesystem, Trash, lsblk/udisksctl, xdg-open & watcher
    ├── capabilities/default.json     # Tauri permissions (including webview zoom)
    ├── Cargo.toml
    └── tauri.conf.json
```

---

## Linux Prerequisites

System packages required for building Tauri 2 on Debian / Ubuntu / Linux Mint, plus optional runtime tools used by desktop features:

```bash
# Build dependencies (Debian / Ubuntu / Linux Mint)
sudo apt update
sudo apt install -y \
  build-essential curl wget file libssl-dev libayatana-appindicator3-dev \
  librsvg2-dev libwebkit2gtk-4.1-dev libgtk-3-dev

# Runtime desktop utilities (pre-installed on Linux Mint XFCE)
# gio (trash/mounts), udisksctl (USB mount/eject), lsblk, xdg-open, zenity, xfce4-terminal
```

You also need **Node.js** (18+) and **Rust / Cargo** installed.

---

## Development & Building

```bash
# Install frontend dependencies
npm install

# Run the native Tauri app in development mode
npm run tauri:dev

# Type-check and run unit tests
npm run lint
npx tsx --test src/utils/explorer.test.ts src/utils/document.test.ts

# Build the release binary (no installer bundle)
npm run tauri -- build --no-bundle
# Output: src-tauri/target/release/app

# Or build full distribution bundles (.deb / .rpm / AppImage)
npm run tauri:build
```

### Launching with Files or Folders

Once built, you can open files or directories directly from a terminal or via a `.desktop` entry:

```bash
./src-tauri/target/release/app /path/to/folder
./src-tauri/target/release/app /path/to/notes.md /path/to/script.py
```
