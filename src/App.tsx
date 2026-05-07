import { useEffect, useState, useCallback, useRef } from 'react';
import { useWorkspaceStore } from './store/workspaceStore';
import { THEMES } from './lib/themes';
import { TileTree } from './components/TileTree';
import { WelcomePane } from './components/WelcomePane';
import { StatusBar } from './components/StatusBar';
import { Pane } from './components/Pane';
import { PlaceholderPane } from './components/PlaceholderPane';
import { EditorPane } from './components/EditorPane';
import { PreviewPane } from './components/PreviewPane';
import { TreePane } from './components/TreePane';
import './App.css';

function App() {
  const theme = useWorkspaceStore((s) => THEMES[s.theme]);
  const tiled = useWorkspaceStore((s) => s.tiled);
  const floating = useWorkspaceStore((s) => s.floating);
  const panes = useWorkspaceStore((s) => s.panes);
  const dirty = useWorkspaceStore((s) => s.dirty);
  const focusedPaneId = useWorkspaceStore((s) => s.focusedPaneId);
  const showWelcome = useWorkspaceStore((s) => s.showWelcome);

  const spawn = useWorkspaceStore((s) => s.spawn);
  const close = useWorkspaceStore((s) => s.close);
  const moveFocus = useWorkspaceStore((s) => s.moveFocus);
  const swapFocus = useWorkspaceStore((s) => s.swapFocus);
  const resizeFocus = useWorkspaceStore((s) => s.resizeFocus);
  const toggleFloat = useWorkspaceStore((s) => s.toggleFloat);
  const toggleTree = useWorkspaceStore((s) => s.toggleTree);
  const cycleTheme = useWorkspaceStore((s) => s.cycleTheme);
  const openWorkspace = useWorkspaceStore((s) => s.openWorkspace);
  const openSingleFile = useWorkspaceStore((s) => s.openSingleFile);
  const newFile = useWorkspaceStore((s) => s.newFile);
  const save = useWorkspaceStore((s) => s.save);
  const focus = useWorkspaceStore((s) => s.focus);
  const nextPane = useWorkspaceStore((s) => s.nextPane);
  const undo = useWorkspaceStore((s) => s.undo);
  const redo = useWorkspaceStore((s) => s.redo);

  const [windowSize, setWindowSize] = useState({
    w: window.innerWidth,
    h: window.innerHeight,
  });

  const forceSplitDirRef = useRef<'h' | 'v' | null>(null);

  useEffect(() => {
    const handleResize = () => {
      setWindowSize({ w: window.innerWidth, h: window.innerHeight });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      // Dev-mode modifiers:
      //   Ctrl/Cmd  = Super (closest to OS Cmd/Super)
      //   Alt       = Super fallback (browsers block Ctrl+T/P/N/Q)
      //   Alt+T     = cycle theme (reserved, does NOT act as Super)
      const isSuper = e.metaKey || e.ctrlKey;
      const isAltSuper = e.altKey && e.key.toLowerCase() !== 't';
      const super_ = isSuper || isAltSuper;

      // Alt+T: cycle theme (always works)
      if (e.altKey && (e.key === 't' || e.key === 'T')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        cycleTheme();
        return;
      }

      // Escape: clear modal state
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }

      if (!super_) return;

      const key = e.key.toLowerCase();

      // ── Super+Shift combos ──
      if (e.shiftKey) {
        switch (key) {
          case 'o': // open single file
            e.preventDefault();
            e.stopImmediatePropagation();
            openSingleFile();
            return;
          case 'h':
            e.preventDefault();
            e.stopImmediatePropagation();
            swapFocus('left');
            return;
          case 'j':
            e.preventDefault();
            e.stopImmediatePropagation();
            swapFocus('down');
            return;
          case 'k':
            e.preventDefault();
            e.stopImmediatePropagation();
            swapFocus('up');
            return;
          case 'l':
            e.preventDefault();
            e.stopImmediatePropagation();
            swapFocus('right');
            return;
          case 'z': // redo (Super+Shift+Z)
            e.preventDefault();
            e.stopImmediatePropagation();
            redo();
            return;
        }
        return;
      }

      // ── Super+Ctrl combos (resize) ──
      // In dev mode: Ctrl is already Super, so "Super+Ctrl" means both modifiers.
      // We detect this as Ctrl+Alt (since Alt is our Super fallback) or meta+ctrl.
      const isResizeMod = (e.ctrlKey && e.altKey) || (e.metaKey && e.ctrlKey);
      if (isResizeMod) {
        switch (key) {
          case 'h':
            e.preventDefault();
            e.stopImmediatePropagation();
            resizeFocus('left', 0.05);
            return;
          case 'j':
            e.preventDefault();
            e.stopImmediatePropagation();
            resizeFocus('down', 0.05);
            return;
          case 'k':
            e.preventDefault();
            e.stopImmediatePropagation();
            resizeFocus('up', 0.05);
            return;
          case 'l':
            e.preventDefault();
            e.stopImmediatePropagation();
            resizeFocus('right', 0.05);
            return;
        }
        return;
      }

      // ── Plain Super combos ──
      switch (key) {
        case 'enter': // spawn editor
          e.preventDefault();
          e.stopImmediatePropagation();
          spawn('editor', forceSplitDirRef.current ? { dir: forceSplitDirRef.current } : undefined);
          forceSplitDirRef.current = null;
          return;
        case 't': // spawn terminal
          e.preventDefault();
          e.stopImmediatePropagation();
          spawn('terminal', forceSplitDirRef.current ? { dir: forceSplitDirRef.current } : undefined);
          forceSplitDirRef.current = null;
          return;
        case 'p': // spawn preview
          e.preventDefault();
          e.stopImmediatePropagation();
          spawn('preview', forceSplitDirRef.current ? { dir: forceSplitDirRef.current } : undefined);
          forceSplitDirRef.current = null;
          return;
        case 'b': // toggle tree
          e.preventDefault();
          e.stopImmediatePropagation();
          toggleTree();
          return;
        case 'v': // force vertical split
          e.preventDefault();
          e.stopImmediatePropagation();
          forceSplitDirRef.current = 'v';
          return;
        case 'h': // move focus left
          e.preventDefault();
          e.stopImmediatePropagation();
          moveFocus('left');
          return;
        case 'j': // move focus down
          e.preventDefault();
          e.stopImmediatePropagation();
          moveFocus('down');
          return;
        case 'k': // move focus up
          e.preventDefault();
          e.stopImmediatePropagation();
          moveFocus('up');
          return;
        case 'l': // move focus right
          e.preventDefault();
          e.stopImmediatePropagation();
          moveFocus('right');
          return;
        case 'q': // close focused pane
          e.preventDefault();
          e.stopImmediatePropagation();
          if (focusedPaneId) close(focusedPaneId);
          return;
        case ' ': // toggle floating
          e.preventDefault();
          e.stopImmediatePropagation();
          toggleFloat();
          return;
        case 'f': // maximize (no-op)
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        case 'o': // open workspace
          e.preventDefault();
          e.stopImmediatePropagation();
          openWorkspace();
          return;
        case 'n': // new file
          e.preventDefault();
          e.stopImmediatePropagation();
          newFile();
          return;
        case 's': // save
          e.preventDefault();
          e.stopImmediatePropagation();
          save();
          return;
        case ',': // cycle theme
          e.preventDefault();
          e.stopImmediatePropagation();
          cycleTheme();
          return;
        case 'tab': // next pane
          e.preventDefault();
          e.stopImmediatePropagation();
          nextPane();
          return;
        case 'z': // undo
          e.preventDefault();
          e.stopImmediatePropagation();
          undo();
          return;
        case 'y': // redo (alternative)
          e.preventDefault();
          e.stopImmediatePropagation();
          redo();
          return;
      }
    },
    [spawn, close, moveFocus, swapFocus, resizeFocus, toggleFloat, toggleTree, cycleTheme, openWorkspace, openSingleFile, newFile, save, focusedPaneId, nextPane, undo, redo],
  );

  useEffect(() => {
    // Capture phase intercepts events BEFORE browser defaults
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [handleKeyDown]);

  if (showWelcome) {
    return <WelcomePane theme={theme} onOpenFolder={openWorkspace} onNewFile={newFile} />;
  }

  const statusBarHeight = 22;
  const treeRect = { x: 0, y: 0, w: windowSize.w, h: windowSize.h - statusBarHeight };

  return (
    <div
      style={{
        position: 'relative',
        width: '100vw',
        height: '100vh',
        overflow: 'hidden',
        background: theme.bg,
      }}
    >
      {tiled && <TileTree node={tiled} rect={treeRect} theme={theme} />}
      {floating.map((fp) => {
        const pane = panes[fp.paneId];
        const isFocused = focusedPaneId === fp.paneId;
        return (
          <Pane
            key={fp.paneId}
            paneId={fp.paneId}
            rect={{ x: fp.x, y: fp.y, w: fp.w, h: fp.h }}
            focused={isFocused}
            theme={theme}
            label={pane ? `${pane.kind}` : fp.paneId}
            dot={pane?.kind === 'editor' && !!dirty[fp.paneId]}
            badge={pane?.kind}
            onMouseDown={() => focus(fp.paneId)}
          >
            {pane ? (
              pane.kind === 'editor' ? (
                <EditorPane paneId={fp.paneId} theme={theme} />
              ) : pane.kind === 'preview' ? (
                <PreviewPane paneId={fp.paneId} theme={theme} />
              ) : pane.kind === 'tree' ? (
                <TreePane paneId={fp.paneId} theme={theme} />
              ) : (
                <PlaceholderPane kind={pane.kind} theme={theme} />
              )
            ) : null}
          </Pane>
        );
      })}
      <StatusBar theme={theme} />
    </div>
  );
}

export default App;