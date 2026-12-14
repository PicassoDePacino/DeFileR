import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import type { SearchMatch } from '../utils/document';

interface FindReplaceBarProps {
  query: string;
  replacement: string;
  caseSensitive: boolean;
  matches: SearchMatch[];
  matchCountOverride?: number;
  activeMatchIndex: number;
  onQueryChange: (q: string) => void;
  onReplacementChange: (r: string) => void;
  onToggleCaseSensitive: () => void;
  onNextMatch: () => void;
  onPrevMatch: () => void;
  onReplaceCurrent: () => void;
  onReplaceAll: () => void;
  onClose: () => void;
  focusTick?: number;
}

export function FindReplaceBar({
  query,
  replacement,
  caseSensitive,
  matches,
  matchCountOverride,
  activeMatchIndex,
  onQueryChange,
  onReplacementChange,
  onToggleCaseSensitive,
  onNextMatch,
  onPrevMatch,
  onReplaceCurrent,
  onReplaceAll,
  onClose,
  focusTick = 0,
}: FindReplaceBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [showReplace, setShowReplace] = useState(false);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [focusTick]);

  const totalMatches = matchCountOverride ?? matches.length;
  const matchLabel =
    query.length === 0
      ? ''
      : totalMatches === 0
      ? '0 matches'
      : `${activeMatchIndex + 1} of ${totalMatches}`;

  return (
    <div
      role="region"
      aria-label="Find and replace"
      className="border-b border-zinc-200 dark:border-[#2A2A2F] bg-zinc-50 dark:bg-[#1E1E22] px-4 py-2 flex flex-col gap-2"
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 flex-1 min-w-[200px] max-w-md rounded-md border border-zinc-300 dark:border-[#34343B] bg-white dark:bg-[#161619] px-2.5 py-1 focus-within:border-[#6D5AE6] dark:focus-within:border-[#8B7CF6]">
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (e.shiftKey) onPrevMatch();
                else onNextMatch();
              } else if (e.key === 'Escape') {
                onClose();
              }
            }}
            placeholder="Find in document..."
            aria-label="Find text"
            className="w-full bg-transparent text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 outline-none"
          />
          {matchLabel && (
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums whitespace-nowrap shrink-0">
              {matchLabel}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleCaseSensitive}
          aria-pressed={caseSensitive}
          aria-label="Match case"
          title="Match case"
          className={`px-2 py-1 rounded text-xs font-mono border transition-colors whitespace-nowrap shrink-0 ${
            caseSensitive
              ? 'border-[#6D5AE6] dark:border-[#8B7CF6] bg-[#6D5AE6]/10 dark:bg-[#8B7CF6]/15 text-[#6D5AE6] dark:text-[#A89BFF]'
              : 'border-zinc-200 dark:border-[#323238] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
          }`}
        >
          Aa
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onPrevMatch}
            disabled={totalMatches === 0}
            aria-label="Previous match"
            className="p-1.5 rounded text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-[#2C2C32] disabled:opacity-40 transition-colors"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onNextMatch}
            disabled={totalMatches === 0}
            aria-label="Next match"
            className="p-1.5 rounded text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-[#2C2C32] disabled:opacity-40 transition-colors"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowReplace((v) => !v)}
          className="px-2.5 py-1 rounded text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-[#2C2C32] transition-colors whitespace-nowrap shrink-0"
        >
          {showReplace ? 'Hide replace' : 'Replace'}
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close find bar"
          className="ml-auto p-1.5 rounded text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-[#2C2C32] transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {showReplace && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center flex-1 min-w-[200px] max-w-md rounded-md border border-zinc-300 dark:border-[#34343B] bg-white dark:bg-[#161619] px-2.5 py-1 focus-within:border-[#6D5AE6] dark:focus-within:border-[#8B7CF6]">
            <input
              type="text"
              value={replacement}
              onChange={(e) => onReplacementChange(e.target.value)}
              placeholder="Replace with..."
              aria-label="Replacement text"
              className="w-full bg-transparent text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 outline-none"
            />
          </div>
          <button
            type="button"
            onClick={onReplaceCurrent}
            disabled={matches.length === 0}
            className="px-3 py-1 rounded text-xs font-medium border border-zinc-200 dark:border-[#323238] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-[#2C2C32] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            Replace
          </button>
          <button
            type="button"
            onClick={onReplaceAll}
            disabled={matches.length === 0}
            className="px-3 py-1 rounded text-xs font-medium bg-[#6D5AE6] dark:bg-[#7C6AF2] text-white hover:opacity-90 disabled:opacity-40 transition-opacity whitespace-nowrap shrink-0"
          >
            Replace All
          </button>
        </div>
      )}
    </div>
  );
}
