use super::http::{api_version, fetch_binary_with_content_type, send_json};
use super::models::JiraAttachment;
use super::parsers::parse_attachment;
use crate::config::{normalize_domain, DeploymentType};
use crate::error::AppError;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use reqwest::Client;

const MAX_ATTACHMENT_BYTES: usize = 50 * 1024 * 1024;
const MAX_AVATAR_BYTES: usize = 2 * 1024 * 1024;
const MAX_TEXT_PREVIEW_BYTES: usize = 2 * 1024 * 1024;

pub(super) fn is_safe_avatar_image_mime(content_type: &str) -> bool {
    matches!(
        content_type,
        "image/png"
            | "image/jpeg"
            | "image/jpg"
            | "image/webp"
            | "image/gif"
            | "image/avif"
            | "image/bmp"
            | "image/x-icon"
            | "image/vnd.microsoft.icon"
            // Safe when rendered via <img src="data:image/svg+xml;base64,..."> (scripts are disabled by browsers).
            | "image/svg+xml"
    )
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
        MAX_ATTACHMENT_BYTES,
    )
    .await?;
    Ok(bytes)
}

pub async fn fetch_attachment_text(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    attachment_url: &str,
) -> Result<String, AppError> {
    let (bytes, _content_type) = fetch_binary_with_content_type(
        client,
        jira_domain,
        deployment_type,
        email,
        api_token,
        attachment_url,
        MAX_TEXT_PREVIEW_BYTES,
    )
    .await?;
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

#[allow(clippy::too_many_arguments)]
pub async fn upload_attachment(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    issue_key: &str,
    file_name: String,
    file_bytes: Vec<u8>,
) -> Result<JiraAttachment, AppError> {
    let domain = normalize_domain(jira_domain);
    let encoded_key = urlencoding::encode(issue_key);
    let api_ver = api_version(deployment_type);
    let url = format!("https://{domain}/rest/api/{api_ver}/issue/{encoded_key}/attachments");

    let part = reqwest::multipart::Part::bytes(file_bytes).file_name(file_name);
    let form = reqwest::multipart::Form::new().part("file", part);

    let resp = send_json(
        client
            .post(url)
            .multipart(form)
            .header("X-Atlassian-Token", "no-check"),
        deployment_type,
        email,
        api_token,
    )
    .await?;

    resp.as_array()
        .and_then(|arr| arr.first())
        .and_then(parse_attachment)
        .ok_or_else(|| AppError::NetworkError("Invalid attachment response from Jira".into()))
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
        MAX_AVATAR_BYTES,
    )
    .await?;
    if !is_safe_avatar_image_mime(&content_type) {
        return Err(AppError::JiraValidationError {
            status: 415,
            message: format!("Unsupported image content type: {content_type}"),
        });
    }
    let b64 = BASE64.encode(&bytes);
    Ok(format!("data:{content_type};base64,{b64}"))
}

#[cfg(test)]
mod tests {
    use super::is_safe_avatar_image_mime;

    #[test]
    fn restricts_avatar_mime_types() {
        assert!(is_safe_avatar_image_mime("image/png"));
        assert!(is_safe_avatar_image_mime("image/jpeg"));
        assert!(is_safe_avatar_image_mime("image/webp"));
        assert!(is_safe_avatar_image_mime("image/svg+xml"));
        assert!(!is_safe_avatar_image_mime("text/html"));
        assert!(!is_safe_avatar_image_mime("application/octet-stream"));
    }
}
