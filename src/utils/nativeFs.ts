import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';

export interface FsEntry {
  name: string;
  path: string;
  is_dir: boolean;
  is_symlink: boolean;
  symlink_target: string | null;
  is_hidden: boolean;
  size: number;
  modified_ms: number | null;
  file_type: string;
}

export interface ListDirResult {
  resolved_path: string;
  entries: FsEntry[];
}

export interface ThunarPlace {
  category: string;
  name: string;
  path: string;
  icon: string;
  ejectable: boolean;
}

export interface PathStat {
  path: string;
  exists: boolean;
  is_dir: boolean;
  modified_ms: number | null;
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function listDir(path = ''): Promise<ListDirResult> {
  return await invoke<ListDirResult>('list_dir', { path });
}

export async function getThunarPlaces(): Promise<ThunarPlace[]> {
  try {
    return await invoke<ThunarPlace[]>('get_thunar_places');
  } catch (err) {
    console.error('Failed to get thunar places:', err);
    return [];
  }
}

export async function mountDevice(devicePath: string): Promise<string> {
  return await invoke<string>('mount_device', { devicePath });
}

export async function unmountDevice(target: string): Promise<void> {
  await invoke('unmount_device', { target });
}

export async function openWithSystem(path: string): Promise<void> {
  await invoke('open_with_system', { path });
}

export async function openTerminalHere(dirPath: string): Promise<void> {
  await invoke('open_terminal_here', { dirPath });
}

export async function saveFileDialog(
  defaultName: string,
  initialDir?: string
): Promise<string | null> {
  return await invoke<string | null>('save_file_dialog', {
    defaultName,
    initialDir: initialDir ?? null,
  });
}

export async function onPlacesChanged(
  callback: (places: ThunarPlace[]) => void
): Promise<UnlistenFn> {
  return await listen<ThunarPlace[]>('places-changed', (event) => {
    callback(event.payload);
  });
}

export async function onDirChanged(callback: (dirPath: string) => void): Promise<UnlistenFn> {
  return await listen<string>('dir-changed', (event) => {
    callback(event.payload);
  });
}

export async function readFile(path: string): Promise<string> {
  return await invoke<string>('read_file', { path });
}

export async function writeFile(path: string, content: string): Promise<void> {
  await invoke('write_file', { path, content });
}

export async function createPath(path: string, isDir: boolean): Promise<void> {
  await invoke('create_path', { path, isDir });
}

export async function renamePath(oldPath: string, newPath: string): Promise<void> {
  await invoke('rename_path', { oldPath, newPath });
}

export async function trashPath(path: string): Promise<void> {
  await invoke('trash_path', { path });
}

export async function emptyTrash(): Promise<void> {
  await invoke('empty_trash');
}

export async function deletePath(path: string, isDir: boolean): Promise<void> {
  await invoke('delete_path', { path, isDir });
}

export async function copyPaths(sources: string[], destDir: string): Promise<string[]> {
  return await invoke<string[]>('copy_paths', { sources, destDir });
}

export async function movePaths(sources: string[], destDir: string): Promise<string[]> {
  return await invoke<string[]>('move_paths', { sources, destDir });
}

export async function getLaunchArgs(): Promise<string[]> {
  try {
    return await invoke<string[]>('get_launch_args');
  } catch {
    return [];
  }
}

export async function statPaths(paths: string[]): Promise<PathStat[]> {
  try {
    return await invoke<PathStat[]>('stat_paths', { paths });
  } catch {
    return [];
  }
}
