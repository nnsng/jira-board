use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TestConnectionResult {
    pub account_id: String,
    pub display_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct JiraUser {
    pub account_id: String,
    pub display_name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub avatar_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct JiraStatus {
    pub id: String,
    pub name: String,
    pub status_category: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct JiraSprint {
    pub id: u64,
    pub name: String,
    pub state: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub start_date: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub end_date: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct JiraPriority {
    pub id: String,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct JiraIssueType {
    pub id: String,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon_url: Option<String>,
    #[serde(default)]
    pub subtask: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JiraIssue {
    pub id: String,
    pub key: String,
    pub summary: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<Value>,
    pub status: JiraStatus,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub priority: Option<JiraPriority>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub issue_type: Option<JiraIssueType>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub parent_key: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub parent_summary: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub parent_status: Option<JiraStatus>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub parent_issue_type: Option<JiraIssueType>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub subtask_keys: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub assignee: Option<JiraUser>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reporter: Option<JiraUser>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub epic_key: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub epic_summary: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub story_points: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sprint: Option<JiraSprint>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub time_tracking: Option<JiraTimeTracking>,
    pub updated: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct JiraProjectInfo {
    pub key: String,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub avatar_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct JiraEpic {
    pub key: String,
    pub summary: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BootstrapData {
    pub statuses: Vec<JiraStatus>,
    pub issues: Vec<JiraIssue>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub active_sprint: Option<JiraSprint>,
    #[serde(default)]
    pub sprints: Vec<JiraSprint>,
    #[serde(default)]
    pub epics: Vec<JiraEpic>,
    pub current_user: JiraUser,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub project: Option<JiraProjectInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct JiraTransition {
    pub id: String,
    pub name: String,
    pub to: JiraStatus,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JiraComment {
    pub id: String,
    pub author: JiraUser,
    pub body: Value,
    pub created: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub updated: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JiraAttachment {
    pub id: String,
    pub filename: String,
    pub mime_type: String,
    pub size: u64,
    pub content: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub thumbnail: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JiraWorklog {
    pub id: String,
    pub author: JiraUser,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub comment: Option<Value>,
    pub started: String,
    pub time_spent: String,
    pub time_spent_seconds: u64,
    pub created: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub updated: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct JiraTimeTracking {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub original_estimate: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub remaining_estimate: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub time_spent: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub original_estimate_seconds: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub remaining_estimate_seconds: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub time_spent_seconds: Option<u64>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorklogPayload {
    pub time_spent: String,
    pub started: String,
    pub comment_adf: Option<Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IssueDetails {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<Value>,
    pub comments: Vec<JiraComment>,
    #[serde(default)]
    pub attachments: Vec<JiraAttachment>,
    #[serde(default)]
    pub worklogs: Vec<JiraWorklog>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub time_tracking: Option<JiraTimeTracking>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PartialIssueFields {
    pub summary: Option<String>,
    pub description: Option<Value>,
    pub priority_name: Option<String>,
    pub assignee_id: Option<Option<String>>,
    pub epic_key: Option<Option<String>>,
    pub story_points: Option<Option<f64>>,
    pub sprint_id: Option<Option<u64>>,
    pub original_estimate: Option<Option<String>>,
    pub remaining_estimate: Option<Option<String>>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateIssuePayload {
    pub project_key: String,
    pub issue_type: String,
    pub summary: String,
    pub description: Option<Value>,
    pub priority_name: Option<String>,
    pub assignee_id: Option<String>,
    pub sprint_id: Option<u64>,
    pub epic_key: Option<String>,
    pub parent_key: Option<String>,
    pub original_estimate: Option<String>,
}
