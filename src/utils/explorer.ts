import { sanitizeFilename } from './document';

export type ExplorerNodeKind = 'file' | 'folder';

export interface ExplorerNode {
  id: string;
  name: string;
  path: string;
  kind: ExplorerNodeKind;
  parentId: string | null;
  content?: string;
  savedContent?: string;
  fileHandle?: FileSystemFileHandle;
}

export interface BreadcrumbItem {
  id: string | null;
  name: string;
}

export function sortExplorerNodes(nodes: ExplorerNode[]): ExplorerNode[] {
  return [...nodes].sort((a, b) => {
    if (a.kind !== b.kind) {
      return a.kind === 'folder' ? -1 : 1;
    }
    return a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });
  });
}

export function getChildren(nodes: ExplorerNode[], parentId: string | null): ExplorerNode[] {
  return sortExplorerNodes(nodes.filter((n) => n.parentId === parentId));
}

export function getParentFolderId(
  nodes: ExplorerNode[],
  currentFolderId: string | null
): string | null {
  if (!currentFolderId) return null;
  const folder = nodes.find((n) => n.id === currentFolderId && n.kind === 'folder');
  return folder ? folder.parentId : null;
}

export function getBreadcrumbTrail(
  nodes: ExplorerNode[],
  currentFolderId: string | null
): BreadcrumbItem[] {
  const trail: BreadcrumbItem[] = [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  let cursor = currentFolderId;
  const guard = new Set<string>();

  while (cursor && !guard.has(cursor)) {
    guard.add(cursor);
    const node = byId.get(cursor);
    if (!node || node.kind !== 'folder') break;
    trail.unshift({ id: node.id, name: node.name });
    cursor = node.parentId;
  }

  return [{ id: null, name: 'Home' }, ...trail];
}

export function createUniqueChildName(
  nodes: ExplorerNode[],
  parentId: string | null,
  desiredName: string,
  kind: ExplorerNodeKind
): string {
  const siblingNames = new Set(
    nodes
      .filter((n) => n.parentId === parentId)
      .map((n) => n.name.toLowerCase())
  );

  const clean = sanitizeFilename(
    desiredName,
    kind === 'folder' ? 'New Folder' : 'Untitled.md'
  );

  if (!siblingNames.has(clean.toLowerCase())) {
    return clean;
  }

  if (kind === 'folder') {
    let idx = 2;
    while (siblingNames.has(`${clean} ${idx}`.toLowerCase())) {
      idx += 1;
    }
    return `${clean} ${idx}`;
  }

  const dotIdx = clean.lastIndexOf('.');
  const stem = dotIdx > 0 ? clean.slice(0, dotIdx) : clean;
  const ext = dotIdx > 0 ? clean.slice(dotIdx) : '';

  let idx = 2;
  while (siblingNames.has(`${stem}-${idx}${ext}`.toLowerCase())) {
    idx += 1;
  }
  return `${stem}-${idx}${ext}`;
}

export function buildNodePath(
  nodes: ExplorerNode[],
  parentId: string | null,
  name: string
): string {
  if (!parentId) return name;
  const parent = nodes.find((n) => n.id === parentId);
  return parent ? `${parent.path}/${name}` : name;
}

export function renameExplorerNode(
  nodes: ExplorerNode[],
  targetId: string,
  rawNewName: string
): ExplorerNode[] {
  const target = nodes.find((n) => n.id === targetId);
  if (!target) return nodes;

  const newName = sanitizeFilename(rawNewName, target.name);
  if (newName === target.name) return nodes;

  const siblingConflict = nodes.some(
    (n) =>
      n.id !== targetId &&
      n.parentId === target.parentId &&
      n.name.toLowerCase() === newName.toLowerCase()
  );
  if (siblingConflict) return nodes;

  const oldPath = target.path;
  const newPath = buildNodePath(nodes, target.parentId, newName);

  return nodes.map((node) => {
    if (node.id === targetId) {
      return { ...node, name: newName, path: newPath };
    }
    if (target.kind === 'folder' && node.path.startsWith(`${oldPath}/`)) {
      return {
        ...node,
        path: `${newPath}${node.path.slice(oldPath.length)}`,
      };
    }
    return node;
  });
}

export function deleteExplorerSubtree(
  nodes: ExplorerNode[],
  targetId: string
): { nextNodes: ExplorerNode[]; removedFileIds: string[]; removedFolderIds: string[] } {
  const toRemove = new Set<string>();
  const stack = [targetId];

  while (stack.length > 0) {
    const currentId = stack.pop()!;
    if (toRemove.has(currentId)) continue;
    toRemove.add(currentId);
    for (const child of nodes) {
      if (child.parentId === currentId) {
        stack.push(child.id);
      }
    }
  }

  const removedFileIds = nodes
    .filter((n) => toRemove.has(n.id) && n.kind === 'file')
    .map((n) => n.id);

  const removedFolderIds = nodes
    .filter((n) => toRemove.has(n.id) && n.kind === 'folder')
    .map((n) => n.id);

  return {
    nextNodes: nodes.filter((n) => !toRemove.has(n.id)),
    removedFileIds,
    removedFolderIds,
  };
}
