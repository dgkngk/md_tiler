# md_tiler — AGENTS.md

## §G — Glossary

| term | meaning |
|------|---------|
| pane | tiled/floating UI unit: editor\|preview\|terminal\|tree\|settings |
| tile-tree | recursive binary split tree (`Node`) layout engine |
| workspace | snapshot of tiled+floating+panes+contents+dirty+openFilePaths |
| generation | counter incremented on workspace switch, prevents async cross-ws corruption |
| CRDT | `yrs`-based Yjs doc store for file content (future collab foundation) |
| watcher | `notify`+`notify-debouncer-full` file watcher, emits `file-changed` Tauri events; debouncer kept alive in `spawn_blocking` thread |
| preferences | theme+fonts persisted to `~/.config/md_tiler/preferences.json` (NOT per-workspace) |

## §C — Constraints

- Tauri v2 app: Rust backend, React/TS frontend, Vite build
- State: single zustand store (`workspaceStore.ts`), no React context
- Persistence: workspace state → `{workspacePath}/.mdtiler/state.json`; prefs → `~/.config/md_tiler/preferences.json`
- Rust commands use `#[serde(rename_all = "camelCase")]` for TS interop
- Tauri v2 plugins need explicit capability permissions in `src-tauri/capabilities/default.json`
- Window close: `event.preventDefault()` → `forcePersist()` → `exit(0)` (NOT `destroy()`, leaves process alive on Linux)
- Preview content priority: live editor > file on disk > empty
- Preview auto-relinks: finds any live editor for `filePath` when explicit `target` pane is dead
- `workspaceGeneration` counter guards all async reads against stale workspace

## §I — Architecture

```
src-tauri/src/
  lib.rs          — Tauri commands: list_dir, read_file, write_file, pick_folder,
                    pick_file, home_dir, list_fonts, read/write_state_file,
                    crdt_load_file, crdt_get_content, watch_file
  crdt.rs         — CrdtManager: load_file, get_content, apply_update (unused, future)
  watcher.rs      — watch_file: debounced 500ms, loads into CRDT, emits file-changed
  main.rs         — entry point

src/
  App.tsx          — root: keyboard bindings, floating drag, pane drag-to-split, window close, menu events, render tree
  store/workspaceStore.ts — zustand store: all state + actions
  components/
    Pane.tsx       — chrome wrapper: titlebar, focus, drop zones (file + pane drag), draggable footer
    TileTree.tsx   — recursive layout renderer
    EditorPane.tsx — CodeMirror 6 editor, file-changed listener reloads clean buffer
    PreviewPane.tsx— markdown preview: editor>file>empty, file watcher, CRDT read
    TreePane.tsx   — file tree browser
    TerminalPane.tsx — xterm.js terminal via tauri-plugin-pty
    SettingsPane.tsx — theme/font picker
    StatusBar.tsx  — bottom bar: workspace tabs, theme, hints
    WelcomePane.tsx — landing screen
    PlaceholderPane.tsx — fallback for unknown pane kinds
  lib/
    tree.ts        — binary split tree: layoutRects, splitLeaf, closePane, focusNeighbor,
                     swapPanes, resizePane, collectPaneIds, setSplitRatioByPath
    themes.ts      — ThemeId type, THEMES map (paper/catppuccin/gruvbox/nord)
    fonts.ts       — FontSettings type, listFonts() via Tauri, monospace detection
    tauriFs.ts     — Tauri FS wrappers: listDir, readFile, writeFile, pickFolder, pickFile
    dropZone.ts    — detectDropZone: center/edge detection for file drag-drop and pane drag-drop
    codemirrorTheme.ts — CM6 theme builder from Theme object
```

## §V — Invariants

- V.1: `Pane.filePath` set on preview spawn from editor's `openFilePaths[target]`
- V.2: Preview renders from `content` (editor live > file > empty) regardless of editor existence
- V.3: File watcher stays active while `filePath` is set, even after editor closes
- V.4: `workspaceGeneration` incremented on switch/create/close; async reads check it before applying
- V.5: `forcePersist()` snapshots current ws into `workspaces[]` before writing
- V.6: Preferences (theme, fonts) persisted separately from workspace state
- V.7: New workspace with `workspacePath` set spawns tree pane (not welcome)
- V.8: `process:default` capability required for `exit(0)` on window close
- V.9: Preview auto-relinks: if `target` pane dead but `filePath` matches another editor, use that editor's live content
- V.10: Watcher loads changed file into CRDT before emitting `file-changed` event
- V.11: Editor pane reloads buffer from CRDT on `file-changed` event only when `dirty[paneId] === false`
- V.12: Pane footer drag triggers `startPaneDrag`/`dropPaneOnPane`; drop in half = split, drop in center = swap
- V.13: `dragend` and `Escape` clear pane drag state (`draggingPaneId`, `paneDropTarget`)
- V.14: OS menus (File/Edit/View) emit `menu-action` Tauri events; App.tsx dispatches to store actions

## §K — Keybindings

| binding | action |
|---------|--------|
| Super+Enter | spawn editor |
| Super+T | spawn terminal |
| Super+P | spawn preview |
| Super+B | toggle tree |
| Super+Q | close focused pane |
| Super+O | open workspace folder |
| Super+Shift+O | open single file |
| Super+N | new file |
| Super+S | save |
| Super+Space | toggle float |
| Super+Tab | next pane |
| Super+H/J/K/L | move focus |
| Super+Shift+H/J/K/L | swap focus |
| Super+Ctrl+H/J/K/L | resize |
| Super+V | force vertical split |
| Super+, | toggle settings |
| Alt+T | cycle theme |
| Super+[ / Super+] | prev/next workspace |
| Super+W | close workspace |
| Escape | tile floating pane / clear pane drag state |

## §D — Data Shapes

```typescript
// Pane
{ id: string, kind: 'editor'|'preview'|'terminal'|'tree', target?: string, filePath?: string }

// Node (tile tree)
{ kind: 'pane', paneId: string }
| { kind: 'split', dir: 'h'|'v', ratio: number, a: Node, b: Node }

// WorkspaceState (snapshot)
{ tiled, floating, panes, contents, dirty, focusedPaneId, openFilePaths, nextPaneNum, nextUntitledNum, history, historyIndex }

// PersistedState (disk)
{ version: 1, workspaces: WorkspaceState[], activeWorkspaceIndex, workspacePath }

// Preferences (disk)
{ version: 1, theme: ThemeId, fonts: FontSettings }
```

## §R — Rust Commands

| command | signature | notes |
|---------|-----------|-------|
| `list_dir` | `(path: &str) → Vec<DirEntry>` | hides dotfiles, dirs first |
| `read_file` | `(path: &str) → String` | raw fs read |
| `write_file` | `(path: &str, content: &str) → ()` | raw fs write |
| `pick_folder` | `() → Option<String>` | dialog |
| `pick_file` | `() → Option<String>` | dialog, .md filter |
| `home_dir` | `() → String` | dirs crate |
| `list_fonts` | `() → Vec<FontEntry>` | font-kit system fonts |
| `read_state_file` | `(path: &str) → String` | for state/prefs persistence |
| `write_state_file` | `(path: &str, content: &str) → ()` | creates parent dirs |
| `watch_file` | `(path: String) → ()` | debounced 500ms, loads CRDT, emits `file-changed` |
| `crdt_load_file` | `(path: String, content: String) → Vec<u8>` | loads into yrs Doc |
| `crdt_get_content` | `(path: String) → String` | reads from yrs Doc |

## §M — OS Menus

Native menu bar (Tauri v2 `Menu` API) emits `menu-action` events:

| menu | item | action |
|------|------|--------|
| File | Open Workspace… | `open-workspace` |
| File | Open File… | `open-file` |
| File | New File | `new-file` |
| File | Save | `save` |
| File | Close Window | (native) |
| Edit | Undo/Redo/Cut/Copy/Paste | (native) |
| Edit | Find… | `find` |
| View | Toggle File Tree | `toggle-tree` |
| View | Settings… | `toggle-settings` |
| View | Cycle Theme | `cycle-theme` |

## §B — Bugs / Known Issues

- B.1: ~~Close window doesn't shut down on Linux/KDE~~ — fixed: added `process:default` capability, use `exit(0)` not `destroy()`
- B.2: ~~Preview shows "No source editor" when editor closes even with filePath set~~ — fixed: render guard now checks `!targetExists && !filePath`
- B.3: ~~Preview render effect bailed on `!targetExists`, never rendering fileContent~~ — fixed: removed guard, renders `content` always
- B.4: Watcher thread lives for process lifetime (no unwatch on pane close) — acceptable for now, low overhead
- B.5: `apply_update` in CRDT unused — reserved for future collab
- B.6: ~~Watcher debouncer dropped immediately at function return, file watching never worked~~ — fixed: moved `debouncer` into `spawn_blocking` closure so it lives for thread lifetime

## §T — Tech Stack

| layer | tech |
|-------|------|
| framework | Tauri v2 |
| frontend | React 19, TypeScript, Vite 7 |
| state | Zustand 5 |
| editor | CodeMirror 6 |
| markdown | marked + DOMPurify |
| terminal | xterm.js + tauri-plugin-pty |
| Rust | notify 8, notify-debouncer-full 0.7, yrs 0.26, font-kit, dirs |
| persistence | JSON files via Tauri FS commands |