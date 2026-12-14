export type DocumentKind = 'markdown' | 'code' | 'text';
export type ViewMode = 'editing' | 'split' | 'reading';

export interface DocumentStats {
  words: number;
  chars: number;
  lines: number;
  line: number;
  column: number;
}

export interface SearchMatch {
  start: number;
  end: number;
}

const EXTENSION_LANGUAGE_MAP: Record<string, string> = {
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  tsx: 'typescript',
  py: 'python',
  pyw: 'python',
  json: 'json',
  jsonc: 'json',
  html: 'xml',
  htm: 'xml',
  xml: 'xml',
  svg: 'xml',
  css: 'css',
  scss: 'scss',
  less: 'less',
  sh: 'bash',
  bash: 'bash',
  zsh: 'bash',
  fish: 'bash',
  sql: 'sql',
  rs: 'rust',
  go: 'go',
  java: 'java',
  c: 'c',
  h: 'c',
  cpp: 'cpp',
  cc: 'cpp',
  cxx: 'cpp',
  hpp: 'cpp',
  cs: 'csharp',
  php: 'php',
  rb: 'ruby',
  swift: 'swift',
  kt: 'kotlin',
  kts: 'kotlin',
  yml: 'yaml',
  yaml: 'yaml',
  toml: 'ini',
  ini: 'ini',
  conf: 'ini',
  env: 'bash',
  diff: 'diff',
  patch: 'diff',
  graphql: 'graphql',
  gql: 'graphql',
  dockerfile: 'dockerfile',
  makefile: 'makefile',
  lua: 'lua',
  r: 'r',
  pl: 'perl',
};

const LANGUAGE_DISPLAY_NAMES: Record<string, string> = {
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  python: 'Python',
  json: 'JSON',
  xml: 'HTML / XML',
  css: 'CSS',
  scss: 'SCSS',
  less: 'Less',
  bash: 'Shell',
  sql: 'SQL',
  rust: 'Rust',
  go: 'Go',
  java: 'Java',
  c: 'C',
  cpp: 'C++',
  csharp: 'C#',
  php: 'PHP',
  ruby: 'Ruby',
  swift: 'Swift',
  kotlin: 'Kotlin',
  yaml: 'YAML',
  ini: 'Config / INI',
  diff: 'Diff',
  graphql: 'GraphQL',
  dockerfile: 'Dockerfile',
  makefile: 'Makefile',
  lua: 'Lua',
  r: 'R',
  perl: 'Perl',
  markdown: 'Markdown',
  plaintext: 'Plain Text',
};

export function getFileExtension(filename: string): string {
  const trimmed = filename.trim().toLowerCase();
  if (!trimmed) return '';
  if (trimmed === 'dockerfile') return 'dockerfile';
  if (trimmed === 'makefile') return 'makefile';
  const lastDot = trimmed.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === trimmed.length - 1) return '';
  return trimmed.slice(lastDot + 1);
}

export function detectDocumentInfo(filename: string): {
  kind: DocumentKind;
  language: string;
  label: string;
} {
  const ext = getFileExtension(filename);
  if (ext === 'md' || ext === 'markdown' || ext === 'mdx') {
    return { kind: 'markdown', language: 'markdown', label: 'Markdown' };
  }
  if (ext && EXTENSION_LANGUAGE_MAP[ext]) {
    const lang = EXTENSION_LANGUAGE_MAP[ext];
    return {
      kind: 'code',
      language: lang,
      label: LANGUAGE_DISPLAY_NAMES[lang] ?? lang.toUpperCase(),
    };
  }
  return { kind: 'text', language: 'plaintext', label: 'Plain Text' };
}

export function computeDocumentStats(content: string, cursorOffset = 0): DocumentStats {
  const chars = content.length;
  const lines = content.length === 0 ? 1 : content.split('\n').length;
  const trimmed = content.trim();
  const words = trimmed === '' ? 0 : trimmed.split(/\s+/).length;

  const clampedOffset = Math.max(0, Math.min(cursorOffset, content.length));
  const beforeCursor = content.slice(0, clampedOffset);
  const lastNewline = beforeCursor.lastIndexOf('\n');
  const line = beforeCursor.split('\n').length;
  const column = lastNewline === -1 ? clampedOffset + 1 : clampedOffset - lastNewline;

  return { words, chars, lines, line, column };
}

export function createNewTabTitle(existingTitles: string[], extension = 'md'): string {
  const normalized = new Set(existingTitles.map((t) => t.toLowerCase()));
  const base = `Untitled.${extension}`;
  if (!normalized.has(base.toLowerCase())) {
    return base;
  }
  let index = 2;
  while (normalized.has(`untitled-${index}.${extension}`.toLowerCase())) {
    index += 1;
  }
  return `Untitled-${index}.${extension}`;
}

export function sanitizeFilename(rawName: string, fallback = 'Untitled.md'): string {
  const cleaned = rawName.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '').trim();
  return cleaned.length > 0 ? cleaned : fallback;
}

/**
 * Toggles the N-th Markdown task checkbox (`- [ ]` or `- [x]`) in raw markdown text,
 * ignoring checkboxes inside fenced code blocks.
 */
export function toggleMarkdownTaskByIndex(content: string, targetTaskIndex: number): string {
  const lines = content.split('\n');
  let inFence = false;
  let fenceChar = '';
  let currentTaskIndex = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      continue;
    }

    if (inFence) continue;

    const taskMatch = line.match(/^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\]\s*.*)$/);
    if (taskMatch) {
      if (currentTaskIndex === targetTaskIndex) {
        const nextMark = taskMatch[2] === ' ' ? 'x' : ' ';
        lines[i] = `${taskMatch[1]}${nextMark}${taskMatch[3]}`;
        return lines.join('\n');
      }
      currentTaskIndex += 1;
    }
  }

  return content;
}

export function findMatches(
  content: string,
  query: string,
  caseSensitive = false
): SearchMatch[] {
  if (!query) return [];
  const haystack = caseSensitive ? content : content.toLowerCase();
  const needle = caseSensitive ? query : query.toLowerCase();
  const matches: SearchMatch[] = [];

  let fromIndex = 0;
  while (fromIndex <= haystack.length - needle.length) {
    const idx = haystack.indexOf(needle, fromIndex);
    if (idx === -1) break;
    matches.push({ start: idx, end: idx + needle.length });
    fromIndex = idx + Math.max(1, needle.length);
  }
  return matches;
}

export interface TextMatchSegment {
  text: string;
  isMatch: boolean;
}

export function splitTextByQuery(
  content: string,
  query: string,
  caseSensitive = false
): TextMatchSegment[] {
  if (!query || !content) {
    return content ? [{ text: content, isMatch: false }] : [];
  }
  const matches = findMatches(content, query, caseSensitive);
  if (matches.length === 0) {
    return [{ text: content, isMatch: false }];
  }
  const segments: TextMatchSegment[] = [];
  let cursor = 0;
  for (const m of matches) {
    if (m.start > cursor) {
      segments.push({ text: content.slice(cursor, m.start), isMatch: false });
    }
    segments.push({ text: content.slice(m.start, m.end), isMatch: true });
    cursor = m.end;
  }
  if (cursor < content.length) {
    segments.push({ text: content.slice(cursor), isMatch: false });
  }
  return segments;
}

export function replaceAllMatches(
  content: string,
  query: string,
  replacement: string,
  caseSensitive = false
): { nextContent: string; count: number } {
  const matches = findMatches(content, query, caseSensitive);
  if (matches.length === 0) {
    return { nextContent: content, count: 0 };
  }
  let result = '';
  let lastEnd = 0;
  for (const m of matches) {
    result += content.slice(lastEnd, m.start) + replacement;
    lastEnd = m.end;
  }
  result += content.slice(lastEnd);
  return { nextContent: result, count: matches.length };
}
