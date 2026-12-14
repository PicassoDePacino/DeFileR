import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createUniqueChildName,
  deleteExplorerSubtree,
  getBreadcrumbTrail,
  getChildren,
  getParentFolderId,
  renameExplorerNode,
  type ExplorerNode,
} from './explorer';
import {
  formatFileSize,
  shouldOpenExternally,
  sortNativeEntries,
} from './explorerFormat';
import type { FsEntry } from './nativeFs';

function sampleNodes(): ExplorerNode[] {
  return [
    { id: 'f1', name: 'Documents', path: 'Documents', kind: 'folder', parentId: null },
    { id: 'f2', name: 'Archive', path: 'Documents/Archive', kind: 'folder', parentId: 'f1' },
    { id: 'n1', name: 'zebra.md', path: 'zebra.md', kind: 'file', parentId: null, content: 'z' },
    { id: 'n2', name: 'alpha.txt', path: 'alpha.txt', kind: 'file', parentId: null, content: 'a' },
    {
      id: 'n3',
      name: 'todo.md',
      path: 'Documents/todo.md',
      kind: 'file',
      parentId: 'f1',
      content: 't',
    },
    {
      id: 'n4',
      name: 'old.log',
      path: 'Documents/Archive/old.log',
      kind: 'file',
      parentId: 'f2',
      content: 'o',
    },
  ];
}

test('getChildren sorts folders first and files alphabetically', () => {
  const rootChildren = getChildren(sampleNodes(), null);
  assert.deepEqual(
    rootChildren.map((n) => n.name),
    ['Documents', 'alpha.txt', 'zebra.md']
  );
});

test('getBreadcrumbTrail and getParentFolderId navigate classical directory hierarchy', () => {
  const nodes = sampleNodes();
  assert.deepEqual(getBreadcrumbTrail(nodes, null), [{ id: null, name: 'Home' }]);
  assert.deepEqual(getBreadcrumbTrail(nodes, 'f2'), [
    { id: null, name: 'Home' },
    { id: 'f1', name: 'Documents' },
    { id: 'f2', name: 'Archive' },
  ]);
  assert.equal(getParentFolderId(nodes, 'f2'), 'f1');
  assert.equal(getParentFolderId(nodes, 'f1'), null);
  assert.equal(getParentFolderId(nodes, null), null);
});

test('createUniqueChildName generates non-colliding file and folder names', () => {
  const nodes = sampleNodes();
  assert.equal(createUniqueChildName(nodes, null, 'alpha.txt', 'file'), 'alpha-2.txt');
  assert.equal(createUniqueChildName(nodes, null, 'Documents', 'folder'), 'Documents 2');
  assert.equal(createUniqueChildName(nodes, null, 'fresh.md', 'file'), 'fresh.md');
});

test('renameExplorerNode updates target and descendant paths cleanly', () => {
  const updated = renameExplorerNode(sampleNodes(), 'f1', 'Docs');
  const folder = updated.find((n) => n.id === 'f1');
  const child = updated.find((n) => n.id === 'n3');
  const grandchild = updated.find((n) => n.id === 'n4');

  assert.equal(folder?.path, 'Docs');
  assert.equal(child?.path, 'Docs/todo.md');
  assert.equal(grandchild?.path, 'Docs/Archive/old.log');
});

test('deleteExplorerSubtree removes folder and nested descendants', () => {
  const { nextNodes, removedFileIds, removedFolderIds } = deleteExplorerSubtree(
    sampleNodes(),
    'f1'
  );
  assert.deepEqual(removedFileIds.sort(), ['n3', 'n4']);
  assert.deepEqual(removedFolderIds.sort(), ['f1', 'f2']);
  assert.deepEqual(
    nextNodes.map((n) => n.id).sort(),
    ['n1', 'n2']
  );
});

test('sortNativeEntries keeps folders first and sorts by size, type, and modified date', () => {
  const entries: FsEntry[] = [
    {
      name: 'small.txt',
      path: '/tmp/small.txt',
      is_dir: false,
      is_symlink: false,
      symlink_target: null,
      is_hidden: false,
      size: 120,
      modified_ms: 1000,
      file_type: 'Plain text',
    },
    {
      name: 'Docs',
      path: '/tmp/Docs',
      is_dir: true,
      is_symlink: false,
      symlink_target: null,
      is_hidden: false,
      size: 4096,
      modified_ms: 500,
      file_type: 'Folder',
    },
    {
      name: 'big.md',
      path: '/tmp/big.md',
      is_dir: false,
      is_symlink: false,
      symlink_target: null,
      is_hidden: false,
      size: 4500,
      modified_ms: 2000,
      file_type: 'Markdown document',
    },
  ];

  assert.deepEqual(
    sortNativeEntries(entries, 'size', 'desc').map((e) => e.name),
    ['Docs', 'big.md', 'small.txt']
  );
  assert.deepEqual(
    sortNativeEntries(entries, 'modified', 'desc').map((e) => e.name),
    ['Docs', 'big.md', 'small.txt']
  );
  assert.deepEqual(
    sortNativeEntries(entries, 'type', 'asc').map((e) => e.name),
    ['Docs', 'big.md', 'small.txt']
  );
  assert.equal(formatFileSize(1536), '1.5 KiB');
  assert.equal(shouldOpenExternally('scene.blend'), true);
  assert.equal(shouldOpenExternally('song.mp3'), true);
  assert.equal(shouldOpenExternally('script.py'), false);
});
