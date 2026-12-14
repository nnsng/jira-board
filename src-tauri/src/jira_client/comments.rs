use super::http::{api_version, body_for_deployment, send_empty, send_json};
use super::models::JiraComment;
use super::parsers::parse_comment;
use crate::config::{normalize_domain, DeploymentType};
use crate::error::AppError;
use reqwest::header::CONTENT_TYPE;
use reqwest::Client;
use serde_json::{json, Value};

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
    let api_ver = api_version(deployment_type);
    let url = format!("https://{domain}/rest/api/{api_ver}/issue/{encoded_key}/comment");
    let payload = json!({ "body": body_for_deployment(deployment_type, body_adf) });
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
    let api_ver = api_version(deployment_type);
    let url = format!(
        "https://{domain}/rest/api/{api_ver}/issue/{encoded_key}/comment/{encoded_id}"
    );
    let payload = json!({ "body": body_for_deployment(deployment_type, body_adf) });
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
    let api_ver = api_version(deployment_type);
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
