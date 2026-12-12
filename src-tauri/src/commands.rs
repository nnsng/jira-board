use crate::config::{
    load_api_token, load_config, save_api_token, save_config_to_disk, AppConfig, DeploymentType,
};
use crate::error::AppError;
use crate::jira_client::{self, BootstrapData, TestConnectionResult};
use reqwest::Client;
use tauri::State;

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
