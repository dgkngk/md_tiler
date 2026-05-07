import React from 'react';
import type { PaneKind } from '../store/workspaceStore';
import type { Theme } from '../lib/themes';

export type PlaceholderPaneProps = {
  kind: PaneKind;
  theme: Theme;
};

export const PlaceholderPane: React.FC<PlaceholderPaneProps> = ({ kind, theme }) => {
  switch (kind) {
    case 'terminal':
      return <TerminalPlaceholder theme={theme} />;
    case 'tree':
      return <TreePlaceholder theme={theme} />;
    default:
      return null;
  }
};

const TerminalPlaceholder: React.FC<{ theme: Theme }> = ({ theme }) => (
  <div
    style={{
      padding: '8px 12px',
      fontFamily: "'JetBrains Mono', monospace",
      fontSize: 11,
      lineHeight: 1.6,
      color: theme.fg,
      height: '100%',
      overflow: 'hidden',
    }}
  >
    <div>
      <span style={{ color: '#a6e3a1' }}>~/notes</span>{' '}
      <span style={{ color: theme.accent }}>$</span>{' '}
      <span style={{ color: theme.fg }}>ls *.md</span>
    </div>
    <div style={{ color: theme.muted }}>
      readme.md&nbsp;&nbsp;&nbsp;todo.md&nbsp;&nbsp;&nbsp;notes.md
    </div>
    <div>
      <span style={{ color: '#a6e3a1' }}>~/notes</span>{' '}
      <span style={{ color: theme.accent }}>$</span>{' '}
      <span style={{ display: 'inline-block', width: 7, height: 13, background: theme.fg, animation: 'blink 1s steps(2) infinite', verticalAlign: 'text-bottom' }} />
    </div>
  </div>
);

const TreePlaceholder: React.FC<{ theme: Theme }> = ({ theme }) => (
  <div
    style={{
      padding: '8px 0',
      fontFamily: "'JetBrains Mono', monospace",
      fontSize: 11,
      lineHeight: 1.8,
      color: theme.fg,
      height: '100%',
      overflow: 'hidden',
    }}
  >
    <div style={{ padding: '0 12px', color: theme.muted, fontWeight: 500, fontSize: 10, marginBottom: 4 }}>
      EXPLORER
    </div>
    <div style={{ padding: '0 12px', color: theme.sub }}>
      <span style={{ marginRight: 4 }}>▾</span> notes
    </div>
    <div
      style={{
        padding: '0 12px 0 28px',
        background: theme.glowSoft,
        borderLeft: `2px solid ${theme.accent}`,
        color: theme.accent,
      }}
    >
      readme.md
    </div>
    <div style={{ padding: '0 12px 0 28px', color: theme.muted }}>
      todo.md
    </div>
    <div style={{ padding: '0 12px 0 28px', color: theme.muted }}>
      notes.md
    </div>
    <div style={{ padding: '0 12px', color: theme.sub }}>
      <span style={{ marginRight: 4 }}>▸</span> assets
    </div>
    <div style={{ padding: '0 12px', color: theme.muted }}>
      <span style={{ marginRight: 4 }}>▸</span> src
    </div>
  </div>
);