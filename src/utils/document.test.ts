import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDocumentStats,
  createNewTabTitle,
  detectDocumentInfo,
  findMatches,
  replaceAllMatches,
  sanitizeFilename,
  splitTextByQuery,
  toggleMarkdownTaskByIndex,
} from './document';
import { highlightCode, parseHljsHtmlToTokens, splitTokensByMatches } from './highlighter';

test('detectDocumentInfo identifies markdown, code languages, and plain text', () => {
  assert.deepEqual(detectDocumentInfo('README.md'), {
    kind: 'markdown',
    language: 'markdown',
    label: 'Markdown',
  });
  assert.deepEqual(detectDocumentInfo('app.tsx'), {
    kind: 'code',
    language: 'typescript',
    label: 'TypeScript',
  });
  assert.deepEqual(detectDocumentInfo('script.py'), {
    kind: 'code',
    language: 'python',
    label: 'Python',
  });
  assert.deepEqual(detectDocumentInfo('notes.txt'), {
    kind: 'text',
    language: 'plaintext',
    label: 'Plain Text',
  });
});

test('computeDocumentStats computes words, chars, lines, and cursor coordinates', () => {
  const text = 'Hello world\nSecond line';
  assert.deepEqual(computeDocumentStats(text, 0), {
    words: 4,
    chars: 23,
    lines: 2,
    line: 1,
    column: 1,
  });
  assert.deepEqual(computeDocumentStats(text, 15), {
    words: 4,
    chars: 23,
    lines: 2,
    line: 2,
    column: 4,
  });
  assert.deepEqual(computeDocumentStats('', 0), {
    words: 0,
    chars: 0,
    lines: 1,
    line: 1,
    column: 1,
  });
});

test('createNewTabTitle generates collision-free Untitled names', () => {
  assert.equal(createNewTabTitle([]), 'Untitled.md');
  assert.equal(createNewTabTitle(['Untitled.md']), 'Untitled-2.md');
  assert.equal(createNewTabTitle(['untitled.md', 'Untitled-2.md']), 'Untitled-3.md');
});

test('sanitizeFilename strips illegal path characters', () => {
  assert.equal(sanitizeFilename('  notes/draft?.md  '), 'notesdraft.md');
  assert.equal(sanitizeFilename('***', 'Fallback.md'), 'Fallback.md');
});

test('toggleMarkdownTaskByIndex toggles target checkbox and skips fenced code blocks', () => {
  const md = [
    '# Tasks',
    '```md',
    '- [ ] Inside code block',
    '```',
    '- [ ] First task',
    '- [x] Second task',
  ].join('\n');

  const toggledFirst = toggleMarkdownTaskByIndex(md, 0);
  assert.ok(toggledFirst.includes('- [x] First task'));
  assert.ok(toggledFirst.includes('- [ ] Inside code block'));

  const toggledSecond = toggleMarkdownTaskByIndex(toggledFirst, 1);
  assert.ok(toggledSecond.includes('- [ ] Second task'));
});

test('findMatches and replaceAllMatches support case sensitivity', () => {
  const sample = 'Note note NOTE';
  assert.equal(findMatches(sample, 'note', false).length, 3);
  assert.equal(findMatches(sample, 'note', true).length, 1);

  const replaced = replaceAllMatches(sample, 'note', 'memo', false);
  assert.equal(replaced.count, 3);
  assert.equal(replaced.nextContent, 'memo memo memo');
});

test('parseHljsHtmlToTokens decodes entities and preserves nested span classes', () => {
  const tokens = parseHljsHtmlToTokens(
    '<span class="hljs-keyword">const</span> x = <span class="hljs-string">&quot;a&lt;b&quot;</span>;'
  );
  assert.deepEqual(tokens, [
    { text: 'const', className: 'hljs-keyword' },
    { text: ' x = ' },
    { text: '"a<b"', className: 'hljs-string' },
    { text: ';' },
  ]);
});

test('highlightCode produces highlighted tokens for popular languages', () => {
  const tsResult = highlightCode('const total: number = 42;', 'ts');
  assert.equal(tsResult.detectedLanguage, 'typescript');
  assert.ok(tsResult.tokens.some((t) => t.className?.includes('hljs-keyword')));

  const pyResult = highlightCode('def greet(name): return f"hi {name}"', 'python');
  assert.equal(pyResult.detectedLanguage, 'python');
  assert.ok(pyResult.tokens.some((t) => t.className?.includes('hljs-keyword')));
});

test('splitTextByQuery and splitTokensByMatches preserve text and mark active match', () => {
  assert.deepEqual(splitTextByQuery('hello world hello', 'hello', false), [
    { text: 'hello', isMatch: true },
    { text: ' world ', isMatch: false },
    { text: 'hello', isMatch: true },
  ]);

  const tokens = [
    { text: 'const ', className: 'hljs-keyword' },
    { text: 'fooBar = foo;' },
  ];
  const matches = findMatches('const fooBar = foo;', 'foo', false);
  const split = splitTokensByMatches(tokens, matches, 1);
  assert.deepEqual(split, [
    { text: 'const ', className: 'hljs-keyword' },
    { text: 'foo', className: undefined, matchState: 'match' },
    { text: 'Bar = ', className: undefined },
    { text: 'foo', className: undefined, matchState: 'active' },
    { text: ';', className: undefined },
  ]);
});
