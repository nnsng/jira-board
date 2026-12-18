use super::cache::{get_custom_fields, get_myself_cached, get_project_cached, get_statuses_cached};
use super::http::{api_version, search_path, send_json};
use super::models::{
    BootstrapData, JiraEpic, JiraIssue, JiraSprint, JiraUser, TestConnectionResult,
};
use super::parsers::{parse_epics, parse_issues_search, parse_myself, parse_sprint_value};
use crate::config::{normalize_domain, DeploymentType};
use crate::error::AppError;
use reqwest::header::CONTENT_TYPE;
use reqwest::Client;
use serde_json::json;
use std::collections::{HashMap, HashSet};

pub async fn test_connection(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
) -> Result<TestConnectionResult, AppError> {
    let domain = normalize_domain(jira_domain);
    let email_required = matches!(deployment_type, DeploymentType::Cloud);
    if domain.is_empty()
        || api_token.trim().is_empty()
        || (email_required && email.trim().is_empty())
    {
        return Err(AppError::JiraValidationError {
            status: 400,
            message: "Jira domain, credentials, and API token are required.".into(),
        });
    }
    let api_ver = api_version(deployment_type);
    let url = format!("https://{domain}/rest/api/{api_ver}/myself");
    let json = send_json(client.get(url), deployment_type, email, api_token).await?;
    let user = parse_myself(&json)?;
    Ok(TestConnectionResult {
        account_id: user.account_id,
        display_name: user.display_name,
    })
}

fn escape_jql_string(value: &str) -> String {
    value.replace('\\', "\\\\").replace('"', "\\\"")
}

async fn fetch_board_sprints(
    client: &Client,
    domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    project_key: &str,
) -> Vec<JiraSprint> {
    let url = format!(
        "https://{domain}/rest/agile/1.0/board?projectKeyOrId={}",
        urlencoding::encode(project_key)
    );
    let Ok(boards) = send_json(client.get(url), deployment_type, email, api_token).await else {
        return Vec::new();
    };
    let board_ids: Vec<u64> = boards
        .get("values")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter(|b| {
                    !b.get("type")
                        .and_then(|t| t.as_str())
                        .is_some_and(|t| t.eq_ignore_ascii_case("kanban"))
                })
                .filter_map(|b| b.get("id").and_then(|id| id.as_u64()))
                .collect()
        })
        .unwrap_or_default();

    if board_ids.is_empty() {
        return Vec::new();
    }

    let mut join_set = tokio::task::JoinSet::new();
    for bid in board_ids {
        let client = client.clone();
        let sprint_url =
            format!("https://{domain}/rest/agile/1.0/board/{bid}/sprint?state=active,future");
        let email = email.to_string();
        let api_token = api_token.to_string();
        join_set.spawn(async move {
            send_json(client.get(sprint_url), deployment_type, &email, &api_token)
                .await
                .ok()
        });
    }

    let mut seen_ids = HashSet::new();
    let mut all_sprints = Vec::new();
    while let Some(joined) = join_set.join_next().await {
        if let Ok(Some(sprints_json)) = joined {
            if let Some(arr) = sprints_json.get("values").and_then(|v| v.as_array()) {
                for s in arr
                    .iter()
                    .filter_map(parse_sprint_value)
                    .filter(|s| !s.state.eq_ignore_ascii_case("closed"))
                {
                    if seen_ids.insert(s.id) {
                        all_sprints.push(s);
                    }
                }
            }
        }
    }
    all_sprints.sort_by_key(|s| s.id);
    all_sprints
}

fn build_slim_fields_list(
    sprint_field_id: &str,
    story_points_field_id: &str,
    epic_link_field_id: Option<&str>,
) -> Vec<String> {
    let mut fields = vec![
        "summary".to_string(),
        "status".to_string(),
        "priority".to_string(),
        "issuetype".to_string(),
        "parent".to_string(),
        "subtasks".to_string(),
        "assignee".to_string(),
        "reporter".to_string(),
        "timetracking".to_string(),
        "updated".to_string(),
        story_points_field_id.to_string(),
        sprint_field_id.to_string(),
    ];
    if let Some(ef) = epic_link_field_id {
        fields.push(ef.to_string());
    }
    fields
}

#[allow(clippy::too_many_arguments)]
async fn search_jql_ranked_with_fallback(
    client: &Client,
    domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    jql_filter: &str,
    sprint_field_id: &str,
    story_points_field_id: &str,
    epic_link_field_id: Option<&str>,
    max_pages: usize,
) -> Result<Vec<JiraIssue>, AppError> {
    let ranked_jql = format!("{jql_filter} ORDER BY Rank ASC");
    match search_jql_with_subtasks(
        client,
        domain,
        deployment_type,
        email,
        api_token,
        &ranked_jql,
        sprint_field_id,
        story_points_field_id,
        epic_link_field_id,
        max_pages,
    )
    .await
    {
        Err(AppError::JiraValidationError { .. }) => {
            let fallback_jql = format!("{jql_filter} ORDER BY updated DESC");
            search_jql_with_subtasks(
                client,
                domain,
                deployment_type,
                email,
                api_token,
                &fallback_jql,
                sprint_field_id,
                story_points_field_id,
                epic_link_field_id,
                max_pages,
            )
            .await
        }
        other => other,
    }
}

#[allow(clippy::too_many_arguments)]
async fn search_jql_with_subtasks(
    client: &Client,
    domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    jql: &str,
    sprint_field_id: &str,
    story_points_field_id: &str,
    epic_link_field_id: Option<&str>,
    max_pages: usize,
) -> Result<Vec<JiraIssue>, AppError> {
    let search_url = format!("https://{domain}/{}", search_path(deployment_type));
    let fields_list =
        build_slim_fields_list(sprint_field_id, story_points_field_id, epic_link_field_id);

    let mut issues: Vec<JiraIssue> = Vec::new();
    let mut seen_keys: HashSet<String> = HashSet::new();
    let mut missing_subtask_keys: Vec<String> = Vec::new();

    let mut start_at: u64 = 0;
    let mut next_page_token: Option<String> = None;

    for _page in 0..max_pages {
        let mut search_body = json!({
            "jql": jql,
            "maxResults": 100,
            "fields": fields_list
        });
        if let Some(obj) = search_body.as_object_mut() {
            match deployment_type {
                DeploymentType::DataCenter => {
                    obj.insert("startAt".into(), json!(start_at));
                }
                DeploymentType::Cloud => {
                    if let Some(ref token) = next_page_token {
                        obj.insert("nextPageToken".into(), json!(token));
                    }
                }
            }
        }

        let page_json = send_json(
            client
                .post(&search_url)
                .header(CONTENT_TYPE, "application/json")
                .json(&search_body),
            deployment_type,
            email,
            api_token,
        )
        .await?;

        let page_issues = parse_issues_search(
            &page_json,
            sprint_field_id,
            story_points_field_id,
            epic_link_field_id,
        );
        let page_count = page_issues.len() as u64;

        for issue in page_issues {
            if seen_keys.insert(issue.key.clone()) {
                issues.push(issue);
            }
        }

        if let Some(raw_items) = page_json.get("issues").and_then(|v| v.as_array()) {
            for raw_item in raw_items {
                if let Some(subs) = raw_item
                    .get("fields")
                    .and_then(|f| f.get("subtasks"))
                    .and_then(|s| s.as_array())
                {
                    for sub in subs {
                        if let Some(sub_key) = sub.get("key").and_then(|k| k.as_str()) {
                            missing_subtask_keys.push(sub_key.to_string());
                        }
                    }
                }
            }
        }

        match deployment_type {
            DeploymentType::DataCenter => {
                let total = page_json.get("total").and_then(|v| v.as_u64()).unwrap_or(0);
                start_at += page_count;
                if page_count < 100 || start_at >= total {
                    break;
                }
            }
            DeploymentType::Cloud => {
                next_page_token = page_json
                    .get("nextPageToken")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string());
                if next_page_token.is_none() || page_count == 0 {
                    break;
                }
            }
        }
    }

    // Fetch any subtasks referenced by parent Stories that weren't returned by the main JQL (e.g., Done subtasks)
    let to_fetch: Vec<String> = missing_subtask_keys
        .into_iter()
        .filter(|k| seen_keys.insert(k.clone()))
        .take(100)
        .collect();

    if !to_fetch.is_empty() {
        let sub_keys = to_fetch.join(",");
        let ranked_sub_jql = format!("key in ({sub_keys}) ORDER BY Rank ASC");
        let sub_json = match send_json(
            client
                .post(&search_url)
                .header(CONTENT_TYPE, "application/json")
                .json(&json!({
                    "jql": ranked_sub_jql,
                    "maxResults": 100,
                    "fields": fields_list
                })),
            deployment_type,
            email,
            api_token,
        )
        .await
        {
            Ok(json) => Some(json),
            Err(AppError::JiraValidationError { .. }) => send_json(
                client
                    .post(&search_url)
                    .header(CONTENT_TYPE, "application/json")
                    .json(&json!({
                        "jql": format!("key in ({sub_keys})"),
                        "maxResults": 100,
                        "fields": fields_list
                    })),
                deployment_type,
                email,
                api_token,
            )
            .await
            .ok(),
            Err(_) => None,
        };

        if let Some(sub_json) = sub_json {
            let sub_issues = parse_issues_search(
                &sub_json,
                sprint_field_id,
                story_points_field_id,
                epic_link_field_id,
            );
            issues.extend(sub_issues);
        }
    }

    Ok(issues)
}

#[allow(clippy::too_many_arguments)]
async fn fetch_agile_sprint_issues(
    client: &Client,
    domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    project_key: &str,
    sprint_id: u64,
    sprint_field_id: &str,
    story_points_field_id: &str,
    epic_link_field_id: Option<&str>,
) -> Option<Vec<JiraIssue>> {
    let fields_list =
        build_slim_fields_list(sprint_field_id, story_points_field_id, epic_link_field_id);
    let fields_joined = fields_list.join(",");
    let fields_param = urlencoding::encode(&fields_joined);
    let jql_raw = format!("project = \"{}\"", escape_jql_string(project_key));
    let jql_param = urlencoding::encode(&jql_raw);
    let mut issues: Vec<JiraIssue> = Vec::new();
    let mut seen_keys: HashSet<String> = HashSet::new();
    let mut start_at: u64 = 0;

    for _page in 0..5 {
        let url = format!(
            "https://{domain}/rest/agile/1.0/sprint/{sprint_id}/issue?maxResults=100&startAt={start_at}&jql={jql_param}&fields={fields_param}"
        );
        let page_json = send_json(client.get(url), deployment_type, email, api_token)
            .await
            .ok()?;
        let page_issues = parse_issues_search(
            &page_json,
            sprint_field_id,
            story_points_field_id,
            epic_link_field_id,
        );
        let page_count = page_issues.len() as u64;
        for issue in page_issues {
            if seen_keys.insert(issue.key.clone()) {
                issues.push(issue);
            }
        }
        let total = page_json.get("total").and_then(|v| v.as_u64()).unwrap_or(0);
        start_at += page_count;
        if page_count < 100 || start_at >= total {
            break;
        }
    }

    Some(issues)
}

async fn fetch_epics_jql(
    client: &Client,
    domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    jql: String,
    max_results: usize,
) -> Vec<JiraEpic> {
    let search_url = format!("https://{domain}/{}", search_path(deployment_type));
    let body = json!({
        "jql": jql,
        "maxResults": max_results,
        "fields": ["summary"]
    });
    let Ok(resp) = send_json(
        client
            .post(&search_url)
            .header(CONTENT_TYPE, "application/json")
            .json(&body),
        deployment_type,
        email,
        api_token,
    )
    .await
    else {
        return Vec::new();
    };
    parse_epics(&resp)
}

async fn fetch_project_epics(
    client: &Client,
    domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    project_key: &str,
) -> Vec<JiraEpic> {
    let escaped_key = escape_jql_string(project_key);
    let jql = format!("project = \"{escaped_key}\" AND issuetype = Epic ORDER BY updated DESC");
    fetch_epics_jql(client, domain, deployment_type, email, api_token, jql, 100).await
}

async fn populate_missing_epic_summaries(
    client: &Client,
    domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    issues: &mut [JiraIssue],
    known_epics: &[JiraEpic],
) {
    let mut summary_map: HashMap<String, String> = known_epics
        .iter()
        .map(|e| (e.key.clone(), e.summary.clone()))
        .collect();
    let mut missing_seen: HashSet<String> = HashSet::new();
    let mut missing_keys: Vec<String> = Vec::new();

    for issue in issues.iter_mut() {
        if issue.epic_summary.is_none() {
            if let Some(ref ek) = issue.epic_key {
                if let Some(sum) = summary_map.get(ek) {
                    issue.epic_summary = Some(sum.clone());
                } else if missing_seen.insert(ek.clone()) {
                    missing_keys.push(ek.clone());
                }
            }
        }
    }

    if missing_keys.is_empty() {
        return;
    }

    for chunk in missing_keys.chunks(100) {
        let keys_jql = chunk
            .iter()
            .map(|k| format!("\"{}\"", escape_jql_string(k)))
            .collect::<Vec<_>>()
            .join(", ");
        let jql = format!("key in ({keys_jql})");
        for epic in fetch_epics_jql(
            client,
            domain,
            deployment_type,
            email,
            api_token,
            jql,
            chunk.len(),
        )
        .await
        {
            summary_map.insert(epic.key, epic.summary);
        }
    }

    for issue in issues.iter_mut() {
        if issue.epic_summary.is_none() {
            if let Some(ref ek) = issue.epic_key {
                if let Some(sum) = summary_map.get(ek) {
                    issue.epic_summary = Some(sum.clone());
                }
            }
        }
    }
}

pub async fn fetch_project_bootstrap(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    project_key: &str,
) -> Result<BootstrapData, AppError> {
    let domain = normalize_domain(jira_domain);

    let (myself_res, project, statuses_res, custom_fields, sprints, epics) = tokio::join!(
        get_myself_cached(client, &domain, deployment_type, email, api_token),
        get_project_cached(
            client,
            &domain,
            deployment_type,
            email,
            api_token,
            project_key
        ),
        get_statuses_cached(
            client,
            &domain,
            deployment_type,
            email,
            api_token,
            project_key
        ),
        get_custom_fields(client, &domain, deployment_type, email, api_token),
        fetch_board_sprints(
            client,
            &domain,
            deployment_type,
            email,
            api_token,
            project_key,
        ),
        fetch_project_epics(
            client,
            &domain,
            deployment_type,
            email,
            api_token,
            project_key
        )
    );

    let (sprint_field_id, story_points_field_id, epic_link_field_id) = custom_fields;
    let active_sprints: Vec<JiraSprint> = sprints
        .iter()
        .filter(|s| s.state.eq_ignore_ascii_case("active"))
        .cloned()
        .collect();
    let active_sprint = active_sprints.first().cloned();

    // Phase 1 (Immediate UI): prefer Agile sprint endpoint for all active sprints to preserve exact Jira rank order; fall back to JQL.
    let agile_results: Option<Vec<JiraIssue>> = if !active_sprints.is_empty() {
        let mut join_set = tokio::task::JoinSet::new();
        for (idx, act) in active_sprints.iter().enumerate() {
            let client = client.clone();
            let domain = domain.clone();
            let email = email.to_string();
            let api_token = api_token.to_string();
            let sprint_field_id = sprint_field_id.clone();
            let story_points_field_id = story_points_field_id.clone();
            let epic_link_field_id = epic_link_field_id.clone();
            let project_key = project_key.to_string();
            let sprint_id = act.id;
            join_set.spawn(async move {
                let res = fetch_agile_sprint_issues(
                    &client,
                    &domain,
                    deployment_type,
                    &email,
                    &api_token,
                    &project_key,
                    sprint_id,
                    &sprint_field_id,
                    &story_points_field_id,
                    epic_link_field_id.as_deref(),
                )
                .await;
                (idx, res)
            });
        }
        let mut ordered: Vec<Option<Vec<JiraIssue>>> = vec![None; active_sprints.len()];
        let mut all_ok = true;
        while let Some(joined) = join_set.join_next().await {
            match joined {
                Ok((idx, Some(list))) => ordered[idx] = Some(list),
                _ => {
                    all_ok = false;
                }
            }
        }
        if all_ok {
            let mut combined = Vec::new();
            let mut seen_keys = HashSet::new();
            for list in ordered.into_iter().flatten() {
                for issue in list {
                    if seen_keys.insert(issue.key.clone()) {
                        combined.push(issue);
                    }
                }
            }
            Some(combined)
        } else {
            None
        }
    } else {
        None
    };

    let mut issues = if let Some(combined) = agile_results {
        combined
    } else {
        let escaped_key = escape_jql_string(project_key);
        let jql_filter = format!("project = \"{escaped_key}\" AND sprint in openSprints()");
        search_jql_ranked_with_fallback(
            client,
            &domain,
            deployment_type,
            email,
            api_token,
            &jql_filter,
            &sprint_field_id,
            &story_points_field_id,
            epic_link_field_id.as_deref(),
            5,
        )
        .await?
    };

    populate_missing_epic_summaries(
        client,
        &domain,
        deployment_type,
        email,
        api_token,
        &mut issues,
        &epics,
    )
    .await;

    let current_user = myself_res?;
    let statuses = statuses_res?;

    Ok(BootstrapData {
        statuses,
        issues,
        active_sprint,
        sprints,
        epics,
        current_user,
        project,
    })
}

pub async fn fetch_project_backlog(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    project_key: &str,
) -> Result<Vec<JiraIssue>, AppError> {
    let domain = normalize_domain(jira_domain);
    let (sprint_field_id, story_points_field_id, epic_link_field_id) =
        get_custom_fields(client, &domain, deployment_type, email, api_token).await;

    let escaped_key = escape_jql_string(project_key);
    let jql_filter = format!(
        "project = \"{escaped_key}\" AND ((sprint is EMPTY AND statusCategory != Done) OR sprint in futureSprints() OR sprint in openSprints())"
    );
    let mut issues = search_jql_ranked_with_fallback(
        client,
        &domain,
        deployment_type,
        email,
        api_token,
        &jql_filter,
        &sprint_field_id,
        &story_points_field_id,
        epic_link_field_id.as_deref(),
        20,
    )
    .await?;
    populate_missing_epic_summaries(
        client,
        &domain,
        deployment_type,
        email,
        api_token,
        &mut issues,
        &[],
    )
    .await;
    Ok(issues)
}

pub async fn fetch_sprint_issues(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    project_key: &str,
    sprint_id: u64,
) -> Result<Vec<JiraIssue>, AppError> {
    let domain = normalize_domain(jira_domain);
    let (sprint_field_id, story_points_field_id, epic_link_field_id) =
        get_custom_fields(client, &domain, deployment_type, email, api_token).await;

    let mut issues = if let Some(agile_issues) = fetch_agile_sprint_issues(
        client,
        &domain,
        deployment_type,
        email,
        api_token,
        project_key,
        sprint_id,
        &sprint_field_id,
        &story_points_field_id,
        epic_link_field_id.as_deref(),
    )
    .await
    {
        agile_issues
    } else {
        let escaped_key = escape_jql_string(project_key);
        let jql_filter = format!("project = \"{escaped_key}\" AND sprint = {sprint_id}");
        search_jql_ranked_with_fallback(
            client,
            &domain,
            deployment_type,
            email,
            api_token,
            &jql_filter,
            &sprint_field_id,
            &story_points_field_id,
            epic_link_field_id.as_deref(),
            5,
        )
        .await?
    };

    populate_missing_epic_summaries(
        client,
        &domain,
        deployment_type,
        email,
        api_token,
        &mut issues,
        &[],
    )
    .await;
    Ok(issues)
}

pub async fn search_assignable_users(
    client: &Client,
    jira_domain: &str,
    deployment_type: DeploymentType,
    email: &str,
    api_token: &str,
    project_key: &str,
    query: &str,
) -> Result<Vec<JiraUser>, AppError> {
    let domain = normalize_domain(jira_domain);
    let url = match deployment_type {
        DeploymentType::Cloud => format!(
            "https://{domain}/rest/api/3/user/assignable/search?project={}&query={}",
            urlencoding::encode(project_key),
            urlencoding::encode(query)
        ),
        DeploymentType::DataCenter => format!(
            "https://{domain}/rest/api/2/user/assignable/search?project={}&username={}",
            urlencoding::encode(project_key),
            urlencoding::encode(query)
        ),
    };
    let json = send_json(client.get(url), deployment_type, email, api_token).await?;
    let users = json
        .as_array()
        .map(|arr| arr.iter().filter_map(|u| parse_myself(u).ok()).collect())
        .unwrap_or_default();
    Ok(users)
}
