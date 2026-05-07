import { create } from 'zustand';
import { type Node, splitLeaf, closePane, focusNeighbor, swapPanes, resizePane, collectPaneIds, layoutRects } from '../lib/tree';
import { type ThemeId } from '../lib/themes';
import { readFile, writeFile, pickFolder, pickFile } from '../lib/tauriFs';

export type PaneKind = 'editor' | 'preview' | 'terminal' | 'tree';

export type Pane = {
  id: string;
  kind: PaneKind;
  target?: string;
};

export type FloatingPane = {
  paneId: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type HistoryState = {
  tiled: Node | null;
  floating: FloatingPane[];
  panes: Record<string, Pane>;
  contents: Record<string, string>;
  dirty: Record<string, boolean>;
  openFilePaths: Record<string, string>;
  focusedPaneId: string | null;
  workspacePath: string | null;
  nextPaneNum: number;
  nextUntitledNum: number;
  showWelcome: boolean;
};

export type Workspace = {
  theme: ThemeId;
  tiled: Node | null;
  floating: FloatingPane[];
  panes: Record<string, Pane>;
  contents: Record<string, string>;
  dirty: Record<string, boolean>;
  focusedPaneId: string | null;
  showWelcome: boolean;
  nextPaneNum: number;
  workspacePath: string | null;
  openFilePaths: Record<string, string>;
  nextUntitledNum: number;
  history: HistoryState[];
  historyIndex: number;
};

export type WorkspaceActions = {
  spawn: (kind: PaneKind, opts?: { dir?: 'h' | 'v'; target?: string }) => void;
  close: (paneId: string) => void;
  split: (paneId: string, dir: 'h' | 'v', kind: PaneKind) => void;
  focus: (paneId: string) => void;
  moveFocus: (dir: 'left' | 'right' | 'up' | 'down') => void;
  swapFocus: (dir: 'left' | 'right' | 'up' | 'down') => void;
  resizeFocus: (dir: 'left' | 'right' | 'up' | 'down', delta: number) => void;
  floatPane: (paneId?: string) => void;
  tilePane: (paneId?: string) => void;
  toggleFloat: (paneId?: string) => void;
  toggleTree: () => void;
  setTheme: (t: ThemeId) => void;
  cycleTheme: () => void;
  openWorkspace: () => void;
  openSingleFile: () => void;
  newFile: () => void;
  save: () => void;
  nextPane: () => void;
  setContent: (paneId: string, content: string) => void;
  setPreviewTarget: (previewPaneId: string, editorPaneId: string) => void;
  setWorkspacePath: (path: string | null) => void;
  openFile: (path: string, opts?: { paneId?: string }) => void;
  loadWorkspace: (path: string) => void;
  undo: () => void;
  redo: () => void;
};

const THEME_ORDER: ThemeId[] = ['paper', 'catppuccin', 'gruvbox'];

const DEFAULT_EDITOR_CONTENT = `# Hyprland Editor

A tiling **markdown** editor with live preview and split panes.

## Bindings

- \`Super + V\` — split vertical
- \`Super + H\` — split horizontal
- \`Super + Q\` — close pane

\`\`\`js
spawn("preview", { tile: true })
\`\`\``;

function autoDir(tiled: Node | null, focusedPaneId: string | null): 'h' | 'v' {
  if (!tiled || !focusedPaneId) return 'v';
  const rects = layoutRects(tiled, { x: 0, y: 0, w: 10000, h: 10000 });
  const rect = rects.get(focusedPaneId);
  if (!rect) return 'v';
  return rect.w >= rect.h ? 'v' : 'h';
}

function snapshot(state: Workspace & WorkspaceActions): HistoryState {
  return {
    tiled: state.tiled,
    floating: state.floating,
    panes: state.panes,
    contents: state.contents,
    dirty: state.dirty,
    openFilePaths: state.openFilePaths,
    focusedPaneId: state.focusedPaneId,
    workspacePath: state.workspacePath,
    nextPaneNum: state.nextPaneNum,
    nextUntitledNum: state.nextUntitledNum,
    showWelcome: state.showWelcome,
  };
}

export const useWorkspaceStore = create<Workspace & WorkspaceActions>((set, get) => {
  function pushHistory() {
    const state = get();
    const snap = snapshot(state);
    const { history, historyIndex } = state;
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push(snap);
    if (newHistory.length > 50) {
      newHistory.shift();
    }
    const newIndex = newHistory.length - 1;
    set({ history: newHistory, historyIndex: newIndex });
  }

  return {
  theme: 'paper',
  tiled: null,
  floating: [],
  panes: {},
  contents: {},
  dirty: {},
  focusedPaneId: null,
  showWelcome: true,
  nextPaneNum: 1,
  workspacePath: null,
  openFilePaths: {},
  nextUntitledNum: 1,
  history: [],
  historyIndex: -1,

  spawn: (kind, opts) => {
    const state = get();
    let { tiled, panes, focusedPaneId, nextPaneNum, showWelcome, contents, dirty } = state;

    // Close welcome first
    if (showWelcome) {
      showWelcome = false;
    }

    const paneId = `p${nextPaneNum}`;
    nextPaneNum += 1;

    let target: string | undefined;
    if (kind === 'preview') {
      if (opts?.target) {
        target = opts.target;
      } else if (focusedPaneId) {
        const focusedPane = panes[focusedPaneId];
        if (focusedPane?.kind === 'editor') {
          target = focusedPaneId;
        }
      }
    }

    const newPane: Pane = { id: paneId, kind, target };
    panes = { ...panes, [paneId]: newPane };

    // Tree panes don't need content/dirty
    if (kind === 'editor') {
      contents = { ...contents, [paneId]: DEFAULT_EDITOR_CONTENT };
      dirty = { ...dirty, [paneId]: false };
    }

    if (tiled === null) {
      tiled = { kind: 'pane', paneId };
    } else {
      const splitTarget = focusedPaneId || collectPaneIds(tiled)[0];
      const dir = opts?.dir ?? autoDir(tiled, focusedPaneId);
      tiled = splitLeaf(tiled, splitTarget, dir, paneId);
    }

    focusedPaneId = paneId;

    set({ tiled, panes, contents, dirty, focusedPaneId, nextPaneNum, showWelcome });
    pushHistory();
  },

  close: (paneId) => {
    const state = get();
    let { tiled, floating, panes, focusedPaneId } = state;

    // Remove from panes map
    const newPanes = { ...panes };
    delete newPanes[paneId];

    // Clean up content and dirty tracking
    const newContents = { ...state.contents };
    delete newContents[paneId];
    const newDirty = { ...state.dirty };
    delete newDirty[paneId];

    // Clean up openFilePaths
    const newOpenFilePaths = { ...state.openFilePaths };
    delete newOpenFilePaths[paneId];

    // Check if it's floating
    const floatingIdx = floating.findIndex((f) => f.paneId === paneId);
    if (floatingIdx >= 0) {
      floating = floating.filter((f) => f.paneId !== paneId);
    } else if (tiled) {
      tiled = closePane(tiled, paneId);
    }

    // Refocus
    if (focusedPaneId === paneId) {
      const allIds = tiled ? collectPaneIds(tiled) : [];
      const floatingIds = floating.map((f) => f.paneId);
      const remaining = [...allIds, ...floatingIds];
      focusedPaneId = remaining.length > 0 ? remaining[0] : null;
    }

    const showWelcome = Object.keys(newPanes).length === 0;

    set({
      tiled,
      floating,
      panes: newPanes,
      contents: newContents,
      dirty: newDirty,
      openFilePaths: newOpenFilePaths,
      focusedPaneId,
      showWelcome,
    });
    pushHistory();
  },

  split: (paneId, dir, kind) => {
    const state = get();
    const { panes, nextPaneNum } = state;
    const newPaneId = `p${nextPaneNum}`;
    const newPane: Pane = { id: newPaneId, kind };
    const newPanes = { ...panes, [newPaneId]: newPane };

    let tiled = state.tiled;
    if (!tiled) return;

    tiled = splitLeaf(tiled, paneId, dir, newPaneId);

    set({
      tiled,
      panes: newPanes,
      focusedPaneId: newPaneId,
      nextPaneNum: nextPaneNum + 1,
    });
    pushHistory();
  },

  focus: (paneId) => {
    set({ focusedPaneId: paneId });
  },

  moveFocus: (dir) => {
    const state = get();
    const { tiled, focusedPaneId, floating } = state;
    if (!focusedPaneId) return;

    if (tiled) {
      const neighbor = focusNeighbor(tiled, focusedPaneId, dir);
      if (neighbor) {
        set({ focusedPaneId: neighbor });
      }
    } else if (floating.length > 0) {
      // Cycle floating panes
      const idx = floating.findIndex((f) => f.paneId === focusedPaneId);
      const nextIdx = (idx + 1) % floating.length;
      set({ focusedPaneId: floating[nextIdx].paneId });
    }
  },

  swapFocus: (dir) => {
    const state = get();
    const { tiled, focusedPaneId } = state;
    if (!tiled || !focusedPaneId) return;

    const neighbor = focusNeighbor(tiled, focusedPaneId, dir);
    if (neighbor) {
      set({ tiled: swapPanes(tiled, focusedPaneId, neighbor) });
      pushHistory();
    }
  },

  resizeFocus: (dir, delta) => {
    const state = get();
    const { tiled, focusedPaneId } = state;
    if (!tiled || !focusedPaneId) return;

    set({ tiled: resizePane(tiled, focusedPaneId, dir, delta) });
    pushHistory();
  },

  floatPane: (paneId) => {
    const state = get();
    let { tiled, floating, focusedPaneId } = state;
    const pid = paneId ?? focusedPaneId;
    if (!pid) return;

    if (tiled) {
      const newTiled = closePane(tiled, pid);
      // Calculate centered 60%x60% position
      floating = [
        ...floating,
        { paneId: pid, x: 200, y: 100, w: 600, h: 400 },
      ];
      tiled = newTiled;
      focusedPaneId = pid;
    }

    set({ tiled, floating, focusedPaneId });
    pushHistory();
  },

  tilePane: (paneId) => {
    const state = get();
    let { tiled, floating, focusedPaneId } = state;
    const pid = paneId ?? focusedPaneId;
    if (!pid) return;

    // Remove from floating
    const floatEntry = floating.find((f) => f.paneId === pid);
    if (!floatEntry) return;
    floating = floating.filter((f) => f.paneId !== pid);

    if (tiled === null) {
      tiled = { kind: 'pane', paneId: pid };
    } else {
      const splitTarget = focusedPaneId || collectPaneIds(tiled)[0];
      const dir = autoDir(tiled, focusedPaneId);
      tiled = splitLeaf(tiled, splitTarget, dir, pid);
    }

    focusedPaneId = pid;
    set({ tiled, floating, focusedPaneId });
    pushHistory();
  },

  toggleFloat: (paneId) => {
    const state = get();
    const pid = paneId ?? state.focusedPaneId;
    if (!pid) return;

    const isFloating = state.floating.some((f) => f.paneId === pid);
    if (isFloating) {
      state.tilePane(pid);
    } else {
      state.floatPane(pid);
    }
  },

  toggleTree: () => {
    const state = get();
    const treePaneId = Object.values(state.panes).find((p) => p.kind === 'tree')?.id;
    if (treePaneId) {
      state.close(treePaneId);
    } else {
      state.spawn('tree');
    }
  },

  setTheme: (t) => {
    set({ theme: t });
  },

  cycleTheme: () => {
    const state = get();
    const idx = THEME_ORDER.indexOf(state.theme);
    const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    set({ theme: next });
  },

  openWorkspace: async () => {
    try {
      const path = await pickFolder();
      if (path) {
        get().loadWorkspace(path);
      }
    } catch {
      // dialog cancelled or error
    }
  },

  openSingleFile: async () => {
    try {
      const path = await pickFile();
      if (path) {
        get().openFile(path);
      }
    } catch {
      // dialog cancelled or error
    }
  },

  newFile: () => {
    const state = get();
    if (state.showWelcome) {
      set({ showWelcome: false });
    }
    // Create a new untitled editor pane
    const { panes, nextPaneNum, tiled, focusedPaneId } = state;
    const paneId = `p${nextPaneNum}`;
    const name = `untitled-${state.nextUntitledNum}.md`;
    const newPane: Pane = { id: paneId, kind: 'editor' };
    const newPanes = { ...panes, [paneId]: newPane };
    const newContents = { ...state.contents, [paneId]: '' };
    const newDirty = { ...state.dirty, [paneId]: false };
    const newOpenFilePaths = { ...state.openFilePaths };

    // If workspace exists, create file on disk
    if (state.workspacePath) {
      const filePath = `${state.workspacePath}/${name}`;
      newOpenFilePaths[paneId] = filePath;
    }

    let newTiled: Node | null;
    if (tiled === null) {
      newTiled = { kind: 'pane', paneId };
    } else {
      const splitTarget = focusedPaneId || collectPaneIds(tiled)[0];
      const dir = autoDir(tiled, focusedPaneId);
      newTiled = splitLeaf(tiled, splitTarget, dir, paneId);
    }

    set({
      tiled: newTiled,
      panes: newPanes,
      contents: newContents,
      dirty: newDirty,
      openFilePaths: newOpenFilePaths,
      focusedPaneId: paneId,
      nextPaneNum: nextPaneNum + 1,
      nextUntitledNum: state.nextUntitledNum + 1,
      showWelcome: false,
    });
    pushHistory();
  },

  save: async () => {
    const state = get();
    const { focusedPaneId, panes, contents, openFilePaths } = state;
    if (!focusedPaneId || panes[focusedPaneId]?.kind !== 'editor') return;
    const filePath = openFilePaths[focusedPaneId];
    if (!filePath) return; // no file path, can't save (no save-as in M3)
    const content = contents[focusedPaneId];
    if (content === undefined) return;
    try {
      await writeFile(filePath, content);
      set({ dirty: { ...state.dirty, [focusedPaneId]: false } });
    } catch (e) {
      console.error('Failed to save file:', e);
    }
  },

  nextPane: () => {
    const state = get();
    const { tiled, floating, focusedPaneId } = state;
    const tiledIds = tiled ? collectPaneIds(tiled) : [];
    const floatingIds = floating.map((f) => f.paneId);
    const allIds = [...tiledIds, ...floatingIds];
    if (allIds.length === 0) return;

    const currentIdx = focusedPaneId ? allIds.indexOf(focusedPaneId) : -1;
    const nextIdx = (currentIdx + 1) % allIds.length;
    set({ focusedPaneId: allIds[nextIdx] });
  },

  setContent: (paneId, content) => {
    const state = get();
    set({
      contents: { ...state.contents, [paneId]: content },
      dirty: { ...state.dirty, [paneId]: true },
    });
  },

  setPreviewTarget: (previewPaneId, editorPaneId) => {
    const state = get();
    const pane = state.panes[previewPaneId];
    if (!pane) return;
    set({
      panes: { ...state.panes, [previewPaneId]: { ...pane, target: editorPaneId } },
    });
    pushHistory();
  },

  setWorkspacePath: (path) => {
    set({ workspacePath: path });
  },

  openFile: async (path, opts) => {
    const state = get();
    let content: string;
    try {
      content = await readFile(path);
    } catch (e) {
      content = `Error: could not read file\n${e}`;
    }

    // Check if this file is already open in some pane
    const existingPaneId = Object.entries(state.openFilePaths).find(([, p]) => p === path)?.[0];
    if (existingPaneId) {
      // File already open, just focus that pane and update content
      set({
        contents: { ...state.contents, [existingPaneId]: content },
        dirty: { ...state.dirty, [existingPaneId]: false },
        focusedPaneId: existingPaneId,
      });
      pushHistory();
      return;
    }

    // Find or create an editor pane
    let paneId: string;
    const focusedPane = state.focusedPaneId ? state.panes[state.focusedPaneId] : null;

    if (opts?.paneId) {
      paneId = opts.paneId;
    } else if (focusedPane?.kind === 'editor') {
      // Reuse focused editor pane
      paneId = state.focusedPaneId!;
    } else {
      // Spawn a new editor pane
      const nextPaneNum = state.nextPaneNum;
      paneId = `p${nextPaneNum}`;
      const newPane: Pane = { id: paneId, kind: 'editor' };
      let newTiled: Node | null;
      if (state.tiled === null) {
        newTiled = { kind: 'pane', paneId };
      } else {
        const splitTarget = state.focusedPaneId || collectPaneIds(state.tiled)[0];
        const dir = autoDir(state.tiled, state.focusedPaneId);
        newTiled = splitLeaf(state.tiled, splitTarget, dir, paneId);
      }

      set({
        tiled: newTiled,
        panes: { ...state.panes, [paneId]: newPane },
        nextPaneNum: nextPaneNum + 1,
        showWelcome: false,
      });
    }

    // Set content and file path
    const currentState = get();
    set({
      contents: { ...currentState.contents, [paneId]: content },
      dirty: { ...currentState.dirty, [paneId]: false },
      openFilePaths: { ...currentState.openFilePaths, [paneId]: path },
      focusedPaneId: paneId,
    });
    pushHistory();
  },

  loadWorkspace: (path) => {
    // Close all panes and reset
    set({
      workspacePath: path,
      showWelcome: false,
      tiled: null,
      floating: [],
      panes: {},
      contents: {},
      dirty: {},
      openFilePaths: {},
      focusedPaneId: null,
    });
    // Spawn tree pane
    get().spawn('tree');
  },

  undo: () => {
    const { history, historyIndex } = get();
    if (historyIndex <= 0) return;
    const newIndex = historyIndex - 1;
    const snap = history[newIndex];
    set({ ...snap, historyIndex: newIndex });
  },

  redo: () => {
    const { history, historyIndex } = get();
    if (historyIndex >= history.length - 1) return;
    const newIndex = historyIndex + 1;
    const snap = history[newIndex];
    set({ ...snap, historyIndex: newIndex });
  },
  };
});