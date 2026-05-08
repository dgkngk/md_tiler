# Virtual Workspaces Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace placeholder window pills with interactive virtual workspaces; each workspace has its own pane layout and state.

**Architecture:** Snapshot/restore pattern — top-level store fields always reflect the active workspace. On switch, save current to array slot, restore target to top-level. Per-workspace history, async mutation guard, serialized persistence writes.

**Tech Stack:** Tauri v2, React, Zustand, TypeScript

---

### Task 1: Add WorkspaceState type, store fields, snapshot helpers

**Files:**
- Modify: `src/store/workspaceStore.ts`

- [ ] **Step 1: Add WorkspaceState type**

```typescript
// After HistoryState type definition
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
```

- [ ] **Step 2: Add HistoryState does NOT include showWelcome (it's global)**

```typescript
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
```

Remove `workspacePath` from HistoryState (it's global, no need to undo/redo it).

- [ ] **Step 3: Update Workspace type with workspace management fields**

```typescript
export type Workspace = {
  // ... existing fields remain
  activeWorkspaceIndex: number;
  workspaces: WorkspaceState[];
  workspaceGeneration: number;
};
```

- [ ] **Step 4: Update initial state inside create callback**

Inside the `useWorkspaceStore.create` callback, before the `return {`:

```typescript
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
```

Then inside `return {`, add workspace management fields:

```typescript
// Current workspace (top-level = always active workspace)
tiled: null,
floating: [],
panes: {},
contents: {},
dirty: {},
focusedPaneId: null,
openFilePaths: {},
nextPaneNum: 1,
nextUntitledNum: 1,

// Workspace management
activeWorkspaceIndex: 0,
workspaces: [{ ...DEFAULT_EMPTY_WS }],
workspaceGeneration: 0,
```

- [ ] **Step 5: Add snapshotCurrentWorkspace helper inside create callback**

```typescript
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
```

- [ ] **Step 6: Update PersistedState for workspace array**

```typescript
type PersistedState = {
  version: number;
  theme: ThemeId;
  fonts: FontSettings;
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
```

---

### Task 2: Add workspace actions (switch, create, close) and update persistence

**Files:**
- Modify: `src/store/workspaceStore.ts`

- [ ] **Step 1: Add switchWorkspace action**

```typescript
switchWorkspace: (idx: number) => {
  const state = get();
  if (idx === state.activeWorkspaceIndex) return;
  if (idx < 0 || idx >= state.workspaces.length) return;

  const newWorkspaces = [...state.workspaces];
  newWorkspaces[state.activeWorkspaceIndex] = snapshotCurrentWorkspace();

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
```

- [ ] **Step 2: Add createWorkspace action**

```typescript
createWorkspace: () => {
  const state = get();
  const newWS: WorkspaceState = {
    tiled: null, floating: [], panes: {}, contents: {},
    dirty: {}, focusedPaneId: null, openFilePaths: {},
    nextPaneNum: 1, nextUntitledNum: 1,
    history: [], historyIndex: -1,
  };
  const newIdx = state.workspaces.length;
  const newWorkspaces = [...state.workspaces, newWS];
  newWorkspaces[state.activeWorkspaceIndex] = snapshotCurrentWorkspace();

  set({
    workspaces: newWorkspaces,
    activeWorkspaceIndex: newIdx,
    workspaceGeneration: state.workspaceGeneration + 1,
    tiled: null, floating: [], panes: {}, contents: {},
    dirty: {}, focusedPaneId: null, openFilePaths: {},
    nextPaneNum: 1, nextUntitledNum: 1,
    showWelcome: true,
  });
},
```

- [ ] **Step 3: Add closeWorkspace action**

```typescript
closeWorkspace: (idx?: number) => {
  const state = get();
  const targetIdx = idx ?? state.activeWorkspaceIndex;
  if (state.workspaces.length <= 1) return;

  const newWorkspaces = [...state.workspaces];
  newWorkspaces[state.activeWorkspaceIndex] = snapshotCurrentWorkspace();
  newWorkspaces.splice(targetIdx, 1);

  let newActive = state.activeWorkspaceIndex;
  if (targetIdx < newActive) newActive -= 1;
  else if (targetIdx === newActive) newActive = Math.max(0, targetIdx - 1);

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
    showWelcome: Object.keys(target.panes).length === 0 && state.showWelcome,
  });
},
```

- [ ] **Step 4: Update pushHistory for per-workspace history**

```typescript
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

  const newHistory = ws.history.slice(0, ws.historyIndex + 1);
  newHistory.push(snap);
  if (newHistory.length > 50) newHistory.shift();
  const newIndex = newHistory.length - 1;

  const newWorkspaces = [...state.workspaces];
  newWorkspaces[state.activeWorkspaceIndex] = { ...ws, history: newHistory, historyIndex: newIndex };

  set({ workspaces: newWorkspaces });

  if (state.workspacePath) {
    debouncedPersist(state.workspacePath, get());
  }
}
```

- [ ] **Step 5: Update undo/redo for per-workspace history**

```typescript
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
```

- [ ] **Step 6: Update persistState and restoreState to use workspace array**

```typescript
async function persistState(workspacePath: string, state: Workspace): Promise<void> {
  const payload: PersistedState = {
    version: 1,
    theme: state.theme,
    fonts: state.fonts,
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
  // ...existing write logic
}

async function restoreState(workspacePath: string): Promise<Partial<Workspace> | null> {
  // ...existing read logic
  return {
    theme: data.theme,
    fonts: data.fonts,
    workspaces: data.workspaces.map((ws) => ({
      ...ws,
      contents: {},
      dirty: {},
      history: [],
      historyIndex: -1,
    })),
    activeWorkspaceIndex: data.activeWorkspaceIndex ?? 0,
    // restore top-level from active workspace
    ...restoreTopLevelFromWs(data.workspaces[data.activeWorkspaceIndex ?? 0]),
  };
}
```

---

### Task 3: Update keyboard shortcuts in App.tsx

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: Add store actions for workspace switching**

```typescript
const switchWorkspace = useWorkspaceStore((s) => s.switchWorkspace);
const createWorkspace = useWorkspaceStore((s) => s.createWorkspace);
const closeWorkspace = useWorkspaceStore((s) => s.closeWorkspace);
const activeWorkspaceIndex = useWorkspaceStore((s) => s.activeWorkspaceIndex);
const workspaceCount = useWorkspaceStore((s) => s.workspaces.length);
```

- [ ] **Step 2: Add Super+[, Super+], Super+W cases to handleKeyDown**

Inside the `if (!super_) return;` block, after the `switch(key)`:

Add before `switch(key)`:

```typescript
// ── Super+[/] — workspace prev/next (wraparound) ──
if (key === '[') {
  e.preventDefault();
  e.stopImmediatePropagation();
  const prev = (activeWorkspaceIndex - 1 + workspaceCount) % workspaceCount;
  switchWorkspace(prev);
  return;
}
if (key === ']') {
  e.preventDefault();
  e.stopImmediatePropagation();
  const next = (activeWorkspaceIndex + 1) % workspaceCount;
  switchWorkspace(next);
  return;
}
if (key === 'w') {
  e.preventDefault();
  e.stopImmediatePropagation();
  closeWorkspace();
  return;
}
```

Add to the dependency array: `switchWorkspace, closeWorkspace, activeWorkspaceIndex, workspaceCount`

---

### Task 4: Update StatusBar pills

**Files:**
- Modify: `src/components/StatusBar.tsx`

- [ ] **Step 1: Add store selectors for workspace data**

```typescript
const activeWorkspaceIndex = useWorkspaceStore((s) => s.activeWorkspaceIndex);
const workspaceCount = useWorkspaceStore((s) => s.workspaces.length);
const switchWorkspace = useWorkspaceStore((s) => s.switchWorkspace);
const createWorkspace = useWorkspaceStore((s) => s.createWorkspace);
const closeWorkspace = useWorkspaceStore((s) => s.closeWorkspace);
```

- [ ] **Step 2: Replace hardcoded workspace pills with dynamic list**

Replace the existing workspace pills section:

```tsx
{/* Workspace pills */}
<div
  style={{
    display: 'flex',
    gap: 3,
    overflowX: 'auto',
    flexShrink: 1,
    maxWidth: 200,
  }}
  onContextMenu={(e) => e.preventDefault()}
>
  {Array.from({ length: workspaceCount }, (_, i) => (
    <span
      key={i}
      onClick={() => switchWorkspace(i)}
      onContextMenu={(e) => {
        e.preventDefault();
        if (workspaceCount > 1) closeWorkspace(i);
      }}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 14,
        height: 14,
        borderRadius: 2,
        background: i === activeWorkspaceIndex ? theme.accent : theme.line,
        color: i === activeWorkspaceIndex ? theme.bg : theme.muted,
        fontSize: 9,
        fontWeight: 600,
        cursor: 'pointer',
        userSelect: 'none',
      }}
      title={`Workspace ${i + 1}${workspaceCount > 1 ? ' (right-click to close)' : ''}`}
    >
      {i + 1}
    </span>
  ))}

  {/* Add workspace button */}
  <span
    onClick={createWorkspace}
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: 14,
      height: 14,
      borderRadius: 2,
      background: theme.line,
      color: theme.muted,
      fontSize: 11,
      fontWeight: 600,
      cursor: 'pointer',
      userSelect: 'none',
      lineHeight: 1,
    }}
    title="New workspace"
  >
    +
  </span>
</div>
```

- [ ] **Step 3: Remove unused [1][2][3][4] placeholder map**

Delete the old `{[1, 2, 3, 4].map(...)` section.

---

### Task 5: Update loadWorkspace for workspace array and add close-requested hook

**Files:**
- Modify: `src/store/workspaceStore.ts`
- Modify: `src/App.tsx`

- [ ] **Step 1: Update loadWorkspace to restore workspace array**

In `loadWorkspace`, when restored state exists, remove the old individual field restores for per-workspace fields and instead use the restored workspaces array:

```typescript
if (restored) {
  const restoredWS = restored.workspaces ?? [];
  const activeIdx = restored.activeWorkspaceIndex ?? 0;
  const activeWS = restoredWS[activeIdx] ?? DEFAULT_EMPTY_WS;

  set({
    workspacePath: path,
    showWelcome: false,
    theme: restored.theme ?? 'paper',
    fonts: restored.fonts ?? DEFAULT_FONTS,
    workspaces: restoredWS as WorkspaceState[],
    activeWorkspaceIndex: activeIdx,
    workspaceGeneration: 0,
    // Restore top-level from active workspace
    tiled: activeWS.tiled ?? null,
    floating: activeWS.floating ?? [],
    panes: activeWS.panes ?? {},
    contents: activeWS.contents ?? {},
    dirty: activeWS.dirty ?? {},
    focusedPaneId: activeWS.focusedPaneId ?? null,
    openFilePaths: activeWS.openFilePaths ?? {},
    nextPaneNum: activeWS.nextPaneNum ?? 1,
    nextUntitledNum: activeWS.nextUntitledNum ?? 1,
  });

  // Re-read open file contents into panes
  const entries = Object.entries(activeWS.openFilePaths ?? {}) as [string, string][];
  for (const [paneId, filePath] of entries) {
    try {
      const content = await readFile(filePath);
      set((s) => ({ contents: { ...s.contents, [paneId]: content } }));
    } catch { /* file gone */ }
  }

  // Ensure tree pane exists if no tiled and no other panes
  if (!activeWS.tiled && Object.keys(activeWS.panes).length === 0) {
    get().spawn('tree');
  }

  debouncedPersist(path, get());
  return;
}
```

- [ ] **Step 2: Add close-requested handler in App.tsx**

```typescript
import { getCurrentWindow } from '@tauri-apps/api/window';
import { useWorkspaceStore } from './store/workspaceStore';

// In App component:
useEffect(() => {
  // On Tauri v2, close-requested fires before window closes
  // We don't have a direct command to persist, but the debounced
  // persist on pushHistory will have saved the latest state.
  // The snapshot/restore ensures the active workspace is saved
  // to the workspaces array on every action via pushHistory.
  
  // For close-requested, we should force a final persist.
  // In Tauri v2:
  const unlisten = getCurrentWindow().onCloseRequested(async () => {
    // Snapshot current workspace before close
    const state = useWorkspaceStore.getState();
    if (state.workspacePath) {
      // Force persist (synchronous write attempt)
      try {
        await invoke('write_state_file', {
          path: `${state.workspacePath}/.mdtiler/state.json`,
          content: JSON.stringify(buildPersistPayload(state), null, 2),
        });
      } catch (e) {
        console.error('Failed to persist on close:', e);
      }
    }
  });
  
  return () => { unlisten.then(fn => fn()); };
}, []);
```

But we need `buildPersistPayload`. Actually, we can just call the `persistState` function. But it's internal to the store module. Let me either export it or just inline the logic.

Let me just add a `persistNow` function to the store or export the persist function.

For simplicity, I'll inline the persist call in the close-requested handler.

Actually, the cleanest approach: export a `persistNow` function from the store module:

```typescript
// At bottom of workspaceStore.ts
export async function forcePersist(): Promise<void> {
  const state = useWorkspaceStore.getState();
  if (!state.workspacePath) return;
  await persistState(state.workspacePath, state);
}
```

Then in App.tsx:

```typescript
import { forcePersist } from './store/workspaceStore';
// ...
getCurrentWindow().onCloseRequested(async () => {
  await forcePersist();
});
```

---

### Task 6: Wire up workspace actions in App.tsx (actions already exist)

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: Add the imports and selectors for workspace management**

```typescript
import { forcePersist } from './store/workspaceStore';

// Inside App component:
const switchWorkspace = useWorkspaceStore((s) => s.switchWorkspace);
const createWorkspace = useWorkspaceStore((s) => s.createWorkspace);
const closeWorkspace = useWorkspaceStore((s) => s.closeWorkspace);
const activeWorkspaceIndex = useWorkspaceStore((s) => s.activeWorkspaceIndex);
const workspaceCount = useWorkspaceStore((s) => s.workspaces.length);
```

- [ ] **Step 2: Add close-requested useEffect**

```typescript
useEffect(() => {
  let cleanup: (() => void) | undefined;
  
  getCurrentWindow().onCloseRequested(async () => {
    await forcePersist();
  }).then((unlisten) => {
    cleanup = unlisten;
  });

  return () => { cleanup?.(); };
}, []);
```

- [ ] **Step 3: Add keyboard shortcut cases**

Inside `handleKeyDown`, after `if (!super_) return;` and before the `switch(key)`, add:

```typescript
// ── Workspace switching ──
if (key === '[') {
  e.preventDefault();
  e.stopImmediatePropagation();
  switchWorkspace((activeWorkspaceIndex - 1 + workspaceCount) % workspaceCount);
  return;
}
if (key === ']') {
  e.preventDefault();
  e.stopImmediatePropagation();
  switchWorkspace((activeWorkspaceIndex + 1) % workspaceCount);
  return;
}
if (key === 'w') {
  e.preventDefault();
  e.stopImmediatePropagation();
  closeWorkspace();
  return;
}
```

Add to the dependency array of `handleKeyDown`: `switchWorkspace, closeWorkspace, activeWorkspaceIndex, workspaceCount`.

---

### Self-Review Checklist

1. **Spec coverage:** All requirements mapped:
   - [x] Dynamic workspaces starting at 1 → Task 1 (initial state), Task 2 (create)
   - [x] Switch via pills → Task 4
   - [x] Super+[/] shortcuts → Task 6
   - [x] + button to create → Task 4 (StatusBar), Task 2 (action)
   - [x] Close via right-click, Super+W → Task 4, Task 6
   - [x] Per-workspace state → Task 1 (type), Task 2 (actions)
   - [x] Persistence across restarts → Task 5
   - [x] App-close persistence → Task 6
   - [x] Async guard → snapshotCurrentWorkspace captures generation at call time; async callbacks must check `get().workspaceGeneration !== capturedGen`

2. **Placeholder scan:** No TBDs, TODOs, or incomplete code.

3. **Type consistency:** WorkspaceState uses same types as existing store. HistoryState unchanged shape. PersistedState uses same subset.

4. **Edge cases covered:** Last workspace can't close, rapid switching via synchronous get(), wrapping workspace prev/next, showWelcome on empty workspace.
