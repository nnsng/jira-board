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

fn is_blocked_ip(ip: std::net::IpAddr) -> bool {
    match ip {
        std::net::IpAddr::V4(v4) => {
            v4.is_loopback()
                || v4.is_private()
                || v4.is_link_local()
                || v4.is_unspecified()
                || v4.is_broadcast()
        }
        std::net::IpAddr::V6(v6) => {
            v6.is_loopback()
                || v6.is_unspecified()
                || (v6.segments()[0] & 0xfe00) == 0xfc00
                || (v6.segments()[0] & 0xffc0) == 0xfe80
        }
    }
}

/// Validates the URL shape and rejects hosts that are literally private/loopback
/// addresses. Returns the extracted host so the caller can also check where it
/// *resolves* to (see `host_resolves_to_blocked_ip`), since a hostname can point
/// to a private address without failing this literal check (DNS rebinding).
pub(super) fn validate_https_media_url(url: &str) -> Result<String, AppError> {
    let trimmed = url.trim();
    let rest = trimmed
        .strip_prefix("https://")
        .ok_or_else(|| AppError::JiraValidationError {
            status: 400,
            message: "Only https:// media URLs are allowed.".into(),
        })?;
    if trimmed.chars().any(|c| c.is_control() || c.is_whitespace()) {
        return Err(AppError::JiraValidationError {
            status: 400,
            message: "Invalid media URL.".into(),
        });
    }
    let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
    if authority.is_empty() || authority.contains('@') {
        return Err(AppError::JiraValidationError {
            status: 400,
            message: "Invalid media URL host.".into(),
        });
    }
    let host = if let Some(after_bracket) = authority.strip_prefix('[') {
        after_bracket.split(']').next().unwrap_or("")
    } else {
        authority.split(':').next().unwrap_or("")
    };
    let lower = host.to_ascii_lowercase();
    if lower.is_empty() || lower == "localhost" || lower.ends_with(".localhost") {
        return Err(AppError::JiraValidationError {
            status: 400,
            message: "Localhost media URLs are not allowed.".into(),
        });
    }
    if let Ok(ip) = lower.parse::<std::net::IpAddr>() {
        if is_blocked_ip(ip) {
            return Err(AppError::JiraValidationError {
                status: 400,
                message: "Private network media URLs are not allowed.".into(),
            });
        }
    }
    Ok(lower)
}

/// Resolves `host` and reports whether any address it resolves to is a
/// private/loopback/link-local address. A hostname can pass the literal-IP
/// check above yet still resolve (including via DNS rebinding) to an internal
/// address, so this closes that gap for real network requests. Resolution
/// failure is not treated as blocked; the actual connection attempt will
/// surface the real error.
const DNS_LOOKUP_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(5);

async fn host_resolves_to_blocked_ip(host: &str) -> Result<(), AppError> {
    if host.parse::<std::net::IpAddr>().is_ok() {
        // Already checked literally in validate_https_media_url.
        return Ok(());
    }
    // A slow or non-responding nameserver (e.g. a domain set up by a hostile
    // comment author) must not hang this check indefinitely; treat a timeout
    // the same as a resolution failure (fail open, let the request itself fail).
    if let Ok(Ok(addrs)) =
        tokio::time::timeout(DNS_LOOKUP_TIMEOUT, tokio::net::lookup_host((host, 443))).await
    {
        for addr in addrs {
            if is_blocked_ip(addr.ip()) {
                return Err(AppError::JiraValidationError {
                    status: 400,
                    message: "Media URL host resolves to a private network address.".into(),
                });
            }
        }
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
    max_bytes: usize,
) -> Result<(Vec<u8>, String), AppError> {
    let host = validate_https_media_url(url)?;
    host_resolves_to_blocked_ip(&host).await?;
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
    let mut resp = req
        .send()
        .await
        .map_err(|e| AppError::NetworkError(format!("Failed to fetch binary: {e}")))?;

    if !resp.status().is_success() {
        return Err(classify_http_error(resp.status(), ""));
    }

    if let Some(len) = resp.content_length() {
        if len > max_bytes as u64 {
            return Err(AppError::JiraValidationError {
                status: 413,
                message: format!("File is too large (max {} MB).", max_bytes / (1024 * 1024)),
            });
        }
    }

    let content_type = resp
        .headers()
        .get(CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("application/octet-stream")
        .split(';')
        .next()
        .unwrap_or("application/octet-stream")
        .trim()
        .to_ascii_lowercase();

    let mut bytes = Vec::new();
    while let Some(chunk) = resp
        .chunk()
        .await
        .map_err(|e| AppError::NetworkError(format!("Failed to read bytes: {e}")))?
    {
        if bytes.len() + chunk.len() > max_bytes {
            return Err(AppError::JiraValidationError {
                status: 413,
                message: format!("File is too large (max {} MB).", max_bytes / (1024 * 1024)),
            });
        }
        bytes.extend_from_slice(&chunk);
    }

    Ok((bytes, content_type))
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

    #[test]
    fn validates_https_media_urls_against_ssrf() {
        assert!(
            validate_https_media_url("https://acme.atlassian.net/secure/attachment/1/img.png")
                .is_ok()
        );
        assert!(validate_https_media_url("http://acme.atlassian.net/img.png").is_err());
        assert!(validate_https_media_url("https://localhost/img.png").is_err());
        assert!(validate_https_media_url("https://127.0.0.1:8080/img.png").is_err());
        assert!(validate_https_media_url("https://169.254.169.254/latest/meta-data").is_err());
        assert!(validate_https_media_url("https://10.0.0.1/secret").is_err());
        assert!(validate_https_media_url("https://192.168.1.1/secret").is_err());
        assert!(validate_https_media_url("https://[::1]/secret").is_err());
        assert!(validate_https_media_url("https://user@evil.com/img.png").is_err());
    }

    #[tokio::test]
    async fn blocks_hostnames_that_resolve_to_loopback() {
        // "localhost" resolves via the OS hosts file (no network needed) to a
        // loopback address, exercising the same rebinding-style check a
        // hostile hostname pointed at a private IP would hit.
        assert!(host_resolves_to_blocked_ip("localhost").await.is_err());
    }
}
