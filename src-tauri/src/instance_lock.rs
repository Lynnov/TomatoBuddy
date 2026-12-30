use std::{
    fs::{File, OpenOptions, TryLockError},
    io,
    path::Path,
};

// Keep the same inode across launches. The kernel releases the lock on exit
// (including crashes), so a leftover file never means the timer is running.
pub(super) fn claim_or_notify(path: &Path, notify: impl FnOnce()) -> io::Result<Option<File>> {
    let mut options = OpenOptions::new();
    options.read(true).write(true).create(true).truncate(false);
    #[cfg(target_os = "macos")]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600).custom_flags(libc::O_NOFOLLOW);
    }
    let file = options.open(path)?;
    match file.try_lock() {
        Ok(()) => Ok(Some(file)),
        Err(TryLockError::WouldBlock) => {
            notify();
            Ok(None)
        }
        Err(TryLockError::Error(error)) => Err(error),
    }
}

#[cfg(test)]
mod tests {
    use super::claim_or_notify;
    use std::{
        fs,
        sync::{
            atomic::{AtomicUsize, Ordering},
            Barrier,
        },
    };

    #[test]
    fn simultaneous_launches_wake_one_owner_and_allow_restart() {
        // Never touch the user's running timer or its Application Support files.
        let path =
            std::env::temp_dir().join(format!("tomatobuddy-test-{}.lock", std::process::id()));
        fs::write(&path, b"stale").unwrap();
        let barrier = Barrier::new(8);
        let notices = AtomicUsize::new(0);
        let owners = std::thread::scope(|scope| {
            let launches: Vec<_> = (0..8)
                .map(|_| {
                    scope.spawn(|| {
                        barrier.wait();
                        claim_or_notify(&path, || {
                            notices.fetch_add(1, Ordering::SeqCst);
                        })
                        .unwrap()
                    })
                })
                .collect();
            launches
                .into_iter()
                .filter_map(|t| t.join().unwrap())
                .collect::<Vec<_>>()
        });
        assert_eq!(owners.len(), 1);
        assert_eq!(notices.load(Ordering::SeqCst), 7);
        assert!(claim_or_notify(&path, || {}).unwrap().is_none());
        drop(owners);
        assert!(claim_or_notify(&path, || panic!("stale lock"))
            .unwrap()
            .is_some());
        assert_eq!(fs::read(&path).unwrap(), b"stale");
        fs::remove_file(path).unwrap();
    }

    #[test]
    fn an_io_error_is_not_a_running_timer() {
        let dir = std::env::temp_dir();
        assert!(claim_or_notify(&dir, || panic!("unexpected wake-up")).is_err());
    }
}
