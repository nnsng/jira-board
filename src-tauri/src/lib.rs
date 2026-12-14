mod commands;
mod config;
mod error;
mod jira_client;

use commands::HttpState;
use reqwest::Client;
use std::time::Duration;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Manager, WindowEvent,
};

fn show_main_window<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let client = Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .expect("Failed to build reqwest client");

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app);
        }))
        .manage(HttpState(client))
        .setup(|app| {
            let open_item = MenuItem::with_id(app, "open", "Open JiraBoard", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_item, &quit_item])?;

            let app_label = if cfg!(debug_assertions) {
                "JiraBoard [DEV]"
            } else {
                "JiraBoard"
            };
            if cfg!(debug_assertions) {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.set_title(app_label);
                }
            }

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip(app_label)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => show_main_window(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            tray_builder.build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_config,
            commands::save_config,
            commands::test_connection,
            commands::fetch_project_bootstrap,
            commands::fetch_project_backlog,
            commands::get_issue_transitions,
            commands::transition_issue,
            commands::fetch_avatar,
            commands::save_attachment,
            commands::get_issue,
            commands::get_issue_details,
            commands::update_issue,
            commands::add_comment,
            commands::update_comment,
            commands::delete_comment,
            commands::add_worklog,
            commands::update_worklog,
            commands::delete_worklog,
            commands::create_issue,
            commands::search_assignable_users,
            commands::open_external_url,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
