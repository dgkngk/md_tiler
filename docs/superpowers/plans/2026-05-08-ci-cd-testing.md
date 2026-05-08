# CI/CD & Testing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Set up GitHub Actions CI/CD pipeline with cross-platform builds and add unit tests for core logic modules.

**Architecture:** Three-job CI (lint → test → build) on PRs/pushes to main. Cross-platform build matrix (Linux/macOS/Windows) with release publishing on tags. Vitest for JS/TS tests, cargo test for Rust tests. No code signing, no auto-updater, no E2E — pragmatic for solo dev.

**Tech Stack:** GitHub Actions, Vitest, cargo test, tauri-apps/tauri-action

---

## File Structure

| Action | File | Responsibility |
|--------|------|----------------|
| Create | `.github/workflows/ci.yml` | CI pipeline: lint, test, build, release |
| Create | `src/lib/tree.test.ts` | Unit tests for tree layout engine |
| Create | `src/lib/dropZone.test.ts` | Unit tests for drop zone detection |
| Modify | `src-tauri/src/crdt.rs` | Add `#[cfg(test)] mod tests` block |
| Modify | `package.json` | Add vitest devDependency + test script |
| Modify | `vite.config.ts` | Add vitest config (test block) |
| Create | `src/test-setup.ts` | Vitest jsdom setup file |

---

### Task 1: Add Vitest to project

**Files:**
- Modify: `package.json`
- Modify: `vite.config.ts`
- Create: `src/test-setup.ts`

- [ ] **Step 1: Install vitest and jsdom**

```bash
cd /home/dgkngk/workspace/md_tiler/markdown-tiler && npm install -D vitest jsdom
```

- [ ] **Step 2: Add test script to package.json**

In `package.json`, add to `scripts`:

```json
"test": "vitest run",
"test:watch": "vitest"
```

- [ ] **Step 3: Add vitest config to vite.config.ts**

Replace the entire file with:

```ts
/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// @ts-expect-error process is a nodejs global
const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(async () => ({
  plugins: [react()],

  test: {
    environment: "jsdom",
    globals: true,
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
  },

  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
}));
```

- [ ] **Step 4: Create test setup file**

Create `src/test-setup.ts`:

```ts
// Vitest jsdom setup — empty for now, extend as needed
```

- [ ] **Step 5: Verify vitest runs (no tests yet, should pass)**

```bash
cd /home/dgkngk/workspace/md_tiler/markdown-tiler && npx vitest run
```

Expected: "No test files found" exit 0 or similar — vitest installed and configured.

- [ ] **Step 6: Commit**

```bash
cd /home/dgkngk/workspace/md_tiler/markdown-tiler && git add package.json package-lock.json vite.config.ts src/test-setup.ts && git commit -m "chore: add vitest for JS/TS unit testing"
```

---

### Task 2: Write tree.ts unit tests

**Files:**
- Create: `src/lib/tree.test.ts`

- [ ] **Step 1: Write comprehensive tree tests**

Create `src/lib/tree.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import {
  Node,
  Rect,
  layoutRects,
  findPath,
  splitLeaf,
  closePane,
  focusNeighbor,
  swapPanes,
  resizePane,
  collectPaneIds,
  setSplitRatioByPath,
} from "./tree";

// Helper: make a pane node
const pane = (id: string): Node => ({ kind: "pane", paneId: id });

// Helper: make a split node
const split = (
  dir: "h" | "v",
  ratio: number,
  a: Node,
  b: Node,
): Node => ({ kind: "split", dir, ratio, a, b });

const FULL_RECT: Rect = { x: 0, y: 0, w: 1000, h: 800 };

describe("layoutRects", () => {
  it("returns single pane rect for leaf node", () => {
    const tree = pane("a");
    const rects = layoutRects(tree, FULL_RECT);
    expect(rects.get("a")).toEqual(FULL_RECT);
  });

  it("splits vertically with 0.5 ratio", () => {
    const tree = split("v", 0.5, pane("a"), pane("b"));
    const rects = layoutRects(tree, FULL_RECT);
    expect(rects.get("a")).toEqual({ x: 0, y: 0, w: 500, h: 800 });
    expect(rects.get("b")).toEqual({ x: 500, y: 0, w: 500, h: 800 });
  });

  it("splits horizontally with 0.5 ratio", () => {
    const tree = split("h", 0.5, pane("a"), pane("b"));
    const rects = layoutRects(tree, FULL_RECT);
    expect(rects.get("a")).toEqual({ x: 0, y: 0, w: 1000, h: 400 });
    expect(rects.get("b")).toEqual({ x: 0, y: 400, w: 1000, h: 400 });
  });

  it("handles nested splits", () => {
    // Left-right split, left side split top-bottom
    const tree = split("v", 0.5, split("h", 0.5, pane("a"), pane("b")), pane("c"));
    const rects = layoutRects(tree, FULL_RECT);
    expect(rects.get("a")).toEqual({ x: 0, y: 0, w: 500, h: 400 });
    expect(rects.get("b")).toEqual({ x: 0, y: 400, w: 500, h: 400 });
    expect(rects.get("c")).toEqual({ x: 500, y: 0, w: 500, h: 800 });
  });

  it("respects non-0.5 ratios", () => {
    const tree = split("v", 0.3, pane("a"), pane("b"));
    const rects = layoutRects(tree, FULL_RECT);
    expect(rects.get("a")).toEqual({ x: 0, y: 0, w: 300, h: 800 });
    expect(rects.get("b")).toEqual({ x: 300, y: 0, w: 700, h: 800 });
  });
});

describe("findPath", () => {
  it("finds path to root pane", () => {
    const tree = pane("a");
    expect(findPath(tree, "a")).toEqual([]);
  });

  it("finds path in simple split", () => {
    const tree = split("v", 0.5, pane("a"), pane("b"));
    expect(findPath(tree, "a")).toEqual(["a"]);
    expect(findPath(tree, "b")).toEqual(["b"]);
  });

  it("finds path in nested split", () => {
    const tree = split("v", 0.5, split("h", 0.5, pane("a"), pane("b")), pane("c"));
    expect(findPath(tree, "a")).toEqual(["a", "a"]);
    expect(findPath(tree, "b")).toEqual(["a", "b"]);
    expect(findPath(tree, "c")).toEqual(["b"]);
  });

  it("returns null for missing pane", () => {
    const tree = pane("a");
    expect(findPath(tree, "z")).toBeNull();
  });
});

describe("splitLeaf", () => {
  it("splits a root pane into a split", () => {
    const tree = pane("a");
    const result = splitLeaf(tree, "a", "v", "b");
    expect(result).toEqual(split("v", 0.5, pane("a"), pane("b")));
  });

  it("splits with 'before' placement", () => {
    const tree = pane("a");
    const result = splitLeaf(tree, "a", "v", "b", 0.5, "before");
    expect(result).toEqual(split("v", 0.5, pane("b"), pane("a")));
  });

  it("splits a nested pane", () => {
    const tree = split("v", 0.5, pane("a"), pane("b"));
    const result = splitLeaf(tree, "b", "h", "c");
    expect(result).toEqual(
      split("v", 0.5, pane("a"), split("h", 0.5, pane("b"), pane("c"))),
    );
  });

  it("returns unchanged tree if pane not found", () => {
    const tree = pane("a");
    const result = splitLeaf(tree, "z", "v", "b");
    expect(result).toEqual(tree);
  });
});

describe("closePane", () => {
  it("returns null when closing the only pane", () => {
    const tree = pane("a");
    expect(closePane(tree, "a")).toBeNull();
  });

  it("collapses a split when closing one child", () => {
    const tree = split("v", 0.5, pane("a"), pane("b"));
    expect(closePane(tree, "a")).toEqual(pane("b"));
    expect(closePane(tree, "b")).toEqual(pane("a"));
  });

  it("collapses nested split correctly", () => {
    const tree = split("v", 0.5, split("h", 0.5, pane("a"), pane("b")), pane("c"));
    // Close "b" → left side becomes just pane("a")
    expect(closePane(tree, "b")).toEqual(split("v", 0.5, pane("a"), pane("c")));
  });

  it("returns unchanged tree if pane not found", () => {
    const tree = split("v", 0.5, pane("a"), pane("b"));
    expect(closePane(tree, "z")).toEqual(tree);
  });
});

describe("focusNeighbor", () => {
  const tree = split("v", 0.5, pane("a"), pane("b"));

  it("finds right neighbor", () => {
    expect(focusNeighbor(tree, "a", "right")).toBe("b");
  });

  it("finds left neighbor", () => {
    expect(focusNeighbor(tree, "b", "left")).toBe("a");
  });

  it("returns null when no neighbor in direction", () => {
    expect(focusNeighbor(pane("a"), "a", "right")).toBeNull();
  });
});

describe("swapPanes", () => {
  it("swaps two panes in a simple split", () => {
    const tree = split("v", 0.5, pane("a"), pane("b"));
    const result = swapPanes(tree, "a", "b");
    expect(result).toEqual(split("v", 0.5, pane("b"), pane("a")));
  });

  it("swaps panes in nested structure", () => {
    const tree = split("v", 0.5, split("h", 0.5, pane("a"), pane("b")), pane("c"));
    const result = swapPanes(tree, "a", "c");
    expect(result).toEqual(split("v", 0.5, split("h", 0.5, pane("c"), pane("b")), pane("a")));
  });

  it("returns unchanged tree if one pane not found", () => {
    const tree = pane("a");
    const result = swapPanes(tree, "a", "z");
    expect(result).toEqual(tree);
  });
});

describe("resizePane", () => {
  it("resizes a pane in a vertical split", () => {
    const tree = split("v", 0.5, pane("a"), pane("b"));
    const result = resizePane(tree, "a", "right", 0.1);
    expect(result.kind).toBe("split");
    if (result.kind === "split") {
      expect(result.ratio).toBeGreaterThan(0.5);
    }
  });

  it("clamps ratio between 0.05 and 0.95", () => {
    const tree = split("v", 0.5, pane("a"), pane("b"));
    const result = resizePane(tree, "a", "right", 10);
    if (result.kind === "split") {
      expect(result.ratio).toBe(0.95);
    }
  });
});

describe("setSplitRatioByPath", () => {
  it("sets ratio at root split", () => {
    const tree = split("v", 0.5, pane("a"), pane("b"));
    const result = setSplitRatioByPath(tree, ["a"], 0.7);
    if (result.kind === "split") {
      expect(result.ratio).toBe(0.7);
    }
  });

  it("clamps ratio to [0.05, 0.95]", () => {
    const tree = split("v", 0.5, pane("a"), pane("b"));
    const result = setSplitRatioByPath(tree, ["a"], 0);
    if (result.kind === "split") {
      expect(result.ratio).toBe(0.05);
    }
  });
});

describe("collectPaneIds", () => {
  it("collects from single pane", () => {
    expect(collectPaneIds(pane("a"))).toEqual(["a"]);
  });

  it("collects from split in DFS order", () => {
    const tree = split("v", 0.5, split("h", 0.5, pane("a"), pane("b")), pane("c"));
    expect(collectPaneIds(tree)).toEqual(["a", "b", "c"]);
  });
});
```

- [ ] **Step 2: Run tests to verify they pass**

```bash
cd /home/dgkngk/workspace/md_tiler/markdown-tiler && npx vitest run src/lib/tree.test.ts
```

Expected: All tests pass.

- [ ] **Step 3: Commit**

```bash
cd /home/dgkngk/workspace/md_tiler/markdown-tiler && git add src/lib/tree.test.ts && git commit -m "test: add unit tests for tree layout engine"
```

---

### Task 3: Write dropZone.ts unit tests

**Files:**
- Create: `src/lib/dropZone.test.ts`

- [ ] **Step 1: Write drop zone tests**

Create `src/lib/dropZone.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { detectDropZone, DropZone } from "./dropZone";

// Helper: make a DOMRect-like object
const rect = (x: number, y: number, w: number, h: number): DOMRect =>
  ({ x, y, width: w, height: h, left: x, top: y, right: x + w, bottom: y + h }) as DOMRect;

describe("detectDropZone", () => {
  const r = rect(0, 0, 100, 100);

  it("returns center for center of rect", () => {
    expect(detectDropZone(50, 50, r)).toBe("center");
  });

  it("returns center for slightly off-center", () => {
    expect(detectDropZone(40, 40, r)).toBe("center");
    expect(detectDropZone(60, 60, r)).toBe("center");
  });

  it("returns top for top edge", () => {
    expect(detectDropZone(50, 5, r)).toBe("top");
  });

  it("returns bottom for bottom edge", () => {
    expect(detectDropZone(50, 95, r)).toBe("bottom");
  });

  it("returns left for left edge", () => {
    expect(detectDropZone(5, 50, r)).toBe("left");
  });

  it("returns right for right edge", () => {
    expect(detectDropZone(95, 50, r)).toBe("right");
  });

  it("returns top for top-left corner (closer to top)", () => {
    expect(detectDropZone(10, 5, r)).toBe("top");
  });

  it("returns left for bottom-left corner (closer to left)", () => {
    expect(detectDropZone(5, 90, r)).toBe("left");
  });

  it("works with offset rect", () => {
    const offsetRect = rect(200, 100, 400, 300);
    // Center of offset rect: x=400, y=250
    expect(detectDropZone(400, 250, offsetRect)).toBe("center");
    // Top of offset rect
    expect(detectDropZone(400, 110, offsetRect)).toBe("top");
    // Right of offset rect
    expect(detectDropZone(590, 250, offsetRect)).toBe("right");
  });
});
```

- [ ] **Step 2: Run tests to verify they pass**

```bash
cd /home/dgkngk/workspace/md_tiler/markdown-tiler && npx vitest run src/lib/dropZone.test.ts
```

Expected: All tests pass.

- [ ] **Step 3: Commit**

```bash
cd /home/dgkngk/workspace/md_tiler/markdown-tiler && git add src/lib/dropZone.test.ts && git commit -m "test: add unit tests for drop zone detection"
```

---

### Task 4: Add Rust unit tests for crdt.rs

**Files:**
- Modify: `src-tauri/src/crdt.rs`

- [ ] **Step 1: Add test module to crdt.rs**

Append to `src-tauri/src/crdt.rs`:

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_load_and_get() {
        let mut mgr = CrdtManager::new();
        mgr.load_file("/test.md", "# Hello");
        assert_eq!(mgr.get_content("/test.md").unwrap(), "# Hello");
    }

    #[test]
    fn test_get_missing() {
        let mgr = CrdtManager::new();
        assert!(mgr.get_content("/nonexistent").is_none());
    }

    #[test]
    fn test_overwrite() {
        let mut mgr = CrdtManager::new();
        mgr.load_file("/test.md", "v1");
        mgr.load_file("/test.md", "v2");
        assert_eq!(mgr.get_content("/test.md").unwrap(), "v2");
    }

    #[test]
    fn test_multiple_files() {
        let mut mgr = CrdtManager::new();
        mgr.load_file("/a.md", "alpha");
        mgr.load_file("/b.md", "beta");
        assert_eq!(mgr.get_content("/a.md").unwrap(), "alpha");
        assert_eq!(mgr.get_content("/b.md").unwrap(), "beta");
    }
}
```

- [ ] **Step 2: Run cargo test**

```bash
cd /home/dgkngk/workspace/md_tiler/markdown-tiler/src-tauri && cargo test --lib crdt
```

Expected: 4 tests pass.

- [ ] **Step 3: Commit**

```bash
cd /home/dgkngk/workspace/md_tiler/markdown-tiler && git add src-tauri/src/crdt.rs && git commit -m "test: add Rust unit tests for CrdtManager"
```

---

### Task 5: Create GitHub Actions CI workflow

**Files:**
- Create: `.github/workflows/ci.yml`

- [ ] **Step 1: Create the CI workflow file**

Create `.github/workflows/ci.yml`:

```yaml
name: CI

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  workflow_dispatch:

concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

env:
  CARGO_TERM_COLOR: always
  CARGO_INCREMENTAL: 0

jobs:
  # ── Lint (fast) ──────────────────────────────────────────────
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: npm
          cache-dependency-path: package-lock.json

      - uses: dtolnay/rust-toolchain@stable
        with:
          components: clippy, rustfmt

      - name: Install Linux deps
        run: |
          sudo apt-get update
          sudo apt-get install -y libwebkit2gtk-4.1-dev libgtk-3-dev \
            libayatana-appindicator3-dev librsvg2-dev

      - name: Rust fmt check
        working-directory: src-tauri
        run: cargo fmt --check --all

      - name: Rust clippy
        working-directory: src-tauri
        run: cargo clippy -- -D warnings

      - name: npm ci
        run: npm ci

      - name: TypeScript check
        run: npx tsc --noEmit

  # ── Test ─────────────────────────────────────────────────────
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: npm
          cache-dependency-path: package-lock.json

      - uses: dtolnay/rust-toolchain@stable

      - name: Install Linux deps
        run: |
          sudo apt-get update
          sudo apt-get install -y libwebkit2gtk-4.1-dev libgtk-3-dev \
            libayatana-appindicator3-dev librsvg2-dev

      - name: npm ci
        run: npm ci

      - name: cargo test
        working-directory: src-tauri
        run: cargo test --lib

      - name: npm test
        run: npm test

  # ── Build (cross-platform) ───────────────────────────────────
  build:
    needs: [lint, test]
    strategy:
      fail-fast: false
      matrix:
        include:
          - os: ubuntu-latest
            target: x86_64-unknown-linux-gnu
          - os: macos-latest
            target: aarch64-apple-darwin
          - os: windows-latest
            target: x86_64-pc-windows-msvc
    runs-on: ${{ matrix.os }}
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: npm
          cache-dependency-path: package-lock.json

      - uses: dtolnay/rust-toolchain@stable
        with:
          targets: ${{ matrix.target }}

      - name: Install Linux deps
        if: runner.os == 'Linux'
        run: |
          sudo apt-get update
          sudo apt-get install -y libwebkit2gtk-4.1-dev libgtk-3-dev \
            libayatana-appindicator3-dev librsvg2-dev libasound2-dev

      - name: npm ci
        run: npm ci

      - uses: Swatinem/rust-cache@v2
        with:
          workspaces: src-tauri -> target

      - name: Tauri build
        uses: tauri-apps/tauri-action@v0
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        with:
          args: --target ${{ matrix.target }}

      - name: Upload artifacts
        uses: actions/upload-artifact@v4
        with:
          name: markdown-tiler-${{ matrix.os }}
          path: |
            src-tauri/target/${{ matrix.target }}/release/bundle/deb/*.deb
            src-tauri/target/${{ matrix.target }}/release/bundle/appimage/*.AppImage
            src-tauri/target/${{ matrix.target }}/release/bundle/dmg/*.dmg
            src-tauri/target/${{ matrix.target }}/release/bundle/msi/*.msi
            src-tauri/target/${{ matrix.target }}/release/bundle/nsis/*.exe
          if-no-files-found: ignore

  # ── Release (on tags only) ───────────────────────────────────
  release:
    needs: build
    if: startsWith(github.ref, 'refs/tags/v')
    runs-on: ubuntu-latest
    steps:
      - uses: actions/download-artifact@v4
        with:
          path: artifacts

      - name: Create GitHub Release
        uses: softprops/action-gh-release@v2
        with:
          files: artifacts/**/*
          generate_release_notes: true
```

- [ ] **Step 2: Commit**

```bash
cd /home/dgkngk/workspace/md_tiler/markdown-tiler && git add .github/workflows/ci.yml && git commit -m "ci: add GitHub Actions CI/CD pipeline with lint, test, build, release"
```

---

### Task 6: Verify everything works locally

**Files:** None (verification only)

- [ ] **Step 1: Run JS tests**

```bash
cd /home/dgkngk/workspace/md_tiler/markdown-tiler && npm test
```

Expected: All vitest tests pass (tree.test.ts + dropZone.test.ts).

- [ ] **Step 2: Run Rust tests**

```bash
cd /home/dgkngk/workspace/md_tiler/markdown-tiler/src-tauri && cargo test --lib
```

Expected: All cargo tests pass (crdt tests).

- [ ] **Step 3: Run TypeScript type check**

```bash
cd /home/dgkngk/workspace/md_tiler/markdown-tiler && npx tsc --noEmit
```

Expected: No type errors.

- [ ] **Step 4: Run Rust fmt check**

```bash
cd /home/dgkngk/workspace/md_tiler/markdown-tiler/src-tauri && cargo fmt --check --all
```

Expected: No formatting issues.

- [ ] **Step 5: Run Rust clippy**

```bash
cd /home/dgkngk/workspace/md_tiler/markdown-tiler/src-tauri && cargo clippy -- -D warnings
```

Expected: No clippy warnings.

---

## Self-Review

### Spec Coverage
- ✅ CI pipeline: lint (fmt + clippy + tsc), test (cargo + vitest), build (3 platforms), release (tags)
- ✅ Unit tests: tree.ts (layout engine), dropZone.ts (geometry), crdt.rs (CRDT roundtrip)
- ✅ Cross-platform builds: Linux (.deb/.AppImage), macOS (.dmg), Windows (.msi/.exe)
- ✅ Caching: rust-cache + npm cache
- ✅ Release automation: tag-triggered GitHub Release with artifacts

### Placeholder Scan
- No TBD, TODO, or "implement later" in any step
- All code blocks contain complete, runnable code
- All commands are exact and verifiable

### Type Consistency
- `Node`, `Rect`, `DropZone` types match their source definitions
- Test imports match actual exports from `tree.ts` and `dropZone.ts`
- Rust test module uses `super::*` which matches `CrdtManager` API

### What's NOT in this plan (intentionally)
- ❌ No E2E tests (low ROI for solo project, Tauri E2E is immature)
- ❌ No code signing (not worth $99-500/year for solo dev)
- ❌ No auto-updater (adds complexity, manual releases sufficient)
- ❌ No ESLint (tsc --noEmit + clippy is sufficient)
- ❌ No pre-commit hooks (CI catches issues, keep local fast)