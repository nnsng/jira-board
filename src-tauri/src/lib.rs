mod commands;
mod config;
mod error;
mod jira_client;

use commands::HttpState;
use reqwest::Client;
use std::time::Duration;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let client = Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .expect("Failed to build reqwest client");

    tauri::Builder::default()
        .manage(HttpState(client))
        .invoke_handler(tauri::generate_handler![
            commands::get_config,
            commands::save_config,
            commands::test_connection,
            commands::fetch_project_bootstrap,
            commands::fetch_project_backlog,
            commands::get_issue_transitions,
            commands::transition_issue,
            commands::fetch_avatar,
            commands::get_issue,
            commands::get_issue_details,
            commands::update_issue,
            commands::add_comment,
            commands::create_issue,
            commands::search_assignable_users,
            commands::open_external_url,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
