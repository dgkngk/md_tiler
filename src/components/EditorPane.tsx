import React, { useEffect, useRef } from 'react';
import { EditorView, keymap } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { markdown } from '@codemirror/lang-markdown';
import { history, historyKeymap, defaultKeymap } from '@codemirror/commands';
import { search, searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { listen } from '@tauri-apps/api/event';
import { invoke } from '@tauri-apps/api/core';
import { useWorkspaceStore } from '../store/workspaceStore';
import { createThemeExtension } from '../lib/codemirrorTheme';
import { readFile } from '../lib/tauriFs';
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
  const editorFont = useWorkspaceStore((s) => s.fonts.editor);
  const openFilePaths = useWorkspaceStore((s) => s.openFilePaths);

  useEffect(() => {
    if (!containerRef.current) return;

    const state = store.getState();
    const doc = state.contents[paneId] ?? DEFAULT_MARKDOWN;

    const updateListener = EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        store.getState().setContent(paneId, update.state.doc.toString());
      }
    });

    const currentFont = store.getState().fonts.editor;

    const view = new EditorView({
      state: EditorState.create({
        doc,
        extensions: [
          markdown(),
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap]),
          search({ top: false }),
          highlightSelectionMatches(),
          createThemeExtension(theme, currentFont),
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
  }, [paneId, theme, editorFont]);

  useEffect(() => {
    const filePath = openFilePaths[paneId];
    if (!filePath) return;

    invoke('watch_file', { path: filePath });

    const unlistenPromise = listen('file-changed', async (event) => {
      const payload = event.payload as { path: string };
      if (payload.path !== filePath) return;

      const state = store.getState();
      if (state.dirty[paneId]) return;

      let text: string;
      try {
        text = await invoke<string>('crdt_get_content', { path: filePath });
      } catch {
        text = await readFile(filePath);
      }

      const view = viewRef.current;
      if (!view) return;

      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: text },
      });
      state.setContent(paneId, text);
      store.setState({
        dirty: { ...store.getState().dirty, [paneId]: false },
      });
    });

    return () => {
      unlistenPromise.then((unlisten) => unlisten());
    };
  }, [paneId, openFilePaths]);

  return (
    <div
      ref={containerRef}
      style={{ height: '100%' }}
    />
  );
};
