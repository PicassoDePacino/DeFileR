import { getFileExtension } from './document';
import type { FsEntry } from './nativeFs';

export type ExplorerViewType = 'details' | 'list' | 'grid';
export type ExplorerSortKey = 'name' | 'size' | 'type' | 'modified';
export type ExplorerSortDir = 'asc' | 'desc';

export const IMAGE_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'avif', 'tif', 'tiff', 'xcf', 'psd', 'kra', 'ora',
]);
export const AUDIO_EXTENSIONS = new Set([
  'mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac', 'opus', 'wma', 'aiff', 'mid', 'midi',
]);
export const VIDEO_EXTENSIONS = new Set([
  'mp4', 'mkv', 'webm', 'mov', 'avi', 'wmv', 'flv', 'm4v', 'mpg', 'mpeg',
]);
export const MODEL_3D_EXTENSIONS = new Set([
  'blend', 'blend1', 'blend2', 'glb', 'fbx', 'stl', 'dae', '3ds',
]);
export const ARCHIVE_EXTENSIONS = new Set([
  'zip', 'tar', 'gz', 'bz2', 'xz', '7z', 'rar', 'deb', 'rpm', 'jar', 'apk',
]);
export const EXTERNAL_OTHER_EXTENSIONS = new Set([
  'pdf', 'doc', 'docx', 'odt', 'ods', 'odp', 'xlsx', 'xls', 'pptx', 'ppt',
  'appimage', 'exe', 'msi', 'iso', 'img', 'bin', 'so', 'pyc', 'class',
  'db', 'sqlite', 'sqlite3', 'ttf', 'otf', 'woff', 'woff2',
]);

export function shouldOpenExternally(filename: string): boolean {
  const ext = getFileExtension(filename);
  if (!ext) return false;
  return (
    IMAGE_EXTENSIONS.has(ext) ||
    AUDIO_EXTENSIONS.has(ext) ||
    VIDEO_EXTENSIONS.has(ext) ||
    MODEL_3D_EXTENSIONS.has(ext) ||
    ARCHIVE_EXTENSIONS.has(ext) ||
    EXTERNAL_OTHER_EXTENSIONS.has(ext)
  );
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GiB`;
}

export function formatModifiedDate(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—';
  const date = new Date(ms);
  const now = new Date();

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const dayDiff = Math.round((startOfToday - startOfDate) / (24 * 60 * 60 * 1000));

  if (dayDiff === 0) return 'Today';
  if (dayDiff === 1) return 'Yesterday';
  if (dayDiff > 1 && dayDiff < 7) {
    return date.toLocaleDateString(undefined, { weekday: 'long' });
  }
  return date.toLocaleDateString();
}

export function formatFullTimestamp(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '';
  return new Date(ms).toLocaleString();
}

export function sortNativeEntries(
  entries: FsEntry[],
  sortBy: ExplorerSortKey,
  sortDir: ExplorerSortDir
): FsEntry[] {
  const factor = sortDir === 'asc' ? 1 : -1;
  return [...entries].sort((a, b) => {
    if (a.is_dir !== b.is_dir) {
      return a.is_dir ? -1 : 1;
    }

    let cmp = 0;
    switch (sortBy) {
      case 'size':
        cmp = a.size - b.size;
        break;
      case 'type':
        cmp = a.file_type.localeCompare(b.file_type, undefined, { sensitivity: 'base' });
        break;
      case 'modified':
        cmp = (a.modified_ms ?? 0) - (b.modified_ms ?? 0);
        break;
      case 'name':
      default:
        cmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });
        break;
    }

    if (cmp !== 0) return cmp * factor;
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });
  });
}
