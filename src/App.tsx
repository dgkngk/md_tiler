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
import { TerminalPane } from './components/TerminalPane';
import { SettingsPane } from './components/SettingsPane';
import { detectDropZone } from './lib/dropZone';
import { layoutRects } from './lib/tree';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { listen } from '@tauri-apps/api/event';
import { exit } from '@tauri-apps/plugin-process';
import './App.css';

function App() {
  const theme = useWorkspaceStore((s) => THEMES[s.theme]);
  const tiled = useWorkspaceStore((s) => s.tiled);
  const floating = useWorkspaceStore((s) => s.floating);
  const panes = useWorkspaceStore((s) => s.panes);
  const dirty = useWorkspaceStore((s) => s.dirty);
  const focusedPaneId = useWorkspaceStore((s) => s.focusedPaneId);
  const showWelcome = useWorkspaceStore((s) => s.showWelcome);
  const showSettings = useWorkspaceStore((s) => s.showSettings);
  const fonts = useWorkspaceStore((s) => s.fonts);
  const draggingFilePath = useWorkspaceStore((s) => s.draggingFilePath);
  const fileDropTarget = useWorkspaceStore((s) => s.fileDropTarget);
  const draggingPaneId = useWorkspaceStore((s) => s.draggingPaneId);
  const paneDropTarget = useWorkspaceStore((s) => s.paneDropTarget);
  const startPaneDrag = useWorkspaceStore((s) => s.startPaneDrag);
  const clearPaneDrag = useWorkspaceStore((s) => s.clearPaneDrag);
  const setPaneDropTarget = useWorkspaceStore((s) => s.setPaneDropTarget);
  const dropPaneOnPane = useWorkspaceStore((s) => s.dropPaneOnPane);

  const spawn = useWorkspaceStore((s) => s.spawn);
  const close = useWorkspaceStore((s) => s.close);
  const moveFocus = useWorkspaceStore((s) => s.moveFocus);
  const swapFocus = useWorkspaceStore((s) => s.swapFocus);
  const resizeFocus = useWorkspaceStore((s) => s.resizeFocus);
  const floatPane = useWorkspaceStore((s) => s.floatPane);
  const tilePane = useWorkspaceStore((s) => s.tilePane);
  const toggleTree = useWorkspaceStore((s) => s.toggleTree);
  const cycleTheme = useWorkspaceStore((s) => s.cycleTheme);
  const toggleSettings = useWorkspaceStore((s) => s.toggleSettings);
  const openWorkspace = useWorkspaceStore((s) => s.openWorkspace);
  const openSingleFile = useWorkspaceStore((s) => s.openSingleFile);
  const newFile = useWorkspaceStore((s) => s.newFile);
  const save = useWorkspaceStore((s) => s.save);
  const focus = useWorkspaceStore((s) => s.focus);
  const nextPane = useWorkspaceStore((s) => s.nextPane);
  const setFileDropTarget = useWorkspaceStore((s) => s.setFileDropTarget);
  const dropFileOnPane = useWorkspaceStore((s) => s.dropFileOnPane);
  const moveFloatingPane = useWorkspaceStore((s) => s.moveFloatingPane);
  const resizeFloatingPane = useWorkspaceStore((s) => s.resizeFloatingPane);
  const activeWorkspaceIndex = useWorkspaceStore((s) => s.activeWorkspaceIndex);
  const workspaceCount = useWorkspaceStore((s) => s.workspaces.length);
  const switchWorkspace = useWorkspaceStore((s) => s.switchWorkspace);
  const closeWorkspace = useWorkspaceStore((s) => s.closeWorkspace);
  const loadPreferences = useWorkspaceStore((s) => s.loadPreferences);

  const [windowSize, setWindowSize] = useState({
    w: window.innerWidth,
    h: window.innerHeight,
  });

  const forceSplitDirRef = useRef<'h' | 'v' | null>(null);
  const floatDragRef = useRef<
    | {
        mode: 'move' | 'resize';
        paneId: string;
        edge?: 'left' | 'right' | 'top' | 'bottom';
        startX: number;
        startY: number;
        startRect: { x: number; y: number; w: number; h: number };
      }
    | null
  >(null);

  const findNearestTilePane = useCallback((paneId: string) => {
    if (!tiled) return undefined;
    const fp = floating.find((f) => f.paneId === paneId);
    if (!fp) return undefined;

    const statusBarHeight = 22;
    const rects = layoutRects(tiled, {
      x: 0,
      y: 0,
      w: windowSize.w,
      h: windowSize.h - statusBarHeight,
    });

    const cx = fp.x + fp.w / 2;
    const cy = fp.y + fp.h / 2;

    let bestContained: string | undefined;
    let bestContainedDist = Infinity;
    let bestNearest: string | undefined;
    let bestNearestDist = Infinity;

    for (const [id, r] of rects) {
      const contains = cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h;
      if (contains) {
        const rcx = r.x + r.w / 2;
        const rcy = r.y + r.h / 2;
        const dist = Math.hypot(rcx - cx, rcy - cy);
        if (dist < bestContainedDist) {
          bestContainedDist = dist;
          bestContained = id;
        }
      }

      const rcx = r.x + r.w / 2;
      const rcy = r.y + r.h / 2;
      const dist = Math.hypot(rcx - cx, rcy - cy);
      if (!bestNearest || dist < bestNearestDist) {
        bestNearestDist = dist;
        bestNearest = id;
      }
    }

    return bestContained ?? bestNearest;
  }, [tiled, floating, windowSize.w, windowSize.h]);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const drag = floatDragRef.current;
      if (!drag) return;

      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;

      if (drag.mode === 'move') {
        moveFloatingPane(drag.paneId, drag.startRect.x + dx, drag.startRect.y + dy);
        return;
      }

      if (drag.mode === 'resize') {
        let { x, y, w, h } = drag.startRect;
        const minW = 220;
        const minH = 140;
        if (drag.edge === 'left') {
          const maxX = drag.startRect.x + drag.startRect.w - minW;
          x = Math.min(drag.startRect.x + dx, maxX);
          w = drag.startRect.w - (x - drag.startRect.x);
        }
        if (drag.edge === 'right') {
          w = Math.max(minW, drag.startRect.w + dx);
        }
        if (drag.edge === 'top') {
          const maxY = drag.startRect.y + drag.startRect.h - minH;
          y = Math.min(drag.startRect.y + dy, maxY);
          h = drag.startRect.h - (y - drag.startRect.y);
        }
        if (drag.edge === 'bottom') {
          h = Math.max(minH, drag.startRect.h + dy);
        }
        resizeFloatingPane(drag.paneId, { x, y, w, h });
      }
    };

    const onUp = () => {
      floatDragRef.current = null;
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [moveFloatingPane, resizeFloatingPane]);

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
        // Clear pane drag state
        const state = useWorkspaceStore.getState();
        if (state.draggingPaneId) {
          state.clearPaneDrag();
        }
        // Tile floating pane on Escape
        if (focusedPaneId && floating.some((f) => f.paneId === focusedPaneId)) {
          tilePane(focusedPaneId, findNearestTilePane(focusedPaneId));
        }
        return;
      }

      if (!super_) return;

      // ── Workspace switching ──
      if (e.key === '[') {
        e.preventDefault();
        e.stopImmediatePropagation();
        switchWorkspace((activeWorkspaceIndex - 1 + workspaceCount) % workspaceCount);
        return;
      }
      if (e.key === ']') {
        e.preventDefault();
        e.stopImmediatePropagation();
        switchWorkspace((activeWorkspaceIndex + 1) % workspaceCount);
        return;
      }
      if (e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        e.stopImmediatePropagation();
        closeWorkspace();
        return;
      }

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
        case 'h': // move focus left (or pass-through to editor for replace)
          if (focusedPaneId && panes[focusedPaneId]?.kind === 'editor') return; // let CodeMirror handle Ctrl+H replace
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
          if (!focusedPaneId) return;
          if (floating.some((f) => f.paneId === focusedPaneId)) {
            tilePane(focusedPaneId, findNearestTilePane(focusedPaneId));
          } else {
            floatPane(focusedPaneId);
          }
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
        case ',': // toggle settings
          e.preventDefault();
          e.stopImmediatePropagation();
          toggleSettings();
          return;
        case 'tab': // next pane
          e.preventDefault();
          e.stopImmediatePropagation();
          nextPane();
          return;
      }
    },
    [spawn, close, moveFocus, swapFocus, resizeFocus, floatPane, tilePane, findNearestTilePane, toggleTree, cycleTheme, toggleSettings, openWorkspace, openSingleFile, newFile, save, focusedPaneId, floating, panes, nextPane, switchWorkspace, closeWorkspace, activeWorkspaceIndex, workspaceCount],
  );

  useEffect(() => {
    // Capture phase intercepts events BEFORE browser defaults
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [handleKeyDown]);

  // Persist workspace state on window close
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    getCurrentWebviewWindow().onCloseRequested(async (event) => {
      // Must prevent default — otherwise Tauri closes the window
      // before the async persist completes, crashing in a destroyed context
      event.preventDefault();
      try {
        await useWorkspaceStore.getState().forcePersist();
      } catch (e) {
        console.error('Failed to persist on close:', e);
      }
      // Use exit(0) instead of destroy() — destroy() bypasses ExitRequested
      // and leaves the app process alive on Linux
      await exit(0);
    }).then((fn) => { unlisten = fn; });

    return () => { unlisten?.(); };
  }, []);

  useEffect(() => {
    loadPreferences();
  }, [loadPreferences]);

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    (async () => {
      unlisten = await listen<string>('menu-action', (event) => {
        const action = event.payload;
        switch (action) {
          case 'open-workspace': openWorkspace(); break;
          case 'open-file': openSingleFile(); break;
          case 'new-file': newFile(); break;
          case 'save': save(); break;
          case 'toggle-tree': toggleTree(); break;
          case 'toggle-settings': toggleSettings(); break;
          case 'cycle-theme': cycleTheme(); break;
          case 'find': {
            if (focusedPaneId) focus(focusedPaneId);
            break;
          }
        }
      });
    })();
    return () => { unlisten?.(); };
  }, [openWorkspace, openSingleFile, newFile, save, toggleTree, toggleSettings, cycleTheme, focusedPaneId, focus]);

  useEffect(() => {
    const onDragEnd = () => {
      clearPaneDrag();
    };
    window.addEventListener('dragend', onDragEnd);
    return () => window.removeEventListener('dragend', onDragEnd);
  }, [clearPaneDrag]);

  if (showWelcome) {
    return <WelcomePane theme={theme} onOpenFolder={openWorkspace} onNewFile={newFile} />;
  }

  const statusBarHeight = 22;
  const treeRect = { x: 0, y: 0, w: windowSize.w, h: windowSize.h - statusBarHeight };

  const uiFontFamily = `"${fonts.ui}", "Inter", sans-serif`;

  return (
    <div
      style={{
        position: 'relative',
        width: '100vw',
        height: '100vh',
        overflow: 'hidden',
        background: theme.bg,
        fontFamily: uiFontFamily,
      }}
    >
      {showSettings && <SettingsPane theme={theme} />}
      {tiled && <TileTree node={tiled} rect={treeRect} theme={theme} />}
      {floating.map((fp) => {
        const pane = panes[fp.paneId];
        const isFocused = focusedPaneId === fp.paneId;
        const showDropZones = !!draggingFilePath && fileDropTarget?.paneId === fp.paneId;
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
            floating
            onFooterMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              focus(fp.paneId);
              floatDragRef.current = {
                mode: 'move',
                paneId: fp.paneId,
                startX: e.clientX,
                startY: e.clientY,
                startRect: { x: fp.x, y: fp.y, w: fp.w, h: fp.h },
              };
            }}
            onResizeMouseDown={(edge, e) => {
              e.preventDefault();
              e.stopPropagation();
              focus(fp.paneId);
              floatDragRef.current = {
                mode: 'resize',
                paneId: fp.paneId,
                edge,
                startX: e.clientX,
                startY: e.clientY,
                startRect: { x: fp.x, y: fp.y, w: fp.w, h: fp.h },
              };
            }}
            showDropZones={showDropZones}
            activeDropZone={showDropZones ? fileDropTarget?.zone ?? null : null}
            onDragOver={(e) => {
              if (!draggingFilePath) return;
              e.preventDefault();
              const zone = detectDropZone(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
              if (fileDropTarget?.paneId !== fp.paneId || fileDropTarget.zone !== zone) {
                setFileDropTarget({ paneId: fp.paneId, zone });
              }
            }}
            onDragLeave={(e) => {
              if (fileDropTarget?.paneId !== fp.paneId) return;
              const next = e.relatedTarget as Node | null;
              if (next && e.currentTarget.contains(next)) return;
              setFileDropTarget(null);
            }}
            onDrop={(e) => {
              if (!draggingFilePath) return;
              e.preventDefault();
              const zone = detectDropZone(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
              dropFileOnPane(fp.paneId, zone);
            }}
            dragging={draggingPaneId === fp.paneId}
            onPaneDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', fp.paneId);
              startPaneDrag(fp.paneId);
            }}
            onPaneDragOver={(e) => {
              if (!draggingPaneId || draggingPaneId === fp.paneId) return;
              e.preventDefault();
              const zone = detectDropZone(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
              if (paneDropTarget?.paneId !== fp.paneId || paneDropTarget.zone !== zone) {
                setPaneDropTarget({ paneId: fp.paneId, zone });
              }
            }}
            onPaneDragLeave={(e) => {
              if (!draggingPaneId) return;
              if (paneDropTarget?.paneId !== fp.paneId) return;
              const next = e.relatedTarget as Node | null;
              if (next && e.currentTarget.contains(next)) return;
              setPaneDropTarget(null);
            }}
            onPaneDrop={(e) => {
              if (!draggingPaneId) return;
              e.preventDefault();
              const zone = detectDropZone(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
              dropPaneOnPane(fp.paneId, zone);
            }}
            showPaneDropZones={!!draggingPaneId && paneDropTarget?.paneId === fp.paneId && draggingPaneId !== fp.paneId}
            activePaneDropZone={!!draggingPaneId && paneDropTarget?.paneId === fp.paneId ? paneDropTarget?.zone ?? null : null}
          >
            {pane ? (
              pane.kind === 'editor' ? (
                <EditorPane paneId={fp.paneId} theme={theme} />
              ) : pane.kind === 'preview' ? (
                <PreviewPane paneId={fp.paneId} theme={theme} />
              ) : pane.kind === 'tree' ? (
                <TreePane paneId={fp.paneId} theme={theme} />
              ) : pane.kind === 'terminal' ? (
                <TerminalPane paneId={fp.paneId} theme={theme} />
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
