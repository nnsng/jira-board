mod commands;
mod config;
mod error;
mod jira_client;

use commands::HttpState;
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

#[cfg(target_os = "macos")]
fn build_macos_template_tray_icon() -> tauri::image::Image<'static> {
    // 36x36 (@2x for 18pt macOS menu bar) monochrome alpha mask with 4x4 supersampling.
    const SIZE: usize = 36;
    const SUB: usize = 4;
    let mut rgba = vec![0u8; SIZE * SIZE * 4];

    fn in_rounded_rect(x: f32, y: f32, rx0: f32, ry0: f32, w: f32, h: f32, r: f32) -> bool {
        if x < rx0 || x > rx0 + w || y < ry0 || y > ry0 + h {
            return false;
        }
        let r = r.min(w * 0.5).min(h * 0.5);
        let cx = x.clamp(rx0 + r, rx0 + w - r);
        let cy = y.clamp(ry0 + r, ry0 + h - r);
        let dx = x - cx;
        let dy = y - cy;
        dx * dx + dy * dy <= r * r
    }

    for py in 0..SIZE {
        for px in 0..SIZE {
            let mut hits = 0u32;
            for sy in 0..SUB {
                for sx in 0..SUB {
                    let x = px as f32 + (sx as f32 + 0.5) / SUB as f32;
                    let y = py as f32 + (sy as f32 + 0.5) / SUB as f32;

                    // Outer rounded square (4..32, radius 6) with 3 board bars cut out.
                    let in_outer = in_rounded_rect(x, y, 4.0, 4.0, 28.0, 28.0, 6.0);
                    let in_bar1 = in_rounded_rect(x, y, 8.5, 9.5, 5.2, 17.0, 1.4);
                    let in_bar2 = in_rounded_rect(x, y, 15.4, 9.5, 5.2, 12.2, 1.4);
                    let in_bar3 = in_rounded_rect(x, y, 22.3, 9.5, 5.2, 7.8, 1.4);

                    let mut solid = in_outer && !in_bar1 && !in_bar2 && !in_bar3;
                    if cfg!(debug_assertions) {
                        // Bottom-right "D" badge (with transparent cutout) to distinguish dev builds.
                        let in_cutout = in_rounded_rect(x, y, 20.8, 19.3, 14.4, 16.4, 4.0);
                        if in_cutout {
                            let in_d_outer = ((23.0..=28.0).contains(&x)
                                && (21.5..=33.5).contains(&y))
                                || in_rounded_rect(x, y, 23.0, 21.5, 10.0, 12.0, 5.0);
                            let in_d_hole = ((25.5..=28.0).contains(&x)
                                && (24.0..=31.0).contains(&y))
                                || in_rounded_rect(x, y, 25.5, 24.0, 5.0, 7.0, 2.4);
                            solid = in_d_outer && !in_d_hole;
                        }
                    }

                    if solid {
                        hits += 1;
                    }
                }
            }
            let alpha = ((hits * 255) / (SUB * SUB) as u32) as u8;
            let idx = (py * SIZE + px) * 4;
            rgba[idx] = 0;
            rgba[idx + 1] = 0;
            rgba[idx + 2] = 0;
            rgba[idx + 3] = alpha;
        }
    }

    tauri::image::Image::new_owned(rgba, SIZE as u32, SIZE as u32)
}

#[cfg(all(target_os = "macos", debug_assertions))]
fn set_macos_dock_icon(icon: &tauri::image::Image<'_>) {
    use objc2::{AnyThread, MainThreadMarker};
    use objc2_app_kit::{NSApplication, NSBitmapImageRep, NSCalibratedRGBColorSpace, NSImage};
    use objc2_foundation::NSSize;

    let Some(mtm) = MainThreadMarker::new() else {
        return;
    };
    let w = icon.width() as isize;
    let h = icon.height() as isize;
    let src = icon.rgba();

    unsafe {
        if let Some(rep) = NSBitmapImageRep::initWithBitmapDataPlanes_pixelsWide_pixelsHigh_bitsPerSample_samplesPerPixel_hasAlpha_isPlanar_colorSpaceName_bytesPerRow_bitsPerPixel(
            NSBitmapImageRep::alloc(),
            std::ptr::null_mut(),
            w,
            h,
            8,
            4,
            true,
            false,
            NSCalibratedRGBColorSpace,
            w * 4,
            32,
        ) {
            let dst_ptr = rep.bitmapData();
            if !dst_ptr.is_null() {
                std::ptr::copy_nonoverlapping(src.as_ptr(), dst_ptr, src.len());
                let ns_image =
                    NSImage::initWithSize(NSImage::alloc(), NSSize::new(w as f64, h as f64));
                ns_image.addRepresentation(&rep);
                NSApplication::sharedApplication(mtm).setApplicationIconImage(Some(&ns_image));
            }
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder =
        tauri::Builder::default().plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app);
        }));

    builder
        .manage(HttpState::new().expect("Failed to build reqwest client"))
        .setup(|app| {
            let app_label = if cfg!(debug_assertions) {
                "JiraBoard [DEV]"
            } else {
                "JiraBoard"
            };
            let open_item =
                MenuItem::with_id(app, "open", format!("Open {app_label}"), true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_item, &quit_item])?;
            #[cfg(debug_assertions)]
            let app_icon = app.default_window_icon().map(add_dev_badge);
            #[cfg(not(debug_assertions))]
            let app_icon = app.default_window_icon().cloned();

            #[cfg(target_os = "macos")]
            if let Some(window) = app.get_webview_window("main") {
                let _ = window_vibrancy::apply_vibrancy(
                    &window,
                    window_vibrancy::NSVisualEffectMaterial::Sidebar,
                    None,
                    None,
                );
                if let Ok(ns_win_ptr) = window.ns_window() {
                    use objc2::{MainThreadMarker, MainThreadOnly};
                    use objc2_app_kit::{NSToolbar, NSWindow, NSWindowToolbarStyle};
                    use objc2_foundation::NSString;

                    unsafe {
                        if let Some(mtm) = MainThreadMarker::new() {
                            let ns_window = &*(ns_win_ptr as *const NSWindow);
                            let toolbar_id = NSString::from_str("main-toolbar");
                            let toolbar =
                                NSToolbar::initWithIdentifier(NSToolbar::alloc(mtm), &toolbar_id);
                            ns_window.setToolbar(Some(&toolbar));
                            ns_window.setToolbarStyle(NSWindowToolbarStyle::Unified);

                            #[cfg(debug_assertions)]
                            if let Some(ref icon) = app_icon {
                                set_macos_dock_icon(icon);
                            }
                        }
                    }
                }
            }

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

            #[cfg(target_os = "macos")]
            {
                tray_builder = tray_builder.icon_templated(build_macos_template_tray_icon());
            }
            #[cfg(not(target_os = "macos"))]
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
            commands::get_saved_config,
            commands::save_config,
            commands::test_connection,
            commands::fetch_project_bootstrap,
            commands::fetch_project_backlog,
            commands::fetch_sprint_issues,
            commands::get_issue_transitions,
            commands::transition_issue,
            commands::fetch_avatar,
            commands::fetch_attachment_text,
            commands::save_attachment,
            commands::upload_attachment,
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
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            #[cfg(all(target_os = "macos", debug_assertions))]
            if let tauri::RunEvent::Ready = event {
                if let Some(icon) = app.default_window_icon().map(add_dev_badge) {
                    set_macos_dock_icon(&icon);
                }
            }
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen {
                has_visible_windows: false,
                ..
            } = event
            {
                show_main_window(app);
            }
            let _ = (app, event);
        });
}
