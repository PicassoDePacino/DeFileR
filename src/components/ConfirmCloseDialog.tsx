interface ConfirmCloseDialogProps {
  filename: string;
  onSaveAndClose: () => void;
  onDiscard: () => void;
  onCancel: () => void;
}

export function ConfirmCloseDialog({
  filename,
  onSaveAndClose,
  onDiscard,
  onCancel,
}: ConfirmCloseDialogProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="close-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4"
    >
      <div className="w-full max-w-sm rounded-xl border border-zinc-200 dark:border-[#32323A] bg-white dark:bg-[#222226] p-5 shadow-xl">
        <h2
          id="close-dialog-title"
          className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
        >
          Save changes to "{filename}"?
        </h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          This tab has unsaved edits. Save a copy before closing, or discard your changes.
        </p>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-[#2E2E35] transition-colors whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onDiscard}
            className="px-3.5 py-2 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors whitespace-nowrap shrink-0"
          >
            Discard
          </button>
          <button
            type="button"
            onClick={onSaveAndClose}
            className="px-4 py-2 rounded-lg text-xs font-medium bg-[#6D5AE6] dark:bg-[#7C6AF2] text-white hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            Save &amp; Close
          </button>
        </div>
      </div>
    </div>
  );
}
