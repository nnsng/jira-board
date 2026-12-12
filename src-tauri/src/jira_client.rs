use crate::config::{normalize_domain, DeploymentType};
use crate::error::AppError;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use reqwest::header::{ACCEPT, AUTHORIZATION, CONTENT_TYPE};
use reqwest::{Client, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashSet;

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
    pub assignee: Option<JiraUser>,
    pub labels: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub story_points: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub due_date: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sprint: Option<JiraSprint>,
    pub updated: String,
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
    pub current_user: JiraUser,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct JiraTransition {
    pub id: String,
    pub name: String,
    pub to: JiraStatus,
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
        .or_else(|| value.get("key"))
        .or_else(|| value.get("name"))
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

            let assignee = fields
                .get("assignee")
                .filter(|a| !a.is_null())
                .and_then(|a| parse_myself(a).ok());

            let labels = fields
                .get("labels")
                .and_then(|l| l.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|v| v.as_str().map(|s| s.to_string()))
                        .collect()
                })
                .unwrap_or_default();

            let story_points = fields.get(story_points_field_id).and_then(|v| v.as_f64());
            let due_date = fields
                .get("duedate")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
            let sprint = fields
                .get(sprint_field_id)
                .and_then(|v| v.as_array())
                .and_then(|arr| arr.last())
                .and_then(parse_sprint_value);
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
                assignee,
                labels,
                story_points,
                due_date,
                sprint,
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
            let url = format!(
                "https://{domain}/rest/agile/1.0/board?projectKeyOrId={}",
                urlencoding::encode(project_key)
            );
            let boards = match send_json(client.get(url), deployment_type, email, api_token).await {
                Ok(b) => b,
                Err(_) => return Vec::new(),
            };
            boards
                .get("values")
                .and_then(|v| v.as_array())
                .and_then(|arr| arr.first())
                .and_then(|b| b.get("id"))
                .and_then(|id| id.as_u64())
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
        .map(|arr| arr.iter().filter_map(parse_sprint_value).collect())
        .unwrap_or_default()
}

fn detect_custom_fields(fields_json: Option<&Value>) -> (String, String) {
    let mut sprint_field = "customfield_10020".to_string();
    let mut story_points_field = "customfield_10016".to_string();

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
            }
        }
    }

    (sprint_field, story_points_field)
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
    let encoded_key = urlencoding::encode(project_key);

    let (api_ver, search_path) = match deployment_type {
        DeploymentType::Cloud => ("3", "rest/api/3/search/jql"),
        DeploymentType::DataCenter => ("2", "rest/api/2/search"),
    };

    let myself_url = format!("https://{domain}/rest/api/{api_ver}/myself");
    let statuses_url = format!("https://{domain}/rest/api/{api_ver}/project/{encoded_key}/statuses");
    let fields_url = format!("https://{domain}/rest/api/{api_ver}/field");
    let search_url = format!("https://{domain}/{search_path}");

    let (myself_res, statuses_res, fields_res, sprints) = tokio::join!(
        send_json(client.get(myself_url), deployment_type, email, api_token),
        send_json(client.get(statuses_url), deployment_type, email, api_token),
        send_json(client.get(fields_url), deployment_type, email, api_token),
        fetch_board_sprints(client, &domain, deployment_type, email, api_token, project_key, board_id)
    );

    let (sprint_field_id, story_points_field_id) = detect_custom_fields(fields_res.ok().as_ref());

    let jql = format!(
        "project = {project_key} AND (sprint in openSprints() OR statusCategory != Done) ORDER BY updated DESC"
    );
    let search_body = json!({
        "jql": jql,
        "maxResults": 100,
        "fields": [
            "summary",
            "description",
            "status",
            "priority",
            "issuetype",
            "parent",
            "assignee",
            "labels",
            "duedate",
            "updated",
            story_points_field_id.as_str(),
            sprint_field_id.as_str()
        ]
    });

    let search_res = send_json(
        client
            .post(search_url)
            .header(CONTENT_TYPE, "application/json")
            .json(&search_body),
        deployment_type,
        email,
        api_token,
    )
    .await;

    let current_user = parse_myself(&myself_res?)?;
    let statuses = parse_project_statuses(&statuses_res?);
    let issues = parse_issues_search(&search_res?, &sprint_field_id, &story_points_field_id);
    let active_sprint = sprints
        .iter()
        .find(|s| s.state.eq_ignore_ascii_case("active"))
        .cloned();

    Ok(BootstrapData {
        statuses,
        issues,
        active_sprint,
        sprints,
        current_user,
    })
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

pub async fn fetch_avatar_data_url(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    avatar_url: &str,
) -> Result<String, AppError> {
    let domain = normalize_domain(jira_domain);
    let expected_prefix = format!("https://{domain}/");
    let mut req = client.get(avatar_url);
    // Only attach Jira credentials when fetching from the configured Jira host.
    if avatar_url.starts_with(&expected_prefix) {
        req = req.header(
            AUTHORIZATION,
            auth_header_value(deployment_type, email, api_token),
        );
    }
    let resp = req
        .send()
        .await
        .map_err(|e| AppError::NetworkError(format!("Failed to fetch avatar: {e}")))?;

    if !resp.status().is_success() {
        return Err(classify_http_error(resp.status(), ""));
    }

    let content_type = resp
        .headers()
        .get(CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("image/png")
        .split(';')
        .next()
        .unwrap_or("image/png")
        .to_string();

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| AppError::NetworkError(format!("Failed to read avatar bytes: {e}")))?;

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
                        "labels": ["backend", "rust"],
                        "customfield_10016": 3.0,
                        "duedate": "2026-12-20",
                        "updated": "2026-12-12T08:00:00.000+0000"
                    }
                }
            ]
        });
        let issues = parse_issues_search(&raw, "customfield_10020", "customfield_10016");
        assert_eq!(issues.len(), 1);
        assert_eq!(issues[0].key, "PROJ-12");
        assert_eq!(issues[0].story_points, Some(3.0));
        assert_eq!(issues[0].labels, vec!["backend", "rust"]);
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
}
