use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum EdgeOrigin {
    UserConfirmed,
    AiSuggested,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchDoc {
    pub id: String,
    pub title: String,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchHit {
    pub id: String,
    pub title: String,
    pub snippet: String,
    pub score: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct GraphEdge {
    pub from: String,
    pub to: String,
    pub origin: EdgeOrigin,
}

#[derive(Debug, Default)]
pub struct SearchAndGraph {
    docs: Vec<SearchDoc>,
    edges: Vec<GraphEdge>,
}

impl SearchAndGraph {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn index_document(&mut self, doc: SearchDoc) {
        self.docs.retain(|d| d.id != doc.id);
        self.docs.push(doc);
    }

    pub fn remove_document(&mut self, id: &str) {
        self.docs.retain(|d| d.id != id);
        self.edges.retain(|e| e.from != id && e.to != id);
    }

    pub fn add_edge(&mut self, from: &str, to: &str, origin: EdgeOrigin) {
        if from == to {
            return;
        }
        let exists = self.edges.iter().any(|e| e.from == from && e.to == to);
        if !exists {
            self.edges.push(GraphEdge {
                from: from.into(),
                to: to.into(),
                origin,
            });
        }
    }

    pub fn backlinks(&self, id: &str) -> Vec<&GraphEdge> {
        self.edges.iter().filter(|e| e.to == id).collect()
    }

    pub fn search(&self, query: &str) -> Vec<SearchHit> {
        let mut terms: Vec<String> = query
            .to_lowercase()
            .split_whitespace()
            .map(str::to_string)
            .collect();
        terms.sort();
        terms.dedup();
        if terms.is_empty() {
            return vec![];
        }
        let mut hits: Vec<SearchHit> = self
            .docs
            .iter()
            .filter_map(|d| {
                let hay_title = d.title.to_lowercase();
                let hay_body = d.content.to_lowercase();
                let score: usize = terms
                    .iter()
                    .map(|t| {
                        hay_title.matches(t.as_str()).count() * 3
                            + hay_body.matches(t.as_str()).count()
                    })
                    .sum();
                if score == 0 {
                    return None;
                }
                let snippet = d.content.chars().take(120).collect();
                Some(SearchHit {
                    id: d.id.clone(),
                    title: d.title.clone(),
                    snippet,
                    score,
                })
            })
            .collect();
        hits.sort_by(|a, b| b.score.cmp(&a.score));
        hits
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn search_ranking_updates_deletions_and_graph_origins() {
        let mut sg = SearchAndGraph::new();
        sg.index_document(SearchDoc {
            id: "ch3".into(),
            title: "Chapter 3 Interviews".into(),
            content: "Semi-structured interviews and qualitative coding.".into(),
        });
        sg.index_document(SearchDoc {
            id: "plan".into(),
            title: "Data Plan".into(),
            content: "Consent forms and interviews schedule.".into(),
        });
        sg.add_edge("plan", "ch3", EdgeOrigin::UserConfirmed);
        sg.add_edge("other", "ch3", EdgeOrigin::AiSuggested);

        let hits = sg.search("interviews");
        assert_eq!(hits[0].id, "ch3");
        assert_eq!(sg.backlinks("ch3").len(), 2);
        assert!(sg.backlinks("ch3").iter().any(|e| e.origin == EdgeOrigin::AiSuggested));

        sg.remove_document("plan");
        assert_eq!(sg.search("consent").len(), 0);
        assert_eq!(sg.backlinks("ch3").len(), 1);
    }
}
