use serde::{Deserialize, Serialize};

use crate::error::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum ActionStatus {
    PendingApproval,
    Approved,
    Rejected,
    Undone,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PendingAiAction {
    pub id: String,
    pub target_doc_id: String,
    pub summary: String,
    pub before_content: String,
    pub after_content: String,
    pub status: ActionStatus,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditEntry {
    pub action_id: String,
    pub event: String,
}

#[derive(Debug, Default)]
pub struct ActionSafetyQueue {
    actions: Vec<PendingAiAction>,
    pub audit_log: Vec<AuditEntry>,
}

impl ActionSafetyQueue {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn propose(&mut self, mut action: PendingAiAction) {
        if self.actions.iter().any(|a| a.id == action.id) {
            return;
        }
        action.status = ActionStatus::PendingApproval;
        let id = action.id.clone();
        self.actions.push(action);
        self.audit_log.push(AuditEntry {
            action_id: id,
            event: "proposed".into(),
        });
    }

    /// Explicitly approves an action and returns the content to apply.
    pub fn approve(&mut self, id: &str) -> AppResult<String> {
        let act = self
            .actions
            .iter_mut()
            .find(|a| a.id == id)
            .ok_or_else(|| AppError::NotFound(format!("action {id}")))?;
        if act.status != ActionStatus::PendingApproval {
            return Err(AppError::Validation("action is not pending approval".into()));
        }
        act.status = ActionStatus::Approved;
        self.audit_log.push(AuditEntry {
            action_id: id.into(),
            event: "approved".into(),
        });
        Ok(act.after_content.clone())
    }

    pub fn reject(&mut self, id: &str) -> AppResult<()> {
        let act = self
            .actions
            .iter_mut()
            .find(|a| a.id == id)
            .ok_or_else(|| AppError::NotFound(format!("action {id}")))?;
        if act.status != ActionStatus::PendingApproval {
            return Err(AppError::Validation("only pending actions can be rejected".into()));
        }
        act.status = ActionStatus::Rejected;
        self.audit_log.push(AuditEntry {
            action_id: id.into(),
            event: "rejected".into(),
        });
        Ok(())
    }

    /// Reverts a previously approved action and returns the saved `before_content`.
    pub fn undo(&mut self, id: &str) -> AppResult<String> {
        let act = self
            .actions
            .iter_mut()
            .find(|a| a.id == id)
            .ok_or_else(|| AppError::NotFound(format!("action {id}")))?;
        if act.status != ActionStatus::Approved {
            return Err(AppError::Validation("only approved actions can be undone".into()));
        }
        act.status = ActionStatus::Undone;
        self.audit_log.push(AuditEntry {
            action_id: id.into(),
            event: "undone".into(),
        });
        Ok(act.before_content.clone())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn propose_approve_undo_and_audit_log() {
        let mut q = ActionSafetyQueue::new();
        q.propose(PendingAiAction {
            id: "a-1".into(),
            target_doc_id: "ch3".into(),
            summary: "Add summary paragraph".into(),
            before_content: "old".into(),
            after_content: "new".into(),
            status: ActionStatus::PendingApproval,
        });
        assert!(q.undo("a-1").is_err());
        assert_eq!(q.approve("a-1").unwrap(), "new");
        assert_eq!(q.undo("a-1").unwrap(), "old");
        assert_eq!(q.audit_log.len(), 3);
    }
}
