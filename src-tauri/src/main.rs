#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::PathBuf;
use tauri::webview::NewWindowResponse;
use tauri::{Manager, WebviewWindowBuilder};
use tauri_plugin_window_state::StateFlags;

mod images;
mod opened;
mod recents;
mod spelling;
mod theme;
mod updates;

struct AppData(PathBuf);

fn main() {
    let builder = tauri::Builder::default();
    #[cfg(windows)]
    let builder = builder.plugin(
        tauri_plugin_snap_layout::init()
            .button_id("window-maximize")
            .build(),
    );
    builder
        .manage(opened::Pending::default())
        .invoke_handler(tauri::generate_handler![
            spelling::misspellings,
            spelling::suggestions,
            theme::set_shell_theme,
            recents::recent_history,
            recents::restore_recent_access,
            opened::take_opened_files,
            updates::is_portable,
            updates::restart
        ])
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .register_asynchronous_uri_scheme_protocol("ink-image", |_, request, responder| {
            tauri::async_runtime::spawn_blocking(move || {
                responder.respond(images::read(request.uri().path()))
            });
        })
        .setup(|app| {
            let config = &app.config().app.windows[0];
            let dev_url = app.config().build.dev_url.clone();
            let window = WebviewWindowBuilder::from_config(app, config)?;
            #[cfg(windows)]
            let window = window.decorations(false);
            let resources = app.path().resource_dir()?;
            let portable = cfg!(windows) && resources.join("portable").is_file();
            // An installed copy keeps one window. Portable copies have separate profiles
            // and must not hand their files to it. macOS does this by itself.
            #[cfg(not(target_os = "macos"))]
            if !portable && !cfg!(dev) {
                app.handle()
                    .plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
                        let args = args.into_iter().map(Into::into);
                        opened::receive(app, opened::from_args(args, cwd.as_ref()));
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.unminimize();
                            let _ = window.set_focus();
                        }
                    }))?;
            }
            let cwd = std::env::current_dir().unwrap_or_default();
            opened::receive(app.handle(), opened::from_args(std::env::args_os(), &cwd));
            let data = if portable {
                resources.join("data")
            } else {
                app.path().app_data_dir()?
            };
            let window = if portable {
                window.data_directory(data.join("webview"))
            } else {
                window
            };
            // Keep the portable profile's window state beside its other data.
            app.handle().plugin(
                tauri_plugin_window_state::Builder::default()
                    .with_state_flags(StateFlags::SIZE | StateFlags::MAXIMIZED)
                    .with_filename(data.join("window-state.json").to_string_lossy())
                    .build(),
            )?;
            app.manage(AppData(data));
            app.manage(updates::Portable(portable));
            recents::protect_storage(app.handle())?;
            window
                .on_navigation(move |url| {
                    let local = url.port().is_none()
                        && matches!(
                            (url.scheme(), url.host_str()),
                            ("tauri", Some("localhost"))
                                | ("http" | "https", Some("tauri.localhost"))
                        );
                    local
                        || (cfg!(dev)
                            && dev_url
                                .as_ref()
                                .is_some_and(|dev| dev.origin() == url.origin()))
                })
                .on_new_window(|_, _| NewWindowResponse::Deny)
                .build()?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("failed to run Inkwell")
        .run(|_app, _event| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Opened { urls } = _event {
                let paths = urls.iter().filter_map(|url| url.to_file_path().ok());
                opened::receive(_app, paths.collect());
            }
        });
}
