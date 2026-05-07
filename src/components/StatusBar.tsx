import React from 'react';
import type { Theme } from '../lib/themes';
import { useWorkspaceStore } from '../store/workspaceStore';
import { collectPaneIds } from '../lib/tree';

export type StatusBarProps = {
  theme: Theme;
};

export const StatusBar: React.FC<StatusBarProps> = ({ theme }) => {
  const tiled = useWorkspaceStore((s) => s.tiled);
  const focusedPaneId = useWorkspaceStore((s) => s.focusedPaneId);
  const panes = useWorkspaceStore((s) => s.panes);

  const paneCount = tiled ? collectPaneIds(tiled).length : 0;
  const layoutLabel = paneCount === 0 ? 'welcome' : `${paneCount}·pane`;

  const focusedPane = focusedPaneId ? panes[focusedPaneId] : null;
  const fileName = focusedPane
    ? focusedPane.kind === 'editor'
      ? focusedPane.target ?? 'untitled.md'
      : focusedPane.kind
    : '';

  return (
    <div
      style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        width: '100%',
        height: 22,
        background: theme.chrome,
        borderTop: `1px solid ${theme.line}`,
        display: 'flex',
        alignItems: 'center',
        padding: '0 8px',
        gap: 12,
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 10,
        color: theme.muted,
        zIndex: 100,
      }}
    >
      {/* Workspace pills */}
      <div style={{ display: 'flex', gap: 3 }}>
        {[1, 2, 3, 4].map((n) => (
          <span
            key={n}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 14,
              height: 14,
              borderRadius: 2,
              background: n === 1 ? theme.accent : theme.line,
              color: n === 1 ? theme.bg : theme.muted,
              fontSize: 9,
              fontWeight: 600,
            }}
          >
            {n}
          </span>
        ))}
      </div>

      {/* Layout label */}
      <span>{layoutLabel}</span>

      {/* Encoding */}
      <span>UTF-8</span>

      {/* Focused file */}
      {focusedPane && (
        <span style={{ color: theme.accent, display: 'flex', alignItems: 'center', gap: 4 }}>
          {focusedPane.kind === 'editor' && <span>●</span>}
          {fileName}
        </span>
      )}
    </div>
  );
};