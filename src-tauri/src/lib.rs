#[cfg(any(windows, target_os = "macos"))]
mod cursor;
#[cfg(any(target_os = "macos", test))]
mod instance_lock;
#[cfg(target_os = "macos")]
mod mac_surface;
#[cfg(any(windows, target_os = "macos", test))]
mod placement;
#[cfg(any(windows, target_os = "macos"))]
#[cfg_attr(target_os = "macos", path = "single_instance_macos.rs")]
mod single_instance;

// Virtual macOS can report a fully populated WebGL buffer but never present
// that layer in a transparent window. Read the OS's one-bit virtualization
// hint once for both webviews. Physical Macs keep the hardware renderer.
#[cfg(target_os = "macos")]
fn prefers_software_3d() -> bool {
    let mut flag: libc::c_int = 0;
    let mut size = std::mem::size_of_val(&flag);
    // SAFETY: the name is NUL terminated, the output buffer is exactly
    // `size` bytes and the null new-value pointer makes this a read only.
    let status = unsafe {
        libc::sysctlbyname(
            c"kern.hv_vmm_present".as_ptr(),
            std::ptr::addr_of_mut!(flag).cast(),
            &mut size,
            std::ptr::null_mut(),
            0,
        )
    };
    status == 0 && size == std::mem::size_of_val(&flag) && flag == 1
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let context = tauri::generate_context!();
    // Decide before Tauri creates any window or reads the shared timer state.
    #[cfg(any(windows, target_os = "macos"))]
    let Some(_instance) = single_instance::claim_or_show(context.config())
        .expect("could not check for a running TomatoBuddy")
    else {
        return;
    };

    let builder = tauri::Builder::default();
    #[cfg(target_os = "macos")]
    let builder = if prefers_software_3d() {
        builder
            .append_invoke_initialization_script("\n;window.__TOMATO_BUDDY_SOFTWARE_3D__ = true;\n")
            .on_page_load(mac_surface::page_loaded)
    } else {
        builder
    };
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
    #[cfg(target_os = "macos")]
    single_instance::run(builder.build(context).expect("error building TomatoBuddy"));
    #[cfg(not(target_os = "macos"))]
    builder
        .run(context)
        .expect("error while running TomatoBuddy");
}
