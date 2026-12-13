export interface LoadedFileResult {
  name: string;
  content: string;
  handle?: FileSystemFileHandle;
}

interface WindowWithFileSystem extends Window {
  showOpenFilePicker?: (options?: {
    multiple?: boolean;
    types?: Array<{
      description?: string;
      accept: Record<string, string[]>;
    }>;
  }) => Promise<FileSystemFileHandle[]>;
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
  }) => Promise<FileSystemFileHandle>;
}

function readFileAsText(file: File): Promise<string> {
  return file.text();
}

function openViaFileInput(): Promise<LoadedFileResult[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.style.display = 'none';

    let settled = false;
    const finish = (results: LoadedFileResult[]) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(results);
    };

    input.addEventListener('change', async () => {
      const files = Array.from(input.files ?? []);
      if (files.length === 0) {
        finish([]);
        return;
      }
      const loaded = await Promise.all(
        files.map(async (file) => ({
          name: file.name,
          content: await readFileAsText(file),
        }))
      );
      finish(loaded);
    });

    input.addEventListener('cancel', () => finish([]));

    document.body.appendChild(input);
    input.click();
  });
}

export async function openTextFilesFromDisk(): Promise<LoadedFileResult[]> {
  const win = window as WindowWithFileSystem;
  if (typeof win.showOpenFilePicker === 'function') {
    try {
      const handles = await win.showOpenFilePicker({ multiple: true });
      const results = await Promise.all(
        handles.map(async (handle) => {
          const file = await handle.getFile();
          const content = await file.text();
          return { name: file.name, content, handle };
        })
      );
      return results;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return [];
      }
      // Cross-origin iframes throw SecurityError on showOpenFilePicker; fall back seamlessly.
    }
  }

  return openViaFileInput();
}

function triggerBlobDownload(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function saveTextFileToDisk(params: {
  filename: string;
  content: string;
  handle?: FileSystemFileHandle;
  forceSaveAs?: boolean;
}): Promise<{ saved: boolean; filename: string; handle?: FileSystemFileHandle; method: 'handle' | 'download' }> {
  const { filename, content, handle, forceSaveAs = false } = params;

  if (handle && !forceSaveAs) {
    try {
      const writable = await handle.createWritable();
      await writable.write(content);
      await writable.close();
      return { saved: true, filename: handle.name || filename, handle, method: 'handle' };
    } catch {
      // Fall through to Save As / download
    }
  }

  const win = window as WindowWithFileSystem;
  if (typeof win.showSaveFilePicker === 'function') {
    try {
      const newHandle = await win.showSaveFilePicker({ suggestedName: filename });
      const writable = await newHandle.createWritable();
      await writable.write(content);
      await writable.close();
      return { saved: true, filename: newHandle.name || filename, handle: newHandle, method: 'handle' };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { saved: false, filename, handle, method: 'handle' };
      }
      // Fallback to Blob download in restricted iframes
    }
  }

  triggerBlobDownload(filename, content);
  return { saved: true, filename, handle, method: 'download' };
}
