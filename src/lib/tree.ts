export type Node =
  | { kind: 'pane'; paneId: string }
  | { kind: 'split'; dir: 'h' | 'v'; ratio: number; a: Node; b: Node };

export type Rect = { x: number; y: number; w: number; h: number };
export type SplitPathPart = 'a' | 'b';

/** DFS compute pane rects from tree + container rect */
export function layoutRects(node: Node, rect: Rect): Map<string, Rect> {
  const result = new Map<string, Rect>();

  function walk(n: Node, r: Rect): void {
    if (n.kind === 'pane') {
      result.set(n.paneId, r);
      return;
    }
    const aW = n.dir === 'v' ? r.w * n.ratio : r.w;
    const aH = n.dir === 'h' ? r.h * n.ratio : r.h;
    const aRect: Rect = { x: r.x, y: r.y, w: aW, h: aH };
    const bRect: Rect =
      n.dir === 'v'
        ? { x: r.x + aW, y: r.y, w: r.w - aW, h: r.h }
        : { x: r.x, y: r.y + aH, w: r.w, h: r.h - aH };
    walk(n.a, aRect);
    walk(n.b, bRect);
  }

  walk(node, rect);
  return result;
}

/** Find path of 'a'/'b' indices to reach a pane */
export function findPath(node: Node, paneId: string, path: string[] = []): string[] | null {
  if (node.kind === 'pane') {
    return node.paneId === paneId ? path : null;
  }
  const aPath = findPath(node.a, paneId, [...path, 'a']);
  if (aPath) return aPath;
  const bPath = findPath(node.b, paneId, [...path, 'b']);
  return bPath;
}

/** Replace a leaf with a split containing old leaf as `a` and new pane as `b` */
export function splitLeaf(
  tree: Node,
  paneId: string,
  dir: 'h' | 'v',
  newPaneId: string,
  ratio: number = 0.5,
  place: 'before' | 'after' = 'after',
): Node {
  if (tree.kind === 'pane') {
    if (tree.paneId === paneId) {
      const oldPane: Node = { kind: 'pane', paneId };
      const newPane: Node = { kind: 'pane', paneId: newPaneId };
      return {
        kind: 'split',
        dir,
        ratio,
        a: place === 'before' ? newPane : oldPane,
        b: place === 'before' ? oldPane : newPane,
      };
    }
    return tree;
  }
  return {
    ...tree,
    a: splitLeaf(tree.a, paneId, dir, newPaneId, ratio, place),
    b: splitLeaf(tree.b, paneId, dir, newPaneId, ratio, place),
  };
}

/** Remove a pane, collapsing its split node into sibling. Returns null if tree becomes empty. */
export function closePane(tree: Node, paneId: string): Node | null {
  if (tree.kind === 'pane') {
    return tree.paneId === paneId ? null : tree;
  }
  // If one child is the pane being closed, return the other child
  if (tree.a.kind === 'pane' && tree.a.paneId === paneId) {
    return tree.b;
  }
  if (tree.b.kind === 'pane' && tree.b.paneId === paneId) {
    return tree.a;
  }
  const newA = closePane(tree.a, paneId);
  const newB = closePane(tree.b, paneId);
  // If a child was collapsed, the sibling takes its place
  if (newA === null) return newB;
  if (newB === null) return newA;
  return { ...tree, a: newA, b: newB };
}

/** Find geometric neighbor of focused pane in given direction */
export function focusNeighbor(
  tree: Node,
  focusedPaneId: string,
  dir: 'left' | 'right' | 'up' | 'down',
): string | null {
  const rects = layoutRects(tree, { x: 0, y: 0, w: 10000, h: 10000 });
  const focusedRect = rects.get(focusedPaneId);
  if (!focusedRect) return null;

  const focusedCx = focusedRect.x + focusedRect.w / 2;
  const focusedCy = focusedRect.y + focusedRect.h / 2;

  let bestId: string | null = null;
  let bestDist = Infinity;

  for (const [id, rect] of rects) {
    if (id === focusedPaneId) continue;
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + rect.h / 2;

    // Check direction constraint
    let inDir = false;
    switch (dir) {
      case 'left':
        inDir = cx < focusedCx;
        break;
      case 'right':
        inDir = cx > focusedCx;
        break;
      case 'up':
        inDir = cy < focusedCy;
        break;
      case 'down':
        inDir = cy > focusedCy;
        break;
    }
    if (!inDir) continue;

    const dist = Math.hypot(cx - focusedCx, cy - focusedCy);
    if (dist < bestDist) {
      bestDist = dist;
      bestId = id;
    }
  }

  return bestId;
}

/** Swap two pane leaf ids */
export function swapPanes(tree: Node, aId: string, bId: string): Node {
  if (tree.kind === 'pane') {
    if (tree.paneId === aId) return { ...tree, paneId: bId };
    if (tree.paneId === bId) return { ...tree, paneId: aId };
    return tree;
  }
  return {
    ...tree,
    a: swapPanes(tree.a, aId, bId),
    b: swapPanes(tree.b, aId, bId),
  };
}

/** Adjust the ratio of the closest split ancestor in the given direction */
export function resizePane(
  tree: Node,
  paneId: string,
  dir: 'left' | 'right' | 'up' | 'down',
  delta: number,
): Node {
  // Find the path to the pane
  const path = findPath(tree, paneId);
  if (!path) return tree;

  // Walk the path to find the closest split that matches the direction
  let node: Node = tree;
  for (let i = 0; i < path.length; i++) {
    if (node.kind !== 'split') break;
    const key = path[i];
    // Check if this split's direction matches the resize direction
    const isVertical = dir === 'left' || dir === 'right';
    const isHorizontal = dir === 'up' || dir === 'down';
    const splitMatchesDir =
      (isVertical && node.dir === 'v') || (isHorizontal && node.dir === 'h');

    if (splitMatchesDir) {
      // Adjust ratio: left/up shrinks a (decrease ratio), right/down grows a (increase ratio)
      const sign = dir === 'left' || dir === 'up' ? -1 : 1;
      // If the pane is in the 'b' branch, the direction is inverted
      const inverted = key === 'b';
      const effectiveSign = inverted ? -sign : sign;
      const newRatio = Math.max(0.05, Math.min(0.95, node.ratio + effectiveSign * delta));
      // Rebuild tree with new ratio at this level
      return rebuildAt(tree, path.slice(0, i + 1), newRatio);
    }
    node = key === 'a' ? node.a : node.b;
  }

  return tree;
}

/** Rebuild tree with a new ratio at the split node identified by path */
function rebuildAt(tree: Node, path: string[], newRatio: number): Node {
  if (path.length === 0) {
    if (tree.kind === 'split') {
      return { ...tree, ratio: newRatio };
    }
    return tree;
  }
  const [head, ...rest] = path;
  if (tree.kind === 'split') {
    if (head === 'a') {
      return { ...tree, a: rebuildAt(tree.a, rest, newRatio) };
    } else {
      return { ...tree, b: rebuildAt(tree.b, rest, newRatio) };
    }
  }
  return tree;
}

export function setSplitRatioByPath(tree: Node, path: SplitPathPart[], ratio: number): Node {
  const nextRatio = Math.max(0.05, Math.min(0.95, ratio));
  return rebuildAt(tree, path, nextRatio);
}

/** Collect all pane IDs in DFS order */
export function collectPaneIds(node: Node): string[] {
  if (node.kind === 'pane') return [node.paneId];
  return [...collectPaneIds(node.a), ...collectPaneIds(node.b)];
}
