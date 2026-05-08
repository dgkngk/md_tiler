import React from 'react';
import type { Rect } from '../lib/tree';
import type { Theme } from '../lib/themes';
import type { DropZone } from '../lib/dropZone';

export type PaneProps = {
  paneId: string;
  rect: Rect;
  focused: boolean;
  theme: Theme;
  children: React.ReactNode;
  label: string;
  dot?: boolean;
  badge?: string;
  onMouseDown?: () => void;
  showDropZones?: boolean;
  activeDropZone?: DropZone | null;
  onDragOver?: (e: React.DragEvent<HTMLDivElement>) => void;
  onDragLeave?: (e: React.DragEvent<HTMLDivElement>) => void;
  onDrop?: (e: React.DragEvent<HTMLDivElement>) => void;
  floating?: boolean;
  onFooterMouseDown?: (e: React.MouseEvent<HTMLDivElement>) => void;
  onResizeMouseDown?: (edge: 'left' | 'right' | 'top' | 'bottom', e: React.MouseEvent<HTMLDivElement>) => void;
  dragging?: boolean;
  onPaneDragStart?: (e: React.DragEvent<HTMLDivElement>) => void;
  onPaneDragOver?: (e: React.DragEvent<HTMLDivElement>) => void;
  onPaneDragLeave?: (e: React.DragEvent<HTMLDivElement>) => void;
  onPaneDrop?: (e: React.DragEvent<HTMLDivElement>) => void;
  showPaneDropZones?: boolean;
  activePaneDropZone?: DropZone | null;
};

export const Pane: React.FC<PaneProps> = ({
  rect,
  focused,
  theme,
  children,
  label,
  dot,
  badge,
  onMouseDown,
  showDropZones,
  activeDropZone,
  onDragOver,
  onDragLeave,
  onDrop,
  floating,
  onFooterMouseDown,
  onResizeMouseDown,
  dragging,
  onPaneDragStart,
  onPaneDragOver,
  onPaneDragLeave,
  onPaneDrop,
  showPaneDropZones,
  activePaneDropZone,
}) => {
  const borderColor = focused ? theme.glow : theme.line;
  const borderWidth = focused ? 2 : 1.5;
  const boxShadow = focused
    ? `0 0 0 2px ${theme.glowSoft}, 0 0 14px ${theme.glowSoft}`
    : 'none';

  return (
    <div
      onMouseDown={onMouseDown}
      onDragOver={(e) => { onPaneDragOver?.(e); onDragOver?.(e); }}
      onDragLeave={(e) => { onPaneDragLeave?.(e); onDragLeave?.(e); }}
      onDrop={(e) => { onPaneDrop?.(e); onDrop?.(e); }}
      style={{
        position: 'absolute',
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: rect.h,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        border: `${borderWidth}px solid ${borderColor}`,
        boxShadow,
        background: theme.bg,
        borderRadius: 4,
      }}
    >
      <div style={{ flex: 1, overflow: 'hidden', position: 'relative' }}>
        {children}
        {(showDropZones || showPaneDropZones) && (() => {
          const activeZone = showPaneDropZones ? activePaneDropZone : activeDropZone;
          return (
            <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 30 }}>
              <DropHint theme={theme} active={activeZone === 'top'} style={{ top: 0, left: 0, right: 0, height: '32%' }} />
              <DropHint theme={theme} active={activeZone === 'right'} style={{ top: 0, right: 0, bottom: 0, width: '32%' }} />
              <DropHint theme={theme} active={activeZone === 'bottom'} style={{ left: 0, right: 0, bottom: 0, height: '32%' }} />
              <DropHint theme={theme} active={activeZone === 'left'} style={{ top: 0, left: 0, bottom: 0, width: '32%' }} />
              <DropHint theme={theme} active={activeZone === 'center'} style={{ top: '34%', left: '34%', width: '32%', height: '32%' }} />
            </div>
          );
        })()}
        {floating && onResizeMouseDown && (
          <>
            <ResizeHandle edge="left" onMouseDown={(e) => onResizeMouseDown('left', e)} />
            <ResizeHandle edge="right" onMouseDown={(e) => onResizeMouseDown('right', e)} />
            <ResizeHandle edge="top" onMouseDown={(e) => onResizeMouseDown('top', e)} />
            <ResizeHandle edge="bottom" onMouseDown={(e) => onResizeMouseDown('bottom', e)} />
          </>
        )}
      </div>
      {focused ? (
        <div
          onMouseDown={onFooterMouseDown}
          draggable={!!onPaneDragStart}
          onDragStart={onPaneDragStart}
          style={{
            height: 22,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '0 8px',
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 10,
            color: theme.fg,
            background: theme.glowSoft,
            borderTop: `1px solid ${theme.line}`,
            cursor: floating ? 'move' : 'grab',
            opacity: dragging ? 0.5 : 1,
          }}
        >
          {dot && (
            <span style={{ color: theme.accent, fontSize: 10 }}>●</span>
          )}
          <span style={{ color: theme.accent }}>{label}</span>
          {badge && (
            <span style={{ color: theme.muted, fontSize: 9 }}>{badge}</span>
          )}
        </div>
      ) : (
        <div
          onMouseDown={onFooterMouseDown}
          draggable={!!onPaneDragStart}
          onDragStart={onPaneDragStart}
          style={{
            position: 'absolute',
            bottom: 4,
            right: 6,
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 9,
            color: theme.muted,
            background: theme.chrome,
            padding: '2px 6px',
            borderRadius: 99,
            opacity: 0.55,
            cursor: floating ? 'move' : 'default',
          }}
        >
          {label}
        </div>
      )}
    </div>
  );
};

const DropHint: React.FC<{
  theme: Theme;
  active: boolean;
  style: React.CSSProperties;
}> = ({ theme, active, style }) => (
  <div
    style={{
      position: 'absolute',
      border: `1.5px solid ${active ? theme.accent : theme.line}`,
      background: active ? theme.glowSoft : 'transparent',
      transition: 'background 80ms linear, border-color 80ms linear',
      ...style,
    }}
  />
);

const ResizeHandle: React.FC<{
  edge: 'left' | 'right' | 'top' | 'bottom';
  onMouseDown: (e: React.MouseEvent<HTMLDivElement>) => void;
}> = ({ edge, onMouseDown }) => {
  const style: React.CSSProperties =
    edge === 'left'
      ? { left: -3, top: 0, bottom: 0, width: 8, cursor: 'ew-resize' }
      : edge === 'right'
        ? { right: -3, top: 0, bottom: 0, width: 8, cursor: 'ew-resize' }
        : edge === 'top'
          ? { top: -3, left: 0, right: 0, height: 8, cursor: 'ns-resize' }
          : { bottom: -3, left: 0, right: 0, height: 8, cursor: 'ns-resize' };

  return <div onMouseDown={onMouseDown} style={{ position: 'absolute', zIndex: 40, ...style }} />;
};
