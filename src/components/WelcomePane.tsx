import React from 'react';
import type { Theme } from '../lib/themes';

export type WelcomePaneProps = {
  theme: Theme;
  onOpenFolder: () => void;
  onNewFile: () => void;
};

export const WelcomePane: React.FC<WelcomePaneProps> = ({ theme, onOpenFolder, onNewFile }) => {
  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: theme.bg,
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 16,
        }}
      >
        <div
          style={{
            fontFamily: "'Caveat', cursive",
            fontWeight: 700,
            fontSize: 36,
            color: theme.accent,
            marginBottom: 8,
          }}
        >
          Markdown Tiler
        </div>
        <div
          style={{
            fontFamily: "'Inter', sans-serif",
            fontSize: 13,
            color: theme.muted,
            marginBottom: 16,
          }}
        >
          Keyboard-driven tiling markdown editor
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <button
            onClick={onOpenFolder}
            style={{
              fontFamily: "'Inter', sans-serif",
              fontSize: 14,
              fontWeight: 600,
              padding: '12px 28px',
              border: `1.5px solid ${theme.accent}`,
              borderRadius: 8,
              background: theme.accent,
              color: theme.bg,
              cursor: 'pointer',
            }}
          >
            Open folder
          </button>
          <button
            onClick={onNewFile}
            style={{
              fontFamily: "'Inter', sans-serif",
              fontSize: 14,
              fontWeight: 600,
              padding: '12px 28px',
              border: `1.5px solid ${theme.line}`,
              borderRadius: 8,
              background: 'transparent',
              color: theme.fg,
              cursor: 'pointer',
            }}
          >
            New file
          </button>
        </div>
        <div
          style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 10,
            color: theme.muted,
            marginTop: 24,
            opacity: 0.6,
          }}
        >
          Super+O open · Super+N new · Alt+T theme
        </div>
      </div>
    </div>
  );
};