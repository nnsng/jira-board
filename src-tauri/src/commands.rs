use crate::config::{
    load_api_token, load_config, save_api_token, save_config_to_disk, AppConfig, DeploymentType,
};
use crate::error::AppError;
use crate::jira_client::{
    self, BootstrapData, CreateIssuePayload, IssueDetails, JiraAttachment, JiraComment, JiraIssue,
    JiraTransition, JiraUser, JiraWorklog, PartialIssueFields, TestConnectionResult,
    WorklogPayload,
};
use reqwest::Client;
use std::path::PathBuf;
use std::time::{Duration, SystemTime};
use tauri::{Manager, State};

const AVATAR_CACHE_TTL: Duration = Duration::from_secs(7 * 24 * 60 * 60);

fn avatar_cache_path(app: &tauri::AppHandle, avatar_url: &str) -> Option<PathBuf> {
    let cache_dir = app.path().app_cache_dir().ok()?.join("avatars");
    // Dual FNV-1a 64-bit hash to avoid external hash crate dependencies
    let mut h1: u64 = 0xcbf29ce484222325;
    let mut h2: u64 = 0x84222325cbf29ce4;
    for &b in avatar_url.as_bytes() {
        h1 ^= b as u64;
        h1 = h1.wrapping_mul(0x100000001b3);
        h2 = h2.wrapping_mul(0x100000001b3);
        h2 ^= b as u64;
    }
    Some(cache_dir.join(format!("{h1:016x}{h2:016x}.txt")))
}

fn load_jira_credentials(app: &tauri::AppHandle) -> Result<(AppConfig, String), AppError> {
    let cfg = load_config(app)?
        .ok_or_else(|| AppError::ConfigError("No Jira configuration found.".into()))?;
    let api_token = load_api_token(&cfg.email)?.ok_or_else(|| {
        AppError::AuthError("No Jira API token found in Credential Manager.".into())
    })?;
    Ok((cfg, api_token))
}

fn build_http_client(proxy_url: Option<&str>) -> Result<Client, AppError> {
    let mut builder = Client::builder().timeout(Duration::from_secs(20));
    if let Some(raw_proxy) = proxy_url.map(str::trim).filter(|s| !s.is_empty()) {
        let proxy = reqwest::Proxy::all(raw_proxy)
            .map_err(|e| AppError::ConfigError(format!("Invalid proxy URL '{raw_proxy}': {e}")))?;
        builder = builder.proxy(proxy);
    }
    builder
        .build()
        .map_err(|e| AppError::NetworkError(format!("Failed to build HTTP client: {e}")))
}

pub struct HttpState {
    inner: std::sync::RwLock<(Option<String>, Client)>,
}

impl HttpState {
    pub fn new() -> Result<Self, AppError> {
        let client = build_http_client(None)?;
        Ok(Self {
            inner: std::sync::RwLock::new((None, client)),
        })
    }

    pub fn client_for(&self, proxy_url: Option<&str>) -> Result<Client, AppError> {
        let normalized = proxy_url
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string);
        if let Ok(guard) = self.inner.read() {
            if guard.0 == normalized {
                return Ok(guard.1.clone());
            }
        }
        let client = build_http_client(normalized.as_deref())?;
        if let Ok(mut guard) = self.inner.write() {
            *guard = (normalized, client.clone());
        }
        Ok(client)
    }
}

fn load_jira_context(
    app: &tauri::AppHandle,
    http: &HttpState,
) -> Result<(AppConfig, String, Client), AppError> {
    let (cfg, api_token) = load_jira_credentials(app)?;
    let client = http.client_for(cfg.proxy_url.as_deref())?;
    Ok((cfg, api_token, client))
}

#[tauri::command]
pub fn get_config(app: tauri::AppHandle) -> Result<Option<AppConfig>, AppError> {
    let Some(cfg) = load_config(&app)? else {
        return Ok(None);
    };
    // If no token is stored (or Keychain access was invalidated on rebuild/upgrade), treat as needing setup.
    match load_api_token(&cfg.email) {
        Ok(Some(_)) => Ok(Some(cfg)),
        Ok(None) | Err(_) => Ok(None),
    }
}

#[tauri::command]
pub fn get_saved_config(app: tauri::AppHandle) -> Result<Option<AppConfig>, AppError> {
    load_config(&app)
}

#[tauri::command]
pub fn save_config(
    app: tauri::AppHandle,
    config: AppConfig,
    api_token: Option<String>,
) -> Result<(), AppError> {
    let trimmed_token = api_token
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());

    if let Some(token) = trimmed_token {
        save_api_token(&config.email, token)?;
    } else if let Ok(Some(old_cfg)) = load_config(&app) {
        // Preserve existing token in Credential Manager when user updates email without re-entering token.
        if old_cfg.email != config.email && load_api_token(&config.email)?.is_none() {
            if let Some(old_token) = load_api_token(&old_cfg.email)? {
                save_api_token(&config.email, &old_token)?;
            }
        }
    }
    jira_client::clear_metadata_cache();
    save_config_to_disk(&app, &config)
}

#[tauri::command]
pub async fn test_connection(
    http: State<'_, HttpState>,
    jira_domain: String,
    deployment_type: Option<DeploymentType>,
    email: String,
    api_token: String,
    proxy_url: Option<String>,
) -> Result<TestConnectionResult, AppError> {
    let client = http.client_for(proxy_url.as_deref())?;
    jira_client::test_connection(
        &client,
        &jira_domain,
        deployment_type.unwrap_or_default(),
        &email,
        &api_token,
    )
    .await
}

#[tauri::command]
pub async fn fetch_project_bootstrap(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    project_key: String,
) -> Result<BootstrapData, AppError> {
    let (cfg, api_token, client) = load_jira_context(&app, &http)?;

    jira_client::fetch_project_bootstrap(
        &client,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &project_key,
    )
    .await
}

#[tauri::command]
pub async fn get_issue_transitions(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    issue_key: String,
) -> Result<Vec<JiraTransition>, AppError> {
    let (cfg, api_token, client) = load_jira_context(&app, &http)?;
    jira_client::get_issue_transitions(
        &client,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &issue_key,
    )
    .await
}

#[tauri::command]
pub async fn transition_issue(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    issue_key: String,
    transition_id: String,
) -> Result<(), AppError> {
    let (cfg, api_token, client) = load_jira_context(&app, &http)?;
    jira_client::transition_issue(
        &client,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &issue_key,
        &transition_id,
    )
    .await
}

#[tauri::command]
pub async fn fetch_avatar(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    avatar_url: String,
) -> Result<String, AppError> {
    let cache_path = avatar_cache_path(&app, &avatar_url);
    if let Some(ref path) = cache_path {
        if let Ok(meta) = tokio::fs::metadata(path).await {
            let is_fresh = meta
                .modified()
                .ok()
                .and_then(|m| SystemTime::now().duration_since(m).ok())
                .map(|age| age < AVATAR_CACHE_TTL)
                .unwrap_or(false);
            if is_fresh {
                if let Ok(cached) = tokio::fs::read_to_string(path).await {
                    if cached.starts_with("data:") {
                        return Ok(cached);
                    }
                }
            }
        }
    }

    let (cfg, api_token, client) = load_jira_context(&app, &http)?;
    let data_url = jira_client::fetch_avatar_data_url(
        &client,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &avatar_url,
    )
    .await?;

    if let Some(ref path) = cache_path {
        if let Some(parent) = path.parent() {
            let _ = tokio::fs::create_dir_all(parent).await;
        }
        let _ = tokio::fs::write(path, &data_url).await;
    }

    Ok(data_url)
}

#[tauri::command]
pub async fn fetch_attachment_text(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    attachment_url: String,
) -> Result<String, AppError> {
    let (cfg, api_token, client) = load_jira_context(&app, &http)?;
    jira_client::fetch_attachment_text(
        &client,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &attachment_url,
    )
    .await
}

#[tauri::command]
pub async fn save_attachment(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    attachment_url: String,
    default_filename: String,
) -> Result<bool, AppError> {
    let Some(file) = rfd::AsyncFileDialog::new()
        .set_file_name(&default_filename)
        .save_file()
        .await
    else {
        return Ok(false);
    };

    let (cfg, api_token, client) = load_jira_context(&app, &http)?;
    let bytes = jira_client::fetch_attachment_bytes(
        &client,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &attachment_url,
    )
    .await?;

    tokio::fs::write(file.path(), &bytes)
        .await
        .map_err(|e| AppError::IoError(format!("Failed to save attachment: {e}")))?;

    Ok(true)
}

#[tauri::command]
pub async fn upload_attachment(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    issue_key: String,
) -> Result<Option<JiraAttachment>, AppError> {
    let Some(file) = rfd::AsyncFileDialog::new().pick_file().await else {
        return Ok(None);
    };

    let bytes = tokio::fs::read(file.path())
        .await
        .map_err(|e| AppError::IoError(format!("Failed to read file: {e}")))?;
    let file_name = file
        .path()
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("attachment")
        .to_string();

    let (cfg, api_token, client) = load_jira_context(&app, &http)?;
    let attachment = jira_client::upload_attachment(
        &client,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &issue_key,
        file_name,
        bytes,
    )
    .await?;

    Ok(Some(attachment))
}

#[tauri::command]
pub async fn get_issue(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    issue_key: String,
) -> Result<JiraIssue, AppError> {
    let (cfg, api_token, client) = load_jira_context(&app, &http)?;
    jira_client::get_issue(
        &client,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &issue_key,
    )
    .await
}

#[tauri::command]
pub async fn get_issue_details(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    issue_key: String,
) -> Result<IssueDetails, AppError> {
    let (cfg, api_token, client) = load_jira_context(&app, &http)?;
    jira_client::get_issue_details(
        &client,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &issue_key,
    )
    .await
}

#[tauri::command]
pub async fn update_issue(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    issue_key: String,
    fields: PartialIssueFields,
) -> Result<(), AppError> {
    let (cfg, api_token, client) = load_jira_context(&app, &http)?;
    jira_client::update_issue(
        &client,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &issue_key,
        fields,
    )
    .await
}

#[tauri::command]
pub async fn add_comment(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    issue_key: String,
    body_adf: serde_json::Value,
) -> Result<JiraComment, AppError> {
    let (cfg, api_token, client) = load_jira_context(&app, &http)?;
    jira_client::add_comment(
        &client,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &issue_key,
        body_adf,
    )
    .await
}

#[tauri::command]
pub async fn update_comment(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    issue_key: String,
    comment_id: String,
    body_adf: serde_json::Value,
) -> Result<JiraComment, AppError> {
    let (cfg, api_token, client) = load_jira_context(&app, &http)?;
    jira_client::update_comment(
        &client,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &issue_key,
        &comment_id,
        body_adf,
    )
    .await
}

#[tauri::command]
pub async fn delete_comment(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    issue_key: String,
    comment_id: String,
) -> Result<(), AppError> {
    let (cfg, api_token, client) = load_jira_context(&app, &http)?;
    jira_client::delete_comment(
        &client,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &issue_key,
        &comment_id,
    )
    .await
}

#[tauri::command]
pub async fn add_worklog(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    issue_key: String,
    payload: WorklogPayload,
) -> Result<JiraWorklog, AppError> {
    let (cfg, api_token, client) = load_jira_context(&app, &http)?;
    jira_client::add_worklog(
        &client,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &issue_key,
        payload,
    )
    .await
}

#[tauri::command]
pub async fn update_worklog(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    issue_key: String,
    worklog_id: String,
    payload: WorklogPayload,
) -> Result<JiraWorklog, AppError> {
    let (cfg, api_token, client) = load_jira_context(&app, &http)?;
    jira_client::update_worklog(
        &client,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &issue_key,
        &worklog_id,
        payload,
    )
    .await
}

#[tauri::command]
pub async fn delete_worklog(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    issue_key: String,
    worklog_id: String,
) -> Result<(), AppError> {
    let (cfg, api_token, client) = load_jira_context(&app, &http)?;
    jira_client::delete_worklog(
        &client,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &issue_key,
        &worklog_id,
    )
    .await
}

#[tauri::command]
pub async fn create_issue(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    payload: CreateIssuePayload,
) -> Result<JiraIssue, AppError> {
    let (cfg, api_token, client) = load_jira_context(&app, &http)?;
    jira_client::create_issue(
        &client,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        payload,
    )
    .await
}

#[tauri::command]
pub async fn search_assignable_users(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    query: String,
    project_key: Option<String>,
) -> Result<Vec<JiraUser>, AppError> {
    let (cfg, api_token, client) = load_jira_context(&app, &http)?;
    let key = project_key.unwrap_or(cfg.active_project_key);
    jira_client::search_assignable_users(
        &client,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &key,
        &query,
    )
    .await
}

#[tauri::command]
pub async fn fetch_project_backlog(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    project_key: String,
) -> Result<Vec<JiraIssue>, AppError> {
    let (cfg, api_token, client) = load_jira_context(&app, &http)?;
    jira_client::fetch_project_backlog(
        &client,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &project_key,
    )
    .await
}

#[tauri::command]
pub async fn fetch_sprint_issues(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    project_key: String,
    sprint_id: u64,
) -> Result<Vec<JiraIssue>, AppError> {
    let (cfg, api_token, client) = load_jira_context(&app, &http)?;

    jira_client::fetch_sprint_issues(
        &client,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &project_key,
        sprint_id,
    )
    .await
}

fn validate_external_url(url: &str) -> Result<&str, AppError> {
    let trimmed = url.trim();
    let rest = trimmed
        .strip_prefix("https://")
        .or_else(|| trimmed.strip_prefix("http://"))
        .ok_or_else(|| AppError::JiraValidationError {
            status: 400,
            message: "Only http:// and https:// URLs can be opened externally.".into(),
        })?;
    if trimmed
        .chars()
        .any(|c| c.is_control() || c.is_whitespace() || matches!(c, '"' | '\'' | '<' | '>' | '`'))
    {
        return Err(AppError::JiraValidationError {
            status: 400,
            message: "External URL contains invalid characters.".into(),
        });
    }
    let host = rest.split(['/', '?', '#']).next().unwrap_or("");
    if host.is_empty() {
        return Err(AppError::JiraValidationError {
            status: 400,
            message: "External URL must include a host.".into(),
        });
    }
    Ok(trimmed)
}

#[tauri::command]
pub fn open_external_url(url: String) -> Result<(), AppError> {
    #[allow(unused_variables)]
    let trimmed = validate_external_url(&url)?;

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", trimmed])
            .spawn()
            .map_err(|e| AppError::IoError(format!("Failed to open browser: {e}")))?;
        return Ok(());
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| AppError::IoError(format!("Failed to open browser: {e}")))?;
        Ok(())
    }

    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    Err(AppError::IoError(
        "Opening external URLs is only supported on Windows and macOS.".into(),
    ))
}

#[cfg(test)]
mod tests {
    use super::validate_external_url;

    #[test]
    fn validates_external_urls() {
        assert!(validate_external_url("https://acme.atlassian.net/browse/PROJ-1").is_ok());
        assert!(validate_external_url("http://localhost:3000").is_ok());
        assert!(validate_external_url("javascript:alert(1)").is_err());
        assert!(validate_external_url("file:///C:/Windows/System32/calc.exe").is_err());
        assert!(validate_external_url("https://example.com/a b").is_err());
        assert!(validate_external_url("https://example.com/\"test").is_err());
        assert!(validate_external_url("https://").is_err());
    }
}
