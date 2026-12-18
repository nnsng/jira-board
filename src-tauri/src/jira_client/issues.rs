use super::cache::get_custom_fields;
use super::http::{api_version, assignee_json, body_for_deployment, send_empty, send_json};
use super::models::{
    CreateIssuePayload, IssueDetails, JiraIssue, JiraTransition, PartialIssueFields,
};
use super::parsers::{parse_issue_details, parse_single_issue, parse_transitions, parse_worklog};
use crate::config::{normalize_domain, DeploymentType};
use crate::error::AppError;
use reqwest::header::CONTENT_TYPE;
use reqwest::Client;
use serde_json::{json, Value};

fn apply_epic_field(
    map: &mut serde_json::Map<String, Value>,
    deployment_type: DeploymentType,
    epic_key: Option<&str>,
    epic_link_field_id: Option<&str>,
) {
    let clean = epic_key.map(str::trim).filter(|s| !s.is_empty());
    match deployment_type {
        DeploymentType::Cloud => {
            map.insert(
                "parent".into(),
                clean.map(|ek| json!({ "key": ek })).unwrap_or(Value::Null),
            );
        }
        DeploymentType::DataCenter => {
            if let Some(ef) = epic_link_field_id {
                map.insert(
                    ef.to_string(),
                    clean
                        .map(|ek| Value::String(ek.to_string()))
                        .unwrap_or(Value::Null),
                );
            }
        }
    }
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
    let api_ver = api_version(deployment_type);
    let (sprint_field_id, story_points_field_id, epic_link_field_id) =
        get_custom_fields(client, &domain, deployment_type, email, api_token).await;

    let url = format!(
        "https://{domain}/rest/api/{api_ver}/issue/{}",
        urlencoding::encode(issue_key)
    );
    let full_issue = send_json(client.get(url), deployment_type, email, api_token).await?;
    parse_single_issue(
        &full_issue,
        &sprint_field_id,
        &story_points_field_id,
        epic_link_field_id.as_deref(),
    )
    .ok_or_else(|| AppError::NetworkError(format!("Failed to parse issue {issue_key}")))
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
    let api_ver = api_version(deployment_type);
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
    let api_ver = api_version(deployment_type);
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
    let api_ver = api_version(deployment_type);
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
        let wl_url = format!("https://{domain}/rest/api/{api_ver}/issue/{encoded_key}/worklog");
        if let Ok(wl_json) = send_json(client.get(wl_url), deployment_type, email, api_token).await
        {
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
    let api_ver = api_version(deployment_type);
    let url = format!("https://{domain}/rest/api/{api_ver}/issue/{encoded_key}");

    let mut map = serde_json::Map::new();
    if let Some(summary) = fields.summary {
        map.insert("summary".into(), Value::String(summary));
    }
    if let Some(desc) = fields.description {
        map.insert(
            "description".into(),
            body_for_deployment(deployment_type, desc),
        );
    }
    if let Some(priority_name) = fields.priority_name {
        map.insert("priority".into(), json!({ "name": priority_name }));
    }
    if let Some(assignee_opt) = fields.assignee_id {
        let val = match assignee_opt {
            Some(id) => assignee_json(deployment_type, &id),
            None => Value::Null,
        };
        map.insert("assignee".into(), val);
    }
    if fields.original_estimate.is_some() || fields.remaining_estimate.is_some() {
        let mut tt = serde_json::Map::new();
        if let Some(orig_opt) = fields.original_estimate {
            let val = orig_opt
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(|s| Value::String(s.to_string()))
                .unwrap_or_else(|| Value::String(String::new()));
            tt.insert("originalEstimate".into(), val);
        }
        if let Some(rem_opt) = fields.remaining_estimate {
            let val = rem_opt
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(|s| Value::String(s.to_string()))
                .unwrap_or_else(|| Value::String(String::new()));
            tt.insert("remainingEstimate".into(), val);
        }
        map.insert("timetracking".into(), Value::Object(tt));
    }

    // Detect custom field IDs if story_points, sprint_id, or epic_key are being updated
    if fields.story_points.is_some() || fields.sprint_id.is_some() || fields.epic_key.is_some() {
        let (sprint_field_id, story_points_field_id, epic_link_field_id) =
            get_custom_fields(client, &domain, deployment_type, email, api_token).await;

        if let Some(epic_opt) = fields.epic_key {
            apply_epic_field(
                &mut map,
                deployment_type,
                epic_opt.as_deref(),
                epic_link_field_id.as_deref(),
            );
        }

        if let Some(sp_opt) = fields.story_points {
            map.insert(
                story_points_field_id,
                sp_opt.map(|sp| json!(sp)).unwrap_or(Value::Null),
            );
        }
        if let Some(sprint_opt) = fields.sprint_id {
            map.insert(
                sprint_field_id,
                sprint_opt.map(|sid| json!(sid)).unwrap_or(Value::Null),
            );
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
    let api_ver = api_version(deployment_type);
    let (sprint_field_id, story_points_field_id, epic_link_field_id) =
        get_custom_fields(client, &domain, deployment_type, email, api_token).await;

    let parent_key = payload
        .parent_key
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);

    let mut map = serde_json::Map::new();
    map.insert("project".into(), json!({ "key": payload.project_key }));

    if let Some(ref pk) = parent_key {
        let project_url = format!(
            "https://{domain}/rest/api/{api_ver}/project/{}",
            urlencoding::encode(&payload.project_key)
        );
        let project_json = send_json(client.get(project_url), deployment_type, email, api_token)
            .await
            .ok();
        let issue_type_val = resolve_subtask_issue_type(project_json.as_ref(), &payload.issue_type);
        map.insert("issuetype".into(), issue_type_val);
        map.insert("parent".into(), json!({ "key": pk }));
    } else {
        map.insert("issuetype".into(), json!({ "name": payload.issue_type }));
    }

    map.insert("summary".into(), Value::String(payload.summary));

    if let Some(desc) = payload.description {
        map.insert(
            "description".into(),
            body_for_deployment(deployment_type, desc),
        );
    }
    if let Some(priority_name) = payload.priority_name {
        if !priority_name.is_empty() {
            map.insert("priority".into(), json!({ "name": priority_name }));
        }
    }
    if let Some(assignee_id) = payload.assignee_id {
        if !assignee_id.is_empty() {
            map.insert(
                "assignee".into(),
                assignee_json(deployment_type, &assignee_id),
            );
        }
    }
    if let Some(ref estimate) = payload.original_estimate {
        let trimmed = estimate.trim();
        if !trimmed.is_empty() {
            map.insert(
                "timetracking".into(),
                json!({ "originalEstimate": trimmed }),
            );
        }
    }
    if parent_key.is_none() {
        if let Some(sprint_id) = payload.sprint_id {
            map.insert(sprint_field_id.clone(), json!(sprint_id));
        }
        if let Some(epic_key) = payload.epic_key {
            if !epic_key.trim().is_empty() {
                apply_epic_field(
                    &mut map,
                    deployment_type,
                    Some(&epic_key),
                    epic_link_field_id.as_deref(),
                );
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
    parse_single_issue(
        &full_issue,
        &sprint_field_id,
        &story_points_field_id,
        epic_link_field_id.as_deref(),
    )
    .ok_or_else(|| AppError::NetworkError("Failed to parse created issue".into()))
}

#[cfg(test)]
mod tests {
    use super::*;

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
