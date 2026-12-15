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

#[cfg(debug_assertions)]
fn add_dev_badge(icon: &tauri::image::Image<'_>) -> tauri::image::Image<'static> {
    let w = icon.width();
    let h = icon.height();
    let mut rgba = icon.rgba().to_vec();

    let scale = ((w as f32) / 16.0).round().max(1.0) as u32;
    let pad_y = (scale / 2).max(1);
    let margin = (w / 32).max(1);
    let text_w = 11 * scale;
    let text_h = 5 * scale;
    let badge_h = text_h + pad_y * 2;

    if w >= text_w + 2 && h >= badge_h + 2 {
        let bx0 = margin.min((w - text_w) / 2);
        let bx1 = w - bx0;
        let by1 = h.saturating_sub(margin);
        let by0 = by1.saturating_sub(badge_h);

        let set_px = |buf: &mut [u8], x: u32, y: u32, color: [u8; 4]| {
            if x < w && y < h {
                let idx = ((y * w + x) * 4) as usize;
                if idx + 3 < buf.len() {
                    buf[idx..idx + 4].copy_from_slice(&color);
                }
            }
        };

        // Draw badge background (#EA580C) with 1px top highlight/border (#9A3412)
        for y in by0..by1 {
            for x in bx0..bx1 {
                let color = if y == by0 {
                    [154, 52, 18, 255]
                } else {
                    [234, 88, 12, 255]
                };
                set_px(&mut rgba, x, y, color);
            }
        }

        // 3x5 bitmap glyphs for "DEV"
        const GLYPHS: [[u8; 5]; 3] = [
            [0b110, 0b101, 0b101, 0b101, 0b110], // D
            [0b111, 0b100, 0b110, 0b100, 0b111], // E
            [0b101, 0b101, 0b101, 0b101, 0b010], // V
        ];

        let tx0 = (w - text_w) / 2;
        let ty0 = by0 + pad_y;

        for (gi, glyph) in GLYPHS.iter().enumerate() {
            let gx0 = tx0 + (gi as u32) * 4 * scale;
            for (row, &bits) in glyph.iter().enumerate() {
                for col in 0..3u32 {
                    if (bits >> (2 - col)) & 1 == 1 {
                        for sy in 0..scale {
                            for sx in 0..scale {
                                set_px(
                                    &mut rgba,
                                    gx0 + col * scale + sx,
                                    ty0 + (row as u32) * scale + sy,
                                    [255, 255, 255, 255],
                                );
                            }
                        }
                    }
                }
            }
        }
    }

    tauri::image::Image::new_owned(rgba, w, h)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let client = Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .expect("Failed to build reqwest client");

    let builder = tauri::Builder::default().plugin(tauri_plugin_single_instance::init(
        |app, _args, _cwd| {
            show_main_window(app);
        },
    ));

    builder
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
            #[cfg(debug_assertions)]
            let app_icon = app.default_window_icon().map(add_dev_badge);
            #[cfg(not(debug_assertions))]
            let app_icon = app.default_window_icon().cloned();

            if cfg!(debug_assertions) {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.set_title(app_label);
                    if let Some(ref icon) = app_icon {
                        let _ = window.set_icon(icon.clone());
                    }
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

            if let Some(icon) = app_icon {
                tray_builder = tray_builder.icon(icon);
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
            commands::fetch_sprint_issues,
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
