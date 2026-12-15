use super::http::fetch_binary_with_content_type;
use crate::config::DeploymentType;
use crate::error::AppError;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use reqwest::Client;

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

const MAX_AVATAR_BYTES: usize = 2 * 1024 * 1024;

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
    if bytes.len() > MAX_AVATAR_BYTES {
        return Err(AppError::JiraValidationError {
            status: 413,
            message: "Image is too large to preview (max 2 MB).".into(),
        });
    }
    let b64 = BASE64.encode(&bytes);
    Ok(format!("data:{content_type};base64,{b64}"))
}
