use crate::error::AppError;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::Manager;

const KEYRING_SERVICE: &str = "jira-board";
const CONFIG_FILENAME: &str = "config.json";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProjectConfig {
    pub project_key: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub label: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ThemeMode {
    Light,
    Dark,
    #[default]
    System,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum DeploymentType {
    #[default]
    Cloud,
    DataCenter,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub jira_domain: String,
    #[serde(default)]
    pub deployment_type: DeploymentType,
    pub email: String,
    pub projects: Vec<ProjectConfig>,
    pub active_project_key: String,
    #[serde(default)]
    pub theme: ThemeMode,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub proxy_url: Option<String>,
}

pub fn normalize_domain(domain: &str) -> String {
    domain
        .trim()
        .trim_start_matches("https://")
        .trim_start_matches("http://")
        .trim_end_matches('/')
        .to_string()
}

pub fn validate_domain(domain: &str) -> Result<String, AppError> {
    let normalized = normalize_domain(domain);
    if normalized.is_empty()
        || normalized
            .chars()
            .any(|c| c.is_control() || c.is_whitespace())
        || normalized.contains(['/', '\\', '?', '#', '@'])
    {
        return Err(AppError::ConfigError(
            "Invalid Jira domain: enter a hostname like company.atlassian.net".into(),
        ));
    }
    Ok(normalized)
}

fn config_path(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| AppError::ConfigError(format!("Failed to resolve app config dir: {e}")))?;
    Ok(dir.join(CONFIG_FILENAME))
}

pub fn load_config_from_path(path: &Path) -> Result<Option<AppConfig>, AppError> {
    if !path.exists() {
        return Ok(None);
    }
    let raw = fs::read_to_string(path)
        .map_err(|e| AppError::ConfigError(format!("Failed to read config file: {e}")))?;
    let parsed: AppConfig = serde_json::from_str(&raw)
        .map_err(|e| AppError::ConfigError(format!("Invalid config JSON: {e}")))?;
    Ok(Some(parsed))
}

pub fn save_config_to_path(path: &Path, config: &AppConfig) -> Result<(), AppError> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| AppError::ConfigError(format!("Failed to create config dir: {e}")))?;
    }
    let mut normalized = config.clone();
    normalized.jira_domain = validate_domain(&normalized.jira_domain)?;
    normalized.proxy_url = normalized
        .proxy_url
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);
    let json = serde_json::to_string_pretty(&normalized)
        .map_err(|e| AppError::ConfigError(format!("Failed to serialize config: {e}")))?;
    fs::write(path, json)
        .map_err(|e| AppError::ConfigError(format!("Failed to write config file: {e}")))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
    }
    Ok(())
}

pub fn load_config(app: &tauri::AppHandle) -> Result<Option<AppConfig>, AppError> {
    let path = config_path(app)?;
    load_config_from_path(&path)
}

pub fn save_config_to_disk(app: &tauri::AppHandle, config: &AppConfig) -> Result<(), AppError> {
    let path = config_path(app)?;
    save_config_to_path(&path, config)
}

pub fn save_api_token(email: &str, api_token: &str) -> Result<(), AppError> {
    let entry = keyring::Entry::new(KEYRING_SERVICE, email)
        .map_err(|e| AppError::KeyringError(format!("Failed to open keyring entry: {e}")))?;
    entry
        .set_password(api_token)
        .map_err(|e| AppError::KeyringError(format!("Failed to save API token: {e}")))?;
    Ok(())
}

pub fn load_api_token(email: &str) -> Result<Option<String>, AppError> {
    let entry = keyring::Entry::new(KEYRING_SERVICE, email)
        .map_err(|e| AppError::KeyringError(format!("Failed to open keyring entry: {e}")))?;
    match entry.get_password() {
        Ok(token) => Ok(Some(token)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(AppError::KeyringError(format!(
            "Failed to read API token: {e}"
        ))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_jira_domain() {
        assert_eq!(
            normalize_domain("https://company.atlassian.net/"),
            "company.atlassian.net"
        );
        assert_eq!(
            normalize_domain("  http://my-org.atlassian.net/// "),
            "my-org.atlassian.net"
        );
    }

    #[test]
    fn config_roundtrip_excludes_api_token() {
        let dir = std::env::temp_dir().join("jira_board_test_config");
        let path = dir.join("config.json");
        let _ = fs::remove_file(&path);

        let cfg = AppConfig {
            jira_domain: "https://acme.atlassian.net/".into(),
            deployment_type: DeploymentType::Cloud,
            email: "dev@acme.com".into(),
            projects: vec![ProjectConfig {
                project_key: "ACME".into(),
                label: Some("Acme Core".into()),
            }],
            active_project_key: "ACME".into(),
            theme: ThemeMode::Dark,
            proxy_url: None,
        };

        save_config_to_path(&path, &cfg).expect("save config");
        let raw = fs::read_to_string(&path).expect("read raw");
        assert!(!raw.contains("apiToken"));
        assert!(!raw.contains("api_token"));

        let loaded = load_config_from_path(&path).expect("load").expect("some");
        assert_eq!(loaded.jira_domain, "acme.atlassian.net");
        assert_eq!(loaded.active_project_key, "ACME");
        assert_eq!(loaded.theme, ThemeMode::Dark);

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn validates_jira_domain() {
        assert_eq!(
            validate_domain("https://acme.atlassian.net/").unwrap(),
            "acme.atlassian.net"
        );
        assert!(validate_domain("").is_err());
        assert!(validate_domain("user@evil.com").is_err());
        assert!(validate_domain("acme.atlassian.net/evil").is_err());
        assert!(validate_domain("acme.atlassian.net?x=1").is_err());
    }
}
