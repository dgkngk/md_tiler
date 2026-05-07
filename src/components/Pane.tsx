import React from 'react';
import type { Rect } from '../lib/tree';
import type { Theme } from '../lib/themes';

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
}) => {
  const borderColor = focused ? theme.glow : theme.line;
  const borderWidth = focused ? 2 : 1.5;
  const boxShadow = focused
    ? `0 0 0 2px ${theme.glowSoft}, 0 0 14px ${theme.glowSoft}`
    : 'none';

  return (
    <div
      onMouseDown={onMouseDown}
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
      </div>
      {focused ? (
        <div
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
          }}
        >
          {label}
        </div>
      )}
    </div>
  );
};