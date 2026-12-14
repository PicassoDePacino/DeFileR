import hljs from 'highlight.js/lib/common';
import type { SearchMatch } from './document';

export interface HighlightToken {
  text: string;
  className?: string;
}

export interface SearchHighlightedToken extends HighlightToken {
  matchState?: 'match' | 'active';
}

const HTML_ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#x27;': "'",
  '&#39;': "'",
};

function decodeHtmlEntities(input: string): string {
  return input.replace(/&(?:amp|lt|gt|quot|#x27|#39);/g, (entity) => HTML_ENTITY_MAP[entity] ?? entity);
}

/**
 * Parses highlight.js HTML span output into a flat array of safe React-renderable tokens
 * without ever injecting raw HTML into the DOM.
 */
export function parseHljsHtmlToTokens(html: string): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  const classStack: string[] = [];
  const tagRegex = /<(\/?)span(?:\s+class="([^"]*)")?>/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(html)) !== null) {
    if (match.index > lastIndex) {
      const rawText = html.slice(lastIndex, match.index);
      const text = decodeHtmlEntities(rawText);
      if (text.length > 0) {
        const activeClass = classStack.filter(Boolean).join(' ');
        tokens.push(activeClass ? { text, className: activeClass } : { text });
      }
    }

    const isClosing = match[1] === '/';
    if (isClosing) {
      classStack.pop();
    } else {
      classStack.push(match[2] || '');
    }

    lastIndex = tagRegex.lastIndex;
  }

  if (lastIndex < html.length) {
    const text = decodeHtmlEntities(html.slice(lastIndex));
    if (text.length > 0) {
      const activeClass = classStack.filter(Boolean).join(' ');
      tokens.push(activeClass ? { text, className: activeClass } : { text });
    }
  }

  return tokens;
}

export function normalizeLanguageAlias(lang?: string): string | undefined {
  if (!lang) return undefined;
  const lower = lang.trim().toLowerCase();
  const aliases: Record<string, string> = {
    js: 'javascript',
    jsx: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
    py: 'python',
    sh: 'bash',
    shell: 'bash',
    zsh: 'bash',
    yml: 'yaml',
    html: 'xml',
    svg: 'xml',
    md: 'markdown',
    cs: 'csharp',
    'c++': 'cpp',
    rs: 'rust',
    rb: 'ruby',
    kt: 'kotlin',
  };
  const resolved = aliases[lower] ?? lower;
  return hljs.getLanguage(resolved) ? resolved : undefined;
}

export function highlightCode(
  code: string,
  language?: string
): { tokens: HighlightToken[]; detectedLanguage: string } {
  const normalized = normalizeLanguageAlias(language);
  try {
    if (normalized) {
      const res = hljs.highlight(code, { language: normalized, ignoreIllegals: true });
      return {
        tokens: parseHljsHtmlToTokens(res.value),
        detectedLanguage: normalized,
      };
    }
    if (code.trim().length > 0 && language !== 'plaintext' && language !== 'text') {
      const res = hljs.highlightAuto(code);
      return {
        tokens: parseHljsHtmlToTokens(res.value),
        detectedLanguage: res.language || 'plaintext',
      };
    }
  } catch {
    // Fallback to plain text if highlight.js fails on malformed input
  }

  return {
    tokens: [{ text: code }],
    detectedLanguage: normalized || 'plaintext',
  };
}

/**
 * Splits syntax-highlighted tokens along search match boundaries so syntax colors
 * and search highlights compose cleanly without altering character offsets.
 */
export function splitTokensByMatches(
  tokens: HighlightToken[],
  matches: SearchMatch[],
  activeMatchIndex: number
): SearchHighlightedToken[] {
  if (matches.length === 0) {
    return tokens;
  }

  const result: SearchHighlightedToken[] = [];
  let docOffset = 0;
  let matchIdx = 0;

  for (const token of tokens) {
    const tokenStart = docOffset;
    const tokenEnd = docOffset + token.text.length;
    docOffset = tokenEnd;

    let pos = tokenStart;
    while (pos < tokenEnd) {
      while (matchIdx < matches.length && matches[matchIdx].end <= pos) {
        matchIdx += 1;
      }

      if (matchIdx >= matches.length || matches[matchIdx].start >= tokenEnd) {
        result.push({
          text: token.text.slice(pos - tokenStart),
          className: token.className,
        });
        break;
      }

      const m = matches[matchIdx];
      if (m.start > pos) {
        result.push({
          text: token.text.slice(pos - tokenStart, m.start - tokenStart),
          className: token.className,
        });
        pos = m.start;
      }

      const segEnd = Math.min(tokenEnd, m.end);
      if (segEnd > pos) {
        result.push({
          text: token.text.slice(pos - tokenStart, segEnd - tokenStart),
          className: token.className,
          matchState: matchIdx === activeMatchIndex ? 'active' : 'match',
        });
        pos = segEnd;
      }
    }
  }

  return result;
}
