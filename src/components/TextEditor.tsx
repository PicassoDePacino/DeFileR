import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type SyntheticEvent,
} from 'react';
import type { SearchMatch } from '../utils/document';
import { highlightCode, splitTokensByMatches } from '../utils/highlighter';

interface TextEditorProps {
  content: string;
  onChange: (nextContent: string) => void;
  onCursorChange?: (offset: number) => void;
  isCodeLike?: boolean;
  language?: string;
  isSplit?: boolean;
  selectionRange?: { start: number; end: number } | null;
  searchMatches?: SearchMatch[];
  activeMatchIndex?: number;
  scrollToMatchTick?: number;
}

const MAX_HIGHLIGHT_CHARS = 150_000;

export function TextEditor({
  content,
  onChange,
  onCursorChange,
  isCodeLike = false,
  language,
  isSplit = false,
  selectionRange = null,
  searchMatches = [],
  activeMatchIndex = 0,
  scrollToMatchTick = 0,
}: TextEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const preContainerRef = useRef<HTMLDivElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const proseWrapperRef = useRef<HTMLDivElement>(null);
  const [activeLine, setActiveLine] = useState(1);

  const syncScroll = useCallback(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (preContainerRef.current) {
      preContainerRef.current.scrollTop = ta.scrollTop;
      preContainerRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  }, []);

  useEffect(() => {
    if (selectionRange && textareaRef.current) {
      const el = textareaRef.current;
      el.focus();
      el.setSelectionRange(selectionRange.start, selectionRange.end);
      const line = content.slice(0, selectionRange.start).split('\n').length;
      setActiveLine(line);
      requestAnimationFrame(syncScroll);
    }
  }, [selectionRange, content, syncScroll]);

  useEffect(() => {
    if (isCodeLike) {
      syncScroll();
    }
  }, [content, isCodeLike, syncScroll]);

  // Scroll to active search match without stealing focus from the Find input
  useEffect(() => {
    if (searchMatches.length === 0) return;
    const clampedIdx = Math.max(0, Math.min(activeMatchIndex, searchMatches.length - 1));
    const match = searchMatches[clampedIdx];
    if (!match) return;

    if (isCodeLike) {
      const ta = textareaRef.current;
      if (!ta) return;
      const before = content.slice(0, match.start);
      const lastNl = before.lastIndexOf('\n');
      const lineIdx = before.split('\n').length - 1;
      const colIdx = lastNl === -1 ? match.start : match.start - lastNl - 1;
      const lineHeightPx = 13.5 * 1.6;
      const approxCharWidthPx = 8.1;
      const targetTop = Math.max(0, lineIdx * lineHeightPx + 20 - ta.clientHeight / 2 + lineHeightPx / 2);
      const matchLeft = colIdx * approxCharWidthPx + 20;
      ta.scrollTop = targetTop;
      if (matchLeft < ta.scrollLeft || matchLeft > ta.scrollLeft + ta.clientWidth - 80) {
        ta.scrollLeft = Math.max(0, matchLeft - ta.clientWidth / 3);
      }
      syncScroll();
      return;
    }

    const activeMark = proseWrapperRef.current?.querySelector<HTMLElement>(
      '[data-active-find-match="true"]'
    );
    activeMark?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
  }, [activeMatchIndex, scrollToMatchTick, searchMatches.length, isCodeLike]);

  const reportCursor = (e: SyntheticEvent<HTMLTextAreaElement>) => {
    const offset = e.currentTarget.selectionStart ?? 0;
    onCursorChange?.(offset);
    if (isCodeLike) {
      const line = e.currentTarget.value.slice(0, offset).split('\n').length;
      setActiveLine(line);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Tab') return;
    e.preventDefault();

    const el = e.currentTarget;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const indent = '  ';

    if (start === end && !e.shiftKey) {
      const next = content.slice(0, start) + indent + content.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = start + indent.length;
          textareaRef.current.selectionEnd = start + indent.length;
          onCursorChange?.(start + indent.length);
          syncScroll();
        }
      });
      return;
    }

    // Multi-line or Shift+Tab indent/outdent
    const lineStart = content.lastIndexOf('\n', start - 1) + 1;
    const nextNewline = content.indexOf('\n', end);
    const blockEnd = nextNewline === -1 ? content.length : nextNewline;
    const block = content.slice(lineStart, blockEnd);
    const lines = block.split('\n');

    let deltaStart = 0;
    let deltaTotal = 0;

    const updatedLines = lines.map((line, idx) => {
      if (e.shiftKey) {
        const match = line.match(/^ {1,2}|\t/);
        if (match) {
          const removed = match[0].length;
          if (idx === 0) deltaStart = -removed;
          deltaTotal -= removed;
          return line.slice(removed);
        }
        return line;
      }
      if (idx === 0) deltaStart = indent.length;
      deltaTotal += indent.length;
      return indent + line;
    });

    const next = content.slice(0, lineStart) + updatedLines.join('\n') + content.slice(blockEnd);
    onChange(next);

    requestAnimationFrame(() => {
      if (textareaRef.current) {
        const newStart = Math.max(lineStart, start + deltaStart);
        const newEnd = Math.max(newStart, end + deltaTotal);
        textareaRef.current.selectionStart = newStart;
        textareaRef.current.selectionEnd = newEnd;
        onCursorChange?.(newStart);
        syncScroll();
      }
    });
  };

  const lines = useMemo(() => (isCodeLike ? content.split('\n') : []), [content, isCodeLike]);

  const highlightedTokens = useMemo(() => {
    if (!isCodeLike) return [];
    if (content.length === 0) return [];
    if (content.length > MAX_HIGHLIGHT_CHARS) {
      return [{ text: content }];
    }
    return highlightCode(content, language).tokens;
  }, [content, isCodeLike, language]);

  const codeDisplayTokens = useMemo(() => {
    if (!isCodeLike) return [];
    return splitTokensByMatches(highlightedTokens, searchMatches, activeMatchIndex);
  }, [isCodeLike, highlightedTokens, searchMatches, activeMatchIndex]);

  const proseHighlightTokens = useMemo(() => {
    if (isCodeLike || searchMatches.length === 0) return [];
    return splitTokensByMatches([{ text: content }], searchMatches, activeMatchIndex);
  }, [isCodeLike, content, searchMatches, activeMatchIndex]);

  if (isCodeLike) {
    const gutterWidthDigits = Math.max(2, String(lines.length).length);
    const gutterMinWidth = `${gutterWidthDigits * 0.65 + 1.75}rem`;

    return (
      <div className="flex h-full w-full overflow-hidden bg-white dark:bg-[#1E1E21]">
        {/* Line Number Gutter */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          style={{ minWidth: gutterMinWidth }}
          className="h-full overflow-hidden select-none shrink-0 border-r border-zinc-200 dark:border-[#2A2A2F] bg-zinc-50/80 dark:bg-[#19191C] text-right font-mono text-[13.5px] leading-[1.6] tabular-nums text-zinc-400 dark:text-zinc-600"
        >
          <div className="py-5 pb-14 px-3">
            {lines.map((_, idx) => {
              const lineNumber = idx + 1;
              const isCurrent = lineNumber === activeLine;
              return (
                <div
                  key={lineNumber}
                  className={
                    isCurrent
                      ? 'text-zinc-800 dark:text-zinc-200 font-medium'
                      : undefined
                  }
                >
                  {lineNumber}
                </div>
              );
            })}
          </div>
        </div>

        {/* Synchronized Highlighted Code + Search Matches + Transparent Editable Textarea */}
        <div className="relative flex-1 min-w-0 h-full overflow-hidden">
          <div
            ref={preContainerRef}
            aria-hidden="true"
            className="absolute inset-0 overflow-hidden pointer-events-none select-none"
          >
            <pre className="m-0 py-5 px-5 pb-14 min-w-full w-max min-h-full font-mono text-[13.5px] leading-[1.6] tracking-normal whitespace-pre [tab-size:2] text-zinc-800 dark:text-[#DCDCDC]">
              <code>
                {codeDisplayTokens.map((tok, idx) => {
                  if (tok.matchState) {
                    const markCls =
                      tok.matchState === 'active'
                        ? 'bg-orange-400/80 dark:bg-orange-500/70 rounded-[2px]'
                        : 'bg-amber-300/45 dark:bg-amber-400/30 rounded-[2px]';
                    return (
                      <mark
                        key={idx}
                        data-active-find-match={tok.matchState === 'active' ? 'true' : undefined}
                        className={`${markCls} ${tok.className ?? 'text-inherit'}`}
                      >
                        {tok.text}
                      </mark>
                    );
                  }
                  return tok.className ? (
                    <span key={idx} className={tok.className}>
                      {tok.text}
                    </span>
                  ) : (
                    <span key={idx}>{tok.text}</span>
                  );
                })}
                {(content.endsWith('\n') || content.length === 0) && '\u200b'}
              </code>
            </pre>
          </div>

          <textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => {
              const offset = e.target.selectionStart ?? 0;
              onChange(e.target.value);
              onCursorChange?.(offset);
              setActiveLine(e.target.value.slice(0, offset).split('\n').length);
            }}
            onScroll={syncScroll}
            onKeyDown={handleKeyDown}
            onClick={reportCursor}
            onKeyUp={reportCursor}
            onSelect={reportCursor}
            wrap="off"
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            aria-label="Document editor"
            placeholder="Start writing code..."
            className="relative z-10 w-full h-full overflow-auto resize-none bg-transparent border-0 outline-none focus:ring-0 py-5 px-5 pb-14 font-mono text-[13.5px] leading-[1.6] tracking-normal whitespace-pre [tab-size:2] text-transparent caret-zinc-900 dark:caret-white selection:bg-[#6D5AE6]/25 dark:selection:bg-[#8B7CF6]/35 placeholder:text-zinc-400 dark:placeholder:text-zinc-600"
          />
        </div>
      </div>
    );
  }

  return (
    <div ref={proseWrapperRef} className="h-full overflow-y-auto">
      <div
        className={`w-full min-h-full ${
          isSplit ? 'px-5 sm:px-7 py-5' : 'max-w-[760px] mx-auto px-6 sm:px-10 py-8 sm:py-10'
        }`}
      >
        <div className="relative w-full min-h-[calc(100vh-190px)]">
          {proseHighlightTokens.length > 0 && (
            <pre
              aria-hidden="true"
              className="m-0 p-0 w-full min-h-[calc(100vh-190px)] whitespace-pre-wrap break-words font-mono text-[14.5px] leading-[1.7] tracking-normal text-transparent pointer-events-none select-none"
            >
              {proseHighlightTokens.map((tok, idx) =>
                tok.matchState ? (
                  <mark
                    key={idx}
                    data-active-find-match={tok.matchState === 'active' ? 'true' : undefined}
                    className={`text-transparent rounded-[2px] ${
                      tok.matchState === 'active'
                        ? 'bg-orange-400/80 dark:bg-orange-500/70'
                        : 'bg-amber-300/50 dark:bg-amber-400/35'
                    }`}
                  >
                    {tok.text}
                  </mark>
                ) : (
                  <span key={idx}>{tok.text}</span>
                )
              )}
              {(content.endsWith('\n') || content.length === 0) && '\u200b'}
            </pre>
          )}

          <textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => {
              onChange(e.target.value);
              onCursorChange?.(e.target.selectionStart ?? 0);
            }}
            onKeyDown={handleKeyDown}
            onClick={reportCursor}
            onKeyUp={reportCursor}
            onSelect={reportCursor}
            spellCheck
            aria-label="Document editor"
            placeholder="Start writing Markdown, code, or plain text..."
            className={`${
              proseHighlightTokens.length > 0
                ? 'absolute inset-0 w-full h-full overflow-hidden'
                : 'w-full h-full min-h-[calc(100vh-190px)]'
            } resize-none bg-transparent border-0 outline-none focus:ring-0 p-0 text-zinc-800 dark:text-[#DCDCDC] placeholder:text-zinc-400 dark:placeholder:text-zinc-600 leading-[1.7] tracking-normal font-mono text-[14.5px] whitespace-pre-wrap break-words`}
          />
        </div>
      </div>
    </div>
  );
}
