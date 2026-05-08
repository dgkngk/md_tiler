use yrs::{Doc, GetString, Text, Transact, Update};
use yrs::updates::decoder::Decode;
use std::collections::HashMap;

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
        let txn = doc.transact();
        let text = doc.get_or_insert_text("content");
        Some(text.get_string(&txn))
    }

    pub fn apply_update(&mut self, path: &str, update: &[u8]) -> Result<(), String> {
        let doc = self.docs.get(path).ok_or("Document not found")?;
        let mut txn = doc.transact_mut();
        let decoded = Update::decode_v2(update).map_err(|e| e.to_string())?;
        let _ = txn.apply_update(decoded);
        Ok(())
    }
}
