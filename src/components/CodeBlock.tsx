import { useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { findMatches } from '../utils/document';
import { highlightCode, splitTokensByMatches } from '../utils/highlighter';

interface CodeBlockProps {
  code: string;
  language?: string;
  showLineNumbers?: boolean;
  className?: string;
  findQuery?: string;
  caseSensitive?: boolean;
}

export function CodeBlock({
  code,
  language,
  showLineNumbers = false,
  className = '',
  findQuery = '',
  caseSensitive = false,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const { tokens, detectedLanguage } = useMemo(
    () => highlightCode(code, language),
    [code, language]
  );

  const displayTokens = useMemo(() => {
    if (!findQuery) return tokens;
    const matches = findMatches(code, findQuery, caseSensitive);
    return splitTokensByMatches(tokens, matches, -1);
  }, [tokens, code, findQuery, caseSensitive]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  if (showLineNumbers) {
    const lines = code.split('\n');
    return (
      <div
        className={`rounded-lg border border-zinc-200 dark:border-[#2E2E34] bg-zinc-50 dark:bg-[#19191C] overflow-hidden ${className}`}
      >
        <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-200 dark:border-[#2A2A2F] bg-zinc-100/80 dark:bg-[#222226] text-xs text-zinc-600 dark:text-zinc-400">
          <span className="font-mono">{detectedLanguage}</span>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-[#2E2E34] transition-colors whitespace-nowrap shrink-0"
            aria-label="Copy code"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
            )}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
        <div className="overflow-x-auto p-4 font-mono text-[13.5px] leading-[1.6]">
          <div className="flex min-w-max">
            <div
              aria-hidden="true"
              className="select-none pr-4 mr-4 text-right text-zinc-400 dark:text-zinc-600 border-r border-zinc-200 dark:border-[#2A2A2F] tabular-nums"
            >
              {lines.map((_, idx) => (
                <div key={idx}>{idx + 1}</div>
              ))}
            </div>
            <pre className="m-0 flex-1 text-zinc-800 dark:text-zinc-200">
              <code>
                {displayTokens.map((tok, idx) =>
                  'matchState' in tok && tok.matchState ? (
                    <mark
                      key={idx}
                      data-find-match="true"
                      className={`bg-amber-300/50 dark:bg-amber-400/30 rounded-[2px] ${
                        tok.className ?? 'text-inherit'
                      }`}
                    >
                      {tok.text}
                    </mark>
                  ) : tok.className ? (
                    <span key={idx} className={tok.className}>
                      {tok.text}
                    </span>
                  ) : (
                    <span key={idx}>{tok.text}</span>
                  )
                )}
              </code>
            </pre>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`my-5 rounded-lg border border-zinc-200 dark:border-[#2E2E34] bg-zinc-50 dark:bg-[#19191C] overflow-hidden ${className}`}
    >
      <div className="flex items-center justify-between px-3.5 py-1.5 border-b border-zinc-200 dark:border-[#2A2A2F] bg-zinc-100/80 dark:bg-[#222226] text-xs text-zinc-500 dark:text-zinc-400">
        <span className="font-mono">{language || detectedLanguage}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-200/70 dark:hover:bg-[#2E2E34] transition-colors whitespace-nowrap shrink-0"
          aria-label="Copy code block"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
          ) : (
            <Copy className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
          )}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="m-0 overflow-x-auto p-4 font-mono text-[13.5px] leading-[1.6] text-zinc-800 dark:text-zinc-200">
        <code>
          {displayTokens.map((tok, idx) =>
            'matchState' in tok && tok.matchState ? (
              <mark
                key={idx}
                data-find-match="true"
                className={`bg-amber-300/50 dark:bg-amber-400/30 rounded-[2px] ${
                  tok.className ?? 'text-inherit'
                }`}
              >
                {tok.text}
              </mark>
            ) : tok.className ? (
              <span key={idx} className={tok.className}>
                {tok.text}
              </span>
            ) : (
              <span key={idx}>{tok.text}</span>
            )
          )}
        </code>
      </pre>
    </div>
  );
}
