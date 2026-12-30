use std::{
    io,
    os::windows::io::{FromRawHandle, OwnedHandle},
    ptr, thread,
    time::Duration,
};
use windows_sys::Win32::{
    Foundation::{GetLastError, ERROR_ALREADY_EXISTS},
    System::Threading::CreateMutexW,
    UI::WindowsAndMessaging::{
        FindWindowW, IsIconic, IsWindowVisible, SetForegroundWindow, ShowWindowAsync, SW_RESTORE,
        SW_SHOW,
    },
};

// The kernel keeps the name alive while the first process holds its handle.
// It is scoped to this Windows session and independent of the executable path.
fn try_claim(class: &str) -> io::Result<Option<OwnedHandle>> {
    let name: Vec<u16> = format!("Local\\{class}\0").encode_utf16().collect();
    // SAFETY: default security, no initial ownership, live NUL-terminated name.
    let raw = unsafe { CreateMutexW(ptr::null(), 0, name.as_ptr()) };
    if raw.is_null() {
        return Err(io::Error::last_os_error());
    }
    // SAFETY: read this thread's last error before making another Windows call.
    let existing = unsafe { GetLastError() } == ERROR_ALREADY_EXISTS;
    // SAFETY: CreateMutexW returned one new, non-null handle, even on a repeat.
    let handle = unsafe { OwnedHandle::from_raw_handle(raw) };
    Ok((!existing).then_some(handle))
}

pub(super) fn claim_or_show(config: &tauri::Config) -> io::Result<Option<OwnedHandle>> {
    let class = config
        .app
        .windows
        .iter()
        .find(|window| window.label == "main")
        .and_then(|window| window.window_classname.as_deref())
        .expect("the timer needs its own window class");
    if let Some(handle) = try_claim(class)? {
        return Ok(Some(handle));
    }

    // A double-click can arrive before the first process creates its window.
    // Only the second process waits. Never start another webview on timeout.
    let class: Vec<u16> = class.encode_utf16().chain([0]).collect();
    for _ in 0..40 {
        // SAFETY: the class is NUL-terminated. Only the main timer uses it.
        let window = unsafe { FindWindowW(class.as_ptr(), ptr::null()) };
        if !window.is_null() {
            // SAFETY: these calls accept a top-level HWND, and can harmlessly
            // fail if the user closes that window during activation.
            unsafe {
                if IsIconic(window) != 0 {
                    ShowWindowAsync(window, SW_RESTORE);
                } else if IsWindowVisible(window) == 0 {
                    ShowWindowAsync(window, SW_SHOW);
                }
                SetForegroundWindow(window);
            }
            break;
        }
        thread::sleep(Duration::from_millis(25));
    }
    Ok(None)
}

#[cfg(test)]
mod tests {
    use super::try_claim;

    #[test]
    fn only_one_launcher_wins_and_a_later_launch_can_restart() {
        // Use a separate name so tests cannot activate or block a real timer.
        let class = format!("com.tomatobuddy.desktop.test.{}", std::process::id());
        let handles = std::thread::scope(|scope| {
            let launches: Vec<_> = (0..8)
                .map(|_| scope.spawn(|| try_claim(&class).unwrap()))
                .collect();
            launches
                .into_iter()
                .filter_map(|t| t.join().unwrap())
                .collect::<Vec<_>>()
        });
        assert_eq!(handles.len(), 1);
        assert!(try_claim(&class).unwrap().is_none());
        drop(handles);
        assert!(try_claim(&class).unwrap().is_some());
    }
}
