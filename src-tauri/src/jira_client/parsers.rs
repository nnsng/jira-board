use super::models::{
    IssueDetails, JiraAttachment, JiraComment, JiraEpic, JiraIssue, JiraIssueType, JiraPriority,
    JiraProjectInfo, JiraSprint, JiraStatus, JiraTimeTracking, JiraTransition, JiraUser,
    JiraWorklog,
};
use crate::error::AppError;
use serde_json::Value;
use std::collections::HashSet;

pub fn parse_myself(value: &Value) -> Result<JiraUser, AppError> {
    let account_id = value
        .get("accountId")
        .or_else(|| value.get("name"))
        .or_else(|| value.get("key"))
        .and_then(|v| v.as_str())
        .ok_or_else(|| AppError::NetworkError("Missing accountId/key in /myself response".into()))?
        .to_string();
    let display_name = value
        .get("displayName")
        .and_then(|v| v.as_str())
        .unwrap_or("Unknown User")
        .to_string();
    let avatar_url = value
        .get("avatarUrls")
        .and_then(|a| a.get("48x48").or_else(|| a.get("24x24")))
        .and_then(|u| u.as_str())
        .map(|s| s.to_string());

    Ok(JiraUser {
        account_id,
        display_name,
        avatar_url,
    })
}

pub fn parse_project_statuses(value: &Value) -> Vec<JiraStatus> {
    let mut seen = HashSet::new();
    let mut statuses = Vec::new();
    if let Some(issue_types) = value.as_array() {
        for it in issue_types {
            if let Some(list) = it.get("statuses").and_then(|s| s.as_array()) {
                for s in list {
                    if let (Some(id), Some(name)) = (
                        s.get("id").and_then(|v| v.as_str()),
                        s.get("name").and_then(|v| v.as_str()),
                    ) {
                        if seen.insert(id.to_string()) {
                            let category = s
                                .get("statusCategory")
                                .and_then(|c| c.get("name"))
                                .and_then(|n| n.as_str())
                                .unwrap_or("To Do")
                                .to_string();
                            statuses.push(JiraStatus {
                                id: id.to_string(),
                                name: name.to_string(),
                                status_category: category,
                            });
                        }
                    }
                }
            }
        }
    }
    statuses
}

fn parse_sprint_string(raw: &str) -> Option<JiraSprint> {
    let start = raw.find('[')?;
    let end = raw.rfind(']')?;
    let inner = &raw[start + 1..end];

    let mut id: Option<u64> = None;
    let mut name: Option<String> = None;
    let mut state = "active".to_string();
    let mut start_date: Option<String> = None;
    let mut end_date: Option<String> = None;

    for part in inner.split(',') {
        let Some((k, v)) = part.split_once('=') else {
            continue;
        };
        let val = v.trim();
        if val.is_empty() || val == "<null>" {
            continue;
        }
        match k.trim() {
            "id" => id = val.parse::<u64>().ok(),
            "name" => name = Some(val.to_string()),
            "state" => state = val.to_lowercase(),
            "startDate" => start_date = Some(val.to_string()),
            "endDate" => end_date = Some(val.to_string()),
            _ => {}
        }
    }

    Some(JiraSprint {
        id: id?,
        name: name?,
        state,
        start_date,
        end_date,
    })
}

pub(super) fn parse_sprint_value(v: &Value) -> Option<JiraSprint> {
    if let Some(s) = v.as_str() {
        return parse_sprint_string(s);
    }
    Some(JiraSprint {
        id: v.get("id")?.as_u64()?,
        name: v.get("name")?.as_str()?.to_string(),
        state: v
            .get("state")
            .and_then(|s| s.as_str())
            .unwrap_or("active")
            .to_lowercase(),
        start_date: v
            .get("startDate")
            .and_then(|s| s.as_str())
            .map(|s| s.to_string()),
        end_date: v
            .get("endDate")
            .and_then(|s| s.as_str())
            .map(|s| s.to_string()),
    })
}

fn parse_status_obj(status_obj: &Value) -> Option<JiraStatus> {
    Some(JiraStatus {
        id: status_obj.get("id")?.as_str()?.to_string(),
        name: status_obj.get("name")?.as_str()?.to_string(),
        status_category: status_obj
            .get("statusCategory")
            .and_then(|c| c.get("name"))
            .and_then(|n| n.as_str())
            .unwrap_or("To Do")
            .to_string(),
    })
}

fn parse_issue_type_obj(it: &Value) -> Option<JiraIssueType> {
    if it.is_null() {
        return None;
    }
    Some(JiraIssueType {
        id: it.get("id")?.as_str()?.to_string(),
        name: it.get("name")?.as_str()?.to_string(),
        icon_url: it
            .get("iconUrl")
            .and_then(|u| u.as_str())
            .map(|s| s.to_string()),
        subtask: it
            .get("subtask")
            .and_then(|v| v.as_bool())
            .unwrap_or(false),
    })
}

pub fn parse_issues_search(
    value: &Value,
    sprint_field_id: &str,
    story_points_field_id: &str,
    epic_link_field_id: Option<&str>,
) -> Vec<JiraIssue> {
    let Some(items) = value.get("issues").and_then(|v| v.as_array()) else {
        return Vec::new();
    };

    items
        .iter()
        .filter_map(|item| {
            parse_single_issue(
                item,
                sprint_field_id,
                story_points_field_id,
                epic_link_field_id,
            )
        })
        .collect()
}

pub fn parse_single_issue(
    item: &Value,
    sprint_field_id: &str,
    story_points_field_id: &str,
    epic_link_field_id: Option<&str>,
) -> Option<JiraIssue> {
            let id = item.get("id")?.as_str()?.to_string();
            let key = item.get("key")?.as_str()?.to_string();
            let fields = item.get("fields")?;

            let summary = fields
                .get("summary")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let description = fields.get("description").cloned().filter(|v| !v.is_null());

            let status = parse_status_obj(fields.get("status")?)?;

            let priority = fields.get("priority").and_then(|p| {
                if p.is_null() {
                    return None;
                }
                Some(JiraPriority {
                    id: p.get("id")?.as_str()?.to_string(),
                    name: p.get("name")?.as_str()?.to_string(),
                    icon_url: p
                        .get("iconUrl")
                        .and_then(|u| u.as_str())
                        .map(|s| s.to_string()),
                })
            });

            let issue_type = fields.get("issuetype").and_then(parse_issue_type_obj);

            let parent_key = fields
                .get("parent")
                .and_then(|p| p.get("key"))
                .and_then(|k| k.as_str())
                .map(|s| s.to_string());
            let parent_summary = fields
                .get("parent")
                .and_then(|p| p.get("fields"))
                .and_then(|f| f.get("summary"))
                .and_then(|s| s.as_str())
                .map(|s| s.to_string());
            let parent_status = fields
                .get("parent")
                .and_then(|p| p.get("fields"))
                .and_then(|f| f.get("status"))
                .and_then(parse_status_obj);
            let parent_issue_type = fields
                .get("parent")
                .and_then(|p| p.get("fields"))
                .and_then(|f| f.get("issuetype"))
                .and_then(parse_issue_type_obj);

            let assignee = fields
                .get("assignee")
                .filter(|a| !a.is_null())
                .and_then(|a| parse_myself(a).ok());
            let reporter = fields
                .get("reporter")
                .filter(|r| !r.is_null())
                .and_then(|r| parse_myself(r).ok());

            let epic_from_link = epic_link_field_id
                .and_then(|ef| fields.get(ef))
                .and_then(|v| v.as_str())
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(|s| s.to_string());

            let is_subtask = issue_type.as_ref().map(|it| it.subtask).unwrap_or(false);
            let parent_is_epic = parent_issue_type
                .as_ref()
                .map(|it| it.name.eq_ignore_ascii_case("Epic"))
                .unwrap_or(false);

            let (epic_key, epic_summary) = if let Some(ek) = epic_from_link {
                let sum = if parent_key.as_deref() == Some(ek.as_str()) {
                    parent_summary.clone()
                } else {
                    None
                };
                (Some(ek), sum)
            } else if !is_subtask && parent_is_epic {
                (parent_key.clone(), parent_summary.clone())
            } else {
                (None, None)
            };

            let story_points = fields.get(story_points_field_id).and_then(|v| v.as_f64());
            let sprint = fields
                .get(sprint_field_id)
                .and_then(|v| v.as_array())
                .and_then(|arr| {
                    arr.iter()
                        .filter_map(parse_sprint_value)
                        .filter(|s| !s.state.eq_ignore_ascii_case("closed"))
                        .last()
                });
            let time_tracking = fields.get("timetracking").and_then(parse_time_tracking);
            let updated = fields
                .get("updated")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();

            Some(JiraIssue {
                id,
                key,
                summary,
                description,
                status,
                priority,
                issue_type,
                parent_key,
                parent_summary,
                parent_status,
                parent_issue_type,
                assignee,
                reporter,
                epic_key,
                epic_summary,
                story_points,
                sprint,
                time_tracking,
                updated,
            })
}

pub(super) fn detect_custom_fields(
    fields_json: Option<&Value>,
) -> (String, String, Option<String>) {
    let mut sprint_field = "customfield_10020".to_string();
    let mut story_points_field = "customfield_10016".to_string();
    let mut epic_link_field: Option<String> = None;

    if let Some(arr) = fields_json.and_then(|v| v.as_array()) {
        for f in arr {
            let Some(id) = f.get("id").and_then(|v| v.as_str()) else {
                continue;
            };
            let custom = f
                .get("schema")
                .and_then(|s| s.get("custom"))
                .and_then(|c| c.as_str())
                .unwrap_or("");
            let name = f.get("name").and_then(|v| v.as_str()).unwrap_or("");

            if custom == "com.pyxis.greenhopper.jira:gh-sprint" || name.eq_ignore_ascii_case("Sprint") {
                sprint_field = id.to_string();
            } else if name.eq_ignore_ascii_case("Story Points")
                || name.eq_ignore_ascii_case("Story point estimate")
            {
                story_points_field = id.to_string();
            } else if custom == "com.pyxis.greenhopper.jira:gh-epic-link"
                || name.eq_ignore_ascii_case("Epic Link")
            {
                epic_link_field = Some(id.to_string());
            }
        }
    }

    (sprint_field, story_points_field, epic_link_field)
}

pub(super) fn parse_project_info(value: &Value, fallback_key: &str) -> Option<JiraProjectInfo> {
    let name = value.get("name")?.as_str()?.to_string();
    let key = value
        .get("key")
        .and_then(|v| v.as_str())
        .unwrap_or(fallback_key)
        .to_string();
    let avatar_url = value
        .get("avatarUrls")
        .and_then(|a| a.get("48x48").or_else(|| a.get("24x24")))
        .and_then(|u| u.as_str())
        .map(|s| s.to_string());
    Some(JiraProjectInfo {
        key,
        name,
        avatar_url,
    })
}

pub(super) fn parse_epics(value: &Value) -> Vec<JiraEpic> {
    value
        .get("issues")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|item| {
                    let key = item.get("key")?.as_str()?.to_string();
                    let summary = item
                        .get("fields")
                        .and_then(|f| f.get("summary"))
                        .and_then(|s| s.as_str())
                        .unwrap_or("")
                        .to_string();
                    Some(JiraEpic { key, summary })
                })
                .collect()
        })
        .unwrap_or_default()
}

pub fn parse_transitions(value: &Value) -> Vec<JiraTransition> {
    let Some(items) = value.get("transitions").and_then(|v| v.as_array()) else {
        return Vec::new();
    };
    items
        .iter()
        .filter_map(|item| {
            let id = item.get("id")?.as_str()?.to_string();
            let name = item.get("name")?.as_str()?.to_string();
            let to = parse_status_obj(item.get("to")?)?;
            Some(JiraTransition { id, name, to })
        })
        .collect()
}

fn apply_wiki_marks(text: &str, marks: Option<&Vec<Value>>) -> String {
    let Some(marks) = marks else {
        return text.to_string();
    };
    let mut out = text.to_string();
    for mark in marks {
        let mark_type = mark.get("type").and_then(|v| v.as_str()).unwrap_or("");
        match mark_type {
            "code" => out = format!("{{{{{out}}}}}"),
            "strong" => out = format!("*{out}*"),
            "em" => out = format!("_{out}_"),
            "strike" => out = format!("-{out}-"),
            "link" => {
                if let Some(href) = mark
                    .get("attrs")
                    .and_then(|a| a.get("href"))
                    .and_then(|v| v.as_str())
                {
                    if out == href {
                        out = href.to_string();
                    } else {
                        out = format!("[{out}|{href}]");
                    }
                }
            }
            _ => {}
        }
    }
    out
}

fn adf_inline_to_wiki(value: &Value) -> String {
    if let Some(s) = value.as_str() {
        return s.to_string();
    }
    let node_type = value.get("type").and_then(|v| v.as_str()).unwrap_or("");
    match node_type {
        "hardBreak" => "\n".to_string(),
        "mention" => {
            if let Some(id) = value
                .get("attrs")
                .and_then(|a| a.get("id"))
                .and_then(|v| v.as_str())
            {
                if !id.is_empty() {
                    return format!("[~{id}]");
                }
            }
            value
                .get("attrs")
                .and_then(|a| a.get("text"))
                .and_then(|v| v.as_str())
                .unwrap_or("@user")
                .to_string()
        }
        "text" => {
            let text = value.get("text").and_then(|v| v.as_str()).unwrap_or("");
            let marks = value.get("marks").and_then(|m| m.as_array());
            apply_wiki_marks(text, marks)
        }
        _ => value
            .get("content")
            .and_then(|v| v.as_array())
            .map(|arr| arr.iter().map(adf_inline_to_wiki).collect::<String>())
            .unwrap_or_default(),
    }
}

fn adf_list_to_wiki(value: &Value, marker: &str, depth: usize) -> String {
    let prefix = marker.repeat(depth.max(1));
    let Some(items) = value.get("content").and_then(|v| v.as_array()) else {
        return String::new();
    };
    let mut lines = Vec::new();
    for item in items {
        let Some(children) = item.get("content").and_then(|v| v.as_array()) else {
            continue;
        };
        let mut inline_parts = Vec::new();
        for child in children {
            let child_type = child.get("type").and_then(|v| v.as_str()).unwrap_or("");
            match child_type {
                "bulletList" => {
                    if !inline_parts.is_empty() {
                        lines.push(format!("{prefix} {}", inline_parts.join(" ")));
                        inline_parts.clear();
                    }
                    lines.push(adf_list_to_wiki(child, "*", depth + 1));
                }
                "orderedList" => {
                    if !inline_parts.is_empty() {
                        lines.push(format!("{prefix} {}", inline_parts.join(" ")));
                        inline_parts.clear();
                    }
                    lines.push(adf_list_to_wiki(child, "#", depth + 1));
                }
                _ => {
                    let rendered = adf_inline_to_wiki(child);
                    if !rendered.is_empty() {
                        inline_parts.push(rendered);
                    }
                }
            }
        }
        if !inline_parts.is_empty() {
            lines.push(format!("{prefix} {}", inline_parts.join(" ")));
        }
    }
    lines.join("\n")
}

pub fn adf_to_wiki_markup(value: &Value) -> String {
    if let Some(s) = value.as_str() {
        return s.to_string();
    }
    let node_type = value.get("type").and_then(|v| v.as_str()).unwrap_or("");
    match node_type {
        "doc" => {
            let Some(arr) = value.get("content").and_then(|v| v.as_array()) else {
                return String::new();
            };
            let mut rendered: Vec<String> = Vec::new();
            for node in arr {
                let nt = node.get("type").and_then(|v| v.as_str()).unwrap_or("");
                let s = adf_to_wiki_markup(node);
                if s.is_empty() {
                    if nt == "paragraph" && !rendered.is_empty() {
                        rendered.push("\\\\".to_string());
                    }
                } else {
                    rendered.push(s);
                }
            }
            rendered.join("\n\n")
        }
        "paragraph" => value
            .get("content")
            .and_then(|v| v.as_array())
            .map(|arr| arr.iter().map(adf_inline_to_wiki).collect::<String>())
            .unwrap_or_default(),
        "heading" => {
            let level = value
                .get("attrs")
                .and_then(|a| a.get("level"))
                .and_then(|v| v.as_u64())
                .unwrap_or(1)
                .clamp(1, 6);
            let inner = value
                .get("content")
                .and_then(|v| v.as_array())
                .map(|arr| arr.iter().map(adf_inline_to_wiki).collect::<String>())
                .unwrap_or_default();
            format!("h{level}. {inner}")
        }
        "bulletList" => adf_list_to_wiki(value, "*", 1),
        "orderedList" => adf_list_to_wiki(value, "#", 1),
        "blockquote" => {
            let inner = value
                .get("content")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .map(adf_to_wiki_markup)
                        .filter(|s| !s.is_empty())
                        .collect::<Vec<_>>()
                        .join("\n")
                })
                .unwrap_or_default();
            if inner.contains('\n') {
                format!("{{quote}}\n{inner}\n{{quote}}")
            } else {
                format!("bq. {inner}")
            }
        }
        "codeBlock" => {
            let lang = value
                .get("attrs")
                .and_then(|a| a.get("language"))
                .and_then(|v| v.as_str())
                .unwrap_or("");
            let code = value
                .get("content")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|c| c.get("text").and_then(|t| t.as_str()))
                        .collect::<String>()
                })
                .unwrap_or_default();
            if lang.is_empty() {
                format!("{{code}}\n{code}\n{{code}}")
            } else {
                format!("{{code:{lang}}}\n{code}\n{{code}}")
            }
        }
        "rule" => "----".to_string(),
        _ => adf_inline_to_wiki(value),
    }
}

pub fn adf_to_plain_text(value: &Value) -> String {
    if let Some(s) = value.as_str() {
        return s.to_string();
    }
    let node_type = value.get("type").and_then(|v| v.as_str()).unwrap_or("");
    if node_type == "hardBreak" {
        return "\n".to_string();
    }
    if node_type == "mention" {
        if let Some(id) = value
            .get("attrs")
            .and_then(|a| a.get("id"))
            .and_then(|v| v.as_str())
        {
            if !id.is_empty() {
                return format!("[~{id}]");
            }
        }
        if let Some(text) = value
            .get("attrs")
            .and_then(|a| a.get("text"))
            .and_then(|v| v.as_str())
        {
            return text.to_string();
        }
    }
    if let Some(t) = value.get("text").and_then(|v| v.as_str()) {
        return t.to_string();
    }
    if let Some(arr) = value.get("content").and_then(|v| v.as_array()) {
        let is_inline_container = matches!(node_type, "paragraph" | "heading");
        if is_inline_container {
            return arr.iter().map(adf_to_plain_text).collect::<String>();
        }
        let parts: Vec<String> = arr
            .iter()
            .map(adf_to_plain_text)
            .filter(|s| !s.is_empty())
            .collect();
        return parts.join("\n");
    }
    String::new()
}

fn unknown_user() -> JiraUser {
    JiraUser {
        account_id: "unknown".into(),
        display_name: "Unknown".into(),
        avatar_url: None,
    }
}

pub fn parse_comment(item: &Value) -> Option<JiraComment> {
    let id = item.get("id")?.as_str()?.to_string();
    let author = item
        .get("author")
        .and_then(|a| parse_myself(a).ok())
        .unwrap_or_else(unknown_user);
    let body = item.get("body").cloned().unwrap_or(Value::String(String::new()));
    let created = item
        .get("created")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let updated = item
        .get("updated")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());

    Some(JiraComment {
        id,
        author,
        body,
        created,
        updated,
    })
}

pub fn parse_worklog(item: &Value) -> Option<JiraWorklog> {
    let id = item.get("id").and_then(|v| {
        v.as_str()
            .map(|s| s.to_string())
            .or_else(|| v.as_u64().map(|n| n.to_string()))
    })?;
    let author = item
        .get("author")
        .and_then(|a| parse_myself(a).ok())
        .unwrap_or_else(unknown_user);
    let comment = item.get("comment").filter(|v| !v.is_null()).cloned();
    let started = item
        .get("started")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let time_spent = item
        .get("timeSpent")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let time_spent_seconds = item
        .get("timeSpentSeconds")
        .and_then(|v| v.as_u64())
        .unwrap_or(0);
    let created = item
        .get("created")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let updated = item
        .get("updated")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());

    Some(JiraWorklog {
        id,
        author,
        comment,
        started,
        time_spent,
        time_spent_seconds,
        created,
        updated,
    })
}

pub fn parse_time_tracking(value: &Value) -> Option<JiraTimeTracking> {
    let obj = value.as_object()?;
    if obj.is_empty() {
        return None;
    }
    let tt = JiraTimeTracking {
        original_estimate: value
            .get("originalEstimate")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string()),
        remaining_estimate: value
            .get("remainingEstimate")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string()),
        time_spent: value
            .get("timeSpent")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string()),
        original_estimate_seconds: value
            .get("originalEstimateSeconds")
            .and_then(|v| v.as_u64()),
        remaining_estimate_seconds: value
            .get("remainingEstimateSeconds")
            .and_then(|v| v.as_u64()),
        time_spent_seconds: value
            .get("timeSpentSeconds")
            .and_then(|v| v.as_u64()),
    };
    if tt.original_estimate.is_none()
        && tt.remaining_estimate.is_none()
        && tt.time_spent.is_none()
        && tt.original_estimate_seconds.is_none()
        && tt.remaining_estimate_seconds.is_none()
        && tt.time_spent_seconds.is_none()
    {
        return None;
    }
    Some(tt)
}

pub fn parse_issue_details(value: &Value) -> IssueDetails {
    let comments = value
        .get("fields")
        .and_then(|f| f.get("comment"))
        .and_then(|c| c.get("comments"))
        .and_then(|arr| arr.as_array())
        .map(|arr| arr.iter().filter_map(parse_comment).collect())
        .unwrap_or_default();

    let attachments = value
        .get("fields")
        .and_then(|f| f.get("attachment"))
        .and_then(|arr| arr.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|att| {
                    Some(JiraAttachment {
                        id: att.get("id")?.as_str()?.to_string(),
                        filename: att.get("filename")?.as_str()?.to_string(),
                        mime_type: att
                            .get("mimeType")
                            .and_then(|v| v.as_str())
                            .unwrap_or("application/octet-stream")
                            .to_string(),
                        size: att.get("size").and_then(|v| v.as_u64()).unwrap_or(0),
                        content: att.get("content")?.as_str()?.to_string(),
                        thumbnail: att
                            .get("thumbnail")
                            .and_then(|v| v.as_str())
                            .map(|s| s.to_string()),
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    let description = value
        .get("fields")
        .and_then(|f| f.get("description"))
        .filter(|v| !v.is_null())
        .cloned();

    let worklogs = value
        .get("fields")
        .and_then(|f| f.get("worklog"))
        .and_then(|w| w.get("worklogs"))
        .and_then(|arr| arr.as_array())
        .map(|arr| arr.iter().filter_map(parse_worklog).collect())
        .unwrap_or_default();

    let time_tracking = value
        .get("fields")
        .and_then(|f| f.get("timetracking"))
        .and_then(parse_time_tracking);

    IssueDetails {
        description,
        comments,
        attachments,
        worklogs,
        time_tracking,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn parses_project_statuses_deduplicated() {
        let raw = json!([
            {
                "name": "Task",
                "statuses": [
                    { "id": "1", "name": "To Do", "statusCategory": { "name": "To Do" } },
                    { "id": "2", "name": "In Progress", "statusCategory": { "name": "In Progress" } }
                ]
            },
            {
                "name": "Bug",
                "statuses": [
                    { "id": "1", "name": "To Do", "statusCategory": { "name": "To Do" } },
                    { "id": "3", "name": "Done", "statusCategory": { "name": "Done" } }
                ]
            }
        ]);
        let statuses = parse_project_statuses(&raw);
        assert_eq!(statuses.len(), 3);
        assert_eq!(statuses[0].name, "To Do");
        assert_eq!(statuses[2].name, "Done");
    }

    #[test]
    fn parses_search_issues_response() {
        let raw = json!({
            "issues": [
                {
                    "id": "1001",
                    "key": "PROJ-12",
                    "fields": {
                        "summary": "Setup Tauri backend",
                        "status": {
                            "id": "2",
                            "name": "In Progress",
                            "statusCategory": { "name": "In Progress" }
                        },
                        "priority": { "id": "3", "name": "High" },
                        "issuetype": { "id": "10001", "name": "Task" },
                        "assignee": { "accountId": "acc-1", "displayName": "Alice" },
                        "reporter": { "accountId": "acc-2", "displayName": "Bob" },
                        "customfield_10014": "PROJ-1",
                        "customfield_10016": 3.0,
                        "updated": "2026-12-12T08:00:00.000+0000"
                    }
                }
            ]
        });
        let issues = parse_issues_search(
            &raw,
            "customfield_10020",
            "customfield_10016",
            Some("customfield_10014"),
        );
        assert_eq!(issues.len(), 1);
        assert_eq!(issues[0].key, "PROJ-12");
        assert_eq!(issues[0].story_points, Some(3.0));
        assert_eq!(issues[0].epic_key.as_deref(), Some("PROJ-1"));
        assert_eq!(
            issues[0].reporter.as_ref().map(|r| r.display_name.as_str()),
            Some("Bob")
        );
    }

    #[test]
    fn parses_datacenter_greenhopper_sprint_string() {
        let raw = json!("com.atlassian.greenhopper.service.sprint.Sprint@1a2b[id=456,rapidViewId=12,state=ACTIVE,name=Sprint 42,startDate=2026-12-01T00:00:00.000Z,endDate=2026-12-15T00:00:00.000Z,completeDate=<null>]");
        let sprint = parse_sprint_value(&raw).expect("sprint");
        assert_eq!(sprint.id, 456);
        assert_eq!(sprint.name, "Sprint 42");
        assert_eq!(sprint.state, "active");
    }

    #[test]
    fn parses_issue_details_comments() {
        let raw = json!({
            "fields": {
                "comment": {
                    "comments": [
                        {
                            "id": "c1",
                            "author": { "accountId": "u1", "displayName": "Alice" },
                            "body": "Looks good!",
                            "created": "2026-12-12T10:00:00Z"
                        }
                    ]
                }
            }
        });
        let details = parse_issue_details(&raw);
        assert_eq!(details.comments.len(), 1);
        assert_eq!(details.comments[0].author.display_name, "Alice");
    }

    #[test]
    fn parses_issue_transitions() {
        let raw = json!({
            "transitions": [
                {
                    "id": "21",
                    "name": "Start Progress",
                    "to": {
                        "id": "3",
                        "name": "In Progress",
                        "statusCategory": { "name": "In Progress" }
                    }
                },
                {
                    "id": "31",
                    "name": "Done",
                    "to": {
                        "id": "10001",
                        "name": "Done",
                        "statusCategory": { "name": "Done" }
                    }
                }
            ]
        });
        let transitions = parse_transitions(&raw);
        assert_eq!(transitions.len(), 2);
        assert_eq!(transitions[0].id, "21");
        assert_eq!(transitions[0].to.name, "In Progress");
        assert_eq!(transitions[1].to.status_category, "Done");
    }

    #[test]
    fn parses_issue_details_worklogs_and_timetracking() {
        let raw = json!({
            "fields": {
                "worklog": {
                    "total": 1,
                    "worklogs": [
                        {
                            "id": "w1",
                            "author": { "accountId": "u1", "displayName": "Alice" },
                            "comment": "Implemented API",
                            "started": "2026-12-13T09:00:00.000+0700",
                            "timeSpent": "1h 30m",
                            "timeSpentSeconds": 5400,
                            "created": "2026-12-13T10:30:00.000+0700"
                        }
                    ]
                },
                "timetracking": {
                    "originalEstimate": "4h",
                    "remainingEstimate": "2h 30m",
                    "timeSpent": "1h 30m",
                    "originalEstimateSeconds": 14400,
                    "remainingEstimateSeconds": 9000,
                    "timeSpentSeconds": 5400
                }
            }
        });
        let details = parse_issue_details(&raw);
        assert_eq!(details.worklogs.len(), 1);
        assert_eq!(details.worklogs[0].id, "w1");
        assert_eq!(details.worklogs[0].time_spent, "1h 30m");
        assert_eq!(details.worklogs[0].time_spent_seconds, 5400);
        let tt = details.time_tracking.expect("timetracking");
        assert_eq!(tt.original_estimate.as_deref(), Some("4h"));
        assert_eq!(tt.remaining_estimate_seconds, Some(9000));
    }
}
