import { Children, cloneElement, isValidElement, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { splitTextByQuery } from '../utils/document';
import { CodeBlock } from './CodeBlock';

interface MarkdownViewerProps {
  content: string;
  onToggleTask?: (taskIndex: number) => void;
  findQuery?: string;
  caseSensitive?: boolean;
}

function highlightReactChildren(
  node: ReactNode,
  query: string,
  caseSensitive: boolean
): ReactNode {
  if (!query) return node;

  return Children.map(node, (child, idx) => {
    if (typeof child === 'string') {
      const segments = splitTextByQuery(child, query, caseSensitive);
      if (segments.length <= 1 && !segments[0]?.isMatch) {
        return child;
      }
      return segments.map((seg, sIdx) =>
        seg.isMatch ? (
          <mark
            key={`${idx}-${sIdx}`}
            data-find-match="true"
            className="bg-amber-300/50 dark:bg-amber-400/35 text-inherit rounded-[2px]"
          >
            {seg.text}
          </mark>
        ) : (
          seg.text
        )
      );
    }

    if (isValidElement<{ children?: ReactNode }>(child) && child.props.children) {
      // Skip CodeBlock elements since CodeBlock highlights its own tokens
      if (child.type === CodeBlock) {
        return child;
      }
      return cloneElement(child, {
        children: highlightReactChildren(child.props.children, query, caseSensitive),
      });
    }

    return child;
  });
}

function isSafeHref(href?: string): boolean {
  if (!href) return false;
  const trimmed = href.trim().toLowerCase();
  return (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('#')
  );
}

function extractTextFromChildren(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractTextFromChildren).join('');
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractTextFromChildren(node.props.children);
  }
  return '';
}

export function MarkdownViewer({
  content,
  onToggleTask,
  findQuery = '',
  caseSensitive = false,
}: MarkdownViewerProps) {
  let checkboxCounter = 0;
  const hl = (children: ReactNode) => highlightReactChildren(children, findQuery, caseSensitive);

  if (!content.trim()) {
    return (
      <div className="max-w-[760px] mx-auto px-6 sm:px-10 py-12 text-zinc-400 dark:text-zinc-500 text-[15px]">
        This document is empty. Switch to Editing or Split mode to start writing.
      </div>
    );
  }

  return (
    <article className="max-w-[760px] mx-auto px-6 sm:px-10 py-8 sm:py-10 text-zinc-800 dark:text-[#DADADA] text-[15.5px] leading-[1.72]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="text-[1.95rem] font-bold tracking-tight text-zinc-950 dark:text-zinc-100 mt-2 mb-5 pb-2.5 border-b border-zinc-200 dark:border-[#2E2E34] [text-wrap:balance]">
              {hl(children)}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-[1.45rem] font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 mt-8 mb-3.5 pb-1.5 border-b border-zinc-200/80 dark:border-[#2A2A2F] [text-wrap:balance]">
              {hl(children)}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-[1.18rem] font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 mt-6 mb-2.5">
              {hl(children)}
            </h3>
          ),
          h4: ({ children }) => (
            <h4 className="text-[1.02rem] font-semibold text-zinc-900 dark:text-zinc-200 mt-5 mb-2">
              {hl(children)}
            </h4>
          ),
          p: ({ children }) => <p className="my-3.5 leading-[1.72]">{hl(children)}</p>,
          ul: ({ children, className }) => {
            const isTaskList = className?.includes('contains-task-list');
            return (
              <ul
                className={`my-3.5 space-y-1.5 ${
                  isTaskList ? 'list-none pl-1' : 'list-disc pl-6 marker:text-zinc-400 dark:marker:text-zinc-500'
                }`}
              >
                {children}
              </ul>
            );
          },
          ol: ({ children }) => (
            <ol className="my-3.5 list-decimal pl-6 space-y-1.5 marker:text-zinc-500 dark:marker:text-zinc-400 marker:font-mono marker:text-sm">
              {children}
            </ol>
          ),
          li: ({ children, className }) => {
            const isTaskItem = className?.includes('task-list-item');
            return (
              <li className={isTaskItem ? 'flex items-start gap-2.5 leading-[1.65]' : 'leading-[1.68]'}>
                {hl(children)}
              </li>
            );
          },
          input: ({ type, checked }) => {
            if (type !== 'checkbox') {
              return null;
            }
            const taskIdx = checkboxCounter;
            checkboxCounter += 1;
            return (
              <input
                type="checkbox"
                checked={Boolean(checked)}
                onChange={() => onToggleTask?.(taskIdx)}
                aria-label={`Toggle task ${taskIdx + 1}`}
                className="mt-1.5 h-4 w-4 rounded border-zinc-300 dark:border-zinc-600 bg-white dark:bg-[#242429] text-[#6D5AE6] dark:text-[#8B7CF6] accent-[#6D5AE6] dark:accent-[#8B7CF6] cursor-pointer shrink-0"
              />
            );
          },
          a: ({ href, children }) => {
            if (!isSafeHref(href)) {
              return <span className="underline decoration-zinc-400">{children}</span>;
            }
            return (
              <a
                href={href}
                target={href?.startsWith('#') ? undefined : '_blank'}
                rel={href?.startsWith('#') ? undefined : 'noopener noreferrer'}
                className="text-[#6D5AE6] dark:text-[#A89BFF] underline decoration-[#6D5AE6]/40 dark:decoration-[#A89BFF]/40 underline-offset-3 hover:decoration-[#6D5AE6] dark:hover:decoration-[#A89BFF] transition-colors"
              >
                {children}
              </a>
            );
          },
          blockquote: ({ children }) => (
            <blockquote className="my-5 rounded-lg border border-zinc-200 dark:border-[#2E2E34] bg-zinc-50 dark:bg-[#232328] px-4 py-3 text-zinc-700 dark:text-zinc-300 [&>p]:my-1.5">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="my-7 border-0 border-t border-zinc-200 dark:border-[#2E2E34]" />,
          strong: ({ children }) => (
            <strong className="font-semibold text-zinc-950 dark:text-zinc-100">{children}</strong>
          ),
          em: ({ children }) => <em className="italic text-zinc-700 dark:text-zinc-200">{children}</em>,
          del: ({ children }) => (
            <del className="line-through text-zinc-400 dark:text-zinc-500">{children}</del>
          ),
          table: ({ children }) => (
            <div className="my-5 overflow-x-auto rounded-lg border border-zinc-200 dark:border-[#2E2E34]">
              <table className="w-full border-collapse text-left text-[14px] tabular-nums">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-zinc-100/80 dark:bg-[#242429] text-zinc-900 dark:text-zinc-200 border-b border-zinc-200 dark:border-[#2E2E34]">
              {children}
            </thead>
          ),
          th: ({ children }) => <th className="px-4 py-2.5 font-semibold">{hl(children)}</th>,
          td: ({ children }) => (
            <td className="px-4 py-2.5 border-t border-zinc-200/80 dark:border-[#2A2A2F]">
              {hl(children)}
            </td>
          ),
          pre: ({ children }) => {
            const firstChild = Children.toArray(children)[0];
            if (isValidElement<{ className?: string; children?: ReactNode }>(firstChild)) {
              const cls = firstChild.props.className || '';
              const langMatch = cls.match(/language-([^\s]+)/);
              const rawCode = extractTextFromChildren(firstChild.props.children).replace(/\n$/, '');
              return (
                <CodeBlock
                  code={rawCode}
                  language={langMatch?.[1]}
                  findQuery={findQuery}
                  caseSensitive={caseSensitive}
                />
              );
            }
            return (
              <CodeBlock
                code={extractTextFromChildren(children)}
                findQuery={findQuery}
                caseSensitive={caseSensitive}
              />
            );
          },
          code: ({ className, children }) => {
            const isBlock = Boolean(className?.includes('language-'));
            if (isBlock) {
              return <code className={className}>{children}</code>;
            }
            return (
              <code className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-[#2A2A2F] border border-zinc-200/70 dark:border-[#34343B] font-mono text-[0.86em] text-zinc-800 dark:text-[#E2DFEE]">
                {hl(children)}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </article>
  );
}
