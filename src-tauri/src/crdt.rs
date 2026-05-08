use std::collections::HashMap;
use yrs::updates::decoder::Decode;
use yrs::{Doc, GetString, Text, Transact, Update};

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
        text.push(&mut txn, content);
        let update = txn.encode_update_v2();
        drop(txn);
        self.docs.insert(path.to_string(), doc);
        update
    }

    pub fn get_content(&self, path: &str) -> Option<String> {
        let doc = self.docs.get(path)?;
        let text = doc.get_or_insert_text("content");
        let txn = doc.transact();
        Some(text.get_string(&txn))
    }

    #[allow(dead_code)]
    pub fn apply_update(&mut self, path: &str, update: &[u8]) -> Result<(), String> {
        let doc = self.docs.get(path).ok_or("Document not found")?;
        let mut txn = doc.transact_mut();
        let decoded = Update::decode_v2(update).map_err(|e| e.to_string())?;
        let _ = txn.apply_update(decoded);
        Ok(())
    }
}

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
