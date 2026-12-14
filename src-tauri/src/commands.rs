use crate::config::{
    load_api_token, load_config, save_api_token, save_config_to_disk, AppConfig, DeploymentType,
};
use crate::error::AppError;
use crate::jira_client::{
    self, BootstrapData, CreateIssuePayload, IssueDetails, JiraComment, JiraIssue, JiraTransition,
    JiraUser, JiraWorklog, PartialIssueFields, TestConnectionResult, WorklogPayload,
};
use reqwest::Client;
use std::fs;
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

pub struct HttpState(pub Client);

#[tauri::command]
pub fn get_config(app: tauri::AppHandle) -> Result<Option<AppConfig>, AppError> {
    let Some(cfg) = load_config(&app)? else {
        return Ok(None);
    };
    // If no token is stored in Windows Credential Manager, treat as unconfigured (Spec 01: First Launch).
    let token = load_api_token(&cfg.email)?;
    if token.is_none() {
        return Ok(None);
    }
    Ok(Some(cfg))
}

#[tauri::command]
pub fn save_config(
    app: tauri::AppHandle,
    config: AppConfig,
    api_token: Option<String>,
) -> Result<(), AppError> {
    if let Some(token) = api_token {
        let trimmed = token.trim();
        if !trimmed.is_empty() {
            save_api_token(&config.email, trimmed)?;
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
) -> Result<TestConnectionResult, AppError> {
    jira_client::test_connection(
        &http.0,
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
    let cfg = load_config(&app)?
        .ok_or_else(|| AppError::ConfigError("No Jira configuration found.".into()))?;
    let api_token = load_api_token(&cfg.email)?
        .ok_or_else(|| AppError::AuthError("No Jira API token found in Credential Manager.".into()))?;

    let board_id = cfg
        .projects
        .iter()
        .find(|p| p.project_key.eq_ignore_ascii_case(&project_key))
        .and_then(|p| p.board_id);

    jira_client::fetch_project_bootstrap(
        &http.0,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &project_key,
        board_id,
    )
    .await
}

#[tauri::command]
pub async fn get_issue_transitions(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    issue_key: String,
) -> Result<Vec<JiraTransition>, AppError> {
    let cfg = load_config(&app)?
        .ok_or_else(|| AppError::ConfigError("No Jira configuration found.".into()))?;
    let api_token = load_api_token(&cfg.email)?
        .ok_or_else(|| AppError::AuthError("No Jira API token found in Credential Manager.".into()))?;

    jira_client::get_issue_transitions(
        &http.0,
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
    let cfg = load_config(&app)?
        .ok_or_else(|| AppError::ConfigError("No Jira configuration found.".into()))?;
    let api_token = load_api_token(&cfg.email)?
        .ok_or_else(|| AppError::AuthError("No Jira API token found in Credential Manager.".into()))?;

    jira_client::transition_issue(
        &http.0,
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
        if let Ok(meta) = fs::metadata(path) {
            let is_fresh = meta
                .modified()
                .ok()
                .and_then(|m| SystemTime::now().duration_since(m).ok())
                .map(|age| age < AVATAR_CACHE_TTL)
                .unwrap_or(false);
            if is_fresh {
                if let Ok(cached) = fs::read_to_string(path) {
                    if cached.starts_with("data:") {
                        return Ok(cached);
                    }
                }
            }
        }
    }

    let cfg = load_config(&app)?
        .ok_or_else(|| AppError::ConfigError("No Jira configuration found.".into()))?;
    let api_token = load_api_token(&cfg.email)?
        .ok_or_else(|| AppError::AuthError("No Jira API token found in Credential Manager.".into()))?;

    let data_url = jira_client::fetch_avatar_data_url(
        &http.0,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &avatar_url,
    )
    .await?;

    if let Some(ref path) = cache_path {
        if let Some(parent) = path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let _ = fs::write(path, &data_url);
    }

    Ok(data_url)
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

    let cfg = load_config(&app)?
        .ok_or_else(|| AppError::ConfigError("No Jira configuration found.".into()))?;
    let api_token = load_api_token(&cfg.email)?
        .ok_or_else(|| AppError::AuthError("No Jira API token found in Credential Manager.".into()))?;

    let bytes = jira_client::fetch_attachment_bytes(
        &http.0,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &attachment_url,
    )
    .await?;

    tokio::fs::write(file.path(), &bytes)
        .await
        .map_err(|e| AppError::NetworkError(format!("Failed to save attachment: {e}")))?;

    Ok(true)
}

#[tauri::command]
pub async fn get_issue(
    app: tauri::AppHandle,
    http: State<'_, HttpState>,
    issue_key: String,
) -> Result<JiraIssue, AppError> {
    let cfg = load_config(&app)?
        .ok_or_else(|| AppError::ConfigError("No Jira configuration found.".into()))?;
    let api_token = load_api_token(&cfg.email)?
        .ok_or_else(|| AppError::AuthError("No Jira API token found in Credential Manager.".into()))?;

    jira_client::get_issue(
        &http.0,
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
    let cfg = load_config(&app)?
        .ok_or_else(|| AppError::ConfigError("No Jira configuration found.".into()))?;
    let api_token = load_api_token(&cfg.email)?
        .ok_or_else(|| AppError::AuthError("No Jira API token found in Credential Manager.".into()))?;

    jira_client::get_issue_details(
        &http.0,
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
    let cfg = load_config(&app)?
        .ok_or_else(|| AppError::ConfigError("No Jira configuration found.".into()))?;
    let api_token = load_api_token(&cfg.email)?
        .ok_or_else(|| AppError::AuthError("No Jira API token found in Credential Manager.".into()))?;

    jira_client::update_issue(
        &http.0,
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
    let cfg = load_config(&app)?
        .ok_or_else(|| AppError::ConfigError("No Jira configuration found.".into()))?;
    let api_token = load_api_token(&cfg.email)?
        .ok_or_else(|| AppError::AuthError("No Jira API token found in Credential Manager.".into()))?;

    jira_client::add_comment(
        &http.0,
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
    let cfg = load_config(&app)?
        .ok_or_else(|| AppError::ConfigError("No Jira configuration found.".into()))?;
    let api_token = load_api_token(&cfg.email)?
        .ok_or_else(|| AppError::AuthError("No Jira API token found in Credential Manager.".into()))?;

    jira_client::update_comment(
        &http.0,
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
    let cfg = load_config(&app)?
        .ok_or_else(|| AppError::ConfigError("No Jira configuration found.".into()))?;
    let api_token = load_api_token(&cfg.email)?
        .ok_or_else(|| AppError::AuthError("No Jira API token found in Credential Manager.".into()))?;

    jira_client::delete_comment(
        &http.0,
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
    let cfg = load_config(&app)?
        .ok_or_else(|| AppError::ConfigError("No Jira configuration found.".into()))?;
    let api_token = load_api_token(&cfg.email)?
        .ok_or_else(|| AppError::AuthError("No Jira API token found in Credential Manager.".into()))?;

    jira_client::add_worklog(
        &http.0,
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
    let cfg = load_config(&app)?
        .ok_or_else(|| AppError::ConfigError("No Jira configuration found.".into()))?;
    let api_token = load_api_token(&cfg.email)?
        .ok_or_else(|| AppError::AuthError("No Jira API token found in Credential Manager.".into()))?;

    jira_client::update_worklog(
        &http.0,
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
    let cfg = load_config(&app)?
        .ok_or_else(|| AppError::ConfigError("No Jira configuration found.".into()))?;
    let api_token = load_api_token(&cfg.email)?
        .ok_or_else(|| AppError::AuthError("No Jira API token found in Credential Manager.".into()))?;

    jira_client::delete_worklog(
        &http.0,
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
    let cfg = load_config(&app)?
        .ok_or_else(|| AppError::ConfigError("No Jira configuration found.".into()))?;
    let api_token = load_api_token(&cfg.email)?
        .ok_or_else(|| AppError::AuthError("No Jira API token found in Credential Manager.".into()))?;

    jira_client::create_issue(
        &http.0,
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
    let cfg = load_config(&app)?
        .ok_or_else(|| AppError::ConfigError("No Jira configuration found.".into()))?;
    let api_token = load_api_token(&cfg.email)?
        .ok_or_else(|| AppError::AuthError("No Jira API token found in Credential Manager.".into()))?;

    let key = project_key.unwrap_or(cfg.active_project_key);
    jira_client::search_assignable_users(
        &http.0,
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
    let cfg = load_config(&app)?
        .ok_or_else(|| AppError::ConfigError("No Jira configuration found.".into()))?;
    let api_token = load_api_token(&cfg.email)?
        .ok_or_else(|| AppError::AuthError("No Jira API token found in Credential Manager.".into()))?;

    jira_client::fetch_project_backlog(
        &http.0,
        &cfg.jira_domain,
        cfg.deployment_type,
        &cfg.email,
        &api_token,
        &project_key,
    )
    .await
}

#[tauri::command]
pub fn open_external_url(url: String) -> Result<(), AppError> {
    let trimmed = url.trim();
    if !trimmed.starts_with("https://") && !trimmed.starts_with("http://") {
        return Err(AppError::JiraValidationError {
            status: 400,
            message: "Only http:// and https:// URLs can be opened externally.".into(),
        });
    }

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", trimmed])
            .spawn()
            .map_err(|e| AppError::NetworkError(format!("Failed to open browser: {e}")))?;
    }

    Ok(())
}
