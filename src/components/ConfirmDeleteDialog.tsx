import { useEffect } from 'react';
import type { ExplorerNodeKind } from '../utils/explorer';

interface ConfirmDeleteDialogProps {
  name: string;
  kind: ExplorerNodeKind;
  nestedItemCount?: number;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDeleteDialog({
  name,
  kind,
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

  const description =
    kind === 'folder'
      ? nestedItemCount > 0
        ? `This folder and ${nestedItemCount} ${
            nestedItemCount === 1 ? 'item' : 'items'
          } inside it will be permanently removed.`
        : 'This empty folder will be permanently removed.'
      : 'This file will be permanently removed from the explorer.';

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
          className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
        >
          Are you sure you want to delete &ldquo;{name}&rdquo;?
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
            className="px-4 py-2 rounded-lg text-xs font-medium bg-[#6D5AE6] dark:bg-[#7C6AF2] text-white hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}
