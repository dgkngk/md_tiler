import React from 'react';
import type { Node as TreeNode, Rect, SplitPathPart } from '../lib/tree';
import type { Theme } from '../lib/themes';
import { Pane } from './Pane';
import { PlaceholderPane } from './PlaceholderPane';
import { EditorPane } from './EditorPane';
import { PreviewPane } from './PreviewPane';
import { TreePane } from './TreePane';
import { TerminalPane } from './TerminalPane';
import { useWorkspaceStore } from '../store/workspaceStore';
import { detectDropZone } from '../lib/dropZone';

export type TileTreeProps = {
  node: TreeNode;
  rect: Rect;
  theme: Theme;
  path?: SplitPathPart[];
};

const GUTTER_SIZE = 4;

export const TileTree: React.FC<TileTreeProps> = ({ node, rect, theme, path = [] }) => {
  const panes = useWorkspaceStore((s) => s.panes);
  const focusedPaneId = useWorkspaceStore((s) => s.focusedPaneId);
  const dirty = useWorkspaceStore((s) => s.dirty);
  const focus = useWorkspaceStore((s) => s.focus);
  const draggingFilePath = useWorkspaceStore((s) => s.draggingFilePath);
  const fileDropTarget = useWorkspaceStore((s) => s.fileDropTarget);
  const setFileDropTarget = useWorkspaceStore((s) => s.setFileDropTarget);
  const dropFileOnPane = useWorkspaceStore((s) => s.dropFileOnPane);
  const setSplitRatio = useWorkspaceStore((s) => s.setSplitRatio);
  const draggingPaneId = useWorkspaceStore((s) => s.draggingPaneId);
  const paneDropTarget = useWorkspaceStore((s) => s.paneDropTarget);
  const startPaneDrag = useWorkspaceStore((s) => s.startPaneDrag);
  const setPaneDropTarget = useWorkspaceStore((s) => s.setPaneDropTarget);
  const dropPaneOnPane = useWorkspaceStore((s) => s.dropPaneOnPane);

  if (node.kind === 'pane') {
    const pane = panes[node.paneId];
    const isFocused = focusedPaneId === node.paneId;
    const showDropZones = !!draggingFilePath && fileDropTarget?.paneId === node.paneId;

    const handleDragOver: React.DragEventHandler<HTMLDivElement> = (e) => {
      if (!draggingFilePath) return;
      e.preventDefault();
      const zone = detectDropZone(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
      if (fileDropTarget?.paneId !== node.paneId || fileDropTarget.zone !== zone) {
        setFileDropTarget({ paneId: node.paneId, zone });
      }
    };

    const handleDragLeave: React.DragEventHandler<HTMLDivElement> = (e) => {
      if (fileDropTarget?.paneId !== node.paneId) return;
      const next = e.relatedTarget as Node | null;
      if (next && e.currentTarget.contains(next)) return;
      setFileDropTarget(null);
    };

    const handleDrop: React.DragEventHandler<HTMLDivElement> = (e) => {
      if (!draggingFilePath) return;
      e.preventDefault();
      const zone = detectDropZone(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
      dropFileOnPane(node.paneId, zone);
    };

    const showPaneDropZones = !!draggingPaneId && paneDropTarget?.paneId === node.paneId && draggingPaneId !== node.paneId;

    const handlePaneDragOver: React.DragEventHandler<HTMLDivElement> = (e) => {
      if (!draggingPaneId || draggingPaneId === node.paneId) return;
      e.preventDefault();
      const zone = detectDropZone(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
      if (paneDropTarget?.paneId !== node.paneId || paneDropTarget.zone !== zone) {
        setPaneDropTarget({ paneId: node.paneId, zone });
      }
    };

    const handlePaneDragLeave: React.DragEventHandler<HTMLDivElement> = (e) => {
      if (!draggingPaneId) return;
      if (paneDropTarget?.paneId !== node.paneId) return;
      const next = e.relatedTarget as Node | null;
      if (next && e.currentTarget.contains(next)) return;
      setPaneDropTarget(null);
    };

    const handlePaneDrop: React.DragEventHandler<HTMLDivElement> = (e) => {
      if (!draggingPaneId) return;
      e.preventDefault();
      const zone = detectDropZone(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
      dropPaneOnPane(node.paneId, zone);
    };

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
        showDropZones={showDropZones}
        activeDropZone={showDropZones ? fileDropTarget?.zone ?? null : null}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        dragging={draggingPaneId === node.paneId}
        onPaneDragStart={(e) => {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', node.paneId);
          startPaneDrag(node.paneId);
        }}
        onPaneDragOver={handlePaneDragOver}
        onPaneDragLeave={handlePaneDragLeave}
        onPaneDrop={handlePaneDrop}
        showPaneDropZones={showPaneDropZones}
        activePaneDropZone={showPaneDropZones ? paneDropTarget?.zone ?? null : null}
      >
        {pane ? (
          pane.kind === 'editor' ? (
            <EditorPane paneId={node.paneId} theme={theme} />
          ) : pane.kind === 'preview' ? (
            <PreviewPane paneId={node.paneId} theme={theme} />
          ) : pane.kind === 'tree' ? (
            <TreePane paneId={node.paneId} theme={theme} />
          ) : pane.kind === 'terminal' ? (
            <TerminalPane paneId={node.paneId} theme={theme} />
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
      <TileTree node={node.a} rect={aRect} theme={theme} path={[...path, 'a']} />
      <div
        style={gutterStyle}
        onMouseDown={(e) => {
          e.preventDefault();
          const startPos = node.dir === 'v' ? e.clientX : e.clientY;
          const startRatio = node.ratio;
          const span = node.dir === 'v' ? rect.w : rect.h;
          if (span <= 0) return;

          const onMove = (evt: MouseEvent) => {
            const pos = node.dir === 'v' ? evt.clientX : evt.clientY;
            const delta = (pos - startPos) / span;
            setSplitRatio(path, startRatio + delta);
          };
          const onUp = () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
          };

          window.addEventListener('mousemove', onMove);
          window.addEventListener('mouseup', onUp);
        }}
      >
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
      <TileTree node={node.b} rect={bRect} theme={theme} path={[...path, 'b']} />
    </>
  );
};
