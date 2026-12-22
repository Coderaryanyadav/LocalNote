use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum ContextEventKind {
    DocCreated,
    DocUpdated,
    DocDeleted,
    ProjectChanged,
    TaskUpdated,
    MemoryChanged,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContextEvent {
    pub seq: u64,
    pub kind: ContextEventKind,
    pub target_id: String,
    pub revision: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryEntry {
    pub id: String,
    pub workspace_id: String,
    pub content: String,
    pub approved: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IndexedDocument {
    pub id: String,
    pub workspace_id: String,
    pub project_id: Option<String>,
    pub title: String,
    pub content: String,
    pub revision: u64,
    pub is_private: bool,
}

#[derive(Debug, Clone, Default)]
pub struct LiveContext {
    pub workspace_id: String,
    pub active_doc_id: Option<String>,
    pub active_project_id: Option<String>,
    pub selected_text: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ExcludedSource {
    pub id: String,
    pub title: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssembledSource {
    pub id: String,
    pub title: String,
    pub revision: u64,
    pub tokens: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AssembledContext {
    pub prompt: String,
    pub included: Vec<AssembledSource>,
    pub excluded: Vec<ExcludedSource>,
    pub used_tokens: usize,
    pub token_budget: usize,
}

fn estimate_tokens(text: &str) -> usize {
    (text.chars().count() + 3) / 4
}

#[derive(Debug, Default)]
pub struct ContextEngine {
    events: Vec<ContextEvent>,
    docs: Vec<IndexedDocument>,
    memories: Vec<MemoryEntry>,
    next_seq: u64,
}

impl ContextEngine {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn upsert_document(&mut self, doc: IndexedDocument) {
        let is_new = !self.docs.iter().any(|d| d.id == doc.id);
        let rev = doc.revision;
        let id = doc.id.clone();
        self.docs.retain(|d| d.id != doc.id);
        self.docs.push(doc);
        self.record(
            if is_new {
                ContextEventKind::DocCreated
            } else {
                ContextEventKind::DocUpdated
            },
            id,
            rev,
        );
    }

    pub fn delete_document(&mut self, id: &str) {
        self.docs.retain(|d| d.id != id);
        self.record(ContextEventKind::DocDeleted, id.to_string(), 0);
    }

    pub fn add_memory(&mut self, mem: MemoryEntry) {
        let id = mem.id.clone();
        self.memories.retain(|m| m.id != mem.id);
        self.memories.push(mem);
        self.record(ContextEventKind::MemoryChanged, id, 1);
    }

    pub fn event_count(&self) -> usize {
        self.events.len()
    }

    fn record(&mut self, kind: ContextEventKind, target_id: String, revision: u64) {
        self.next_seq += 1;
        self.events.push(ContextEvent {
            seq: self.next_seq,
            kind,
            target_id,
            revision,
        });
    }

    /// Assembles authorized, fresh, project-scoped context within `token_budget`.
    pub fn assemble(&self, live: &LiveContext, token_budget: usize) -> AssembledContext {
        let mut prompt_parts = Vec::new();
        let mut included = Vec::new();
        let mut excluded = Vec::new();
        let mut used = 0usize;

        // 1. User-approved persistent memories in active workspace
        for mem in self
            .memories
            .iter()
            .filter(|m| m.workspace_id == live.workspace_id)
        {
            if !mem.approved {
                excluded.push(ExcludedSource {
                    id: mem.id.clone(),
                    title: "Memory".into(),
                    reason: "Not user-approved".into(),
                });
                continue;
            }
            let formatted = format!("[memory:{}] {}", mem.id, mem.content);
            let cost = estimate_tokens(&formatted);
            if used + cost <= token_budget {
                used += cost;
                prompt_parts.push(formatted);
                included.push(AssembledSource {
                    id: mem.id.clone(),
                    title: "Approved memory".into(),
                    revision: 1,
                    tokens: cost,
                });
            } else {
                excluded.push(ExcludedSource {
                    id: mem.id.clone(),
                    title: "Approved memory".into(),
                    reason: "Token budget exceeded".into(),
                });
            }
        }

        // 2. Active document first, then related workspace/project docs
        let mut ordered: Vec<&IndexedDocument> = self
            .docs
            .iter()
            .filter(|d| d.workspace_id == live.workspace_id)
            .collect();
        ordered.sort_by_key(|d| {
            if Some(&d.id) == live.active_doc_id.as_ref() {
                0
            } else {
                1
            }
        });

        for doc in ordered {
            if doc.is_private {
                excluded.push(ExcludedSource {
                    id: doc.id.clone(),
                    title: doc.title.clone(),
                    reason: "Private note".into(),
                });
                continue;
            }
            if let Some(active_proj) = &live.active_project_id {
                if doc.project_id.as_deref() != Some(active_proj.as_str())
                    && Some(&doc.id) != live.active_doc_id.as_ref()
                {
                    excluded.push(ExcludedSource {
                        id: doc.id.clone(),
                        title: doc.title.clone(),
                        reason: "Unrelated project".into(),
                    });
                    continue;
                }
            }
            let formatted = format!(
                "[doc:{} rev:{}] {}: {}",
                doc.id, doc.revision, doc.title, doc.content
            );
            let cost = estimate_tokens(&formatted);
            if used + cost <= token_budget {
                used += cost;
                prompt_parts.push(formatted);
                included.push(AssembledSource {
                    id: doc.id.clone(),
                    title: doc.title.clone(),
                    revision: doc.revision,
                    tokens: cost,
                });
            } else {
                excluded.push(ExcludedSource {
                    id: doc.id.clone(),
                    title: doc.title.clone(),
                    reason: "Token budget exceeded".into(),
                });
            }
        }

        AssembledContext {
            prompt: prompt_parts.join("\n\n"),
            included,
            excluded,
            used_tokens: used,
            token_budget,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn doc(id: &str, proj: Option<&str>, content: &str, rev: u64, priv_: bool) -> IndexedDocument {
        IndexedDocument {
            id: id.into(),
            workspace_id: "ws-1".into(),
            project_id: proj.map(str::to_string),
            title: id.into(),
            content: content.into(),
            revision: rev,
            is_private: priv_,
        }
    }

    #[test]
    fn critical_scenarios_freshness_privacy_deletion_and_scoping() {
        let mut eng = ContextEngine::new();
        let live = LiveContext {
            workspace_id: "ws-1".into(),
            active_doc_id: Some("ch3".into()),
            active_project_id: Some("thesis".into()),
            selected_text: None,
        };

        // 1. Edit document -> latest revision immediately assembled
        eng.upsert_document(doc("ch3", Some("thesis"), "Draft v1", 1, false));
        eng.upsert_document(doc("ch3", Some("thesis"), "Draft v2 LATEST", 2, false));
        let ctx = eng.assemble(&live, 500);
        assert!(ctx.prompt.contains("Draft v2 LATEST"));
        assert!(!ctx.prompt.contains("Draft v1"));

        // 2. Approved memory included; unapproved excluded
        eng.add_memory(MemoryEntry {
            id: "mem-1".into(),
            workspace_id: "ws-1".into(),
            content: "User prefers concise citations.".into(),
            approved: true,
        });
        let ctx = eng.assemble(&live, 500);
        assert!(ctx.prompt.contains("concise citations"));

        // 3. Private note excluded
        eng.upsert_document(doc("secret", Some("thesis"), "TOP SECRET", 1, true));
        let ctx = eng.assemble(&live, 500);
        assert!(!ctx.prompt.contains("TOP SECRET"));
        assert!(ctx.excluded.iter().any(|e| e.id == "secret"));

        // 4. Unrelated project excluded
        eng.upsert_document(doc("site", Some("website"), "Homepage copy", 1, false));
        let ctx = eng.assemble(&live, 500);
        assert!(!ctx.prompt.contains("Homepage copy"));
        assert!(ctx.excluded.iter().any(|e| e.reason == "Unrelated project"));

        // 5. Delete document -> no longer assembled as current
        eng.delete_document("ch3");
        let ctx = eng.assemble(&live, 500);
        assert!(!ctx.prompt.contains("Draft v2 LATEST"));
        assert!(eng.event_count() >= 5);
    }
}
