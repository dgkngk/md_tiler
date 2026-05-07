import React, { useState, useEffect, useMemo } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { useWorkspaceStore } from '../store/workspaceStore';
import type { Theme } from '../lib/themes';

export type PreviewPaneProps = {
  paneId: string;
  theme: Theme;
};

export const PreviewPane: React.FC<PreviewPaneProps> = ({ paneId, theme }) => {
  const panes = useWorkspaceStore((s) => s.panes);
  const contents = useWorkspaceStore((s) => s.contents);
  const setPreviewTarget = useWorkspaceStore((s) => s.setPreviewTarget);

  const pane = panes[paneId];
  const targetPaneId = pane?.target;
  const targetExists = targetPaneId != null && panes[targetPaneId]?.kind === 'editor';

  const content = targetExists ? contents[targetPaneId] ?? '' : '';

  const [renderedHtml, setRenderedHtml] = useState('');
  const [showPicker, setShowPicker] = useState(false);

  // Debounced markdown rendering
  useEffect(() => {
    if (!targetExists) {
      setRenderedHtml('');
      return;
    }
    const timeout = setTimeout(() => {
      const html = marked.parse(content) as string;
      setRenderedHtml(DOMPurify.sanitize(html));
    }, 80);
    return () => clearTimeout(timeout);
  }, [content, targetExists]);

  // Scoped CSS for this preview pane
  const scopeClass = `preview-scope-${paneId}`;
  const scopedCss = useMemo(() => `
    .${scopeClass} {
      font-family: 'Inter', sans-serif;
      font-size: 12px;
      line-height: 1.5;
      color: ${theme.fg};
      padding: 14px 18px;
      height: 100%;
      overflow: auto;
    }
    .${scopeClass} h1 {
      font-family: 'Caveat', cursive;
      font-weight: 700;
      font-size: 28px;
      color: ${theme.accent};
      margin: 0 0 6px;
    }
    .${scopeClass} h2 {
      font-family: 'Caveat', cursive;
      font-weight: 700;
      font-size: 20px;
      margin: 14px 0 6px;
    }
    .${scopeClass} p {
      margin: 0 0 10px;
    }
    .${scopeClass} ul,
    .${scopeClass} ol {
      padding-left: 18px;
      margin: 0 0 10px;
    }
    .${scopeClass} li {
      margin-bottom: 4px;
    }
    .${scopeClass} code {
      background: ${theme.tab};
      padding: 0 4px;
      border-radius: 3px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 10px;
    }
    .${scopeClass} pre {
      background: ${theme.tab};
      padding: 8px;
      border-radius: 3px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 10px;
      margin: 0;
      border-left: 2px solid ${theme.accent};
      overflow: auto;
    }
    .${scopeClass} pre code {
      background: none;
      padding: 0;
    }
    .${scopeClass} blockquote {
      border-left: 2px solid ${theme.line};
      margin: 0;
      padding-left: 12px;
      color: ${theme.muted};
    }
    .${scopeClass} a {
      color: ${theme.accent};
    }
  `, [scopeClass, theme]);

  // No source editor case
  if (!targetExists) {
    const editorPanes = Object.values(panes).filter((p) => p.kind === 'editor');

    return (
      <div
        style={{
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          color: theme.muted,
          fontFamily: "'Inter', sans-serif",
          fontSize: 12,
          position: 'relative',
        }}
      >
        <style>{scopedCss}</style>
        No source editor
        <button
          onClick={() => setShowPicker(!showPicker)}
          style={{
            marginTop: 8,
            background: theme.tab,
            color: theme.fg,
            border: `1px solid ${theme.line}`,
            borderRadius: 4,
            padding: '4px 10px',
            cursor: 'pointer',
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 10,
          }}
        >
          Pick source
        </button>
        {showPicker && editorPanes.length > 0 && (
          <div
            style={{
              position: 'absolute',
              top: '50%',
              marginTop: 36,
              background: theme.chrome,
              border: `1px solid ${theme.line}`,
              borderRadius: 4,
              padding: 4,
              zIndex: 10,
            }}
          >
            {editorPanes.map((ep) => (
              <button
                key={ep.id}
                onClick={() => {
                  setPreviewTarget(paneId, ep.id);
                  setShowPicker(false);
                }}
                style={{
                  display: 'block',
                  width: '100%',
                  background: 'none',
                  border: 'none',
                  color: theme.fg,
                  padding: '4px 12px',
                  cursor: 'pointer',
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 10,
                  textAlign: 'left',
                }}
              >
                {ep.id}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={scopeClass}>
      <style>{scopedCss}</style>
      <div dangerouslySetInnerHTML={{ __html: renderedHtml }} />
    </div>
  );
};
