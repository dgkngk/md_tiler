import type { Extension } from '@codemirror/state';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { EditorView } from '@codemirror/view';
import type { Theme } from './themes';

export function createThemeExtension(theme: Theme, editorFont: string = 'JetBrains Mono'): Extension {
  const fontFamily = `"${editorFont}", monospace`;
  return [
    EditorView.theme({
      '&': {
        height: '100%',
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
      '.cm-scroller': {
        overflow: 'auto',
        fontFamily: fontFamily,
      },
      // Search panel
      '.cm-panels': {
        backgroundColor: theme.chrome,
        color: theme.fg,
        borderTop: `1px solid ${theme.line}`,
      },
      '.cm-panels label': {
        color: theme.fg,
      },
      '.cm-panels input[type="text"]': {
        backgroundColor: theme.bg,
        color: theme.fg,
        border: `1px solid ${theme.line}`,
        borderRadius: '3px',
        padding: '2px 6px',
        fontFamily: fontFamily,
        fontSize: '11px',
      },
      '.cm-panels input[type="checkbox"]': {
        accentColor: theme.accent,
      },
      // Find bar button text: always black for readability on default button bg
      '.cm-panels .cm-button': {
        color: '#000',
      },
      '.cm-textfield': {
        backgroundColor: theme.bg,
        color: theme.fg,
        border: `1px solid ${theme.line}`,
        borderRadius: '3px',
        padding: '2px 6px',
        fontSize: '11px',
      },
      '.cm-textfield::placeholder': {
        color: theme.muted,
      },
      '.cm-searchMatch': {
        backgroundColor: theme.glowSoft,
        outline: `1px solid ${theme.accent}`,
      },
      '.cm-searchMatch-selected': {
        backgroundColor: theme.accent,
        color: theme.bg,
      },
    }),
    syntaxHighlighting(
      HighlightStyle.define([
        { tag: tags.heading1, color: theme.accent, fontWeight: 'bold', fontSize: '1.4em' },
        { tag: tags.heading2, color: theme.accent, fontWeight: 'bold', fontSize: '1.2em' },
        { tag: tags.heading3, color: theme.accent, fontWeight: 'bold' },
        { tag: tags.heading4, color: theme.accent, fontWeight: 'bold' },
        { tag: tags.heading5, color: theme.accent },
        { tag: tags.heading6, color: theme.accent },
        { tag: tags.emphasis, fontStyle: 'italic' },
        { tag: tags.strong, fontWeight: 'bold' },
        { tag: tags.monospace, color: theme.sub, background: theme.tab, borderRadius: '3px', padding: '0 2px' },
        { tag: tags.link, color: theme.accent, textDecoration: 'underline' },
        { tag: tags.url, color: theme.accent, textDecoration: 'underline' },
        { tag: tags.processingInstruction, color: theme.muted, fontStyle: 'italic' },
        { tag: tags.contentSeparator, color: theme.line },
        { tag: tags.list, color: theme.accent },
        { tag: tags.quote, color: theme.muted, fontStyle: 'italic' },
        { tag: tags.strikethrough, textDecoration: 'line-through', color: theme.muted },
        { tag: tags.comment, color: theme.muted, fontStyle: 'italic' },
        { tag: tags.meta, color: theme.muted },
        { tag: tags.name, color: theme.fg },
        { tag: tags.attributeName, color: theme.sub },
        { tag: tags.attributeValue, color: theme.accent },
        { tag: tags.string, color: theme.sub },
      ]),
    ),
  ];
}
