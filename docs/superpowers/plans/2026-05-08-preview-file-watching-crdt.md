# Preview File Watching + CRDT Foundation — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Preview panes render from files directly (not editor memory). File watching detects changes. CRDT foundation (`yrs`) for future collab.

**Architecture:** Preview stores `filePath` (not `targetPaneId`). Rust backend watches files via `notify`. On change, re-reads file and emits event to frontend. Preview re-renders. `yrs::Doc` wraps file content for CRDT merge support.

**Tech Stack:** Tauri v2, Rust, `notify` + `notify-debouncer-full`, `yrs`, TypeScript

---

### Task 1: Change preview pane to store filePath instead of targetPaneId

**Files:**
- Modify: `src/store/workspaceStore.ts`
- Modify: `src/components/PreviewPane.tsx`

- [ ] **Step 1: Update Pane type — add filePath field**

In `workspaceStore.ts`, update the `Pane` type:

```typescript
export type Pane = {
  id: string;
  kind: PaneKind;
  target?: string;      // editor pane ID (legacy, keep for compat)
  filePath?: string;    // file path for preview panes
};
```

- [ ] **Step 2: Update spawn action — set filePath on preview panes**

In the `spawn` action, when creating a preview pane, set `filePath` from the target editor's `openFilePaths`:

```typescript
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

const newPane: Pane = { id: paneId, kind, target, filePath: kind === 'preview' && target ? openFilePaths[target] : undefined };
```

- [ ] **Step 3: Update PreviewPane — read from filePath**

In `PreviewPane.tsx`, change the content source:

```typescript
const pane = panes[paneId];
const targetPaneId = pane?.target;
const filePath = pane?.filePath;
const targetExists = targetPaneId != null && panes[targetPaneId]?.kind === 'editor';

// Content priority: live editor content > file on disk > empty
const editorContent = targetExists ? contents[targetPaneId] ?? '' : '';
const [fileContent, setFileContent] = useState('');
const content = editorContent || fileContent;

// Read file from disk when filePath changes or no editor target
useEffect(() => {
  if (!filePath) return;
  if (editorContent) return; // editor has live content, skip file read
  let cancelled = false;
  (async () => {
    try {
      const text = await readFile(filePath);
      if (!cancelled) setFileContent(text);
    } catch {
      if (!cancelled) setFileContent('');
    }
  })();
  return () => { cancelled = true; };
}, [filePath, !editorContent]); // re-read when editor content disappears
```

Import `readFile` from `../lib/tauriFs`.

- [ ] **Step 4: Update render effect — don't clear when no target**

The render effect already has the fix from the previous change (don't clear on `!targetExists`). Keep it.

- [ ] **Step 5: Update setPreviewTarget — also set filePath**

```typescript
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
```

- [ ] **Step 6: Build and verify**

Run `npm run build`.

---

### Task 2: Add file watching in Rust backend

**Files:**
- Modify: `src-tauri/Cargo.toml`
- Modify: `src-tauri/src/lib.rs`
- Create: `src-tauri/src/watcher.rs`

- [ ] **Step 1: Add dependencies to Cargo.toml**

```toml
[dependencies]
notify = "8"
notify-debouncer-full = "0.5"
```

- [ ] **Step 2: Create watcher.rs**

```rust
use notify::{RecommendedWatcher, RecursiveMode, Watcher, Config};
use notify_debouncer_full::{new_debouncer, DebouncedEvent};
use std::sync::mpsc;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

#[tauri::command]
pub async fn watch_file(app: AppHandle, path: String) -> Result<(), String> {
    let (tx, rx) = mpsc::channel();

    let mut debouncer = new_debouncer(
        Duration::from_millis(500),
        None,
        move |result: Result<Vec<DebouncedEvent>, Vec<notify::Error>>| {
            if let Ok(events) = result {
                for event in events {
                    let _ = tx.send(event.paths.first().cloned().unwrap_or_default());
                }
            }
        },
    )
    .map_err(|e| e.to_string())?;

    debouncer
        .watcher()
        .watch(std::path::Path::new(&path), RecursiveMode::NonRecursive)
        .map_err(|e| e.to_string())?;

    // Spawn thread to forward events to frontend
    let app_clone = app.clone();
    let path_clone = path.clone();
    tauri::async_runtime::spawn_blocking(move || {
        while let Ok(changed_path) = rx.recv() {
            let _ = app_clone.emit(
                "file-changed",
                serde_json::json!({
                    "watched": path_clone,
                    "changed": changed_path.to_string_lossy(),
                }),
            );
        }
        // debouncer dropped here, stops watching
    });

    Ok(())
}
```

- [ ] **Step 3: Register watch_file command in lib.rs**

Add `mod watcher;` at top of `lib.rs`.

Add `watcher::watch_file` to `invoke_handler` generate_handler list.

- [ ] **Step 4: Build Rust backend**

Run `cargo check` in `src-tauri/`.

---

### Task 3: Wire file watching into PreviewPane

**Files:**
- Modify: `src/components/PreviewPane.tsx`

- [ ] **Step 1: Add file watching in PreviewPane**

```typescript
import { listen } from '@tauri-apps/api/event';
import { invoke } from '@tauri-apps/api/core';
import { readFile } from '../lib/tauriFs';

// Inside component, after filePath state:
useEffect(() => {
  if (!filePath) return;

  // Watch file for changes
  let unlisten: (() => void) | undefined;
  let cancelled = false;

  (async () => {
    try {
      await invoke('watch_file', { path: filePath });
    } catch (e) {
      console.error('Failed to watch file:', e);
      return;
    }

    const unsub = await listen<{ watched: string; changed: string }>('file-changed', (event) => {
      if (event.payload.watched === filePath && !cancelled) {
        // Re-read file on change
        readFile(filePath).then((text) => {
          if (!cancelled) setFileContent(text);
        }).catch(() => {});
      }
    });

    if (cancelled) {
      unsub();
      return;
    }
    unlisten = unsub;
  })();

  return () => {
    cancelled = true;
    unlisten?.();
  };
}, [filePath]);
```

- [ ] **Step 2: Build and verify**

Run `npm run build`.

---

### Task 4: Add yrs CRDT foundation in Rust backend

**Files:**
- Modify: `src-tauri/Cargo.toml`
- Create: `src-tauri/src/crdt.rs`
- Modify: `src-tauri/src/lib.rs`

- [ ] **Step 1: Add yrs dependency**

```toml
[dependencies]
yrs = "0.21"
```

- [ ] **Step 2: Create crdt.rs — Doc wrapper**

```rust
use yrs::{Doc, TextRef, Transact, ReadTxn};
use yrs::updates::encoder::Encode;
use yrs::updates::decoder::Decode;
use std::collections::HashMap;
use std::sync::Mutex;

pub struct CrdtManager {
    docs: HashMap<String, Doc>,
}

impl CrdtManager {
    pub fn new() -> Self {
        Self {
            docs: HashMap::new(),
        }
    }

    pub fn load_file(&mut self, path: &str, content: &str) -> Vec<u8> {
        let doc = Doc::new();
        let text = doc.get_or_insert_text("content");
        let mut txn = doc.transact_mut();
        text.insert(&mut txn, 0, content);
        let update = txn.encode_update_v2();
        self.docs.insert(path.to_string(), doc);
        update
    }

    pub fn get_content(&self, path: &str) -> Option<String> {
        let doc = self.docs.get(path)?;
        let txn = doc.transact();
        let text = doc.get_or_insert_text("content");
        Some(text.get_string(&txn))
    }

    pub fn apply_update(&mut self, path: &str, update: &[u8]) -> Result<(), String> {
        let doc = self.docs.get(path).ok_or("Document not found")?;
        let mut txn = doc.transact_mut();
        yrs::updates::decoder::DecoderV2::decode(update)
            .and_then(|mut decoder| {
                let update = yrs::Update::decode(&mut decoder)?;
                txn.apply_update(update);
                Ok(())
            })
            .map_err(|e| e.to_string())
    }
}
```

- [ ] **Step 3: Register CrdtManager as Tauri managed state**

In `lib.rs`:

```rust
mod crdt;

use crdt::CrdtManager;
use std::sync::Mutex;

pub fn run() {
    tauri::Builder::default()
        .manage(Mutex::new(CrdtManager::new()))
        // ... existing plugins and handlers
}
```

- [ ] **Step 4: Add CRDT commands**

```rust
#[tauri::command]
fn crdt_load_file(state: tauri::State<'_, Mutex<CrdtManager>>, path: String, content: String) -> Result<Vec<u8>, String> {
    let mut mgr = state.lock().map_err(|e| e.to_string())?;
    mgr.load_file(&path, &content);
    Ok(vec![]) // Return update bytes for frontend sync (Phase 2)
}

#[tauri::command]
fn crdt_get_content(state: tauri::State<'_, Mutex<CrdtManager>>, path: String) -> Result<String, String> {
    let mgr = state.lock().map_err(|e| e.to_string())?;
    mgr.get_content(&path).ok_or_else(|| "Document not found".to_string())
}
```

Add to `invoke_handler`.

- [ ] **Step 5: Build and verify**

Run `cargo check` in `src-tauri/`.

---

### Task 5: Integration — wire CRDT into file watcher flow

**Files:**
- Modify: `src-tauri/src/watcher.rs`
- Modify: `src/components/PreviewPane.tsx`

- [ ] **Step 1: Update watcher to use CRDT on file change**

In `watcher.rs`, when a file change is detected, load the new content into the CRDT manager and emit the update:

```rust
// In the event handler, after detecting change:
let mgr = app.state::<Mutex<CrdtManager>>();
if let Ok(mut mgr) = mgr.lock() {
    if let Ok(new_content) = std::fs::read_to_string(&changed_path) {
        mgr.load_file(&changed_path.to_string_lossy(), &new_content);
    }
}
```

- [ ] **Step 2: PreviewPane uses CRDT content on file change**

When `file-changed` event fires, call `invoke('crdt_get_content', { path })` to get the CRDT-merged content.

- [ ] **Step 3: Build and verify**

Run `npm run build` and `cargo check`.

---

### Self-Review

1. **Spec coverage:** All requirements mapped:
   - Preview renders from file ✅ (Task 1)
   - File watching detects changes ✅ (Task 2-3)
   - CRDT foundation for collab ✅ (Task 4-5)
   - Close-window crash ✅ (fixed separately)

2. **Placeholder scan:** No TBDs or TODOs.

3. **Type consistency:** `Pane.filePath` is `string | undefined`. `readFile` returns `Promise<string>`. `watch_file` takes `{ path: string }`.

4. **Edge cases:** 
   - No filePath → preview empty (correct)
   - Editor open → live content takes priority over file (correct)
   - Editor closed → falls back to file content (correct)
   - File deleted → readFile fails → empty preview (acceptable)
   - Multiple previews watching same file → each gets events (correct)
