# Markdown Tiler — Product Spec

A keyboard-driven, Hyprland-style tiling markdown editor. Every visible thing is a **pane** in a tile tree; new panes auto-tile, splits are explicit, and one pane is always **focused** (border glow). No tabs, no MDI — panes are the unit of grouping.

---

## 0. Launch flow

The app does not assume an open workspace. First-run / no-workspace state shows a **welcome pane** (single full-window pane, no splits) with two actions:

1. **Open folder** — `Super+O` → native folder picker → workspace opens, file tree pane spawns on the left, welcome pane closes
2. **New file** — `Super+N` → prompts for filename in the status bar → creates an `untitled-N.md` buffer (no workspace), opens it as the only pane (editor)

If the user opens a single `.md` file via the OS (double-click, `open foo.md` from terminal):
- Single editor pane, no tree, no preview, no terminal — just the file.
- Everything else is opt-in from there (`Super+P` for preview, `Super+T` for terminal, drag a tab to split, etc.).

Welcome pane visual: centered card with the two actions as big buttons + recent workspaces list below. Theme-tinted, no chrome.

---

## 1. Goals & non-goals

**Goals**
- Editor + live preview + terminal + file tree, all as first-class tileable panes
- **Fully dynamic tiling** — no presets, no fixed layouts. Every arrangement is reachable from any other through the same primitive ops (spawn, split, close, drag, float).
- Keyboard-first (Hyprland keybinds), mouse fallback for everything
- Three first-party themes; theme switch is one keystroke
- Single screen, no modal dialogs, no settings window in MVP

**Non-goals (MVP)**
- Layout presets / "snap to layout" — emergent layouts only
- Tabbed pane groups (panes are the grouping mechanism)
- Plugins / extension API
- Collaborative editing
- Git UI (terminal handles it)
- Mobile / touch

---

## 2. Panes

A **pane** is one of four kinds:

| kind | role | content |
|---|---|---|
| `tree` | file browser | folder tree of the open workspace |
| `editor` | code editor | one open file (markdown or other text) |
| `preview` | live render | rendered output of a target editor pane |
| `terminal` | shell | local pty, cwd = workspace root |

**Pane invariants**
- Exactly one pane is **focused** at all times.
- Each pane has a unique stable `id` (used in keybinds, persistence).
- Each `preview` pane has a `target: editorId` — it re-renders on every keystroke in that editor (debounced 80 ms).
- Each `editor` pane has exactly one open file. Opening a second file from the tree replaces the file in the focused editor pane (or splits — see §4).

**Focused pane visual**
- 2 px outer border in theme accent (`#c96442` / `#cba6f7` / `#fabd2f`)
- 14 px outer glow at 22 % opacity of accent
- Footer label fully drawn (file name + dot + badge)

**Unfocused pane visual**
- 1.5 px line in theme `line` color, no glow
- Footer label collapses to a small "ghost pill" at bottom-right (8 px padding, mono 9 px, 55 % opacity, theme `chrome` background)

---

## 3. Tile tree

Layout is a **binary tree** of nodes — there are no presets, no named layouts. Every arrangement is just a state of this tree, reachable from any other state through the primitive operations below.

```ts
type Node =
  | { kind: 'pane', paneId: string }
  | { kind: 'split', dir: 'h' | 'v', ratio: number, a: Node, b: Node };

type FloatingPane = { paneId: string, x: number, y: number, w: number, h: number };

type Workspace = {
  tiled: Node | null,           // null = no tiled panes (e.g. only floating)
  floating: FloatingPane[],     // panes lifted out of the tree
  focusedPaneId: string,
};
```

- `dir: 'v'` = vertical divider (panes side-by-side, left/right)
- `dir: 'h'` = horizontal divider (panes stacked, top/bottom)
- `ratio` is `a`'s share of the parent rect (0.05 … 0.95, default 0.5)
- Resizing a divider mutates `ratio`. Closing a pane collapses its split node into the sibling.
- Floating panes render above the tile tree with shadow + 2 px accent border. They don't participate in tile math.

### 3.1 Primitive operations (the only state mutations)

```ts
spawn(kind, opts?)              // add a new pane (auto-tiled or floating)
close(paneId)                   // remove a pane; collapse its split node into sibling
split(paneId, dir, newPane)     // explicit split — same as spawn but you choose dir
move(paneId, dir)               // swap with neighbor in given direction
resize(paneId, dir, delta)      // adjust the closest ratio in that direction
focus(paneId)                   // set focusedPaneId
float(paneId)                   // lift pane out of tree → floating list
tile(paneId, dropTarget)        // drop floating (or tiled) pane back into tree at target
```

That's the complete API. Every layout the user can produce is some sequence of these calls.

### 3.2 Spawn / auto-tile rules

When **any** new pane appears (Super+P, Super+T, file opened from tree, etc.):
1. If the tile tree is empty → it becomes the root pane.
2. Else find the **focused leaf**.
3. If that leaf's rect is wider than tall → split **vertically** (new pane on the right).
4. Else → split **horizontally** (new pane below).
5. The user can override step 3/4 by holding `Super+V` (force vertical) or `Super+H` (force horizontal) before triggering the spawn.

This is the "auto-tile" behavior. There are **no preset layouts** — the six wireframe variants are emergent states the user reaches by spawning and arranging panes.

### 3.3 Pane lifetimes are independent

A `preview` pane has a `target: editorId` but **does not die when its target editor closes**. Instead:
- If target editor is closed → preview shows "no source" placeholder + a "pick source" button (lists open editor panes).
- Closing a preview pane never affects its source editor.
- Same logic for terminal panes (always independent).

This is key to the user's mental model: every pane is its own window in the WM.

---

## 4. File operations

- **Open workspace**: `Super+O` → native folder picker → tree pane spawns (auto-tiled per spawn rules)
- **Open single file** (no workspace): `File → Open File` or `Super+Shift+O` → opens just an editor pane
- **Open file from tree**:
  - Click → opens in focused editor pane (replaces content); if focused pane is not an editor, spawns a new editor pane via spawn rules
  - `Cmd-click` or middle-click → always spawns a new editor pane
  - Drag a file from the tree onto a pane → see drop zones (§ 4.1)
- **New file**: `Super+N` → prompt in status bar → creates `untitled-N.md` in workspace root (or anonymous if no workspace), opens in new editor pane
- **Save**: `Super+S` (writes file). Dirty editor panes show `●` before name in footer.
- **Close pane**: `Super+Q` (with confirm if dirty editor)

### 4.1 Drag-to-split

Any pane footer label is draggable. Drag begins after 4 px movement. While dragging:
- Source pane shows a 50 % opacity ghost
- Every other pane shows **five drop zones** as the cursor enters: top-half, right-half, bottom-half, left-half, center
- Drop in a half → calls `split(targetPaneId, dir, draggedPane)` with the matching dir
- Drop in center → swaps the two panes (`move`)
- Drop outside the window → calls `float(draggedPane)` at cursor position
- `Esc` cancels the drag

### 4.2 Float / unfloat

- `Super+Space` toggles floating on the focused pane.
  - Tiled → floating: pane lifts out, becomes 60 % × 60 % centered, with 2 px accent border + drop shadow.
  - Floating → tiled: pane re-enters the tree at the focused tiled pane via spawn rules.
- Drag a floating pane's footer to move it; drag an edge to resize.
- `Esc` while focused on a floating pane sends it back to the tree.

---

## 5. Keybindings (Hyprland convention)

`Super` = `Cmd` on macOS, `Win` on Windows, `Super` on Linux.

| binding | action |
|---|---|
| `Super+Enter` | spawn editor pane (empty buffer) |
| `Super+T` | spawn terminal pane |
| `Super+P` | spawn preview pane (targets focused editor) |
| `Super+B` | toggle file-tree pane |
| `Super+V` | force next split = vertical |
| `Super+H` | force next split = horizontal |
| `Super+Q` | close focused pane |
| `Super+H/J/K/L` | move focus left/down/up/right |
| `Super+Shift+H/J/K/L` | swap focused pane with neighbor |
| `Super+Ctrl+H/J/K/L` | resize focused pane (5 %/step) |
| `Super+Tab` | next pane (DFS order) |
| `Super+Space` | toggle floating mode on focused pane |
| `Super+F` | maximize focused pane (toggle) |
| `Super+O` | open workspace folder |
| `Super+Shift+O` | open single file |
| `Super+N` | new file |
| `Super+S` | save focused editor |
| `Super+Shift+S` | save as |
| `Super+,` | open Tweaks panel (theme) |
| `Alt+T` | cycle theme |
| `Esc` | clear modal state (drop zones, drag) |

> No `Super+1..6` layout-preset binds — there are no presets.

Right-click any pane for a context menu: **Open preview**, **Open terminal here**, **Float**, **Close**, **Move to new window** (post-MVP).

Keybinds are **rebindable** — stored in `~/.config/markdown-tiler/keys.toml` (post-MVP).

---

## 6. Themes

Three first-party themes; user picks one, applies globally.

| id | role | bg | fg | accent | line | chrome |
|---|---|---|---|---|---|---|
| `paper` | warm light | `#fafaf7` | `#1a1a1a` | `#c96442` | `#c8c6bd` | `#ece9e0` |
| `catppuccin` | dark, lavender | `#1e1e2e` | `#cdd6f4` | `#cba6f7` | `#45475a` | `#181825` |
| `gruvbox` | warm dark | `#282828` | `#ebdbb2` | `#fabd2f` | `#504945` | `#1d2021` |

Each theme defines: `bg`, `fg`, `muted`, `sub`, `line`, `accent`, `glow` (= accent), `glowSoft` (= accent at 22 % alpha), `chrome` (pane bar bg), `tab`, `tabActive`.

Editor syntax highlighting uses each theme's accent for headings, `sub` for code blocks, `fg` for body. Markdown preview uses `fg` body, `accent` for h1, theme-tinted `<code>` background.

---

## 7. Status bar (bottom, fixed 22 px)

Left → right:
1. Workspace pills `1 2 3 4` (Hyprland-style; `Super+W,1..4` switches)
2. `layout: <preset>` (e.g. `3·H` or `splitting…`)
3. `UTF-8`
4. `● <focused-file-name>` in accent color (dot present if dirty)

Status bar is one line of mono 10 px, theme `chrome` background, hairline top border.

---

## 8. Editor pane internals

- CodeMirror 6 (recommended) or Monaco
- Soft wrap on, line numbers in `muted` at 55 % opacity
- Markdown grammar; headings rendered in `accent`, bold/italic with real weight/style
- Tab = 2 spaces (configurable post-MVP)
- Vim mode: off by default, on via `Super+,` toggle
- Cursor: 2 px caret in accent color, blinks 1 Hz (steps(2))
- File watcher reloads buffer if file changes externally and buffer is clean

---

## 9. Preview pane internals

- `marked` for parsing → `DOMPurify` for sanitization
- Body font: `Inter` 12 px / 1.5 line-height
- H1: `Caveat` 700 28 px (theme accent)
- H2: `Caveat` 700 20 px
- Code blocks: theme `tab` background, 2 px left border in accent, mono 10 px
- Inline code: theme `tab` background, 3 px radius, 0 4 px padding
- Scroll-syncs with the target editor on a 1-to-1 line basis (best-effort)
- Re-renders on editor change (80 ms debounce)

---

## 10. Terminal pane internals

- xterm.js (web) + node-pty (Electron) **or** `tauri-plugin-shell` (Tauri, recommended)
- Default shell: user's `$SHELL` (`zsh`, `bash`, `pwsh`, etc.)
- cwd = workspace root on spawn
- Green `~/notes` path prompt, lavender/cyan `❯` glyph (theme-tinted)
- Click the pane to focus (so keypresses go to pty, not the WM)

---

## 11. File tree pane internals

- Reads workspace folder via Tauri `fs` plugin (or Electron `fs`)
- Lazy expands on click; `▸` collapsed, `▾` expanded
- Active file: theme `accent` foreground, `glowSoft` background, 2 px accent left border
- Hidden files (dotfiles): hidden by default, toggle with `Super+.`
- Right-click: rename / delete / new file / new folder / reveal in OS

---

## 12. Persistence

Per workspace, in `<workspace>/.mdtiler/state.json`:

```json
{
  "version": 1,
  "theme": "paper",
  "tiled": <Node | null>,       // tile tree (null if only floating panes / welcome)
  "floating": [                 // floating panes outside the tree
    { "paneId": "p4", "x": 240, "y": 80, "w": 600, "h": 400 }
  ],
  "openFiles": ["docs/readme.md", "todo.md"],
  "focusedPaneId": "p3",
  "scrollPositions": { "p2": 142 }
}
```

App restores this on next open. If `tiled` references files that no longer exist, those panes open with an error placeholder + "pick replacement file" prompt — the layout itself is preserved.

Global config in `~/.config/markdown-tiler/config.toml`: theme override, keybinds (post-MVP).

---

## 13. Tech stack (recommended)

- **Shell**: Tauri 2 (Rust + webview, ~3 MB bundle)
- **UI**: React 18 + TypeScript
- **Editor**: CodeMirror 6 (`@codemirror/lang-markdown`, `@codemirror/theme-one-dark` as base)
- **Markdown**: `marked` + `DOMPurify`
- **Terminal**: xterm.js + `tauri-plugin-shell`
- **State**: Zustand (tile tree + theme + focus)
- **Tile tree math**: hand-rolled (~150 lines, see Appendix A)
- **File watcher**: `notify` crate via Tauri command

Why Tauri over Electron: 30× smaller bundle, native menus already integrated, Rust shell plugin handles pty cleanly. The React UI from the prototype ports almost unchanged.

---

## 14. Walkthroughs (canonical scenarios)

These are the journeys the wireframes illustrate, expressed as primitive ops to validate the model.

### Scenario A — open one file, add preview, add second file
1. App launches → welcome pane.
2. User opens `readme.md` → welcome pane closes, single editor pane (full window).
3. `Super+P` → spawn preview, auto-vsplits → editor | preview.
4. User opens `notes.md` from `Super+Shift+O` → focused pane is editor, but `Cmd-click` semantics not in play, so it **replaces** `readme.md` (per § 4). To get both: drag `notes.md` from a tree pane to the editor's bottom-half drop zone → split horizontally → editor (notes) on bottom, editor (readme) on top, preview still on the right.
5. User closes the readme editor → preview stays (shows "no source" placeholder until user picks `notes.md` as source).

### Scenario B — terminal both top and bottom
1. From scenario A's end state.
2. `Super+T` → terminal spawns, auto-tiles below the focused pane.
3. Focus the editor again → `Super+H` then `Super+T` → another terminal spawns, this one above the editor. Now there's terminal-top **and** terminal-bottom.

### Scenario C — float the preview
1. From any state with a preview pane focused.
2. `Super+Space` → preview lifts out, becomes a 60 % × 60 % centered floating window with shadow.
3. Drag its footer to reposition. Drag its edges to resize.
4. `Super+Space` again → snaps back into the tile tree.

### Scenario D — drag tab from one pane to split another
1. Two editor panes side-by-side.
2. User drags the right pane's footer label.
3. Cursor enters the left pane → 5 drop zones appear (top/right/bottom/left/center halves).
4. Drop in bottom-half → right pane's content moves under the left pane (horizontal split). Right slot collapses.

---

## 15. Milestones

1. **M1 — Tile tree** (1 week). Welcome pane, primitive ops (spawn/split/close/move/resize/float/tile), focus, all keybinds for navigation. Static placeholder content in panes.
2. **M2 — Editor + Preview** (1 week). CodeMirror in editor panes, `marked` in preview panes, preview targets focused editor and survives editor close. Live render works.
3. **M3 — File system** (3 days). Tree pane reads real folder, open/save/new file, dirty tracking, drag-from-tree to drop zones.
4. **M4 — Terminal** (3 days). xterm.js + pty plugin, terminal pane works.
5. **M5 — Themes + persistence** (3 days). Three themes, state file (workspace tile tree + floating list), Tweaks panel.
6. **M6 — Polish** ✅ (1 week). Drag-to-split with 5 drop zones, floating window edges/move, file watcher (editor reload on external change), OS menus (File/Edit/View), packaging.

**Total: ~5 weeks single dev** for a feature-complete v1.

---

## Appendix A — tile tree operations (pseudo-code)

```ts
// Find the focused leaf's path in the tree
function findPath(node, paneId, path = []): string[] | null { ... }

// Split a leaf into a new split node
function splitLeaf(tree, paneId, dir, newPane, ratio = 0.5): Node {
  return mapNode(tree, n =>
    n.kind === 'pane' && n.paneId === paneId
      ? { kind: 'split', dir, ratio, a: n, b: { kind: 'pane', paneId: newPane.id } }
      : n
  );
}

// Close a pane: collapse its split into the sibling
function closePane(tree, paneId): Node { ... }

// Move focus: walk the tree by direction (h/j/k/l)
function focusNeighbor(tree, focused, dir): string { ... }

// Compute pane rects from tree + container size (for rendering)
function layoutRects(node, rect): Map<paneId, Rect> { ... }
```

The reference implementation in the prototype uses a **fixed grid** for the six presets — production should use the dynamic binary tree above.
