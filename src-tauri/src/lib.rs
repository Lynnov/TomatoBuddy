#[cfg(any(windows, target_os = "macos"))]
mod cursor;
#[cfg(any(windows, target_os = "macos", test))]
mod placement;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(any(windows, target_os = "macos"))]
    let builder = builder
        .manage(cursor::CursorSize::default())
        .invoke_handler(tauri::generate_handler![
            cursor::set_cursor_buddy,
            cursor::watch_cursor
        ])
        .on_window_event(|window, event| {
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                use tauri::Manager;
                if let Some(buddy) = window.get_webview_window("cursor") {
                    let _ = buddy.destroy();
                }
            }
        });
    builder
        .run(tauri::generate_context!())
        .expect("error while running TomatoBuddy");
}
