mod db;
mod error;
mod features;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // NVIDIA + Wayland では WebKitGTK の DMA-BUF レンダラーが
    // プロトコルエラー(Error 71)で落ちるため無効化する。
    // 外から明示的に設定されている場合はそちらを優先する。
    if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            let db = db::init(&data_dir)?;
            app.manage(db);
            app.manage(features::clipboard::WatcherStatus(std::sync::Mutex::new(
                None,
            )));
            app.manage(features::clipboard::ClipboardWriter(std::sync::Mutex::new(
                None,
            )));
            features::clipboard::start_watcher(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            features::notes::notes_list,
            features::notes::notes_create,
            features::notes::notes_update,
            features::notes::notes_delete,
            features::files::file_read_text,
            features::files::file_write_text,
            features::terminal::terminal_detect,
            features::terminal::terminal_open,
            features::terminal::terminal_recent_dirs,
            features::terminal::terminal_dir_remove,
            features::projects::projects_roots_list,
            features::projects::projects_roots_add,
            features::projects::projects_roots_remove,
            features::projects::projects_scan,
            features::projects::project_open_editor,
            features::git::git_status,
            features::api_tester::api_send,
            features::api_tester::api_history_list,
            features::api_tester::api_history_clear,
            features::api_tester::api_saved_list,
            features::api_tester::api_saved_create,
            features::api_tester::api_saved_delete,
            features::clipboard::clipboard_watcher_status,
            features::clipboard::clipboard_list,
            features::clipboard::clipboard_copy,
            features::clipboard::clipboard_pin,
            features::clipboard::clipboard_delete,
            features::clipboard::clipboard_clear,
            features::docker::docker_ping,
            features::docker::docker_containers,
            features::docker::docker_start,
            features::docker::docker_stop,
            features::docker::docker_restart,
            features::docker::docker_logs,
            features::docker::docker_images,
            features::search::search_text,
            features::search::search_files,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
