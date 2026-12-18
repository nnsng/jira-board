use super::http::{api_version, body_for_deployment, send_empty, send_json};
use super::models::{JiraWorklog, WorklogPayload};
use super::parsers::parse_worklog;
use crate::config::{normalize_domain, DeploymentType};
use crate::error::AppError;
use reqwest::header::CONTENT_TYPE;
use reqwest::Client;
use serde_json::Value;

fn build_worklog_body(deployment_type: DeploymentType, payload: &WorklogPayload) -> Value {
    let mut map = serde_json::Map::new();
    map.insert(
        "timeSpent".into(),
        Value::String(payload.time_spent.clone()),
    );
    map.insert("started".into(), Value::String(payload.started.clone()));
    if let Some(comment_adf) = &payload.comment_adf {
        map.insert(
            "comment".into(),
            body_for_deployment(deployment_type, comment_adf.clone()),
        );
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
    let api_ver = api_version(deployment_type);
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

#[allow(clippy::too_many_arguments)]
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
    let api_ver = api_version(deployment_type);
    let url =
        format!("https://{domain}/rest/api/{api_ver}/issue/{encoded_key}/worklog/{encoded_id}");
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
    let api_ver = api_version(deployment_type);
    let url =
        format!("https://{domain}/rest/api/{api_ver}/issue/{encoded_key}/worklog/{encoded_id}");
    send_empty(client.delete(url), deployment_type, email, api_token).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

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
}
