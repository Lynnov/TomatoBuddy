use objc2::{
    define_class, msg_send,
    rc::{autoreleasepool, Retained},
    runtime::NSObject,
    sel, DefinedClass, MainThreadMarker, MainThreadOnly,
};
use objc2_foundation::{
    NSDistributedNotificationCenter, NSNotification, NSNotificationSuspensionBehavior, NSString,
};
use std::{fs, io};
use tauri::{AppHandle, Manager, RunEvent};

fn notification_name(config: &tauri::Config) -> Retained<NSString> {
    NSString::from_str(&format!("{}.showTimer", config.identifier))
}

// Finder normally reopens the existing app. A copied .app, "open -n" or a
// direct executable launch can start a real second process instead.
pub(super) fn claim_or_show(config: &tauri::Config) -> io::Result<Option<fs::File>> {
    let dir = std::env::home_dir()
        .ok_or_else(|| io::Error::other("missing macOS home directory"))?
        .join("Library/Application Support")
        .join(&config.identifier);
    fs::create_dir_all(&dir)?;
    crate::instance_lock::claim_or_notify(&dir.join("timer.lock"), || {
        // No AppKit event loop in the second process. Send only a wake-up,
        // including when the original application is hidden with Cmd-H.
        autoreleasepool(|_| {
            // SAFETY: NSString is live for the call and both optional payloads
            // are nil. Never forward command-line arguments or timer data.
            unsafe {
                NSDistributedNotificationCenter::defaultCenter()
                    .postNotificationName_object_userInfo_deliverImmediately(
                        &notification_name(config),
                        None,
                        None,
                        true,
                    );
            }
        });
    })
}

fn show_timer(app: &AppHandle) {
    // The cursor companion can be visible even if the timer is minimized.
    // Both full and mini mode live in this same webview.
    if let Some(timer) = app.get_webview_window("main") {
        let _ = app.show();
        let _ = timer.unminimize();
        let _ = timer.show();
        let _ = timer.set_focus();
    }
}

define_class!(
    #[unsafe(super(NSObject))]
    #[thread_kind = MainThreadOnly]
    #[name = "TomatoBuddyReopenObserver"]
    #[ivars = AppHandle]
    struct ReopenObserver;

    impl ReopenObserver {
        #[unsafe(method(showTimer:))]
        fn show(&self, _notification: &NSNotification) {
            show_timer(self.ivars());
        }
    }
);

pub(super) fn run(app: tauri::App) {
    let main = MainThreadMarker::new().expect("run TomatoBuddy on the macOS main thread");
    let allocated = ReopenObserver::alloc(main).set_ivars(app.handle().clone());
    // SAFETY: NSObject's designated initializer for our concrete subclass.
    let observer: Retained<ReopenObserver> = unsafe { msg_send![super(allocated), init] };
    let center = NSDistributedNotificationCenter::defaultCenter();
    let name = notification_name(app.config());
    // SAFETY: showTimer: takes one NSNotification on the main run loop.
    // Keep the observer alive until the application finishes running.
    unsafe {
        center.addObserver_selector_name_object_suspensionBehavior(
            &observer,
            sel!(showTimer:),
            Some(&name),
            None,
            NSNotificationSuspensionBehavior::DeliverImmediately,
        );
    }
    app.run(|app, event| {
        if matches!(event, RunEvent::Reopen { .. }) {
            show_timer(app);
        }
    });
    // SAFETY: unregister the same live observer if the event loop returns.
    unsafe { center.removeObserver_name_object(&observer, Some(&name), None) };
}
