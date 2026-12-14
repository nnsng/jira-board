use super::http::{api_version, send_json};
use super::models::{JiraProjectInfo, JiraStatus, JiraUser};
use super::parsers::{
    detect_custom_fields, parse_myself, parse_project_info, parse_project_statuses,
};
use crate::config::DeploymentType;
use crate::error::AppError;
use reqwest::Client;
use std::collections::HashMap;
use std::sync::{OnceLock, RwLock};
use std::time::{Duration, Instant};

const FIELD_CACHE_TTL: Duration = Duration::from_secs(60 * 60);
const METADATA_CACHE_TTL: Duration = Duration::from_secs(30 * 60);

pub(super) type CustomFieldIds = (String, String, Option<String>);

#[derive(Default)]
struct JiraMetadataCache {
    custom_fields: HashMap<String, (Instant, CustomFieldIds)>,
    board_ids: HashMap<String, u64>,
    myself: HashMap<String, (Instant, JiraUser)>,
    projects: HashMap<String, (Instant, Option<JiraProjectInfo>)>,
    statuses: HashMap<String, (Instant, Vec<JiraStatus>)>,
}

static METADATA_CACHE: OnceLock<RwLock<JiraMetadataCache>> = OnceLock::new();

fn metadata_cache() -> &'static RwLock<JiraMetadataCache> {
    METADATA_CACHE.get_or_init(|| RwLock::new(JiraMetadataCache::default()))
}

pub fn clear_metadata_cache() {
    if let Ok(mut guard) = metadata_cache().write() {
        *guard = JiraMetadataCache::default();
    }
}

pub(super) fn get_cached_board_id(cache_key: &str) -> Option<u64> {
    metadata_cache()
        .read()
        .ok()
        .and_then(|g| g.board_ids.get(cache_key).copied())
}

pub(super) fn set_cached_board_id(cache_key: String, id: u64) {
    if let Ok(mut guard) = metadata_cache().write() {
        guard.board_ids.insert(cache_key, id);
    }
}

fn get_ttl_cached<V: Clone>(
    select: impl FnOnce(&JiraMetadataCache) -> &HashMap<String, (Instant, V)>,
    cache_key: &str,
    ttl: Duration,
) -> Option<V> {
    let guard = metadata_cache().read().ok()?;
    let (fetched_at, val) = select(&guard).get(cache_key)?;
    (fetched_at.elapsed() < ttl).then(|| val.clone())
}

fn insert_ttl_cached<V>(
    select_mut: impl FnOnce(&mut JiraMetadataCache) -> &mut HashMap<String, (Instant, V)>,
    cache_key: String,
    val: V,
) {
    if let Ok(mut guard) = metadata_cache().write() {
        select_mut(&mut guard).insert(cache_key, (Instant::now(), val));
    }
}

pub(super) async fn get_custom_fields(
    client: &Client,
    domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
) -> CustomFieldIds {
    let api_ver = api_version(deployment_type);
    let cache_key = format!("{domain}|{api_ver}");
    if let Some(ids) = get_ttl_cached(|c| &c.custom_fields, &cache_key, FIELD_CACHE_TTL) {
        return ids;
    }

    let fields_url = format!("https://{domain}/rest/api/{api_ver}/field");
    match send_json(client.get(fields_url), deployment_type, email, api_token).await {
        Ok(fields_json) => {
            let ids = detect_custom_fields(Some(&fields_json));
            insert_ttl_cached(|c| &mut c.custom_fields, cache_key, ids.clone());
            ids
        }
        Err(_) => detect_custom_fields(None),
    }
}

pub(super) async fn get_myself_cached(
    client: &Client,
    domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
) -> Result<JiraUser, AppError> {
    let api_ver = api_version(deployment_type);
    let cache_key = format!("{domain}|{api_ver}|{email}");
    if let Some(user) = get_ttl_cached(|c| &c.myself, &cache_key, METADATA_CACHE_TTL) {
        return Ok(user);
    }

    let myself_url = format!("https://{domain}/rest/api/{api_ver}/myself");
    let res = send_json(client.get(myself_url), deployment_type, email, api_token).await?;
    let user = parse_myself(&res)?;
    insert_ttl_cached(|c| &mut c.myself, cache_key, user.clone());
    Ok(user)
}

pub(super) async fn get_project_cached(
    client: &Client,
    domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    project_key: &str,
) -> Option<JiraProjectInfo> {
    let api_ver = api_version(deployment_type);
    let cache_key = format!("{domain}|{api_ver}|{project_key}");
    if let Some(info) = get_ttl_cached(|c| &c.projects, &cache_key, METADATA_CACHE_TTL) {
        return info;
    }

    let encoded_key = urlencoding::encode(project_key);
    let project_url = format!("https://{domain}/rest/api/{api_ver}/project/{encoded_key}");
    let info = send_json(client.get(project_url), deployment_type, email, api_token)
        .await
        .ok()
        .and_then(|v| parse_project_info(&v, project_key));
    if info.is_some() {
        insert_ttl_cached(|c| &mut c.projects, cache_key, info.clone());
    }
    info
}

pub(super) async fn get_statuses_cached(
    client: &Client,
    domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    project_key: &str,
) -> Result<Vec<JiraStatus>, AppError> {
    let api_ver = api_version(deployment_type);
    let cache_key = format!("{domain}|{api_ver}|{project_key}");
    if let Some(statuses) = get_ttl_cached(|c| &c.statuses, &cache_key, METADATA_CACHE_TTL) {
        return Ok(statuses);
    }

    let encoded_key = urlencoding::encode(project_key);
    let statuses_url =
        format!("https://{domain}/rest/api/{api_ver}/project/{encoded_key}/statuses");
    let res = send_json(client.get(statuses_url), deployment_type, email, api_token).await?;
    let statuses = parse_project_statuses(&res);
    if !statuses.is_empty() {
        insert_ttl_cached(|c| &mut c.statuses, cache_key, statuses.clone());
    }
    Ok(statuses)
}
