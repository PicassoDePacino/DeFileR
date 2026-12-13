import { useEffect, useRef, type KeyboardEvent, type SyntheticEvent } from 'react';

interface TextEditorProps {
  content: string;
  onChange: (nextContent: string) => void;
  onCursorChange?: (offset: number) => void;
  isCodeLike?: boolean;
  isSplit?: boolean;
  selectionRange?: { start: number; end: number } | null;
}

export function TextEditor({
  content,
  onChange,
  onCursorChange,
  isCodeLike = false,
  isSplit = false,
  selectionRange = null,
}: TextEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (selectionRange && textareaRef.current) {
      const el = textareaRef.current;
      el.focus();
      el.setSelectionRange(selectionRange.start, selectionRange.end);
    }
  }, [selectionRange]);

  const reportCursor = (e: SyntheticEvent<HTMLTextAreaElement>) => {
    onCursorChange?.(e.currentTarget.selectionStart ?? 0);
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
      }
    });
  };

  return (
    <div className={`h-full w-full ${isSplit || isCodeLike ? 'px-5 sm:px-7 py-5' : 'max-w-[760px] mx-auto px-6 sm:px-10 py-8 sm:py-10'}`}>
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
        spellCheck={!isCodeLike}
        aria-label="Document editor"
        placeholder="Start writing Markdown, code, or plain text..."
        className={`w-full h-full min-h-[calc(100vh-190px)] resize-none bg-transparent border-0 outline-none focus:ring-0 text-zinc-800 dark:text-[#DCDCDC] placeholder:text-zinc-400 dark:placeholder:text-zinc-600 leading-[1.7] ${
          isCodeLike
            ? 'font-mono text-[13.5px] whitespace-pre overflow-x-auto'
            : 'font-mono text-[14.5px]'
        }`}
      />
    </div>
  );
}
