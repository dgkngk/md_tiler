import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { listen } from '@tauri-apps/api/event';
import { invoke } from '@tauri-apps/api/core';
import { useWorkspaceStore } from '../store/workspaceStore';
import type { Theme } from '../lib/themes';
import { readFile } from '../lib/tauriFs';

export type PreviewPaneProps = {
  paneId: string;
  theme: Theme;
};

export const PreviewPane: React.FC<PreviewPaneProps> = ({ paneId, theme }) => {
  const panes = useWorkspaceStore((s) => s.panes);
  const contents = useWorkspaceStore((s) => s.contents);
  const openFilePaths = useWorkspaceStore((s) => s.openFilePaths);
  const setPreviewTarget = useWorkspaceStore((s) => s.setPreviewTarget);
  const previewFont = useWorkspaceStore((s) => s.fonts.preview);
  const focusedPaneId = useWorkspaceStore((s) => s.focusedPaneId);

  const pane = panes[paneId];
  const targetPaneId = pane?.target;
  const filePath = pane?.filePath;
  const targetExists = targetPaneId != null && panes[targetPaneId]?.kind === 'editor';

  // Find any live editor for this file path (preferred: explicit target;
  // fallback: any editor pane that has this file open)
  const liveEditorPaneId = useMemo(() => {
    if (targetExists && targetPaneId) return targetPaneId;
    if (!filePath) return null;
    for (const [pid, p] of Object.entries(openFilePaths)) {
      if (p === filePath && panes[pid]?.kind === 'editor') return pid;
    }
    return null;
  }, [targetExists, targetPaneId, filePath, openFilePaths, panes]);

  // Content priority: live editor content > file on disk > empty
  const editorContent = liveEditorPaneId ? contents[liveEditorPaneId] ?? '' : '';
  const [fileContent, setFileContent] = useState('');
  const content = editorContent || fileContent;

  // Read file from disk when filePath changes and no editor target
  useEffect(() => {
    if (!filePath) return;
    if (editorContent) return; // editor has live content, skip file read
    let cancelled = false;
    (async () => {
      try {
        const text = await readFile(filePath);
        if (!cancelled) setFileContent(text);
      } catch {
        if (!cancelled) setFileContent('');
      }
    })();
    return () => { cancelled = true; };
  }, [filePath, !editorContent]);

  // Watch file for changes when no live editor
  useEffect(() => {
    if (!filePath) return;

    let unlisten: (() => void) | undefined;
    let cancelled = false;

    (async () => {
      try {
        await invoke('watch_file', { path: filePath });
      } catch (e) {
        console.error('Failed to watch file:', e);
        return;
      }

      const unsub = await listen<{ watched: string; changed: string }>('file-changed', (event) => {
        if (event.payload.watched === filePath && !cancelled) {
          // Read from CRDT manager (which already loaded the new content)
          invoke<string>('crdt_get_content', { path: filePath }).then((text) => {
            if (!cancelled) setFileContent(text);
          }).catch(() => {
            // Fallback: read file directly if CRDT not loaded
            readFile(filePath).then((text) => {
              if (!cancelled) setFileContent(text);
            }).catch(() => {});
          });
        }
      });

      if (cancelled) {
        unsub();
        return;
      }
      unlisten = unsub;
    })();

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [filePath]);

  const [showPicker, setShowPicker] = useState(false);

  // Find state
  const [findVisible, setFindVisible] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findIndex, setFindIndex] = useState(0);
  const [matchCount, setMatchCount] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);

  // Auto-focus inner content div when this pane is focused in the tile tree
  useEffect(() => {
    if (focusedPaneId === paneId && contentRef.current) {
      contentRef.current.focus();
    }
  }, [focusedPaneId, paneId]);

  // Track when rendered HTML changes so the highlight effect knows to re-run
  const [renderedVersion, setRenderedVersion] = useState(0);

  // Debounced markdown rendering — sets innerHTML manually so React never
  // touches it and imperatively-added <mark> elements survive re-renders.
  // Renders from `content` (editor live > file on disk), independent of editor existence.
  useEffect(() => {
    const timeout = setTimeout(() => {
      const html = marked.parse(content) as string;
      const sanitized = DOMPurify.sanitize(html);
      if (contentRef.current) {
        contentRef.current.innerHTML = sanitized;
      }
      setRenderedVersion((v) => v + 1);
    }, 80);
    return () => clearTimeout(timeout);
  }, [content]);

  // Imperative: style the active match and scroll to it
  const navigateToMatch = useCallback((index: number) => {
    const el = contentRef.current;
    if (!el) return;
    const marks = el.querySelectorAll<HTMLElement>('mark[data-find-match]');
    if (marks.length === 0) return;

    const idx = Math.max(0, Math.min(index, marks.length - 1));

    // Reset all marks to inactive style
    marks.forEach((m) => {
      m.style.backgroundColor = theme.glowSoft;
      m.style.outline = `1px solid ${theme.accent}`;
      m.style.color = theme.fg;
    });

    // Style active mark
    const active = marks[idx];
    active.style.backgroundColor = theme.accent;
    active.style.outline = `2px solid ${theme.accent}`;
    active.style.color = theme.bg;

    // Scroll to active mark
    const scrollEl = contentRef.current;
    if (scrollEl) {
      const cRect = scrollEl.getBoundingClientRect();
      const aRect = active.getBoundingClientRect();
      const targetTop = scrollEl.scrollTop + (aRect.top - cRect.top) - scrollEl.clientHeight / 2 + aRect.height / 2;
      scrollEl.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    }
  }, [theme]);

  // Highlight search matches after content render
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;

    // Clear previous highlights
    el.querySelectorAll<HTMLElement>('mark[data-find-match]').forEach((mark) => {
      const parent = mark.parentNode;
      if (parent) {
        while (mark.firstChild) {
          parent.insertBefore(mark.firstChild, mark);
        }
        parent.removeChild(mark);
        parent.normalize();
      }
    });

    if (!findQuery) {
      setMatchCount(0);
      setFindIndex(0);
      return;
    }

    // Delay until after the browser has painted the new innerHTML
    const timer = setTimeout(() => {
      const lower = findQuery.toLowerCase();
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
        acceptNode: (node) => {
          if (!node.textContent) return NodeFilter.FILTER_REJECT;
          const p = node.parentElement;
          if (!p || p.nodeName === 'SCRIPT' || p.nodeName === 'STYLE' || p.nodeName === 'MARK') {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        },
      });

      const ranges: Range[] = [];
      let node: Text | null;
      while ((node = walker.nextNode() as Text | null)) {
        const text = node.textContent ?? '';
        const lowerText = text.toLowerCase();
        let idx = 0;
        while ((idx = lowerText.indexOf(lower, idx)) !== -1) {
          const range = document.createRange();
          range.setStart(node, idx);
          range.setEnd(node, idx + findQuery.length);
          ranges.push(range);
          idx += findQuery.length;
        }
      }

      let applied = 0;
      for (const range of ranges) {
        const mark = document.createElement('mark');
        mark.dataset.findMatch = 'true';
        mark.style.backgroundColor = theme.glowSoft;
        mark.style.outline = `1px solid ${theme.accent}`;
        mark.style.color = theme.fg;
        mark.style.borderRadius = '2px';
        try {
          range.surroundContents(mark);
          applied += 1;
        } catch {
          // ignore partial node overlap
        }
      }

      setMatchCount(applied);
      setFindIndex(0);

      if (applied > 0) {
        navigateToMatch(0);
      }
    }, 0);

    return () => clearTimeout(timer);
  }, [findQuery, renderedVersion, theme, navigateToMatch]);

  // Navigation handlers — fully imperative
  const goToNext = useCallback(() => {
    if (matchCount === 0) return;
    setFindIndex((prev) => {
      const next = (prev + 1) % matchCount;
      // Use setTimeout so navigateToMatch runs after React commits the state update
      // (ensures matchCount is current and DOM is stable)
      navigateToMatch(next);
      return next;
    });
  }, [matchCount, navigateToMatch]);

  const goToPrev = useCallback(() => {
    if (matchCount === 0) return;
    setFindIndex((prev) => {
      const next = (prev - 1 + matchCount) % matchCount;
      navigateToMatch(next);
      return next;
    });
  }, [matchCount, navigateToMatch]);

  // Ctrl+F handler
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        e.stopPropagation();
        setFindVisible(true);
        setTimeout(() => findInputRef.current?.focus(), 0);
        return;
      }
      if (e.key === 'Escape' && findVisible) {
        e.preventDefault();
        e.stopPropagation();
        setFindVisible(false);
        setFindQuery('');
        setFindIndex(0);
        return;
      }
      if (e.key === 'Enter' && findVisible) {
        e.preventDefault();
        goToNext();
        return;
      }
      if (e.key === 'F3' && findVisible) {
        e.preventDefault();
        if (e.shiftKey) {
          goToPrev();
        } else {
          goToNext();
        }
        return;
      }
    },
    [findVisible, goToNext, goToPrev],
  );

  // Scoped CSS for this preview pane
  const scopeClass = `preview-scope-${paneId}`;
  const scopedCss = useMemo(() => `
    .${scopeClass} {
      font-family: "${previewFont}", 'Inter', sans-serif;
      font-size: 12px;
      line-height: 1.5;
      color: ${theme.fg};
      padding: 14px 18px;
      height: 100%;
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
  `, [scopeClass, theme, previewFont]);

  // No source at all — neither editor target nor file path
  if (!targetExists && !filePath) {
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
        No source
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
    <div ref={containerRef} className={scopeClass} style={{ display: 'flex', flexDirection: 'column' }}>
      <style>{scopedCss}</style>

      {/* Find bar — pinned top-right, doesn't scroll */}
      {findVisible && (
        <div style={{ textAlign: 'right', flexShrink: 0, marginBottom: 4 }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '4px 8px',
              background: theme.chrome,
              border: `1px solid ${theme.line}`,
              borderRadius: 6,
              boxShadow: `0 2px 8px rgba(0,0,0,0.25)`,
            }}
          >
          <input
            ref={findInputRef}
            type="text"
            value={findQuery}
            placeholder="Find…"
            onChange={(e) => {
              setFindQuery(e.target.value);
              setFindIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                goToNext();
              }
              if (e.key === 'Escape') {
                e.preventDefault();
                setFindVisible(false);
                setFindQuery('');
                setFindIndex(0);
              }
            }}
            style={{
              width: 140,
              border: `1px solid ${theme.line}`,
              borderRadius: 3,
              padding: '2px 6px',
              background: theme.bg,
              color: theme.fg,
              fontSize: 11,
              fontFamily: "'JetBrains Mono', monospace",
            }}
          />
          <span style={{ fontSize: 10, color: theme.muted, minWidth: 36, textAlign: 'center' }}>
            {matchCount > 0 ? `${findIndex + 1}/${matchCount}` : '0/0'}
          </span>
          <button
            onClick={goToPrev}
            disabled={matchCount === 0}
            title="Previous (Shift+F3)"
            style={{
              border: 'none',
              background: 'none',
              color: matchCount > 0 ? theme.fg : theme.muted,
              cursor: matchCount > 0 ? 'pointer' : 'default',
              fontSize: 12,
              padding: '0 2px',
            }}
          >
            ▴
          </button>
          <button
            onClick={goToNext}
            disabled={matchCount === 0}
            title="Next (Enter / F3)"
            style={{
              border: 'none',
              background: 'none',
              color: matchCount > 0 ? theme.fg : theme.muted,
              cursor: matchCount > 0 ? 'pointer' : 'default',
              fontSize: 12,
              padding: '0 2px',
            }}
          >
            ▾
          </button>
          <button
            onClick={() => {
              setFindVisible(false);
              setFindQuery('');
              setFindIndex(0);
            }}
            title="Close (Esc)"
            style={{
              border: 'none',
              background: 'none',
              color: theme.muted,
              cursor: 'pointer',
              fontSize: 12,
              padding: '0 2px',
            }}
          >
            ✕
          </button>
        </div>
        </div>
      )}

      {/* Content area — scrolls */}
      <div
        ref={contentRef}
        style={{ flex: 1, overflow: 'auto', outline: 'none' }}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
      />
    </div>
  );
};
