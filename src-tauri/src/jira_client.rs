use crate::config::{normalize_domain, DeploymentType};
use crate::error::AppError;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use reqwest::header::{ACCEPT, AUTHORIZATION, CONTENT_TYPE};
use reqwest::{Client, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::sync::{OnceLock, RwLock};
use std::time::{Duration, Instant};

const FIELD_CACHE_TTL: Duration = Duration::from_secs(60 * 60);
const METADATA_CACHE_TTL: Duration = Duration::from_secs(30 * 60);

type CustomFieldIds = (String, String, Option<String>);

#[derive(Default)]
struct JiraMetadataCache {
    custom_fields: HashMap<String, (Instant, CustomFieldIds)>,
    board_ids: HashMap<String, u64>,
    myself: HashMap<String, (Instant, JiraUser)>,
    projects: HashMap<String, (Instant, Option<JiraProjectInfo>)>,
    statuses: HashMap<String, (Instant, Vec<JiraStatus>)>,
}

static METADATA_CACHE: OnceLock<RwLock<JiraMetadataCache>> = OnceLock::new();

fn metadata_cache() -> &'static RwLock<JiraMetadataCache> {
    METADATA_CACHE.get_or_init(|| RwLock::new(JiraMetadataCache::default()))
}

pub fn clear_metadata_cache() {
    if let Ok(mut guard) = metadata_cache().write() {
        *guard = JiraMetadataCache::default();
    }
}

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
    #[serde(skip_serializing_if = "Option::is_none")]
    pub assignee: Option<JiraUser>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub epic_key: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub epic_summary: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub story_points: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub due_date: Option<String>,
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
    pub due_date: Option<Option<String>>,
    pub sprint_id: Option<Option<u64>>,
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
}

fn auth_header_value(deployment_type: DeploymentType, email: &str, api_token: &str) -> String {
    match deployment_type {
        DeploymentType::Cloud => {
            let encoded = BASE64.encode(format!("{email}:{api_token}"));
            format!("Basic {encoded}")
        }
        DeploymentType::DataCenter => format!("Bearer {}", api_token.trim()),
    }
}

pub fn classify_http_error(status: StatusCode, body: &str) -> AppError {
    let code = status.as_u16();
    if status == StatusCode::UNAUTHORIZED || status == StatusCode::FORBIDDEN {
        return AppError::AuthError(
            "Authentication failed (401/403). Please verify your Email and Jira API Token."
                .to_string(),
        );
    }
    let parsed_msg = serde_json::from_str::<Value>(body)
        .ok()
        .and_then(|v| {
            v.get("errorMessages")
                .and_then(|arr| arr.as_array())
                .and_then(|arr| arr.first())
                .and_then(|m| m.as_str())
                .map(|s| s.to_string())
                .or_else(|| {
                    v.get("message")
                        .and_then(|m| m.as_str())
                        .map(|s| s.to_string())
                })
        })
        .unwrap_or_else(|| {
            if body.trim().is_empty() {
                format!("Jira returned HTTP {code}")
            } else {
                body.chars().take(240).collect()
            }
        });

    if status.is_server_error() {
        AppError::NetworkError(format!("Jira server error ({code}): {parsed_msg}"))
    } else {
        AppError::JiraValidationError {
            status: code,
            message: parsed_msg,
        }
    }
}

async fn send_json(
    req: reqwest::RequestBuilder,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
) -> Result<Value, AppError> {
    let resp = req
        .header(AUTHORIZATION, auth_header_value(deployment_type, email, api_token))
        .header(ACCEPT, "application/json")
        .send()
        .await
        .map_err(|e| AppError::NetworkError(format!("Failed to reach Jira: {e}")))?;

    let status = resp.status();
    let text = resp
        .text()
        .await
        .map_err(|e| AppError::NetworkError(format!("Failed to read Jira response: {e}")))?;

    if !status.is_success() {
        return Err(classify_http_error(status, &text));
    }

    serde_json::from_str(&text)
        .map_err(|e| AppError::NetworkError(format!("Invalid JSON from Jira: {e}")))
}

async fn send_empty(
    req: reqwest::RequestBuilder,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
) -> Result<(), AppError> {
    let resp = req
        .header(AUTHORIZATION, auth_header_value(deployment_type, email, api_token))
        .header(ACCEPT, "application/json")
        .send()
        .await
        .map_err(|e| AppError::NetworkError(format!("Failed to reach Jira: {e}")))?;

    let status = resp.status();
    if !status.is_success() {
        let text = resp
            .text()
            .await
            .map_err(|e| AppError::NetworkError(format!("Failed to read Jira response: {e}")))?;
        return Err(classify_http_error(status, &text));
    }

    Ok(())
}

pub fn parse_myself(value: &Value) -> Result<JiraUser, AppError> {
    let account_id = value
        .get("accountId")
        .or_else(|| value.get("name"))
        .or_else(|| value.get("key"))
        .and_then(|v| v.as_str())
        .ok_or_else(|| AppError::NetworkError("Missing accountId/key in /myself response".into()))?
        .to_string();
    let display_name = value
        .get("displayName")
        .and_then(|v| v.as_str())
        .unwrap_or("Unknown User")
        .to_string();
    let avatar_url = value
        .get("avatarUrls")
        .and_then(|a| a.get("48x48").or_else(|| a.get("24x24")))
        .and_then(|u| u.as_str())
        .map(|s| s.to_string());

    Ok(JiraUser {
        account_id,
        display_name,
        avatar_url,
    })
}

pub fn parse_project_statuses(value: &Value) -> Vec<JiraStatus> {
    let mut seen = HashSet::new();
    let mut statuses = Vec::new();
    if let Some(issue_types) = value.as_array() {
        for it in issue_types {
            if let Some(list) = it.get("statuses").and_then(|s| s.as_array()) {
                for s in list {
                    if let (Some(id), Some(name)) = (
                        s.get("id").and_then(|v| v.as_str()),
                        s.get("name").and_then(|v| v.as_str()),
                    ) {
                        if seen.insert(id.to_string()) {
                            let category = s
                                .get("statusCategory")
                                .and_then(|c| c.get("name"))
                                .and_then(|n| n.as_str())
                                .unwrap_or("To Do")
                                .to_string();
                            statuses.push(JiraStatus {
                                id: id.to_string(),
                                name: name.to_string(),
                                status_category: category,
                            });
                        }
                    }
                }
            }
        }
    }
    statuses
}

fn parse_sprint_string(raw: &str) -> Option<JiraSprint> {
    let start = raw.find('[')?;
    let end = raw.rfind(']')?;
    let inner = &raw[start + 1..end];

    let mut id: Option<u64> = None;
    let mut name: Option<String> = None;
    let mut state = "active".to_string();
    let mut start_date: Option<String> = None;
    let mut end_date: Option<String> = None;

    for part in inner.split(',') {
        let Some((k, v)) = part.split_once('=') else {
            continue;
        };
        let val = v.trim();
        if val.is_empty() || val == "<null>" {
            continue;
        }
        match k.trim() {
            "id" => id = val.parse::<u64>().ok(),
            "name" => name = Some(val.to_string()),
            "state" => state = val.to_lowercase(),
            "startDate" => start_date = Some(val.to_string()),
            "endDate" => end_date = Some(val.to_string()),
            _ => {}
        }
    }

    Some(JiraSprint {
        id: id?,
        name: name?,
        state,
        start_date,
        end_date,
    })
}

fn parse_sprint_value(v: &Value) -> Option<JiraSprint> {
    if let Some(s) = v.as_str() {
        return parse_sprint_string(s);
    }
    Some(JiraSprint {
        id: v.get("id")?.as_u64()?,
        name: v.get("name")?.as_str()?.to_string(),
        state: v
            .get("state")
            .and_then(|s| s.as_str())
            .unwrap_or("active")
            .to_lowercase(),
        start_date: v
            .get("startDate")
            .and_then(|s| s.as_str())
            .map(|s| s.to_string()),
        end_date: v
            .get("endDate")
            .and_then(|s| s.as_str())
            .map(|s| s.to_string()),
    })
}

pub fn parse_issues_search(
    value: &Value,
    sprint_field_id: &str,
    story_points_field_id: &str,
    epic_link_field_id: Option<&str>,
) -> Vec<JiraIssue> {
    let Some(items) = value.get("issues").and_then(|v| v.as_array()) else {
        return Vec::new();
    };

    items
        .iter()
        .filter_map(|item| {
            let id = item.get("id")?.as_str()?.to_string();
            let key = item.get("key")?.as_str()?.to_string();
            let fields = item.get("fields")?;

            let summary = fields
                .get("summary")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let description = fields.get("description").cloned().filter(|v| !v.is_null());

            let status_obj = fields.get("status")?;
            let status = JiraStatus {
                id: status_obj.get("id")?.as_str()?.to_string(),
                name: status_obj.get("name")?.as_str()?.to_string(),
                status_category: status_obj
                    .get("statusCategory")
                    .and_then(|c| c.get("name"))
                    .and_then(|n| n.as_str())
                    .unwrap_or("To Do")
                    .to_string(),
            };

            let priority = fields.get("priority").and_then(|p| {
                if p.is_null() {
                    return None;
                }
                Some(JiraPriority {
                    id: p.get("id")?.as_str()?.to_string(),
                    name: p.get("name")?.as_str()?.to_string(),
                    icon_url: p
                        .get("iconUrl")
                        .and_then(|u| u.as_str())
                        .map(|s| s.to_string()),
                })
            });

            let issue_type = fields.get("issuetype").and_then(|it| {
                if it.is_null() {
                    return None;
                }
                Some(JiraIssueType {
                    id: it.get("id")?.as_str()?.to_string(),
                    name: it.get("name")?.as_str()?.to_string(),
                    icon_url: it
                        .get("iconUrl")
                        .and_then(|u| u.as_str())
                        .map(|s| s.to_string()),
                    subtask: it
                        .get("subtask")
                        .and_then(|v| v.as_bool())
                        .unwrap_or(false),
                })
            });

            let parent_key = fields
                .get("parent")
                .and_then(|p| p.get("key"))
                .and_then(|k| k.as_str())
                .map(|s| s.to_string());
            let parent_summary = fields
                .get("parent")
                .and_then(|p| p.get("fields"))
                .and_then(|f| f.get("summary"))
                .and_then(|s| s.as_str())
                .map(|s| s.to_string());
            let parent_status = fields
                .get("parent")
                .and_then(|p| p.get("fields"))
                .and_then(|f| f.get("status"))
                .and_then(|st| {
                    Some(JiraStatus {
                        id: st.get("id")?.as_str()?.to_string(),
                        name: st.get("name")?.as_str()?.to_string(),
                        status_category: st
                            .get("statusCategory")
                            .and_then(|c| c.get("name"))
                            .and_then(|n| n.as_str())
                            .unwrap_or("To Do")
                            .to_string(),
                    })
                });
            let parent_issue_type = fields
                .get("parent")
                .and_then(|p| p.get("fields"))
                .and_then(|f| f.get("issuetype"))
                .and_then(|it| {
                    Some(JiraIssueType {
                        id: it.get("id")?.as_str()?.to_string(),
                        name: it.get("name")?.as_str()?.to_string(),
                        icon_url: it
                            .get("iconUrl")
                            .and_then(|u| u.as_str())
                            .map(|s| s.to_string()),
                        subtask: it
                            .get("subtask")
                            .and_then(|v| v.as_bool())
                            .unwrap_or(false),
                    })
                });

            let assignee = fields
                .get("assignee")
                .filter(|a| !a.is_null())
                .and_then(|a| parse_myself(a).ok());

            let epic_from_link = epic_link_field_id
                .and_then(|ef| fields.get(ef))
                .and_then(|v| v.as_str())
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(|s| s.to_string());

            let is_subtask = issue_type.as_ref().map(|it| it.subtask).unwrap_or(false);
            let parent_is_epic = parent_issue_type
                .as_ref()
                .map(|it| it.name.eq_ignore_ascii_case("Epic"))
                .unwrap_or(false);

            let (epic_key, epic_summary) = if let Some(ek) = epic_from_link {
                let sum = if parent_key.as_deref() == Some(ek.as_str()) {
                    parent_summary.clone()
                } else {
                    None
                };
                (Some(ek), sum)
            } else if !is_subtask && parent_is_epic {
                (parent_key.clone(), parent_summary.clone())
            } else {
                (None, None)
            };

            let story_points = fields.get(story_points_field_id).and_then(|v| v.as_f64());
            let due_date = fields
                .get("duedate")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
            let sprint = fields
                .get(sprint_field_id)
                .and_then(|v| v.as_array())
                .and_then(|arr| {
                    arr.iter()
                        .filter_map(parse_sprint_value)
                        .filter(|s| !s.state.eq_ignore_ascii_case("closed"))
                        .last()
                });
            let time_tracking = fields.get("timetracking").and_then(parse_time_tracking);
            let updated = fields
                .get("updated")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();

            Some(JiraIssue {
                id,
                key,
                summary,
                description,
                status,
                priority,
                issue_type,
                parent_key,
                parent_summary,
                parent_status,
                parent_issue_type,
                assignee,
                epic_key,
                epic_summary,
                story_points,
                due_date,
                sprint,
                time_tracking,
                updated,
            })
        })
        .collect()
}

pub async fn test_connection(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
) -> Result<TestConnectionResult, AppError> {
    let domain = normalize_domain(jira_domain);
    let email_required = matches!(deployment_type, DeploymentType::Cloud);
    if domain.is_empty() || api_token.trim().is_empty() || (email_required && email.trim().is_empty()) {
        return Err(AppError::JiraValidationError {
            status: 400,
            message: "Jira domain, credentials, and API token are required.".into(),
        });
    }
    let api_ver = match deployment_type {
        DeploymentType::Cloud => "3",
        DeploymentType::DataCenter => "2",
    };
    let url = format!("https://{domain}/rest/api/{api_ver}/myself");
    let json = send_json(client.get(url), deployment_type, email, api_token).await?;
    let user = parse_myself(&json)?;
    Ok(TestConnectionResult {
        account_id: user.account_id,
        display_name: user.display_name,
    })
}

async fn fetch_board_sprints(
    client: &Client,
    domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    project_key: &str,
    board_id: Option<u64>,
) -> Vec<JiraSprint> {
    let resolved_board_id = match board_id {
        Some(id) => Some(id),
        None => {
            let cache_key = format!("{domain}|{project_key}");
            let cached_id = metadata_cache()
                .read()
                .ok()
                .and_then(|g| g.board_ids.get(&cache_key).copied());
            if cached_id.is_some() {
                cached_id
            } else {
                let url = format!(
                    "https://{domain}/rest/agile/1.0/board?projectKeyOrId={}",
                    urlencoding::encode(project_key)
                );
                let boards = match send_json(client.get(url), deployment_type, email, api_token).await {
                    Ok(b) => b,
                    Err(_) => return Vec::new(),
                };
                let found = boards
                    .get("values")
                    .and_then(|v| v.as_array())
                    .and_then(|arr| arr.first())
                    .and_then(|b| b.get("id"))
                    .and_then(|id| id.as_u64());
                if let Some(id) = found {
                    if let Ok(mut guard) = metadata_cache().write() {
                        guard.board_ids.insert(cache_key, id);
                    }
                }
                found
            }
        }
    };

    let Some(bid) = resolved_board_id else {
        return Vec::new();
    };

    let sprint_url =
        format!("https://{domain}/rest/agile/1.0/board/{bid}/sprint?state=active,future");
    let Ok(sprints) = send_json(client.get(sprint_url), deployment_type, email, api_token).await else {
        return Vec::new();
    };
    sprints
        .get("values")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(parse_sprint_value)
                .filter(|s| !s.state.eq_ignore_ascii_case("closed"))
                .collect()
        })
        .unwrap_or_default()
}

fn detect_custom_fields(fields_json: Option<&Value>) -> (String, String, Option<String>) {
    let mut sprint_field = "customfield_10020".to_string();
    let mut story_points_field = "customfield_10016".to_string();
    let mut epic_link_field: Option<String> = None;

    if let Some(arr) = fields_json.and_then(|v| v.as_array()) {
        for f in arr {
            let Some(id) = f.get("id").and_then(|v| v.as_str()) else {
                continue;
            };
            let custom = f
                .get("schema")
                .and_then(|s| s.get("custom"))
                .and_then(|c| c.as_str())
                .unwrap_or("");
            let name = f.get("name").and_then(|v| v.as_str()).unwrap_or("");

            if custom == "com.pyxis.greenhopper.jira:gh-sprint" || name.eq_ignore_ascii_case("Sprint") {
                sprint_field = id.to_string();
            } else if name.eq_ignore_ascii_case("Story Points")
                || name.eq_ignore_ascii_case("Story point estimate")
            {
                story_points_field = id.to_string();
            } else if custom == "com.pyxis.greenhopper.jira:gh-epic-link"
                || name.eq_ignore_ascii_case("Epic Link")
            {
                epic_link_field = Some(id.to_string());
            }
        }
    }

    (sprint_field, story_points_field, epic_link_field)
}

fn parse_project_info(value: &Value, fallback_key: &str) -> Option<JiraProjectInfo> {
    let name = value.get("name")?.as_str()?.to_string();
    let key = value
        .get("key")
        .and_then(|v| v.as_str())
        .unwrap_or(fallback_key)
        .to_string();
    let avatar_url = value
        .get("avatarUrls")
        .and_then(|a| a.get("48x48").or_else(|| a.get("24x24")))
        .and_then(|u| u.as_str())
        .map(|s| s.to_string());
    Some(JiraProjectInfo {
        key,
        name,
        avatar_url,
    })
}

fn build_slim_fields_list(
    sprint_field_id: &str,
    story_points_field_id: &str,
    epic_link_field_id: Option<&str>,
) -> Vec<String> {
    let mut fields = vec![
        "summary".to_string(),
        "status".to_string(),
        "priority".to_string(),
        "issuetype".to_string(),
        "parent".to_string(),
        "subtasks".to_string(),
        "assignee".to_string(),
        "duedate".to_string(),
        "timetracking".to_string(),
        "updated".to_string(),
        story_points_field_id.to_string(),
        sprint_field_id.to_string(),
    ];
    if let Some(ef) = epic_link_field_id {
        fields.push(ef.to_string());
    }
    fields
}

async fn search_jql_with_subtasks(
    client: &Client,
    domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    jql: &str,
    sprint_field_id: &str,
    story_points_field_id: &str,
    epic_link_field_id: Option<&str>,
) -> Result<Vec<JiraIssue>, AppError> {
    let search_path = match deployment_type {
        DeploymentType::Cloud => "rest/api/3/search/jql",
        DeploymentType::DataCenter => "rest/api/2/search",
    };
    let search_url = format!("https://{domain}/{search_path}");
    let fields_list =
        build_slim_fields_list(sprint_field_id, story_points_field_id, epic_link_field_id);

    let mut issues: Vec<JiraIssue> = Vec::new();
    let mut seen_keys: HashSet<String> = HashSet::new();
    let mut missing_subtask_keys: Vec<String> = Vec::new();

    let mut start_at: u64 = 0;
    let mut next_page_token: Option<String> = None;

    for _page in 0..5 {
        let mut search_body = json!({
            "jql": jql,
            "maxResults": 100,
            "fields": fields_list
        });
        if let Some(obj) = search_body.as_object_mut() {
            match deployment_type {
                DeploymentType::DataCenter => {
                    obj.insert("startAt".into(), json!(start_at));
                }
                DeploymentType::Cloud => {
                    if let Some(ref token) = next_page_token {
                        obj.insert("nextPageToken".into(), json!(token));
                    }
                }
            }
        }

        let page_json = send_json(
            client
                .post(&search_url)
                .header(CONTENT_TYPE, "application/json")
                .json(&search_body),
            deployment_type,
            email,
            api_token,
        )
        .await?;

        let page_issues = parse_issues_search(
            &page_json,
            sprint_field_id,
            story_points_field_id,
            epic_link_field_id,
        );
        let page_count = page_issues.len() as u64;

        for issue in page_issues {
            if seen_keys.insert(issue.key.clone()) {
                issues.push(issue);
            }
        }

        if let Some(raw_items) = page_json.get("issues").and_then(|v| v.as_array()) {
            for raw_item in raw_items {
                if let Some(subs) = raw_item
                    .get("fields")
                    .and_then(|f| f.get("subtasks"))
                    .and_then(|s| s.as_array())
                {
                    for sub in subs {
                        if let Some(sub_key) = sub.get("key").and_then(|k| k.as_str()) {
                            missing_subtask_keys.push(sub_key.to_string());
                        }
                    }
                }
            }
        }

        match deployment_type {
            DeploymentType::DataCenter => {
                let total = page_json.get("total").and_then(|v| v.as_u64()).unwrap_or(0);
                start_at += page_count;
                if page_count < 100 || start_at >= total {
                    break;
                }
            }
            DeploymentType::Cloud => {
                next_page_token = page_json
                    .get("nextPageToken")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string());
                if next_page_token.is_none() || page_count == 0 {
                    break;
                }
            }
        }
    }

    // Fetch any subtasks referenced by parent Stories that weren't returned by the main JQL (e.g., Done subtasks)
    let to_fetch: Vec<String> = missing_subtask_keys
        .into_iter()
        .filter(|k| seen_keys.insert(k.clone()))
        .take(100)
        .collect();

    if !to_fetch.is_empty() {
        let sub_jql = format!("key in ({})", to_fetch.join(","));
        let sub_body = json!({
            "jql": sub_jql,
            "maxResults": 100,
            "fields": fields_list
        });
        if let Ok(sub_json) = send_json(
            client
                .post(&search_url)
                .header(CONTENT_TYPE, "application/json")
                .json(&sub_body),
            deployment_type,
            email,
            api_token,
        )
        .await
        {
            let sub_issues = parse_issues_search(
                &sub_json,
                sprint_field_id,
                story_points_field_id,
                epic_link_field_id,
            );
            issues.extend(sub_issues);
        }
    }

    Ok(issues)
}

async fn fetch_project_epics(
    client: &Client,
    domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    project_key: &str,
) -> Vec<JiraEpic> {
    let search_path = match deployment_type {
        DeploymentType::Cloud => "rest/api/3/search/jql",
        DeploymentType::DataCenter => "rest/api/2/search",
    };
    let search_url = format!("https://{domain}/{search_path}");
    let body = json!({
        "jql": format!("project = {project_key} AND issuetype = Epic ORDER BY updated DESC"),
        "maxResults": 100,
        "fields": ["summary"]
    });
    let Ok(resp) = send_json(
        client
            .post(&search_url)
            .header(CONTENT_TYPE, "application/json")
            .json(&body),
        deployment_type,
        email,
        api_token,
    )
    .await
    else {
        return Vec::new();
    };
    resp.get("issues")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|item| {
                    let key = item.get("key")?.as_str()?.to_string();
                    let summary = item
                        .get("fields")
                        .and_then(|f| f.get("summary"))
                        .and_then(|s| s.as_str())
                        .unwrap_or("")
                        .to_string();
                    Some(JiraEpic { key, summary })
                })
                .collect()
        })
        .unwrap_or_default()
}

async fn get_custom_fields(
    client: &Client,
    domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
) -> CustomFieldIds {
    let api_ver = match deployment_type {
        DeploymentType::Cloud => "3",
        DeploymentType::DataCenter => "2",
    };
    let cache_key = format!("{domain}|{api_ver}");
    if let Ok(guard) = metadata_cache().read() {
        if let Some((fetched_at, ids)) = guard.custom_fields.get(&cache_key) {
            if fetched_at.elapsed() < FIELD_CACHE_TTL {
                return ids.clone();
            }
        }
    }

    let fields_url = format!("https://{domain}/rest/api/{api_ver}/field");
    match send_json(client.get(fields_url), deployment_type, email, api_token).await {
        Ok(fields_json) => {
            let ids = detect_custom_fields(Some(&fields_json));
            if let Ok(mut guard) = metadata_cache().write() {
                guard
                    .custom_fields
                    .insert(cache_key, (Instant::now(), ids.clone()));
            }
            ids
        }
        Err(_) => detect_custom_fields(None),
    }
}

async fn get_myself_cached(
    client: &Client,
    domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
) -> Result<JiraUser, AppError> {
    let api_ver = match deployment_type {
        DeploymentType::Cloud => "3",
        DeploymentType::DataCenter => "2",
    };
    let cache_key = format!("{domain}|{api_ver}|{email}");
    if let Ok(guard) = metadata_cache().read() {
        if let Some((fetched_at, user)) = guard.myself.get(&cache_key) {
            if fetched_at.elapsed() < METADATA_CACHE_TTL {
                return Ok(user.clone());
            }
        }
    }

    let myself_url = format!("https://{domain}/rest/api/{api_ver}/myself");
    let res = send_json(client.get(myself_url), deployment_type, email, api_token).await?;
    let user = parse_myself(&res)?;
    if let Ok(mut guard) = metadata_cache().write() {
        guard
            .myself
            .insert(cache_key, (Instant::now(), user.clone()));
    }
    Ok(user)
}

async fn get_project_cached(
    client: &Client,
    domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    project_key: &str,
) -> Option<JiraProjectInfo> {
    let api_ver = match deployment_type {
        DeploymentType::Cloud => "3",
        DeploymentType::DataCenter => "2",
    };
    let cache_key = format!("{domain}|{api_ver}|{project_key}");
    if let Ok(guard) = metadata_cache().read() {
        if let Some((fetched_at, info)) = guard.projects.get(&cache_key) {
            if fetched_at.elapsed() < METADATA_CACHE_TTL {
                return info.clone();
            }
        }
    }

    let encoded_key = urlencoding::encode(project_key);
    let project_url = format!("https://{domain}/rest/api/{api_ver}/project/{encoded_key}");
    let info = send_json(client.get(project_url), deployment_type, email, api_token)
        .await
        .ok()
        .and_then(|v| parse_project_info(&v, project_key));
    if info.is_some() {
        if let Ok(mut guard) = metadata_cache().write() {
            guard
                .projects
                .insert(cache_key, (Instant::now(), info.clone()));
        }
    }
    info
}

async fn get_statuses_cached(
    client: &Client,
    domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    project_key: &str,
) -> Result<Vec<JiraStatus>, AppError> {
    let api_ver = match deployment_type {
        DeploymentType::Cloud => "3",
        DeploymentType::DataCenter => "2",
    };
    let cache_key = format!("{domain}|{api_ver}|{project_key}");
    if let Ok(guard) = metadata_cache().read() {
        if let Some((fetched_at, statuses)) = guard.statuses.get(&cache_key) {
            if fetched_at.elapsed() < METADATA_CACHE_TTL {
                return Ok(statuses.clone());
            }
        }
    }

    let encoded_key = urlencoding::encode(project_key);
    let statuses_url =
        format!("https://{domain}/rest/api/{api_ver}/project/{encoded_key}/statuses");
    let res = send_json(client.get(statuses_url), deployment_type, email, api_token).await?;
    let statuses = parse_project_statuses(&res);
    if !statuses.is_empty() {
        if let Ok(mut guard) = metadata_cache().write() {
            guard
                .statuses
                .insert(cache_key, (Instant::now(), statuses.clone()));
        }
    }
    Ok(statuses)
}

pub async fn fetch_project_bootstrap(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    project_key: &str,
    board_id: Option<u64>,
) -> Result<BootstrapData, AppError> {
    let domain = normalize_domain(jira_domain);

    let (myself_res, project, statuses_res, custom_fields, sprints, epics) = tokio::join!(
        get_myself_cached(client, &domain, deployment_type, email, api_token),
        get_project_cached(client, &domain, deployment_type, email, api_token, project_key),
        get_statuses_cached(client, &domain, deployment_type, email, api_token, project_key),
        get_custom_fields(client, &domain, deployment_type, email, api_token),
        fetch_board_sprints(client, &domain, deployment_type, email, api_token, project_key, board_id),
        fetch_project_epics(client, &domain, deployment_type, email, api_token, project_key)
    );

    let (sprint_field_id, story_points_field_id, epic_link_field_id) = custom_fields;

    // Phase 1 (Immediate UI): fetch open-sprint issues first for fast initial Board render
    let jql = format!(
        "project = {project_key} AND sprint in openSprints() ORDER BY updated DESC"
    );
    let mut issues = search_jql_with_subtasks(
        client,
        &domain,
        deployment_type,
        email,
        api_token,
        &jql,
        &sprint_field_id,
        &story_points_field_id,
        epic_link_field_id.as_deref(),
    )
    .await?;

    let epic_summary_map: std::collections::HashMap<&str, &str> = epics
        .iter()
        .map(|e| (e.key.as_str(), e.summary.as_str()))
        .collect();
    for issue in &mut issues {
        if issue.epic_summary.is_none() {
            if let Some(ref ek) = issue.epic_key {
                if let Some(&sum) = epic_summary_map.get(ek.as_str()) {
                    issue.epic_summary = Some(sum.to_string());
                }
            }
        }
    }

    let current_user = myself_res?;
    let statuses = statuses_res?;
    let active_sprint = sprints
        .iter()
        .find(|s| s.state.eq_ignore_ascii_case("active"))
        .cloned();

    Ok(BootstrapData {
        statuses,
        issues,
        active_sprint,
        sprints,
        epics,
        current_user,
        project,
    })
}

pub async fn fetch_project_backlog(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    project_key: &str,
) -> Result<Vec<JiraIssue>, AppError> {
    let domain = normalize_domain(jira_domain);
    let (sprint_field_id, story_points_field_id, epic_link_field_id) =
        get_custom_fields(client, &domain, deployment_type, email, api_token).await;

    let jql = format!(
        "project = {project_key} AND (sprint is EMPTY OR sprint not in openSprints()) AND statusCategory != Done ORDER BY updated DESC"
    );
    search_jql_with_subtasks(
        client,
        &domain,
        deployment_type,
        email,
        api_token,
        &jql,
        &sprint_field_id,
        &story_points_field_id,
        epic_link_field_id.as_deref(),
    )
    .await
}

pub async fn get_issue(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    issue_key: &str,
) -> Result<JiraIssue, AppError> {
    let domain = normalize_domain(jira_domain);
    let api_ver = match deployment_type {
        DeploymentType::Cloud => "3",
        DeploymentType::DataCenter => "2",
    };
    let (sprint_field_id, story_points_field_id, epic_link_field_id) =
        get_custom_fields(client, &domain, deployment_type, email, api_token).await;

    let url = format!(
        "https://{domain}/rest/api/{api_ver}/issue/{}",
        urlencoding::encode(issue_key)
    );
    let full_issue = send_json(client.get(url), deployment_type, email, api_token).await?;
    let wrapped = json!({ "issues": [full_issue] });
    parse_issues_search(
        &wrapped,
        &sprint_field_id,
        &story_points_field_id,
        epic_link_field_id.as_deref(),
    )
        .into_iter()
        .next()
        .ok_or_else(|| AppError::NetworkError(format!("Failed to parse issue {issue_key}")))
}

pub fn parse_transitions(value: &Value) -> Vec<JiraTransition> {
    let Some(items) = value.get("transitions").and_then(|v| v.as_array()) else {
        return Vec::new();
    };
    items
        .iter()
        .filter_map(|item| {
            let id = item.get("id")?.as_str()?.to_string();
            let name = item.get("name")?.as_str()?.to_string();
            let to_obj = item.get("to")?;
            let to = JiraStatus {
                id: to_obj.get("id")?.as_str()?.to_string(),
                name: to_obj.get("name")?.as_str()?.to_string(),
                status_category: to_obj
                    .get("statusCategory")
                    .and_then(|c| c.get("name"))
                    .and_then(|n| n.as_str())
                    .unwrap_or("To Do")
                    .to_string(),
            };
            Some(JiraTransition { id, name, to })
        })
        .collect()
}

pub async fn get_issue_transitions(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    issue_key: &str,
) -> Result<Vec<JiraTransition>, AppError> {
    let domain = normalize_domain(jira_domain);
    let encoded_key = urlencoding::encode(issue_key);
    let api_ver = match deployment_type {
        DeploymentType::Cloud => "3",
        DeploymentType::DataCenter => "2",
    };
    let url = format!("https://{domain}/rest/api/{api_ver}/issue/{encoded_key}/transitions");
    let json = send_json(client.get(url), deployment_type, email, api_token).await?;
    Ok(parse_transitions(&json))
}

pub async fn transition_issue(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    issue_key: &str,
    transition_id: &str,
) -> Result<(), AppError> {
    let domain = normalize_domain(jira_domain);
    let encoded_key = urlencoding::encode(issue_key);
    let api_ver = match deployment_type {
        DeploymentType::Cloud => "3",
        DeploymentType::DataCenter => "2",
    };
    let url = format!("https://{domain}/rest/api/{api_ver}/issue/{encoded_key}/transitions");
    let body = json!({
        "transition": {
            "id": transition_id
        }
    });
    send_empty(
        client
            .post(url)
            .header(CONTENT_TYPE, "application/json")
            .json(&body),
        deployment_type,
        email,
        api_token,
    )
    .await
}

pub fn adf_to_plain_text(value: &Value) -> String {
    if let Some(s) = value.as_str() {
        return s.to_string();
    }
    let node_type = value.get("type").and_then(|v| v.as_str()).unwrap_or("");
    if node_type == "hardBreak" {
        return "\n".to_string();
    }
    if node_type == "mention" {
        if let Some(id) = value
            .get("attrs")
            .and_then(|a| a.get("id"))
            .and_then(|v| v.as_str())
        {
            if !id.is_empty() {
                return format!("[~{id}]");
            }
        }
        if let Some(text) = value
            .get("attrs")
            .and_then(|a| a.get("text"))
            .and_then(|v| v.as_str())
        {
            return text.to_string();
        }
    }
    if let Some(t) = value.get("text").and_then(|v| v.as_str()) {
        return t.to_string();
    }
    if let Some(arr) = value.get("content").and_then(|v| v.as_array()) {
        let is_inline_container = matches!(node_type, "paragraph" | "heading");
        if is_inline_container {
            return arr.iter().map(adf_to_plain_text).collect::<String>();
        }
        let parts: Vec<String> = arr
            .iter()
            .map(adf_to_plain_text)
            .filter(|s| !s.is_empty())
            .collect();
        return parts.join("\n");
    }
    String::new()
}

pub fn parse_comment(item: &Value) -> Option<JiraComment> {
    let id = item.get("id")?.as_str()?.to_string();
    let author = item
        .get("author")
        .and_then(|a| parse_myself(a).ok())
        .unwrap_or(JiraUser {
            account_id: "unknown".into(),
            display_name: "Unknown".into(),
            avatar_url: None,
        });
    let body = item.get("body").cloned().unwrap_or(Value::String(String::new()));
    let created = item
        .get("created")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let updated = item
        .get("updated")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());

    Some(JiraComment {
        id,
        author,
        body,
        created,
        updated,
    })
}

pub fn parse_worklog(item: &Value) -> Option<JiraWorklog> {
    let id = item
        .get("id")
        .and_then(|v| v.as_str().map(|s| s.to_string()).or_else(|| v.as_u64().map(|n| n.to_string())))?;
    let author = item
        .get("author")
        .and_then(|a| parse_myself(a).ok())
        .unwrap_or(JiraUser {
            account_id: "unknown".into(),
            display_name: "Unknown".into(),
            avatar_url: None,
        });
    let comment = item.get("comment").filter(|v| !v.is_null()).cloned();
    let started = item
        .get("started")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let time_spent = item
        .get("timeSpent")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let time_spent_seconds = item
        .get("timeSpentSeconds")
        .and_then(|v| v.as_u64())
        .unwrap_or(0);
    let created = item
        .get("created")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let updated = item
        .get("updated")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());

    Some(JiraWorklog {
        id,
        author,
        comment,
        started,
        time_spent,
        time_spent_seconds,
        created,
        updated,
    })
}

pub fn parse_time_tracking(value: &Value) -> Option<JiraTimeTracking> {
    let obj = value.as_object()?;
    if obj.is_empty() {
        return None;
    }
    let tt = JiraTimeTracking {
        original_estimate: value
            .get("originalEstimate")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string()),
        remaining_estimate: value
            .get("remainingEstimate")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string()),
        time_spent: value
            .get("timeSpent")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string()),
        original_estimate_seconds: value
            .get("originalEstimateSeconds")
            .and_then(|v| v.as_u64()),
        remaining_estimate_seconds: value
            .get("remainingEstimateSeconds")
            .and_then(|v| v.as_u64()),
        time_spent_seconds: value
            .get("timeSpentSeconds")
            .and_then(|v| v.as_u64()),
    };
    if tt.original_estimate.is_none()
        && tt.remaining_estimate.is_none()
        && tt.time_spent.is_none()
        && tt.original_estimate_seconds.is_none()
        && tt.remaining_estimate_seconds.is_none()
        && tt.time_spent_seconds.is_none()
    {
        return None;
    }
    Some(tt)
}

pub fn parse_issue_details(value: &Value) -> IssueDetails {
    let comments = value
        .get("fields")
        .and_then(|f| f.get("comment"))
        .and_then(|c| c.get("comments"))
        .and_then(|arr| arr.as_array())
        .map(|arr| arr.iter().filter_map(parse_comment).collect())
        .unwrap_or_default();

    let attachments = value
        .get("fields")
        .and_then(|f| f.get("attachment"))
        .and_then(|arr| arr.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|att| {
                    Some(JiraAttachment {
                        id: att.get("id")?.as_str()?.to_string(),
                        filename: att.get("filename")?.as_str()?.to_string(),
                        mime_type: att
                            .get("mimeType")
                            .and_then(|v| v.as_str())
                            .unwrap_or("application/octet-stream")
                            .to_string(),
                        size: att.get("size").and_then(|v| v.as_u64()).unwrap_or(0),
                        content: att.get("content")?.as_str()?.to_string(),
                        thumbnail: att
                            .get("thumbnail")
                            .and_then(|v| v.as_str())
                            .map(|s| s.to_string()),
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    let description = value
        .get("fields")
        .and_then(|f| f.get("description"))
        .filter(|v| !v.is_null())
        .cloned();

    let worklogs = value
        .get("fields")
        .and_then(|f| f.get("worklog"))
        .and_then(|w| w.get("worklogs"))
        .and_then(|arr| arr.as_array())
        .map(|arr| arr.iter().filter_map(parse_worklog).collect())
        .unwrap_or_default();

    let time_tracking = value
        .get("fields")
        .and_then(|f| f.get("timetracking"))
        .and_then(parse_time_tracking);

    IssueDetails {
        description,
        comments,
        attachments,
        worklogs,
        time_tracking,
    }
}

pub async fn get_issue_details(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    issue_key: &str,
) -> Result<IssueDetails, AppError> {
    let domain = normalize_domain(jira_domain);
    let encoded_key = urlencoding::encode(issue_key);
    let api_ver = match deployment_type {
        DeploymentType::Cloud => "3",
        DeploymentType::DataCenter => "2",
    };
    let url = format!(
        "https://{domain}/rest/api/{api_ver}/issue/{encoded_key}?fields=description,comment,attachment,worklog,timetracking"
    );
    let json = send_json(client.get(url), deployment_type, email, api_token).await?;
    let mut details = parse_issue_details(&json);

    let worklog_total = json
        .get("fields")
        .and_then(|f| f.get("worklog"))
        .and_then(|w| w.get("total"))
        .and_then(|v| v.as_u64())
        .unwrap_or(0) as usize;
    if worklog_total > details.worklogs.len() {
        let wl_url = format!(
            "https://{domain}/rest/api/{api_ver}/issue/{encoded_key}/worklog"
        );
        if let Ok(wl_json) = send_json(client.get(wl_url), deployment_type, email, api_token).await {
            if let Some(arr) = wl_json.get("worklogs").and_then(|v| v.as_array()) {
                details.worklogs = arr.iter().filter_map(parse_worklog).collect();
            }
        }
    }

    Ok(details)
}

pub async fn update_issue(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    issue_key: &str,
    fields: PartialIssueFields,
) -> Result<(), AppError> {
    let domain = normalize_domain(jira_domain);
    let encoded_key = urlencoding::encode(issue_key);
    let api_ver = match deployment_type {
        DeploymentType::Cloud => "3",
        DeploymentType::DataCenter => "2",
    };
    let url = format!("https://{domain}/rest/api/{api_ver}/issue/{encoded_key}");

    let mut map = serde_json::Map::new();
    if let Some(summary) = fields.summary {
        map.insert("summary".into(), Value::String(summary));
    }
    if let Some(desc) = fields.description {
        let val = match deployment_type {
            DeploymentType::Cloud => desc,
            DeploymentType::DataCenter => Value::String(adf_to_plain_text(&desc)),
        };
        map.insert("description".into(), val);
    }
    if let Some(priority_name) = fields.priority_name {
        map.insert("priority".into(), json!({ "name": priority_name }));
    }
    if let Some(assignee_opt) = fields.assignee_id {
        match assignee_opt {
            Some(id) => match deployment_type {
                DeploymentType::Cloud => {
                    map.insert("assignee".into(), json!({ "accountId": id }));
                }
                DeploymentType::DataCenter => {
                    map.insert("assignee".into(), json!({ "name": id }));
                }
            },
            None => {
                map.insert("assignee".into(), Value::Null);
            }
        }
    }
    if let Some(due_date_opt) = fields.due_date {
        match due_date_opt {
            Some(d) => {
                map.insert("duedate".into(), Value::String(d));
            }
            None => {
                map.insert("duedate".into(), Value::Null);
            }
        }
    }

    // Detect custom field IDs if story_points, sprint_id, or epic_key are being updated
    if fields.story_points.is_some() || fields.sprint_id.is_some() || fields.epic_key.is_some() {
        let (sprint_field_id, story_points_field_id, epic_link_field_id) =
            get_custom_fields(client, &domain, deployment_type, email, api_token).await;

        if let Some(epic_opt) = fields.epic_key {
            match deployment_type {
                DeploymentType::Cloud => match epic_opt {
                    Some(ek) if !ek.is_empty() => {
                        map.insert("parent".into(), json!({ "key": ek }));
                    }
                    _ => {
                        map.insert("parent".into(), Value::Null);
                    }
                },
                DeploymentType::DataCenter => {
                    if let Some(ef) = epic_link_field_id {
                        match epic_opt {
                            Some(ek) if !ek.is_empty() => {
                                map.insert(ef, Value::String(ek));
                            }
                            _ => {
                                map.insert(ef, Value::Null);
                            }
                        }
                    }
                }
            }
        }

        if let Some(sp_opt) = fields.story_points {
            match sp_opt {
                Some(sp) => {
                    map.insert(story_points_field_id, json!(sp));
                }
                None => {
                    map.insert(story_points_field_id, Value::Null);
                }
            }
        }
        if let Some(sprint_opt) = fields.sprint_id {
            match sprint_opt {
                Some(sid) => {
                    map.insert(sprint_field_id, json!(sid));
                }
                None => {
                    map.insert(sprint_field_id, Value::Null);
                }
            }
        }
    }

    let body = json!({ "fields": Value::Object(map) });
    send_empty(
        client
            .put(url)
            .header(CONTENT_TYPE, "application/json")
            .json(&body),
        deployment_type,
        email,
        api_token,
    )
    .await
}

pub async fn add_comment(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    issue_key: &str,
    body_adf: Value,
) -> Result<JiraComment, AppError> {
    let domain = normalize_domain(jira_domain);
    let encoded_key = urlencoding::encode(issue_key);
    let api_ver = match deployment_type {
        DeploymentType::Cloud => "3",
        DeploymentType::DataCenter => "2",
    };
    let url = format!("https://{domain}/rest/api/{api_ver}/issue/{encoded_key}/comment");
    let body_value = match deployment_type {
        DeploymentType::Cloud => body_adf,
        DeploymentType::DataCenter => Value::String(adf_to_plain_text(&body_adf)),
    };
    let payload = json!({ "body": body_value });
    let resp = send_json(
        client
            .post(url)
            .header(CONTENT_TYPE, "application/json")
            .json(&payload),
        deployment_type,
        email,
        api_token,
    )
    .await?;

    parse_comment(&resp)
        .ok_or_else(|| AppError::NetworkError("Invalid comment response from Jira".into()))
}

pub async fn update_comment(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    issue_key: &str,
    comment_id: &str,
    body_adf: Value,
) -> Result<JiraComment, AppError> {
    let domain = normalize_domain(jira_domain);
    let encoded_key = urlencoding::encode(issue_key);
    let encoded_id = urlencoding::encode(comment_id);
    let api_ver = match deployment_type {
        DeploymentType::Cloud => "3",
        DeploymentType::DataCenter => "2",
    };
    let url = format!(
        "https://{domain}/rest/api/{api_ver}/issue/{encoded_key}/comment/{encoded_id}"
    );
    let body_value = match deployment_type {
        DeploymentType::Cloud => body_adf,
        DeploymentType::DataCenter => Value::String(adf_to_plain_text(&body_adf)),
    };
    let payload = json!({ "body": body_value });
    let resp = send_json(
        client
            .put(url)
            .header(CONTENT_TYPE, "application/json")
            .json(&payload),
        deployment_type,
        email,
        api_token,
    )
    .await?;

    parse_comment(&resp)
        .ok_or_else(|| AppError::NetworkError("Invalid comment response from Jira".into()))
}

pub async fn delete_comment(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    issue_key: &str,
    comment_id: &str,
) -> Result<(), AppError> {
    let domain = normalize_domain(jira_domain);
    let encoded_key = urlencoding::encode(issue_key);
    let encoded_id = urlencoding::encode(comment_id);
    let api_ver = match deployment_type {
        DeploymentType::Cloud => "3",
        DeploymentType::DataCenter => "2",
    };
    let url = format!(
        "https://{domain}/rest/api/{api_ver}/issue/{encoded_key}/comment/{encoded_id}"
    );
    send_empty(
        client.delete(url),
        deployment_type,
        email,
        api_token,
    )
    .await
}

fn build_worklog_body(deployment_type: DeploymentType, payload: &WorklogPayload) -> Value {
    let mut map = serde_json::Map::new();
    map.insert("timeSpent".into(), Value::String(payload.time_spent.clone()));
    map.insert("started".into(), Value::String(payload.started.clone()));
    if let Some(comment_adf) = &payload.comment_adf {
        let comment_val = match deployment_type {
            DeploymentType::Cloud => comment_adf.clone(),
            DeploymentType::DataCenter => Value::String(adf_to_plain_text(comment_adf)),
        };
        map.insert("comment".into(), comment_val);
    }
    Value::Object(map)
}

pub async fn add_worklog(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    issue_key: &str,
    payload: WorklogPayload,
) -> Result<JiraWorklog, AppError> {
    let domain = normalize_domain(jira_domain);
    let encoded_key = urlencoding::encode(issue_key);
    let api_ver = match deployment_type {
        DeploymentType::Cloud => "3",
        DeploymentType::DataCenter => "2",
    };
    let url = format!("https://{domain}/rest/api/{api_ver}/issue/{encoded_key}/worklog");
    let body = build_worklog_body(deployment_type, &payload);
    let resp = send_json(
        client
            .post(url)
            .header(CONTENT_TYPE, "application/json")
            .json(&body),
        deployment_type,
        email,
        api_token,
    )
    .await?;

    parse_worklog(&resp)
        .ok_or_else(|| AppError::NetworkError("Invalid worklog response from Jira".into()))
}

pub async fn update_worklog(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    issue_key: &str,
    worklog_id: &str,
    payload: WorklogPayload,
) -> Result<JiraWorklog, AppError> {
    let domain = normalize_domain(jira_domain);
    let encoded_key = urlencoding::encode(issue_key);
    let encoded_id = urlencoding::encode(worklog_id);
    let api_ver = match deployment_type {
        DeploymentType::Cloud => "3",
        DeploymentType::DataCenter => "2",
    };
    let url = format!("https://{domain}/rest/api/{api_ver}/issue/{encoded_key}/worklog/{encoded_id}");
    let body = build_worklog_body(deployment_type, &payload);
    let resp = send_json(
        client
            .put(url)
            .header(CONTENT_TYPE, "application/json")
            .json(&body),
        deployment_type,
        email,
        api_token,
    )
    .await?;

    parse_worklog(&resp)
        .ok_or_else(|| AppError::NetworkError("Invalid worklog response from Jira".into()))
}

pub async fn delete_worklog(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    issue_key: &str,
    worklog_id: &str,
) -> Result<(), AppError> {
    let domain = normalize_domain(jira_domain);
    let encoded_key = urlencoding::encode(issue_key);
    let encoded_id = urlencoding::encode(worklog_id);
    let api_ver = match deployment_type {
        DeploymentType::Cloud => "3",
        DeploymentType::DataCenter => "2",
    };
    let url = format!("https://{domain}/rest/api/{api_ver}/issue/{encoded_key}/worklog/{encoded_id}");
    send_empty(
        client.delete(url),
        deployment_type,
        email,
        api_token,
    )
    .await
}

fn resolve_subtask_issue_type(project_json: Option<&Value>, requested_type: &str) -> Value {
    let trimmed = requested_type.trim();
    if let Some(issue_types) = project_json
        .and_then(|p| p.get("issueTypes"))
        .and_then(|v| v.as_array())
    {
        let subtasks: Vec<&Value> = issue_types
            .iter()
            .filter(|it| it.get("subtask").and_then(|v| v.as_bool()).unwrap_or(false))
            .collect();

        let matched = if !trimmed.is_empty() {
            subtasks
                .iter()
                .find(|it| {
                    it.get("name")
                        .and_then(|n| n.as_str())
                        .map(|n| n.eq_ignore_ascii_case(trimmed))
                        .unwrap_or(false)
                })
                .copied()
        } else {
            None
        }
        .or_else(|| subtasks.first().copied());

        if let Some(it) = matched {
            if let Some(id) = it.get("id").and_then(|v| v.as_str()) {
                return json!({ "id": id });
            }
            if let Some(name) = it.get("name").and_then(|v| v.as_str()) {
                return json!({ "name": name });
            }
        }
    }

    let fallback = if trimmed.is_empty() {
        "Sub-task"
    } else {
        trimmed
    };
    json!({ "name": fallback })
}

pub async fn create_issue(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    payload: CreateIssuePayload,
) -> Result<JiraIssue, AppError> {
    let domain = normalize_domain(jira_domain);
    let api_ver = match deployment_type {
        DeploymentType::Cloud => "3",
        DeploymentType::DataCenter => "2",
    };
    let (sprint_field_id, story_points_field_id, epic_link_field_id) =
        get_custom_fields(client, &domain, deployment_type, email, api_token).await;

    let parent_key = payload
        .parent_key
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    let mut map = serde_json::Map::new();
    map.insert(
        "project".into(),
        json!({ "key": payload.project_key }),
    );

    if let Some(ref pk) = parent_key {
        let project_url = format!(
            "https://{domain}/rest/api/{api_ver}/project/{}",
            urlencoding::encode(&payload.project_key)
        );
        let project_json = send_json(client.get(project_url), deployment_type, email, api_token)
            .await
            .ok();
        let issue_type_val = resolve_subtask_issue_type(
            project_json.as_ref(),
            &payload.issue_type,
        );
        map.insert("issuetype".into(), issue_type_val);
        map.insert("parent".into(), json!({ "key": pk }));
    } else {
        map.insert(
            "issuetype".into(),
            json!({ "name": payload.issue_type }),
        );
    }

    map.insert("summary".into(), Value::String(payload.summary));

    if let Some(desc) = payload.description {
        let val = match deployment_type {
            DeploymentType::Cloud => desc,
            DeploymentType::DataCenter => Value::String(adf_to_plain_text(&desc)),
        };
        map.insert("description".into(), val);
    }
    if let Some(priority_name) = payload.priority_name {
        if !priority_name.is_empty() {
            map.insert("priority".into(), json!({ "name": priority_name }));
        }
    }
    if let Some(assignee_id) = payload.assignee_id {
        if !assignee_id.is_empty() {
            match deployment_type {
                DeploymentType::Cloud => {
                    map.insert("assignee".into(), json!({ "accountId": assignee_id }));
                }
                DeploymentType::DataCenter => {
                    map.insert("assignee".into(), json!({ "name": assignee_id }));
                }
            }
        }
    }
    if parent_key.is_none() {
        if let Some(sprint_id) = payload.sprint_id {
            map.insert(sprint_field_id.clone(), json!(sprint_id));
        }
        if let Some(epic_key) = payload.epic_key {
            let trimmed = epic_key.trim();
            if !trimmed.is_empty() {
                match deployment_type {
                    DeploymentType::Cloud => {
                        map.insert("parent".into(), json!({ "key": trimmed }));
                    }
                    DeploymentType::DataCenter => {
                        if let Some(ref ef) = epic_link_field_id {
                            map.insert(ef.clone(), Value::String(trimmed.to_string()));
                        }
                    }
                }
            }
        }
    }

    let create_url = format!("https://{domain}/rest/api/{api_ver}/issue");
    let created = send_json(
        client
            .post(create_url)
            .header(CONTENT_TYPE, "application/json")
            .json(&json!({ "fields": Value::Object(map) })),
        deployment_type,
        email,
        api_token,
    )
    .await?;

    let new_key = created
        .get("key")
        .and_then(|v| v.as_str())
        .ok_or_else(|| AppError::NetworkError("Missing key in create_issue response".into()))?;

    let get_url = format!(
        "https://{domain}/rest/api/{api_ver}/issue/{}",
        urlencoding::encode(new_key)
    );
    let full_issue = send_json(client.get(get_url), deployment_type, email, api_token).await?;
    let wrapped = json!({ "issues": [full_issue] });
    parse_issues_search(
        &wrapped,
        &sprint_field_id,
        &story_points_field_id,
        epic_link_field_id.as_deref(),
    )
        .into_iter()
        .next()
        .ok_or_else(|| AppError::NetworkError("Failed to parse created issue".into()))
}

pub async fn search_assignable_users(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    project_key: &str,
    query: &str,
) -> Result<Vec<JiraUser>, AppError> {
    let domain = normalize_domain(jira_domain);
    let url = match deployment_type {
        DeploymentType::Cloud => format!(
            "https://{domain}/rest/api/3/user/assignable/search?project={}&query={}",
            urlencoding::encode(project_key),
            urlencoding::encode(query)
        ),
        DeploymentType::DataCenter => format!(
            "https://{domain}/rest/api/2/user/assignable/search?project={}&username={}",
            urlencoding::encode(project_key),
            urlencoding::encode(query)
        ),
    };
    let json = send_json(client.get(url), deployment_type, email, api_token).await?;
    let users = json
        .as_array()
        .map(|arr| {
            arr.iter()
                .filter_map(|u| parse_myself(u).ok())
                .collect()
        })
        .unwrap_or_default();
    Ok(users)
}

async fn fetch_binary_with_content_type(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    url: &str,
) -> Result<(Vec<u8>, String), AppError> {
    let domain = normalize_domain(jira_domain);
    let expected_prefix = format!("https://{domain}/");
    let mut req = client.get(url);
    // Only attach Jira credentials when fetching from the configured Jira host.
    if url.starts_with(&expected_prefix) {
        req = req.header(
            AUTHORIZATION,
            auth_header_value(deployment_type, email, api_token),
        );
    }
    let resp = req
        .send()
        .await
        .map_err(|e| AppError::NetworkError(format!("Failed to fetch binary: {e}")))?;

    if !resp.status().is_success() {
        return Err(classify_http_error(resp.status(), ""));
    }

    let content_type = resp
        .headers()
        .get(CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("application/octet-stream")
        .split(';')
        .next()
        .unwrap_or("application/octet-stream")
        .to_string();

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| AppError::NetworkError(format!("Failed to read bytes: {e}")))?;

    Ok((bytes.to_vec(), content_type))
}

pub async fn fetch_attachment_bytes(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    attachment_url: &str,
) -> Result<Vec<u8>, AppError> {
    let (bytes, _) = fetch_binary_with_content_type(
        client,
        jira_domain,
        deployment_type,
        email,
        api_token,
        attachment_url,
    )
    .await?;
    Ok(bytes)
}

pub async fn fetch_avatar_data_url(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    avatar_url: &str,
) -> Result<String, AppError> {
    let (bytes, content_type) = fetch_binary_with_content_type(
        client,
        jira_domain,
        deployment_type,
        email,
        api_token,
        avatar_url,
    )
    .await?;
    let b64 = BASE64.encode(&bytes);
    Ok(format!("data:{content_type};base64,{b64}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_auth_and_validation_errors() {
        assert!(matches!(
            classify_http_error(StatusCode::UNAUTHORIZED, ""),
            AppError::AuthError(_)
        ));
        assert!(matches!(
            classify_http_error(StatusCode::FORBIDDEN, ""),
            AppError::AuthError(_)
        ));
        assert!(matches!(
            classify_http_error(
                StatusCode::BAD_REQUEST,
                r#"{"errorMessages":["Invalid JQL"]}"#
            ),
            AppError::JiraValidationError { status: 400, .. }
        ));
        assert!(matches!(
            classify_http_error(StatusCode::BAD_GATEWAY, "upstream error"),
            AppError::NetworkError(_)
        ));
    }

    #[test]
    fn parses_project_statuses_deduplicated() {
        let raw = json!([
            {
                "name": "Task",
                "statuses": [
                    { "id": "1", "name": "To Do", "statusCategory": { "name": "To Do" } },
                    { "id": "2", "name": "In Progress", "statusCategory": { "name": "In Progress" } }
                ]
            },
            {
                "name": "Bug",
                "statuses": [
                    { "id": "1", "name": "To Do", "statusCategory": { "name": "To Do" } },
                    { "id": "3", "name": "Done", "statusCategory": { "name": "Done" } }
                ]
            }
        ]);
        let statuses = parse_project_statuses(&raw);
        assert_eq!(statuses.len(), 3);
        assert_eq!(statuses[0].name, "To Do");
        assert_eq!(statuses[2].name, "Done");
    }

    #[test]
    fn parses_search_issues_response() {
        let raw = json!({
            "issues": [
                {
                    "id": "1001",
                    "key": "PROJ-12",
                    "fields": {
                        "summary": "Setup Tauri backend",
                        "status": {
                            "id": "2",
                            "name": "In Progress",
                            "statusCategory": { "name": "In Progress" }
                        },
                        "priority": { "id": "3", "name": "High" },
                        "issuetype": { "id": "10001", "name": "Task" },
                        "assignee": { "accountId": "acc-1", "displayName": "Alice" },
                        "customfield_10014": "PROJ-1",
                        "customfield_10016": 3.0,
                        "duedate": "2026-12-20",
                        "updated": "2026-12-12T08:00:00.000+0000"
                    }
                }
            ]
        });
        let issues = parse_issues_search(
            &raw,
            "customfield_10020",
            "customfield_10016",
            Some("customfield_10014"),
        );
        assert_eq!(issues.len(), 1);
        assert_eq!(issues[0].key, "PROJ-12");
        assert_eq!(issues[0].story_points, Some(3.0));
        assert_eq!(issues[0].epic_key.as_deref(), Some("PROJ-1"));
    }

    #[test]
    fn parses_datacenter_greenhopper_sprint_string() {
        let raw = json!("com.atlassian.greenhopper.service.sprint.Sprint@1a2b[id=456,rapidViewId=12,state=ACTIVE,name=Sprint 42,startDate=2026-12-01T00:00:00.000Z,endDate=2026-12-15T00:00:00.000Z,completeDate=<null>]");
        let sprint = parse_sprint_value(&raw).expect("sprint");
        assert_eq!(sprint.id, 456);
        assert_eq!(sprint.name, "Sprint 42");
        assert_eq!(sprint.state, "active");
    }

    #[test]
    fn parses_issue_details_comments() {
        let raw = json!({
            "fields": {
                "comment": {
                    "comments": [
                        {
                            "id": "c1",
                            "author": { "accountId": "u1", "displayName": "Alice" },
                            "body": "Looks good!",
                            "created": "2026-12-12T10:00:00Z"
                        }
                    ]
                }
            }
        });
        let details = parse_issue_details(&raw);
        assert_eq!(details.comments.len(), 1);
        assert_eq!(details.comments[0].author.display_name, "Alice");
    }

    #[test]
    fn parses_issue_transitions() {
        let raw = json!({
            "transitions": [
                {
                    "id": "21",
                    "name": "Start Progress",
                    "to": {
                        "id": "3",
                        "name": "In Progress",
                        "statusCategory": { "name": "In Progress" }
                    }
                },
                {
                    "id": "31",
                    "name": "Done",
                    "to": {
                        "id": "10001",
                        "name": "Done",
                        "statusCategory": { "name": "Done" }
                    }
                }
            ]
        });
        let transitions = parse_transitions(&raw);
        assert_eq!(transitions.len(), 2);
        assert_eq!(transitions[0].id, "21");
        assert_eq!(transitions[0].to.name, "In Progress");
        assert_eq!(transitions[1].to.status_category, "Done");
    }

    #[test]
    fn parses_issue_details_worklogs_and_timetracking() {
        let raw = json!({
            "fields": {
                "worklog": {
                    "total": 1,
                    "worklogs": [
                        {
                            "id": "w1",
                            "author": { "accountId": "u1", "displayName": "Alice" },
                            "comment": "Implemented API",
                            "started": "2026-12-13T09:00:00.000+0700",
                            "timeSpent": "1h 30m",
                            "timeSpentSeconds": 5400,
                            "created": "2026-12-13T10:30:00.000+0700"
                        }
                    ]
                },
                "timetracking": {
                    "originalEstimate": "4h",
                    "remainingEstimate": "2h 30m",
                    "timeSpent": "1h 30m",
                    "originalEstimateSeconds": 14400,
                    "remainingEstimateSeconds": 9000,
                    "timeSpentSeconds": 5400
                }
            }
        });
        let details = parse_issue_details(&raw);
        assert_eq!(details.worklogs.len(), 1);
        assert_eq!(details.worklogs[0].id, "w1");
        assert_eq!(details.worklogs[0].time_spent, "1h 30m");
        assert_eq!(details.worklogs[0].time_spent_seconds, 5400);
        let tt = details.time_tracking.expect("timetracking");
        assert_eq!(tt.original_estimate.as_deref(), Some("4h"));
        assert_eq!(tt.remaining_estimate_seconds, Some(9000));
    }

    #[test]
    fn builds_worklog_body_for_cloud_and_datacenter() {
        let payload = WorklogPayload {
            time_spent: "45m".into(),
            started: "2026-12-13T09:00:00.000+0700".into(),
            comment_adf: Some(json!({
                "type": "doc",
                "version": 1,
                "content": [{ "type": "paragraph", "content": [{ "type": "text", "text": "Fix bug" }] }]
            })),
        };
        let cloud_body = build_worklog_body(DeploymentType::Cloud, &payload);
        assert!(cloud_body["comment"].is_object());
        let dc_body = build_worklog_body(DeploymentType::DataCenter, &payload);
        assert_eq!(dc_body["comment"], json!("Fix bug"));
    }

    #[test]
    fn resolves_subtask_issue_type_across_company_and_team_managed_projects() {
        let team_managed = json!({
            "issueTypes": [
                { "id": "10001", "name": "Task", "subtask": false },
                { "id": "10005", "name": "Subtask", "subtask": true }
            ]
        });
        assert_eq!(
            resolve_subtask_issue_type(Some(&team_managed), "Sub-task"),
            json!({ "id": "10005" })
        );

        let company_managed = json!({
            "issueTypes": [
                { "id": "3", "name": "Task", "subtask": false },
                { "id": "5", "name": "Sub-task", "subtask": true }
            ]
        });
        assert_eq!(
            resolve_subtask_issue_type(Some(&company_managed), "Sub-task"),
            json!({ "id": "5" })
        );

        assert_eq!(
            resolve_subtask_issue_type(None, ""),
            json!({ "name": "Sub-task" })
        );
    }
}
