use super::parsers::adf_to_wiki_markup;
use crate::config::{normalize_domain, DeploymentType};
use crate::error::AppError;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use reqwest::header::{ACCEPT, AUTHORIZATION, CONTENT_TYPE};
use reqwest::{Client, StatusCode};
use serde_json::{json, Value};

pub(super) fn api_version(deployment_type: DeploymentType) -> &'static str {
    match deployment_type {
        DeploymentType::Cloud => "3",
        DeploymentType::DataCenter => "2",
    }
}

pub(super) fn search_path(deployment_type: DeploymentType) -> &'static str {
    match deployment_type {
        DeploymentType::Cloud => "rest/api/3/search/jql",
        DeploymentType::DataCenter => "rest/api/2/search",
    }
}

pub(super) fn body_for_deployment(deployment_type: DeploymentType, adf: Value) -> Value {
    match deployment_type {
        DeploymentType::Cloud => adf,
        DeploymentType::DataCenter => Value::String(adf_to_wiki_markup(&adf)),
    }
}

pub(super) fn assignee_json(deployment_type: DeploymentType, account_or_username: &str) -> Value {
    match deployment_type {
        DeploymentType::Cloud => json!({ "accountId": account_or_username }),
        DeploymentType::DataCenter => json!({ "name": account_or_username }),
    }
}

pub(super) fn auth_header_value(
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
) -> String {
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
    if status == StatusCode::TOO_MANY_REQUESTS {
        return AppError::NetworkError(
            "Jira rate limit reached (429). Please wait a moment and retry.".to_string(),
        );
    }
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

pub(super) async fn send_json(
    req: reqwest::RequestBuilder,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
) -> Result<Value, AppError> {
    let resp = req
        .header(
            AUTHORIZATION,
            auth_header_value(deployment_type, email, api_token),
        )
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

pub(super) async fn send_empty(
    req: reqwest::RequestBuilder,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
) -> Result<(), AppError> {
    let resp = req
        .header(
            AUTHORIZATION,
            auth_header_value(deployment_type, email, api_token),
        )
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

pub(super) async fn fetch_binary_with_content_type(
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_auth_and_validation_errors() {
        assert!(matches!(
            classify_http_error(StatusCode::TOO_MANY_REQUESTS, ""),
            AppError::NetworkError(_)
        ));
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
}
