use super::http::fetch_binary_with_content_type;
use crate::config::DeploymentType;
use crate::error::AppError;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use reqwest::Client;

const MAX_ATTACHMENT_BYTES: usize = 50 * 1024 * 1024;
const MAX_AVATAR_BYTES: usize = 2 * 1024 * 1024;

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
