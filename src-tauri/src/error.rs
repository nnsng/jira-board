use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Error)]
#[allow(clippy::enum_variant_names)]
pub enum AppError {
    #[error("Network error: {0}")]
    NetworkError(String),

    #[error("Authentication error: {0}")]
    AuthError(String),

    #[error("Jira validation error ({status}): {message}")]
    JiraValidationError { status: u16, message: String },

    #[error("Configuration error: {0}")]
    ConfigError(String),

    #[error("Credential storage error: {0}")]
    KeyringError(String),

    #[error("I/O error: {0}")]
    IoError(String),
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct SerializedAppError<'a> {
    kind: &'static str,
    message: &'a str,
    #[serde(skip_serializing_if = "Option::is_none")]
    status: Option<u16>,
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        let payload = match self {
            AppError::NetworkError(msg) => SerializedAppError {
                kind: "NetworkError",
                message: msg,
                status: None,
            },
            AppError::AuthError(msg) => SerializedAppError {
                kind: "AuthError",
                message: msg,
                status: None,
            },
            AppError::JiraValidationError { status, message } => SerializedAppError {
                kind: "JiraValidationError",
                message,
                status: Some(*status),
            },
            AppError::ConfigError(msg) => SerializedAppError {
                kind: "ConfigError",
                message: msg,
                status: None,
            },
            AppError::KeyringError(msg) => SerializedAppError {
                kind: "KeyringError",
                message: msg,
                status: None,
            },
            AppError::IoError(msg) => SerializedAppError {
                kind: "IoError",
                message: msg,
                status: None,
            },
        };
        payload.serialize(serializer)
    }
}
