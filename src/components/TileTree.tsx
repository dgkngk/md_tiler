import React from 'react';
import type { Node, Rect } from '../lib/tree';
import type { Theme } from '../lib/themes';
import { Pane } from './Pane';
import { PlaceholderPane } from './PlaceholderPane';
import { EditorPane } from './EditorPane';
import { PreviewPane } from './PreviewPane';
import { TreePane } from './TreePane';
import { useWorkspaceStore } from '../store/workspaceStore';

export type TileTreeProps = {
  node: Node;
  rect: Rect;
  theme: Theme;
};

const GUTTER_SIZE = 4;

export const TileTree: React.FC<TileTreeProps> = ({ node, rect, theme }) => {
  const panes = useWorkspaceStore((s) => s.panes);
  const focusedPaneId = useWorkspaceStore((s) => s.focusedPaneId);
  const dirty = useWorkspaceStore((s) => s.dirty);
  const focus = useWorkspaceStore((s) => s.focus);

  if (node.kind === 'pane') {
    const pane = panes[node.paneId];
    const isFocused = focusedPaneId === node.paneId;
    return (
      <Pane
        paneId={node.paneId}
        rect={rect}
        focused={isFocused}
        theme={theme}
        label={pane ? `${pane.kind}${pane.target ? ` → ${pane.target}` : ''}` : node.paneId}
        dot={pane?.kind === 'editor' && !!dirty[node.paneId]}
        badge={pane?.kind}
        onMouseDown={() => focus(node.paneId)}
      >
        {pane ? (
          pane.kind === 'editor' ? (
            <EditorPane paneId={node.paneId} theme={theme} />
          ) : pane.kind === 'preview' ? (
            <PreviewPane paneId={node.paneId} theme={theme} />
          ) : pane.kind === 'tree' ? (
            <TreePane paneId={node.paneId} theme={theme} />
          ) : (
            <PlaceholderPane kind={pane.kind} theme={theme} />
          )
        ) : null}
      </Pane>
    );
  }

  // Split node
  const aW = node.dir === 'v' ? rect.w * node.ratio : rect.w;
  const aH = node.dir === 'h' ? rect.h * node.ratio : rect.h;
  const aRect: Rect = { x: rect.x, y: rect.y, w: aW, h: aH };
  const bRect: Rect =
    node.dir === 'v'
      ? { x: rect.x + aW, y: rect.y, w: rect.w - aW, h: rect.h }
      : { x: rect.x, y: rect.y + aH, w: rect.w, h: rect.h - aH };

  // Gutter
  const gutterStyle: React.CSSProperties =
    node.dir === 'v'
      ? {
          position: 'absolute',
          left: rect.x + aW - GUTTER_SIZE / 2,
          top: rect.y,
          width: GUTTER_SIZE,
          height: rect.h,
          background: theme.line,
          cursor: 'col-resize',
        }
      : {
          position: 'absolute',
          left: rect.x,
          top: rect.y + aH - GUTTER_SIZE / 2,
          width: rect.w,
          height: GUTTER_SIZE,
          background: theme.line,
          cursor: 'row-resize',
        };

  return (
    <>
      <TileTree node={node.a} rect={aRect} theme={theme} />
      <div style={gutterStyle}>
        <div
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: node.dir === 'v' ? 2 : 12,
            height: node.dir === 'v' ? 12 : 2,
            borderRadius: 1,
            background: theme.muted,
            opacity: 0.5,
          }}
        />
      </div>
      <TileTree node={node.b} rect={bRect} theme={theme} />
    </>
  );
};