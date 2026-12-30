use crate::placement::{place_axis, CURSOR_SIZES};
use serde::Serialize;
use std::{
    sync::{
        atomic::{AtomicBool, AtomicI32, Ordering},
        Arc,
    },
    thread,
    time::{Duration, Instant},
};
#[cfg(target_os = "macos")]
use tauri::LogicalPosition as ScreenPosition;
#[cfg(windows)]
use tauri::PhysicalPosition as ScreenPosition;
use tauri::{
    ipc::Channel, LogicalSize, Manager, Monitor, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
    WindowEvent,
};
#[cfg(windows)]
use windows_sys::Win32::{
    Foundation::POINT,
    UI::{
        Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON, VK_MBUTTON, VK_RBUTTON},
        WindowsAndMessaging::GetCursorPos,
    },
};

#[derive(Default)]
pub struct CursorSize(AtomicI32);

#[tauri::command]
pub async fn set_cursor_buddy(
    window: WebviewWindow,
    enabled: bool,
    size: i32,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Only the timer can toggle the companion".into());
    }
    if !CURSOR_SIZES.contains(&size) {
        return Err("Unsupported companion size".into());
    }
    let side = size as f64;
    let current = window.state::<CursorSize>();
    if let Some(buddy) = window.get_webview_window("cursor") {
        if !enabled {
            buddy.destroy().map_err(|e| e.to_string())?;
        } else if size != current.0.load(Ordering::Relaxed) {
            buddy
                .set_size(LogicalSize::new(side, side))
                .map_err(|e| e.to_string())?;
            current.0.store(size, Ordering::Relaxed);
        }
    } else if enabled {
        current.0.store(size, Ordering::Relaxed);
        // Never show an interactive overlay, even briefly during startup.
        let builder = WebviewWindowBuilder::new(
            window.app_handle(),
            "cursor",
            WebviewUrl::App("index.html?cursor".into()),
        )
        .title("TomatoBuddy · 跟随伙伴")
        .inner_size(side, side)
        .resizable(false)
        .decorations(false)
        .shadow(false)
        .transparent(true)
        .skip_taskbar(true)
        .always_on_top(true)
        .focusable(false)
        .focused(false)
        .visible(false);
        #[cfg(target_os = "macos")]
        let builder = builder.visible_on_all_workspaces(true);
        let _created = builder.build().map_err(|e| e.to_string())?;
        // Win32 may clamp the initial client width to its default window
        // minimum. Size the hidden surface before the first pointer sample
        // (which can be delayed while the input desktop is unavailable).
        #[cfg(windows)]
        if let Err(error) = _created.set_size(LogicalSize::new(side, side)) {
            let _ = _created.destroy();
            return Err(error.to_string());
        }
    }
    Ok(())
}

#[derive(Clone, Serialize)]
pub struct Motion {
    dx: i32,
    dy: i32,
    buttons: u8,
}

#[cfg(windows)]
fn sample() -> Option<(i32, i32, u8)> {
    let mut point = POINT::default();
    // SAFETY: valid stack output, and only the three mouse button constants.
    // No hooks or input injection. Absolute positions stay on this thread.
    unsafe {
        if GetCursorPos(&mut point) == 0 {
            return None;
        }
        let pressed = |key: u16| (GetAsyncKeyState(key as i32) < 0) as u8;
        let buttons = pressed(VK_LBUTTON) | pressed(VK_RBUTTON) << 1 | pressed(VK_MBUTTON) << 2;
        Some((point.x, point.y, buttons))
    }
}

#[cfg(target_os = "macos")]
fn sample() -> Option<(i32, i32, u8)> {
    use objc2_core_graphics::{CGEvent, CGEventSource, CGEventSourceStateID, CGMouseButton};
    let event = CGEvent::new(None)?;
    let point = CGEvent::location(Some(&event));
    let pressed = |button| {
        CGEventSource::button_state(CGEventSourceStateID::CombinedSessionState, button) as u8
    };
    let buttons = pressed(CGMouseButton::Left)
        | pressed(CGMouseButton::Right) << 1
        | pressed(CGMouseButton::Center) << 2;
    Some((point.x.floor() as i32, point.y.floor() as i32, buttons))
}

// Quartz reports points, even on Retina displays. Win32 reports physical pixels.
struct Screen {
    left: i32,
    top: i32,
    width: i32,
    height: i32,
    units_per_point: f64,
}

impl From<Monitor> for Screen {
    fn from(m: Monitor) -> Self {
        let scale = m.scale_factor();
        #[cfg(windows)]
        let (origin, size, units_per_point) = (*m.position(), *m.size(), scale);
        #[cfg(target_os = "macos")]
        let (origin, size, units_per_point) = (
            m.position().to_logical::<i32>(scale),
            m.size().to_logical::<u32>(scale),
            1.0,
        );
        Self {
            left: origin.x,
            top: origin.y,
            width: size.width as i32,
            height: size.height as i32,
            units_per_point,
        }
    }
}

impl Screen {
    fn contains(&self, x: i32, y: i32) -> bool {
        (self.left..self.left + self.width).contains(&x)
            && (self.top..self.top + self.height).contains(&y)
    }
}

fn track(
    window: WebviewWindow,
    motion: Channel<Motion>,
    stopped: Arc<AtomicBool>,
) -> tauri::Result<()> {
    let mut previous = None;
    let mut monitor: Option<Screen> = None;
    let mut refresh = Instant::now();
    let cursor_size = window.state::<CursorSize>();
    let mut placed_size = 0;
    while !stopped.load(Ordering::Relaxed) {
        if let Some((x, y, buttons)) = sample() {
            let (old_x, old_y, _) = previous.unwrap_or((x, y, 0));
            let refresh_screen =
                Instant::now() >= refresh || !monitor.as_ref().is_some_and(|m| m.contains(x, y));
            if refresh_screen {
                monitor = window
                    .monitor_from_point(x as f64, y as f64)?
                    .map(Screen::from);
                refresh = Instant::now() + Duration::from_secs(2);
            }
            if let Some(m) = monitor.as_ref() {
                let scale = m.units_per_point;
                let logical = |v: i32| (v as f64 / scale).round() as i32;
                let side = cursor_size.0.load(Ordering::Relaxed);
                if refresh_screen || side != placed_size || (x, y) != (old_x, old_y) {
                    let size = (side as f64 * scale).round() as i32;
                    let gap = (14.0 * scale).round() as i32;
                    let left = place_axis(x, m.left, m.width, size, gap);
                    let top = place_axis(y, m.top, m.height, size, gap);
                    window.set_position(ScreenPosition::new(left, top))?;
                    if placed_size == 0 {
                        // Win32 can widen a newly created window to its default
                        // minimum. Apply the monitor-scaled square before showing it.
                        #[cfg(windows)]
                        window.set_size(tauri::PhysicalSize::new(size as u32, size as u32))?;
                        window.show()?;
                    }
                    placed_size = side;
                }
                if previous != Some((x, y, buttons)) {
                    motion.send(Motion {
                        dx: logical(x - old_x),
                        dy: logical(y - old_y),
                        buttons,
                    })?;
                    previous = Some((x, y, buttons));
                }
            }
        }
        thread::sleep(Duration::from_millis(16));
    }
    Ok(())
}

#[tauri::command]
pub fn watch_cursor(window: WebviewWindow, motion: Channel<Motion>) -> Result<(), String> {
    if window.label() != "cursor" {
        return Err("Only the companion can listen".into());
    }
    window
        .set_ignore_cursor_events(true)
        .map_err(|e| e.to_string())?;
    let stopped = Arc::new(AtomicBool::new(false));
    let flag = Arc::clone(&stopped);
    window.on_window_event(move |event| {
        if matches!(event, WindowEvent::Destroyed) {
            flag.store(true, Ordering::Relaxed);
        }
    });
    thread::spawn(move || {
        if track(window.clone(), motion, stopped).is_err() {
            let _ = window.destroy();
        }
    });
    Ok(())
}
