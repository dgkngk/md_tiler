# Markdown Tiler

A keyboard-driven tiling markdown editor with live preview, terminal, and file tree — all as first-class tileable panes.

Built with [Tauri v2](https://v2.tauri.app/), React 19, TypeScript, and CodeMirror 6.

## Features

- **Tiling layout** — Hyprland-style binary split tree. Split panes horizontally or vertically, resize with keyboard, swap panes instantly
- **Live markdown preview** — Renders from editor content in real-time (editor > file > empty)
- **File tree** — Browse and open files from your workspace directory
- **Integrated terminal** — xterm.js terminal via tauri-plugin-pty
- **File watcher** — Detects external changes and reloads clean buffers automatically
- **Drag-to-split** — Drag pane footers to split or swap panes with 5 drop zones
- **OS menus** — Native File/Edit/View menu bar
- **Multiple workspaces** — Tab between workspaces, each with independent state
- **Theme support** — Paper, Catppuccin, Gruvbox, Nord
- **Keyboard-first** — Full keyboard navigation: focus, swap, resize, float, spawn, close

## Screenshots

> TODO: Add screenshots

## Install

### Linux

Download the `.deb` or `.AppImage` from [Releases](https://github.com/dgkngk/markdown-tiler/releases).

Runtime dependencies (Debian/Ubuntu):
```bash
sudo apt install libwebkit2gtk-4.1-0 libgtk-3-0
```

### macOS

Download the `.dmg` from [Releases](https://github.com/dgkngk/markdown-tiler/releases).

On first launch, right-click → Open to bypass Gatekeeper.

### Windows

Download the `.msi` or `.exe` installer from [Releases](https://github.com/dgkngk/markdown-tiler/releases).

## Build from Source

### Prerequisites

- [Node.js](https://nodejs.org/) 22+
- [Rust](https://rustup.rs/) stable
- Linux: `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`

### Setup

```bash
git clone https://github.com/dgkngk/markdown-tiler.git
cd markdown-tiler
npm install
```

### Development

```bash
npm run tauri dev
```

### Production Build

```bash
npm run tauri build
```

Output goes to `src-tauri/target/release/bundle/`.

## Keybindings

| Binding | Action |
|---------|--------|
| Super+Enter | Spawn editor |
| Super+T | Spawn terminal |
| Super+P | Spawn preview |
| Super+B | Toggle file tree |
| Super+Q | Close focused pane |
| Super+O | Open workspace folder |
| Super+Shift+O | Open single file |
| Super+N | New file |
| Super+S | Save |
| Super+Space | Toggle floating pane |
| Super+Tab | Next pane |
| Super+H/J/K/L | Move focus |
| Super+Shift+H/J/K/L | Swap focus |
| Super+Ctrl+H/J/K/L | Resize |
| Super+V | Force vertical split |
| Super+, | Toggle settings |
| Alt+T | Cycle theme |
| Super+[ / Super+] | Previous/next workspace |
| Super+W | Close workspace |
| Escape | Tile floating pane / clear drag state |

## Testing

```bash
# JS/TS unit tests
npm test

# Rust unit tests
cd src-tauri && cargo test --lib

# Type check
npx tsc --noEmit

# Lint
cd src-tauri && cargo fmt --check --all && cargo clippy -- -D warnings
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Tauri v2 |
| Frontend | React 19, TypeScript, Vite 7 |
| State | Zustand 5 |
| Editor | CodeMirror 6 |
| Markdown | marked + DOMPurify |
| Terminal | xterm.js + tauri-plugin-pty |
| Rust | notify, notify-debouncer-full, yrs, font-kit, dirs |
| Persistence | JSON files via Tauri FS commands |

## License

MIT