import { describe, it, expect } from 'vitest';
import {
  type Node,
  type Rect,
  layoutRects,
  findPath,
  splitLeaf,
  closePane,
  focusNeighbor,
  swapPanes,
  resizePane,
  setSplitRatioByPath,
  collectPaneIds,
} from './tree';

const pane = (id: string): Node => ({ kind: 'pane', paneId: id });
const split = (dir: 'h' | 'v', ratio: number, a: Node, b: Node): Node => ({
  kind: 'split',
  dir,
  ratio,
  a,
  b,
});
const FULL_RECT: Rect = { x: 0, y: 0, w: 1000, h: 800 };

describe('layoutRects', () => {
  it('single pane gets full rect', () => {
    const tree = pane('a');
    const rects = layoutRects(tree, FULL_RECT);
    expect(rects.get('a')).toEqual(FULL_RECT);
  });

  it('vertical split divides width by ratio', () => {
    const tree = split('v', 0.5, pane('a'), pane('b'));
    const rects = layoutRects(tree, FULL_RECT);
    expect(rects.get('a')).toEqual({ x: 0, y: 0, w: 500, h: 800 });
    expect(rects.get('b')).toEqual({ x: 500, y: 0, w: 500, h: 800 });
  });

  it('horizontal split divides height by ratio', () => {
    const tree = split('h', 0.5, pane('a'), pane('b'));
    const rects = layoutRects(tree, FULL_RECT);
    expect(rects.get('a')).toEqual({ x: 0, y: 0, w: 1000, h: 400 });
    expect(rects.get('b')).toEqual({ x: 0, y: 400, w: 1000, h: 400 });
  });

  it('nested splits compute correctly', () => {
    const tree = split('v', 0.5, split('h', 0.5, pane('a'), pane('b')), pane('c'));
    const rects = layoutRects(tree, FULL_RECT);
    expect(rects.get('a')).toEqual({ x: 0, y: 0, w: 500, h: 400 });
    expect(rects.get('b')).toEqual({ x: 0, y: 400, w: 500, h: 400 });
    expect(rects.get('c')).toEqual({ x: 500, y: 0, w: 500, h: 800 });
  });

  it('non-0.5 ratios are respected', () => {
    const tree = split('v', 0.3, pane('a'), pane('b'));
    const rects = layoutRects(tree, FULL_RECT);
    expect(rects.get('a')).toEqual({ x: 0, y: 0, w: 300, h: 800 });
    expect(rects.get('b')).toEqual({ x: 300, y: 0, w: 700, h: 800 });
  });
});

describe('findPath', () => {
  it('root pane has empty path', () => {
    const tree = pane('a');
    expect(findPath(tree, 'a')).toEqual([]);
  });

  it('simple split paths', () => {
    const tree = split('v', 0.5, pane('a'), pane('b'));
    expect(findPath(tree, 'a')).toEqual(['a']);
    expect(findPath(tree, 'b')).toEqual(['b']);
  });

  it('nested split paths', () => {
    const tree = split('v', 0.5, split('h', 0.5, pane('a'), pane('b')), pane('c'));
    expect(findPath(tree, 'a')).toEqual(['a', 'a']);
    expect(findPath(tree, 'b')).toEqual(['a', 'b']);
    expect(findPath(tree, 'c')).toEqual(['b']);
  });

  it('missing pane returns null', () => {
    const tree = pane('a');
    expect(findPath(tree, 'b')).toBeNull();
  });
});

describe('splitLeaf', () => {
  it('splits root pane', () => {
    const tree = pane('a');
    const result = splitLeaf(tree, 'a', 'v', 'b');
    expect(result).toEqual({
      kind: 'split',
      dir: 'v',
      ratio: 0.5,
      a: pane('a'),
      b: pane('b'),
    });
  });

  it('places new pane before when specified', () => {
    const tree = pane('a');
    const result = splitLeaf(tree, 'a', 'v', 'b', 0.5, 'before');
    expect(result).toEqual({
      kind: 'split',
      dir: 'v',
      ratio: 0.5,
      a: pane('b'),
      b: pane('a'),
    });
  });

  it('splits nested pane', () => {
    const tree = split('v', 0.5, pane('a'), pane('b'));
    const result = splitLeaf(tree, 'b', 'h', 'c');
    expect(result).toEqual({
      kind: 'split',
      dir: 'v',
      ratio: 0.5,
      a: pane('a'),
      b: {
        kind: 'split',
        dir: 'h',
        ratio: 0.5,
        a: pane('b'),
        b: pane('c'),
      },
    });
  });

  it('returns unchanged tree when pane not found', () => {
    const tree = pane('a');
    const result = splitLeaf(tree, 'b', 'v', 'c');
    expect(result).toEqual(pane('a'));
  });
});

describe('closePane', () => {
  it('closing only pane returns null', () => {
    const tree = pane('a');
    expect(closePane(tree, 'a')).toBeNull();
  });

  it('collapses split when closing a child', () => {
    const tree = split('v', 0.5, pane('a'), pane('b'));
    expect(closePane(tree, 'a')).toEqual(pane('b'));
    expect(closePane(tree, 'b')).toEqual(pane('a'));
  });

  it('collapses nested split', () => {
    const tree = split('v', 0.5, split('h', 0.5, pane('a'), pane('b')), pane('c'));
    expect(closePane(tree, 'a')).toEqual({
      kind: 'split',
      dir: 'v',
      ratio: 0.5,
      a: pane('b'),
      b: pane('c'),
    });
  });

  it('returns unchanged tree when pane not found', () => {
    const tree = pane('a');
    expect(closePane(tree, 'b')).toEqual(pane('a'));
  });
});

describe('focusNeighbor', () => {
  it('finds right neighbor', () => {
    const tree = split('v', 0.5, pane('a'), pane('b'));
    expect(focusNeighbor(tree, 'a', 'right')).toBe('b');
  });

  it('finds left neighbor', () => {
    const tree = split('v', 0.5, pane('a'), pane('b'));
    expect(focusNeighbor(tree, 'b', 'left')).toBe('a');
  });

  it('finds up neighbor', () => {
    const tree = split('h', 0.5, pane('a'), pane('b'));
    expect(focusNeighbor(tree, 'b', 'up')).toBe('a');
  });

  it('finds down neighbor', () => {
    const tree = split('h', 0.5, pane('a'), pane('b'));
    expect(focusNeighbor(tree, 'a', 'down')).toBe('b');
  });

  it('returns null when no neighbor in direction', () => {
    const tree = split('v', 0.5, pane('a'), pane('b'));
    expect(focusNeighbor(tree, 'a', 'left')).toBeNull();
    expect(focusNeighbor(tree, 'b', 'right')).toBeNull();
  });
});

describe('swapPanes', () => {
  it('swaps two panes in a simple split', () => {
    const tree = split('v', 0.5, pane('a'), pane('b'));
    const result = swapPanes(tree, 'a', 'b');
    expect(result).toEqual({
      kind: 'split',
      dir: 'v',
      ratio: 0.5,
      a: pane('b'),
      b: pane('a'),
    });
  });

  it('swaps two panes in a nested tree', () => {
    const tree = split('v', 0.5, split('h', 0.5, pane('a'), pane('b')), pane('c'));
    const result = swapPanes(tree, 'a', 'c');
    expect(result).toEqual({
      kind: 'split',
      dir: 'v',
      ratio: 0.5,
      a: {
        kind: 'split',
        dir: 'h',
        ratio: 0.5,
        a: pane('c'),
        b: pane('b'),
      },
      b: pane('a'),
    });
  });

  it('returns unchanged tree when pane not found', () => {
    const tree = pane('a');
    expect(swapPanes(tree, 'b', 'c')).toEqual(pane('a'));
  });
});

describe('resizePane', () => {
  it('resizes vertical split to the right', () => {
    const tree = split('v', 0.5, pane('a'), pane('b'));
    const result = resizePane(tree, 'a', 'right', 0.1);
    expect((result as Extract<Node, { kind: 'split' }>).ratio).toBeCloseTo(0.6);
  });

  it('resizes vertical split to the left', () => {
    const tree = split('v', 0.5, pane('a'), pane('b'));
    const result = resizePane(tree, 'a', 'left', 0.1);
    expect((result as Extract<Node, { kind: 'split' }>).ratio).toBeCloseTo(0.4);
  });

  it('inverts direction when pane is in b branch', () => {
    const tree = split('v', 0.5, pane('a'), pane('b'));
    const result = resizePane(tree, 'b', 'right', 0.1);
    expect((result as Extract<Node, { kind: 'split' }>).ratio).toBeCloseTo(0.4);
  });

  it('clamps ratio to 0.95', () => {
    const tree = split('v', 0.9, pane('a'), pane('b'));
    const result = resizePane(tree, 'a', 'right', 0.1);
    expect((result as Extract<Node, { kind: 'split' }>).ratio).toBe(0.95);
  });

  it('clamps ratio to 0.05', () => {
    const tree = split('v', 0.1, pane('a'), pane('b'));
    const result = resizePane(tree, 'a', 'left', 0.1);
    expect((result as Extract<Node, { kind: 'split' }>).ratio).toBe(0.05);
  });
});

describe('setSplitRatioByPath', () => {
  it('sets ratio at root', () => {
    const tree = split('v', 0.5, pane('a'), pane('b'));
    const result = setSplitRatioByPath(tree, [], 0.7);
    expect((result as Extract<Node, { kind: 'split' }>).ratio).toBe(0.7);
  });

  it('sets ratio in nested split', () => {
    const tree = split('v', 0.5, split('h', 0.5, pane('a'), pane('b')), pane('c'));
    const result = setSplitRatioByPath(tree, ['a'], 0.8);
    const nested = (result as Extract<Node, { kind: 'split' }>).a as Extract<Node, { kind: 'split' }>;
    expect(nested.ratio).toBe(0.8);
  });

  it('clamps ratio to 0.05 minimum', () => {
    const tree = split('v', 0.5, pane('a'), pane('b'));
    const result = setSplitRatioByPath(tree, [], 0.01);
    expect((result as Extract<Node, { kind: 'split' }>).ratio).toBe(0.05);
  });

  it('clamps ratio to 0.95 maximum', () => {
    const tree = split('v', 0.5, pane('a'), pane('b'));
    const result = setSplitRatioByPath(tree, [], 0.99);
    expect((result as Extract<Node, { kind: 'split' }>).ratio).toBe(0.95);
  });
});

describe('collectPaneIds', () => {
  it('returns single pane id', () => {
    const tree = pane('a');
    expect(collectPaneIds(tree)).toEqual(['a']);
  });

  it('returns ids in DFS order for split', () => {
    const tree = split('v', 0.5, split('h', 0.5, pane('a'), pane('b')), pane('c'));
    expect(collectPaneIds(tree)).toEqual(['a', 'b', 'c']);
  });
});
