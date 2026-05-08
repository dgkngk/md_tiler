import React, { useState, useEffect, useRef, useCallback } from 'react';
import type { Theme, ThemeId } from '../lib/themes';
import { type FontEntry, type FontSettings, listFonts, isMonospace } from '../lib/fonts';
import { useWorkspaceStore } from '../store/workspaceStore';

export type SettingsPaneProps = {
  theme: Theme;
};

const FONT_SLOTS: { key: keyof FontSettings; label: string; category: 'monospace' | 'sans' }[] = [
  { key: 'ui', label: 'UI', category: 'sans' },
  { key: 'editor', label: 'Editor', category: 'monospace' },
  { key: 'preview', label: 'Preview', category: 'sans' },
  { key: 'terminal', label: 'Terminal', category: 'monospace' },
];

export const SettingsPane: React.FC<SettingsPaneProps> = ({ theme }) => {
  const fonts = useWorkspaceStore((s) => s.fonts);
  const setFont = useWorkspaceStore((s) => s.setFont);
  const toggleSettings = useWorkspaceStore((s) => s.toggleSettings);
  const cycleTheme = useWorkspaceStore((s) => s.cycleTheme);
  const currentTheme = useWorkspaceStore((s) => s.theme);

  const [allFonts, setAllFonts] = useState<FontEntry[]>([]);

  useEffect(() => {
    listFonts().then(setAllFonts);
  }, []);

  const monoFonts = allFonts.filter((f) => isMonospace(f.family));
  const monoSet = new Set(monoFonts.map((f) => f.family));

  // Sort: monospace first, then alpha. Show ALL fonts in every dropdown so
  // Nerd Fonts (which often lack "mono" keyword) appear in editor/terminal.
  const sortedFonts = [...allFonts].sort((a, b) => {
    const aMono = monoSet.has(a.family);
    const bMono = monoSet.has(b.family);
    if (aMono !== bMono) return aMono ? -1 : 1;
    return a.family.toLowerCase().localeCompare(b.family.toLowerCase());
  });

  const themeOrder: ThemeId[] = ['paper', 'catppuccin', 'gruvbox', 'nord'];

  return (
    <div
      onMouseDown={(e) => e.stopPropagation()}
      style={{
        position: 'absolute',
        top: 10,
        right: 10,
        zIndex: 100,
        minWidth: 340,
        background: theme.chrome,
        border: `1px solid ${theme.line}`,
        borderRadius: 8,
        padding: 16,
        fontFamily: "'Inter', sans-serif",
        fontSize: 12,
        color: theme.fg,
        boxShadow: `0 4px 24px rgba(0,0,0,0.3)`,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <span style={{ fontWeight: 600, fontSize: 13 }}>Settings</span>
        <button
          onClick={toggleSettings}
          style={{
            background: 'none',
            border: 'none',
            color: theme.muted,
            cursor: 'pointer',
            fontSize: 14,
            padding: '0 4px',
          }}
        >
          ✕
        </button>
      </div>

      {/* Theme */}
      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 10, color: theme.muted, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 1 }}>
          Theme
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {themeOrder.map((t) => (
            <button
              key={t}
              onClick={cycleTheme}
              style={{
                padding: '4px 10px',
                border: `1px solid ${currentTheme === t ? theme.accent : theme.line}`,
                borderRadius: 4,
                background: currentTheme === t ? theme.glowSoft : 'transparent',
                color: currentTheme === t ? theme.accent : theme.muted,
                cursor: 'pointer',
                fontSize: 11,
                fontFamily: "'Inter', sans-serif",
              }}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Fonts */}
      {FONT_SLOTS.map((slot) => {
        const current = fonts[slot.key];
        return (
          <div key={slot.key} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <span style={{ width: 56, fontSize: 10, color: theme.muted, textTransform: 'uppercase', letterSpacing: 1 }}>
              {slot.label}
            </span>
            <FontSelect
              theme={theme}
              options={sortedFonts}
              value={current}
              onChange={(family) => setFont(slot.key, family)}
            />
          </div>
        );
      })}

      <div style={{ marginTop: 8, fontSize: 10, color: theme.muted }}>
        Cycle theme: Alt+T · Close: Super+,
      </div>
    </div>
  );
};

// ── Custom dropdown (native <select> <option> ignores inline styles on most OS) ──

const FontSelect: React.FC<{
  theme: Theme;
  options: FontEntry[];
  value: string;
  onChange: (family: string) => void;
}> = ({ theme, options, value, onChange }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        close();
      }
    };
    window.addEventListener('mousedown', handler);
    return () => window.removeEventListener('mousedown', handler);
  }, [open, close]);

  useEffect(() => {
    if (!open || !listRef.current || options.length === 0) return;
    const idx = options.findIndex((o) => o.family === value);
    if (idx >= 0) {
      const child = listRef.current.children[idx] as HTMLElement | undefined;
      child?.scrollIntoView({ block: 'nearest' });
    }
  }, [open, options, value]);

  return (
    <div ref={containerRef} style={{ position: 'relative', flex: 1 }}>
      <button
        onClick={() => setOpen(!open)}
        style={{
          width: '100%',
          textAlign: 'left',
          padding: '4px 8px',
          border: `1px solid ${theme.line}`,
          borderRadius: 4,
          background: theme.chrome,
          color: theme.fg,
          fontSize: 11,
          fontFamily: "'Inter', sans-serif",
          cursor: 'pointer',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <span>{value}</span>
        <span style={{ color: theme.muted }}>{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div
          ref={listRef}
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            maxHeight: 200,
            overflow: 'auto',
            background: theme.chrome,
            border: `1px solid ${theme.line}`,
            borderRadius: 4,
            marginTop: 2,
            zIndex: 200,
            boxShadow: `0 4px 12px rgba(0,0,0,0.35)`,
          }}
        >
          {options.map((f) => (
            <button
              key={f.family}
              onClick={() => {
                onChange(f.family);
                close();
              }}
              style={{
                display: 'block',
                width: '100%',
                textAlign: 'left',
                padding: '3px 8px',
                border: 'none',
                background: f.family === value ? theme.glowSoft : 'transparent',
                color: f.family === value ? theme.accent : theme.fg,
                fontSize: 11,
                fontFamily: "'Inter', sans-serif",
                cursor: 'pointer',
              }}
            >
              {f.family}
            </button>
          ))}
          {options.length === 0 && (
            <div style={{ padding: '6px 8px', color: theme.muted, fontSize: 10 }}>Loading fonts…</div>
          )}
        </div>
      )}
    </div>
  );
};
