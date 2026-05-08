# Virtual Workspaces — Design

## Goal

Replace the placeholder `[1][2][3][4]` pills in the StatusBar with interactive
virtual workspaces. Each workspace has its own pane layout, undo history, and
file state. Switch between them via pills or `Super+[/]`.

## Non-goal

- OS-level windows (single Tauri window only)
- Cross-workspace drag-and-drop
- Custom workspace names (numeric labels only; optional later)

## Architecture

### Snapshot/Restore Pattern

Keep existing top-level store fields (`tiled`, `floating`, `panes`, …) as the
"active workspace". Add two new fields:

```ts
workspaces: WorkspaceState[]    // snapshot array
activeWorkspaceIndex: number    // index into workspaces
```

Every existing selector (`s.tiled`, `s.floating`, …) reads top-level fields
unchanged. On workspace switch:

1. Snapshot current top-level → `workspaces[activeWorkspaceIndex]`
2. Restore `workspaces[targetIdx]` → top-level
3. Update `activeWorkspaceIndex`

### WorkspaceState shape

```ts
type WorkspaceState = {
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

### Async mutation guard

Increment a `workspaceGeneration: number` counter on every switch. Async
callbacks (save, file I/O) capture the generation at call time and abort if
it changed — prevents cross-workspace state corruption:

```ts
const gen = get().workspaceGeneration;
await writeFile(path, content);
if (get().workspaceGeneration !== gen) return; // stale
```

### Persistence

Each workspace persists: `tiled`, `floating`, `panes`, `openFilePaths`,
`focusedPaneId`, `nextPaneNum`, `nextUntitledNum`. Contents re-read from disk
on load (existing pattern).

Write serialization via promise chain (not debounce) to avoid race conditions
on rapid switching:

```ts
let writePromise = Promise.resolve();
function persistWorkspaces() {
  writePromise = writePromise.then(() => writeTextFile(path, JSON.stringify(data)));
}
```

App-close hook: capture `close-requested`, snapshot current workspace, flush
write chain before allowing close.

### Snapshot by value

No reference sharing between active state and stored snapshots:

```ts
const snapshot: WorkspaceState = {
  tiled: structuredClone(get().tiled),   // recursive clone for trees
  panes: { ...get().panes },             // shallow copy for flat records
  contents: { ...get().contents },
  // …
};
```

## UI Changes

### StatusBar pills

- One pill per workspace: `[1] [2] [+]`
- Active pill: accent background + white text
- Inactive: muted line background + muted text
- Click → switch to workspace
- `[+]` at end → create new workspace, auto-switch to it
- Right-click pill → close that workspace (disabled for last workspace)
- Pills scroll horizontally if overflow; `[+]` remains pinned rightmost

### Keyboard shortcuts

| Shortcut | Action |
|----------|--------|
| `Super+[` | Previous workspace |
| `Super+]` | Next workspace |
| `Super+W` | Close current workspace |

`Super+[`/`Super+]` wrap around (first → last, last → first).

## Workspace Lifecycle

- Start with 1 workspace (index 0)
- Create: click `[+]` — new empty workspace, auto-switch
- Close: right-click or `Super+W` — workspace removed, switch to adjacent
  (prefer left). Last workspace cannot be closed.
- When all panes in a workspace are closed → show welcome (existing behavior)

## State Changes

**Store actions to add:**
- `switchWorkspace(idx: number)` — snapshot → restore → update index
- `createWorkspace()` — push empty state, switch to it
- `closeWorkspace(idx?: number)` — remove from array (idx or current),
  switch to adjacent. Reject if would leave 0 workspaces.

**Existing actions unchanged** — they all operate on top-level fields which
always reflect the active workspace. `pushHistory()` is scoped per-workspace
through the snapshot/restore mechanism.

## Edge Cases

- **Rapid switching:** `get()` is synchronous; no React dependency.
  React batches the render.
- **Stale callbacks:** workspace generation guard discards mutations that
  belong to a now-inactive workspace.
- **App quit:** `close-requested` handler persists before Tauri closes.
- **Last workspace:** close action is no-op (disable affordance).
- **Empty workspace:** shows welcome screen (same as app start behavior).
