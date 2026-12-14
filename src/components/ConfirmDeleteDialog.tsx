import { useEffect } from 'react';
import type { ExplorerNodeKind } from '../utils/explorer';

export type DeleteDialogMode = 'trash' | 'permanent' | 'empty-trash';

interface ConfirmDeleteDialogProps {
  name: string;
  kind: ExplorerNodeKind;
  mode?: DeleteDialogMode;
  nestedItemCount?: number;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDeleteDialog({
  name,
  kind,
  mode = 'trash',
  nestedItemCount = 0,
  onConfirm,
  onCancel,
}: ConfirmDeleteDialogProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  const title =
    mode === 'empty-trash'
      ? 'Empty Trash?'
      : mode === 'trash'
      ? `Move "${name}" to Trash?`
      : `Permanently delete "${name}"?`;

  const description =
    mode === 'empty-trash'
      ? 'All items currently in Trash will be permanently deleted. This cannot be undone.'
      : mode === 'trash'
      ? kind === 'folder'
        ? 'This folder and its contents will be moved to Trash and can be restored later.'
        : 'This file will be moved to Trash and can be restored later.'
      : kind === 'folder'
      ? nestedItemCount > 0
        ? `This folder and ${nestedItemCount} ${
            nestedItemCount === 1 ? 'item' : 'items'
          } inside it will be permanently removed.`
        : 'This folder will be permanently deleted. This cannot be undone.'
      : 'This file will be permanently deleted. This cannot be undone.';

  const confirmLabel =
    mode === 'empty-trash'
      ? 'Empty Trash'
      : mode === 'trash'
      ? 'Move to Trash'
      : 'Delete Permanently';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-dialog-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onCancel();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4"
    >
      <div className="w-full max-w-sm rounded-xl border border-zinc-200 dark:border-[#32323A] bg-white dark:bg-[#222226] p-5 shadow-xl">
        <h2
          id="delete-dialog-title"
          className="text-base font-semibold text-zinc-900 dark:text-zinc-100 break-words"
        >
          {title}
        </h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          {description}
        </p>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            className="px-3.5 py-2 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#2E2E35] transition-colors whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 rounded-lg text-xs font-medium text-white transition-opacity whitespace-nowrap shrink-0 ${
              mode === 'trash'
                ? 'bg-[#6D5AE6] dark:bg-[#7C6AF2] hover:opacity-90'
                : 'bg-rose-600 dark:bg-rose-500 hover:opacity-90'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
