import { create } from 'zustand';
import { type Node, type SplitPathPart, splitLeaf, closePane, focusNeighbor, swapPanes, resizePane, collectPaneIds, layoutRects, setSplitRatioByPath } from '../lib/tree';
import { type ThemeId, THEME_ORDER } from '../lib/themes';
import { readFile, writeFile, pickFolder, pickFile } from '../lib/tauriFs';
import { type DropZone } from '../lib/dropZone';
import { type FontSettings, DEFAULT_FONTS } from '../lib/fonts';
import { invoke } from '@tauri-apps/api/core';

export type PaneKind = 'editor' | 'preview' | 'terminal' | 'tree';

export type Pane = {
  id: string;
  kind: PaneKind;
  target?: string;      // editor pane ID (legacy, keep for compat)
  filePath?: string;    // file path for preview panes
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
  nextPaneNum: number;
  nextUntitledNum: number;
  showWelcome: boolean;
};

export type WorkspaceState = {
  tiled: Node | null;
  floating: FloatingPane[];
  panes: Record<string, Pane>;
  contents: Record<string, string>;
  dirty: Record<string, boolean>;
  focusedPaneId: string | null;
  openFilePaths: Record<string, string>;
  nextPaneNum: number;
  nextUntitledNum: number;
  history: HistoryState[];
  historyIndex: number;
};

export type FileDropTarget = {
  paneId: string;
  zone: DropZone;
};

export type OpenFileOptions = {
  paneId?: string;
  splitFromPaneId?: string;
  splitDir?: 'h' | 'v';
  splitPlace?: 'before' | 'after';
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
  showSettings: boolean;
  nextPaneNum: number;
  workspacePath: string | null;
  openFilePaths: Record<string, string>;
  nextUntitledNum: number;
  draggingFilePath: string | null;
  fileDropTarget: FileDropTarget | null;
  draggingPaneId: string | null;
  paneDropTarget: { paneId: string; zone: DropZone } | null;
  fonts: FontSettings;
  activeWorkspaceIndex: number;
  workspaces: WorkspaceState[];
  workspaceGeneration: number;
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
  tilePane: (paneId?: string, dropTargetPaneId?: string) => void;
  toggleFloat: (paneId?: string) => void;
  moveFloatingPane: (paneId: string, x: number, y: number) => void;
  resizeFloatingPane: (paneId: string, patch: Partial<Omit<FloatingPane, 'paneId'>>) => void;
  setSplitRatio: (path: SplitPathPart[], ratio: number) => void;
  toggleTree: () => void;
  setTheme: (t: ThemeId) => void;
  cycleTheme: () => void;
  openWorkspace: () => void;
  openSingleFile: () => void;
  newFile: () => Promise<void>;
  save: () => void;
  nextPane: () => void;
  setContent: (paneId: string, content: string) => void;
  setPreviewTarget: (previewPaneId: string, editorPaneId: string) => void;
  setWorkspacePath: (path: string | null) => void;
  openFile: (path: string, opts?: OpenFileOptions) => void;
  loadWorkspace: (path: string) => void;
  startFileDrag: (path: string) => void;
  clearFileDrag: () => void;
  setFileDropTarget: (target: FileDropTarget | null) => void;
  dropFileOnPane: (paneId: string, zone: DropZone) => void;
  startPaneDrag: (paneId: string) => void;
  clearPaneDrag: () => void;
  setPaneDropTarget: (target: { paneId: string; zone: DropZone } | null) => void;
  dropPaneOnPane: (targetPaneId: string, zone: DropZone) => void;
  setFont: (key: keyof FontSettings, family: string) => void;
  toggleSettings: () => void;
  undo: () => void;
  redo: () => void;
  switchWorkspace: (idx: number) => void;
  createWorkspace: () => void;
  closeWorkspace: (idx?: number) => void;
  forcePersist: () => Promise<void>;
  loadPreferences: () => Promise<void>;
};

// ── Persistence ──

type PersistedState = {
  version: number;
  workspaces: Array<{
    tiled: Node | null;
    floating: FloatingPane[];
    panes: Record<string, Pane>;
    openFilePaths: Record<string, string>;
    focusedPaneId: string | null;
    nextPaneNum: number;
    nextUntitledNum: number;
  }>;
  activeWorkspaceIndex: number;
  workspacePath: string | null;
};

function stateFilePath(workspacePath: string): string {
  return `${workspacePath}/.mdtiler/state.json`;
}

let _persistTimer: ReturnType<typeof setTimeout> | null = null;

async function persistState(workspacePath: string, state: Workspace): Promise<void> {
  const payload: PersistedState = {
    version: 1,
    workspaces: state.workspaces.map((ws) => ({
      tiled: ws.tiled,
      floating: ws.floating,
      panes: ws.panes,
      openFilePaths: ws.openFilePaths,
      focusedPaneId: ws.focusedPaneId,
      nextPaneNum: ws.nextPaneNum,
      nextUntitledNum: ws.nextUntitledNum,
    })),
    activeWorkspaceIndex: state.activeWorkspaceIndex,
    workspacePath: state.workspacePath,
  };
  try {
    await invoke('write_state_file', {
      path: stateFilePath(workspacePath),
      content: JSON.stringify(payload, null, 2),
    });
  } catch (e) {
    console.error('Failed to persist state:', e);
  }
}

function debouncedPersist(workspacePath: string, state: Workspace): void {
  if (_persistTimer) clearTimeout(_persistTimer);
  _persistTimer = setTimeout(() => {
    _persistTimer = null;
    persistState(workspacePath, state);
  }, 500);
}

async function restoreState(workspacePath: string): Promise<Partial<Workspace> | null> {
  try {
    const json = await invoke<string>('read_state_file', {
      path: stateFilePath(workspacePath),
    });
    const data = JSON.parse(json) as PersistedState;
    if (data.version !== 1) return null;

    // Helper to get fields from a workspace snapshot
    const ws = data.workspaces[data.activeWorkspaceIndex ?? 0] ?? data.workspaces[0] ?? {};

    return {
      workspaces: data.workspaces.map((w) => ({
        ...w,
        contents: {},
        dirty: {},
        history: [],
        historyIndex: -1,
      })),
      activeWorkspaceIndex: data.activeWorkspaceIndex ?? 0,
      workspacePath: data.workspacePath,
      // Restore top-level from active workspace
      tiled: ws.tiled ?? null,
      floating: ws.floating ?? [],
      panes: ws.panes ?? {},
      contents: {},
      dirty: {},
      focusedPaneId: ws.focusedPaneId ?? null,
      openFilePaths: ws.openFilePaths ?? {},
      nextPaneNum: ws.nextPaneNum ?? 1,
      nextUntitledNum: ws.nextUntitledNum ?? 1,
    };
  } catch {
    return null;
  }
}

// ── Preferences persistence (app-wide, not per-workspace) ──

type Preferences = {
  version: number;
  theme: ThemeId;
  fonts: FontSettings;
};

const PREFS_PATH = '.config/md_tiler/preferences.json';

async function prefsFilePath(): Promise<string> {
  const home = await invoke<string>('home_dir');
  return `${home}/${PREFS_PATH}`;
}

async function persistPreferences(state: Pick<Workspace, 'theme' | 'fonts'>): Promise<void> {
  const payload: Preferences = {
    version: 1,
    theme: state.theme,
    fonts: state.fonts,
  };
  try {
    await invoke('write_state_file', {
      path: await prefsFilePath(),
      content: JSON.stringify(payload, null, 2),
    });
  } catch (e) {
    console.error('Failed to persist preferences:', e);
  }
}

async function restorePreferences(): Promise<Partial<Pick<Workspace, 'theme' | 'fonts'>> | null> {
  try {
    const json = await invoke<string>('read_state_file', {
      path: await prefsFilePath(),
    });
    const data = JSON.parse(json) as Preferences;
    if (data.version !== 1) return null;
    return { theme: data.theme, fonts: data.fonts };
  } catch {
    return null;
  }
}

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

function autoDirForPane(tiled: Node | null, paneId: string): 'h' | 'v' {
  if (!tiled) return 'v';
  const rects = layoutRects(tiled, { x: 0, y: 0, w: 10000, h: 10000 });
  const rect = rects.get(paneId);
  if (!rect) return 'v';
  return rect.w >= rect.h ? 'v' : 'h';
}

const DEFAULT_EMPTY_WS: WorkspaceState = {
  tiled: null,
  floating: [],
  panes: {},
  contents: {},
  dirty: {},
  focusedPaneId: null,
  openFilePaths: {},
  nextPaneNum: 1,
  nextUntitledNum: 1,
  history: [],
  historyIndex: -1,
};

export const useWorkspaceStore = create<Workspace & WorkspaceActions>((set, get) => {
  function snapshotCurrentWorkspace(): WorkspaceState {
    const s = get();
    const ws = s.workspaces[s.activeWorkspaceIndex];
    return {
      tiled: s.tiled,
      floating: s.floating,
      panes: { ...s.panes },
      contents: { ...s.contents },
      dirty: { ...s.dirty },
      focusedPaneId: s.focusedPaneId,
      openFilePaths: { ...s.openFilePaths },
      nextPaneNum: s.nextPaneNum,
      nextUntitledNum: s.nextUntitledNum,
      history: ws?.history ?? [],
      historyIndex: ws?.historyIndex ?? -1,
    };
  }

  function pushHistory() {
    const state = get();
    const ws = state.workspaces[state.activeWorkspaceIndex];
    if (!ws) return;

    const snap: HistoryState = {
      tiled: state.tiled,
      floating: state.floating,
      panes: state.panes,
      contents: state.contents,
      dirty: state.dirty,
      openFilePaths: state.openFilePaths,
      focusedPaneId: state.focusedPaneId,
      nextPaneNum: state.nextPaneNum,
      nextUntitledNum: state.nextUntitledNum,
      showWelcome: state.showWelcome,
    };

    const newHistory = [...ws.history.slice(0, ws.historyIndex + 1), snap];
    if (newHistory.length > 50) newHistory.shift();
    const newIndex = newHistory.length - 1;

    const newWorkspaces = [...state.workspaces];
    newWorkspaces[state.activeWorkspaceIndex] = { ...ws, history: newHistory, historyIndex: newIndex };
    set({ workspaces: newWorkspaces });

    if (state.workspacePath) {
      debouncedPersist(state.workspacePath, get());
    }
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
  showSettings: false,
  nextPaneNum: 1,
  workspacePath: null,
  openFilePaths: {},
  nextUntitledNum: 1,
  draggingFilePath: null,
  fileDropTarget: null,
  draggingPaneId: null,
  paneDropTarget: null,
  fonts: DEFAULT_FONTS,
  activeWorkspaceIndex: 0,
  workspaces: [{ ...DEFAULT_EMPTY_WS }],
  workspaceGeneration: 0,

  spawn: (kind, opts) => {
    const state = get();
    let { tiled, panes, focusedPaneId, nextPaneNum, showWelcome, contents, dirty, openFilePaths } = state;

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

    const filePath = kind === 'preview' && target ? openFilePaths[target] : undefined;
    const newPane: Pane = { id: paneId, kind, target, filePath };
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

  tilePane: (paneId, dropTargetPaneId) => {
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
      const tiledIds = collectPaneIds(tiled);
      const splitTarget =
        dropTargetPaneId
        || (focusedPaneId && tiledIds.includes(focusedPaneId) ? focusedPaneId : null)
        || tiledIds[0];
      const dir = autoDirForPane(tiled, splitTarget);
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

  moveFloatingPane: (paneId, x, y) => {
    const state = get();
    const floating = state.floating.map((f) =>
      f.paneId === paneId ? { ...f, x, y } : f,
    );
    set({ floating });
  },

  resizeFloatingPane: (paneId, patch) => {
    const state = get();
    const floating = state.floating.map((f) =>
      f.paneId === paneId
        ? {
            ...f,
            ...patch,
            w: Math.max(220, patch.w ?? f.w),
            h: Math.max(140, patch.h ?? f.h),
          }
        : f,
    );
    set({ floating });
  },

  setSplitRatio: (path, ratio) => {
    const state = get();
    if (!state.tiled) return;
    set({ tiled: setSplitRatioByPath(state.tiled, path, ratio) });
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
    pushHistory();
    persistPreferences(get());
  },

  cycleTheme: () => {
    const state = get();
    const idx = THEME_ORDER.indexOf(state.theme);
    const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    set({ theme: next });
    pushHistory();
    persistPreferences(get());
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

  newFile: async () => {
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

    // If workspace exists, create file on disk now
    if (state.workspacePath) {
      const filePath = `${state.workspacePath}/${name}`;
      try {
        await writeFile(filePath, '');
        newOpenFilePaths[paneId] = filePath;
      } catch (e) {
        console.error('Failed to create new file:', e);
      }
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
    const filePath = state.openFilePaths[editorPaneId];
    set({
      panes: { ...state.panes, [previewPaneId]: { ...pane, target: editorPaneId, filePath } },
    });
    pushHistory();
  },

  setWorkspacePath: (path) => {
    set({ workspacePath: path });
  },

  openFile: async (path, opts) => {
    let content: string;
    try {
      content = await readFile(path);
    } catch (e) {
      content = `Error: could not read file\n${e}`;
    }

    const state = get();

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
    let nextPaneNum = state.nextPaneNum;
    let newPanes = state.panes;
    let newTiled = state.tiled;
    let showWelcome = state.showWelcome;

    const focusedPane = state.focusedPaneId ? state.panes[state.focusedPaneId] : null;

    if (opts?.paneId) {
      paneId = opts.paneId;
    } else if (opts?.splitFromPaneId) {
      paneId = `p${nextPaneNum}`;
      nextPaneNum += 1;

      const newPane: Pane = { id: paneId, kind: 'editor' };
      newPanes = { ...newPanes, [paneId]: newPane };

      if (newTiled === null) {
        newTiled = { kind: 'pane', paneId };
      } else {
        const dir = opts.splitDir ?? autoDirForPane(newTiled, opts.splitFromPaneId);
        const place = opts.splitPlace ?? 'after';
        newTiled = splitLeaf(newTiled, opts.splitFromPaneId, dir, paneId, 0.5, place);
      }
      showWelcome = false;
    } else if (focusedPane?.kind === 'editor') {
      // Reuse focused editor pane
      paneId = state.focusedPaneId!;
    } else {
      // Spawn a new editor pane
      paneId = `p${nextPaneNum}`;
      nextPaneNum += 1;

      const newPane: Pane = { id: paneId, kind: 'editor' };
      newPanes = { ...newPanes, [paneId]: newPane };

      if (newTiled === null) {
        newTiled = { kind: 'pane', paneId };
      } else {
        const splitTarget = state.focusedPaneId || collectPaneIds(newTiled)[0];
        const dir = autoDir(newTiled, state.focusedPaneId);
        newTiled = splitLeaf(newTiled, splitTarget, dir, paneId);
      }
      showWelcome = false;
    }

    set({
      tiled: newTiled,
      panes: newPanes,
      nextPaneNum,
      showWelcome,
      contents: { ...state.contents, [paneId]: content },
      dirty: { ...state.dirty, [paneId]: false },
      openFilePaths: { ...state.openFilePaths, [paneId]: path },
      focusedPaneId: paneId,
    });
    pushHistory();
  },

  startFileDrag: (path) => {
    set({ draggingFilePath: path });
  },

  clearFileDrag: () => {
    set({ draggingFilePath: null, fileDropTarget: null });
  },

  setFileDropTarget: (target) => {
    set({ fileDropTarget: target });
  },

  dropFileOnPane: (paneId, zone) => {
    const state = get();
    const path = state.draggingFilePath;
    if (!path) return;

    const targetPane = state.panes[paneId];
    const isCenterDrop = zone === 'center';

    if (isCenterDrop && targetPane?.kind === 'editor') {
      state.openFile(path, { paneId });
      set({ draggingFilePath: null, fileDropTarget: null });
      return;
    }

    const splitDir =
      zone === 'left' || zone === 'right'
        ? 'v'
        : zone === 'top' || zone === 'bottom'
          ? 'h'
          : autoDirForPane(state.tiled, paneId);

    const splitPlace = zone === 'left' || zone === 'top' ? 'before' : 'after';

    state.openFile(path, {
      splitFromPaneId: paneId,
      splitDir,
      splitPlace,
    });

    set({ draggingFilePath: null, fileDropTarget: null });
  },

  startPaneDrag: (paneId) => {
    set({ draggingPaneId: paneId, paneDropTarget: null });
  },

  clearPaneDrag: () => {
    set({ draggingPaneId: null, paneDropTarget: null });
  },

  setPaneDropTarget: (target) => {
    set({ paneDropTarget: target });
  },

  dropPaneOnPane: (targetPaneId, zone) => {
    const state = get();
    const dragId = state.draggingPaneId;
    if (!dragId || dragId === targetPaneId) {
      set({ draggingPaneId: null, paneDropTarget: null });
      return;
    }

    const isCenterDrop = zone === 'center';

    if (isCenterDrop) {
      // Swap: exchange pane IDs in the tile tree
      if (state.tiled) {
        set({ tiled: swapPanes(state.tiled, dragId, targetPaneId) });
      }
    } else {
      // Split: remove dragged pane from tree, then split target with dragged pane
      const splitDir = zone === 'left' || zone === 'right' ? 'v' : 'h';
      const place = zone === 'left' || zone === 'top' ? 'before' : 'after';

      if (state.tiled) {
        let newTiled = closePane(state.tiled, dragId);
        if (!newTiled) {
          newTiled = { kind: 'pane', paneId: targetPaneId };
        }
        newTiled = splitLeaf(newTiled, targetPaneId, splitDir, dragId, 0.5, place);
        set({ tiled: newTiled });
      }
    }

    set({ draggingPaneId: null, paneDropTarget: null });
    pushHistory();
  },

  setFont: (key, family) => {
    set((state) => ({ fonts: { ...state.fonts, [key]: family } }));
    pushHistory();
    persistPreferences(get());
  },

  toggleSettings: () => {
    set((state) => ({ showSettings: !state.showSettings }));
  },

  loadWorkspace: async (path) => {
    // Try restoring previous state first
    const restored = await restoreState(path);

    if (restored) {
      // Compute nextPaneNum from existing panes
      const paneIds = Object.keys(restored.panes ?? {});
      const maxNum = paneIds.reduce((max, id) => {
        const n = parseInt(id.slice(1), 10);
        return isNaN(n) ? max : Math.max(max, n);
      }, 0);

      set({
        workspacePath: path,
        showWelcome: false,
        tiled: restored.tiled ?? null,
        floating: restored.floating ?? [],
        panes: restored.panes ?? {},
        contents: {},
        dirty: {},
        openFilePaths: restored.openFilePaths ?? {},
        focusedPaneId: restored.focusedPaneId ?? null,
        nextPaneNum: maxNum + 1,
        nextUntitledNum: restored.nextUntitledNum ?? 1,
        workspaces: (restored.workspaces?.length ? restored.workspaces : [{ ...DEFAULT_EMPTY_WS }]),
        activeWorkspaceIndex: restored.activeWorkspaceIndex ?? 0,
        workspaceGeneration: 0,
        draggingFilePath: null,
        fileDropTarget: null,
      });

      // Capture generation before async reads — discard if workspace changed
      const gen = get().workspaceGeneration;

      // Re-read open file contents into panes
      const fp = restored.openFilePaths ?? {};
      const entries = Object.entries(fp) as [string, string][];
      for (const [paneId, filePath] of entries) {
        try {
          const content = await readFile(filePath);
          // Abort if workspace switched while we were reading
          if (get().workspaceGeneration !== gen) return;
          set((s) => ({
            contents: { ...s.contents, [paneId]: content },
            dirty: { ...s.dirty, [paneId]: false },
          }));
        } catch {
          // File gone, pane shows empty
        }
      }

      // Ensure tree pane exists if tiled is empty
      if (!restored.tiled) {
        get().spawn('tree');
      }

      // Persist restored state (theme/fonts frozen during restore)
      debouncedPersist(path, get());

      return;
    }

    // Clean start: close all panes and reset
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
      draggingFilePath: null,
      fileDropTarget: null,
    });
    // Spawn tree pane
    get().spawn('tree');
  },

  undo: () => {
    const state = get();
    const ws = state.workspaces[state.activeWorkspaceIndex];
    if (!ws || ws.historyIndex <= 0) return;
    const newIndex = ws.historyIndex - 1;
    const snap = ws.history[newIndex];
    const newWorkspaces = [...state.workspaces];
    newWorkspaces[state.activeWorkspaceIndex] = { ...ws, historyIndex: newIndex };
    set({ ...snap, workspaces: newWorkspaces });
  },

  redo: () => {
    const state = get();
    const ws = state.workspaces[state.activeWorkspaceIndex];
    if (!ws || ws.historyIndex >= ws.history.length - 1) return;
    const newIndex = ws.historyIndex + 1;
    const snap = ws.history[newIndex];
    const newWorkspaces = [...state.workspaces];
    newWorkspaces[state.activeWorkspaceIndex] = { ...ws, historyIndex: newIndex };
    set({ ...snap, workspaces: newWorkspaces });
  },

  switchWorkspace: (idx: number) => {
    const state = get();
    if (Number.isNaN(idx) || idx === state.activeWorkspaceIndex) return;
    if (idx < 0 || idx >= state.workspaces.length) return;

    // Save current workspace state
    const newWorkspaces = [...state.workspaces];
    newWorkspaces[state.activeWorkspaceIndex] = snapshotCurrentWorkspace();

    // Restore target workspace
    const target = newWorkspaces[idx];
    set({
      workspaces: newWorkspaces,
      activeWorkspaceIndex: idx,
      workspaceGeneration: state.workspaceGeneration + 1,
      tiled: target.tiled,
      floating: target.floating,
      panes: target.panes,
      contents: target.contents,
      dirty: target.dirty,
      focusedPaneId: target.focusedPaneId,
      openFilePaths: target.openFilePaths,
      nextPaneNum: target.nextPaneNum,
      nextUntitledNum: target.nextUntitledNum,
      showWelcome: Object.keys(target.panes).length === 0,
    });
  },

  createWorkspace: () => {
    const state = get();
    const newWS: WorkspaceState = {
      tiled: null, floating: [], panes: {}, contents: {},
      dirty: {}, focusedPaneId: null, openFilePaths: {},
      nextPaneNum: 1, nextUntitledNum: 1,
      history: [], historyIndex: -1,
    };
    const newIdx = state.workspaces.length;
    const newWorkspaces = [...state.workspaces];
    newWorkspaces[state.activeWorkspaceIndex] = snapshotCurrentWorkspace();
    newWorkspaces.push(newWS);

    set({
      workspaces: newWorkspaces,
      activeWorkspaceIndex: newIdx,
      workspaceGeneration: state.workspaceGeneration + 1,
      tiled: null, floating: [], panes: {}, contents: {},
      dirty: {}, focusedPaneId: null, openFilePaths: {},
      nextPaneNum: 1, nextUntitledNum: 1,
      showWelcome: state.workspacePath ? false : true,
    });
    if (state.workspacePath) {
      get().spawn('tree');
    }
  },

  closeWorkspace: (idx?: number) => {
    const state = get();
    const targetIdx = idx ?? state.activeWorkspaceIndex;
    if (targetIdx < 0 || targetIdx >= state.workspaces.length) return;
    if (state.workspaces.length <= 1) return;

    // Save current state first
    let newWorkspaces = [...state.workspaces];
    newWorkspaces[state.activeWorkspaceIndex] = snapshotCurrentWorkspace();

    // Remove target workspace
    newWorkspaces.splice(targetIdx, 1);

    // Determine new active index
    let newActive = state.activeWorkspaceIndex;
    if (targetIdx < newActive) newActive -= 1;
    else if (targetIdx === newActive && newActive >= newWorkspaces.length) newActive = newWorkspaces.length - 1;

    const target = newWorkspaces[newActive];
    set({
      workspaces: newWorkspaces,
      activeWorkspaceIndex: newActive,
      workspaceGeneration: state.workspaceGeneration + 1,
      tiled: target.tiled,
      floating: target.floating,
      panes: target.panes,
      contents: target.contents,
      dirty: target.dirty,
      focusedPaneId: target.focusedPaneId,
      openFilePaths: target.openFilePaths,
      nextPaneNum: target.nextPaneNum,
      nextUntitledNum: target.nextUntitledNum,
      showWelcome: Object.keys(target.panes).length === 0,
    });
  },

  loadPreferences: async () => {
    const prefs = await restorePreferences();
    if (prefs?.theme) set({ theme: prefs.theme });
    if (prefs?.fonts) set({ fonts: prefs.fonts });
  },

  forcePersist: async () => {
    const state = get();

    // Snapshot current workspace into workspaces array
    const newWorkspaces = [...state.workspaces];
    newWorkspaces[state.activeWorkspaceIndex] = snapshotCurrentWorkspace();
    set({ workspaces: newWorkspaces });

    // Persist workspace state and preferences in parallel
    await Promise.all([
      state.workspacePath ? persistState(state.workspacePath, get()) : Promise.resolve(),
      persistPreferences(get()),
    ]);
  },
  };
});
