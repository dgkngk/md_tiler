import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type { Theme } from './themes';

export function createThemeExtension(theme: Theme): Extension {
  return EditorView.theme({
    '&': {
      backgroundColor: theme.bg,
      color: theme.fg,
    },
    '.cm-content': {
      caretColor: theme.accent,
    },
    '.cm-cursor': {
      borderLeft: `2px solid ${theme.accent}`,
    },
    '.cm-selectionBackground': {
      background: theme.glowSoft,
    },
    '.cm-activeLine': {
      background: theme.glowSoft,
    },
    '.cm-gutters': {
      backgroundColor: theme.bg,
      color: theme.muted,
      borderRight: `1px solid ${theme.line}`,
    },
    '.cm-lineNumbers': {
      color: theme.muted,
    },
    '.cm-editor': {
      height: '100%',
    },
    '.cm-scroller': {
      overflow: 'auto',
      fontFamily: "'JetBrains Mono', monospace",
    },
  });
}