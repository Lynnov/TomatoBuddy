fn main() {
    // macOS 13+ exposes CGDisplayCreateUUIDFromDisplayID via ColorSync.
    // A hard import from CoreGraphics aborts before the first window opens.
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        println!("cargo:rustc-link-lib=framework=ColorSync");
    }
    tauri_build::build()
}
