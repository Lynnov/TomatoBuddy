//! On macOS 27 virtual displays, WebKit can render its page but lose the
//! entire remote layer in WindowServer. Present that page through AppKit.
//! Everything stays on the main run loop, in memory, in our own window.
use block2::RcBlock;
use objc2::{
    define_class, msg_send,
    rc::{Retained, Weak},
    runtime::NSObjectProtocol,
    sel, ClassType, DefinedClass, MainThreadMarker, MainThreadOnly,
};
use objc2_app_kit::{
    NSAutoresizingMaskOptions, NSImage, NSImageScaling, NSImageView, NSView, NSWindowOcclusionState,
};
use objc2_foundation::{NSError, NSPoint, NSProcessInfo, NSTimer};
use objc2_web_kit::{WKSnapshotConfiguration, WKWebView};
use std::cell::Cell;

struct State {
    web: Weak<WKWebView>,
    busy: Cell<bool>,
    options: Retained<WKSnapshotConfiguration>,
}

define_class!(
    #[unsafe(super(NSImageView))]
    #[thread_kind = MainThreadOnly]
    #[name = "TomatoBuddySoftwareSurface"]
    #[ivars = State]
    struct Surface;

    impl Surface {
        // Keep pointer and keyboard interactions on the live web view underneath.
        #[unsafe(method_id(hitTest:))]
        fn hit_test(&self, _point: NSPoint) -> Option<Retained<NSView>> { None }

        #[unsafe(method(refreshPage:))]
        fn refresh_page(&self, timer: &NSTimer) {
            let state = self.ivars();
            let (Some(web), Some(window)) = (state.web.load(), self.window()) else {
                timer.invalidate();
                return;
            };
            if !window.occlusionState().contains(NSWindowOcclusionState::Visible)
                || web.isHiddenOrHasHiddenAncestor()
                || state.busy.replace(true)
            {
                return;
            }
            let target = Weak::new(self);
            let finish = RcBlock::new(move |image: *mut NSImage, _error: *mut NSError| {
                if let Some(surface) = target.load() {
                    surface.ivars().busy.set(false);
                    // SAFETY: WebKit provides a nullable NSImage on the main
                    // thread, and the image view retains it during this call.
                    if let Some(frame) = unsafe { image.as_ref() } {
                        surface.setImage(Some(frame));
                    }
                }
            });
            // SAFETY: snapshots are asynchronous, target only this WKWebView,
            // and are serialized by the busy flag. WebKit copies the block.
            unsafe {
                web.takeSnapshotWithConfiguration_completionHandler(Some(&state.options), &finish);
            }
        }
    }
);

fn needs_virtual_surface() -> bool {
    NSProcessInfo::processInfo()
        .operatingSystemVersion()
        .majorVersion
        >= 27
}

fn attach(web: &WKWebView, mtm: MainThreadMarker) {
    // SAFETY: the view is owned by the caller throughout this main thread call.
    let Some(host) = (unsafe { web.superview() }) else {
        return;
    };
    if host
        .subviews()
        .iter()
        .any(|child| child.isKindOfClass(Surface::class()))
    {
        return;
    }
    // SAFETY: allocate a concrete WKSnapshotConfiguration on the main
    // thread. Avoid waiting for display updates on the stalled compositor.
    let options = unsafe {
        let opt = WKSnapshotConfiguration::new(mtm);
        opt.setAfterScreenUpdates(false);
        opt
    };
    let allocated = Surface::alloc(mtm).set_ivars(State {
        web: Weak::new(web),
        busy: Cell::new(false),
        options,
    });
    // SAFETY: initialize NSImageView with its designated NSView initializer.
    let surface: Retained<Surface> =
        unsafe { msg_send![super(allocated), initWithFrame: web.frame()] };
    surface.setImageScaling(NSImageScaling::ScaleAxesIndependently);
    surface.setAutoresizingMask(
        NSAutoresizingMaskOptions::ViewWidthSizable | NSAutoresizingMaskOptions::ViewHeightSizable,
    );
    host.addSubview(&surface);
    // SAFETY: refreshPage: is the single NSTimer argument method above.
    // The main run loop owns the timer until one of the views is removed.
    unsafe {
        NSTimer::scheduledTimerWithTimeInterval_target_selector_userInfo_repeats(
            1.0 / 24.0,
            &surface,
            sel!(refreshPage:),
            None,
            true,
        );
    }
}

// Registered only when the OS reports a virtual machine. Physical Macs
// and other OS versions never start this timer.
pub fn page_loaded(view: &tauri::Webview, payload: &tauri::webview::PageLoadPayload<'_>) {
    if !matches!(payload.event(), tauri::webview::PageLoadEvent::Finished)
        || !matches!(view.label(), "main" | "cursor")
        || !needs_virtual_surface()
    {
        return;
    }
    let _ = view.with_webview(|platform| {
        let Some(mtm) = MainThreadMarker::new() else {
            return;
        };
        // SAFETY: with_webview hands out the backing WKWebView for the
        // duration of this callback on the main thread. Only a weak
        // reference is kept after the callback.
        if let Some(web) = unsafe { platform.inner().cast::<WKWebView>().as_ref() } {
            attach(web, mtm);
        }
    });
}
