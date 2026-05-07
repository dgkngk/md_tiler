import React, { useEffect, useRef } from 'react';
import { EditorView } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { markdown } from '@codemirror/lang-markdown';
import { history, historyKeymap, defaultKeymap } from '@codemirror/commands';
import { keymap } from '@codemirror/view';
import { useWorkspaceStore } from '../store/workspaceStore';
import { createThemeExtension } from '../lib/codemirrorTheme';
import type { Theme } from '../lib/themes';

const DEFAULT_MARKDOWN = `# Hyprland Editor

A tiling **markdown** editor with live preview and split panes.

## Bindings

- \`Super + V\` — split vertical
- \`Super + H\` — split horizontal
- \`Super + Q\` — close pane

\`\`\`js
spawn("preview", { tile: true })
\`\`\``;

export type EditorPaneProps = {
  paneId: string;
  theme: Theme;
};

export const EditorPane: React.FC<EditorPaneProps> = ({ paneId, theme }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const store = useWorkspaceStore;

  useEffect(() => {
    if (!containerRef.current) return;

    const state = store.getState();
    const doc = state.contents[paneId] ?? DEFAULT_MARKDOWN;

    const updateListener = EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        store.getState().setContent(paneId, update.state.doc.toString());
      }
    });

    const view = new EditorView({
      state: EditorState.create({
        doc,
        extensions: [
          markdown(),
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          createThemeExtension(theme),
          EditorView.lineWrapping,
          updateListener,
        ],
      }),
      parent: containerRef.current,
    });

    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [paneId, theme]);

  return (
    <div
      ref={containerRef}
      style={{ height: '100%' }}
    />
  );
};
