//! Where the running app bundle lives, so Settings → Updates can tell before
//! downloading whether the updater can replace it, and prepare it when it can.
//!
//! On macOS tauri-plugin-updater replaces the running `.app` in place (the
//! bundle around `current_exe()`): it unpacks the new version into a temp
//! folder, moves the running app into another temp folder as a backup and
//! moves the new one into place, all with `rename`. The temp folders come from
//! `tempfile` (`tempfile::env::temp_dir()`, which is `std::env::temp_dir()`
//! unless overridden), and `rename` only works within one volume:
//!
//! * App on another volume (external disk, a second APFS volume): rename
//!   fails with "Cross-device link (os error 18)". Fixed here: the temp folder
//!   is moved next to the app with `tempfile::env::override_temp_dir`, so the
//!   update installs in place.
//! * App run from a disk image (the DMG it was downloaded in): the volume is
//!   read-only and goes away when ejected. It has to be installed first.
//! * App Translocation (opened from Downloads or a disk image without being
//!   moved to Applications in Finder): macOS runs a read-only copy under
//!   `/private/var/folders/…/AppTranslocation/`; replacing it would not touch
//!   the real app. It has to be moved to Applications and reopened.

use serde::Serialize;

#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Blocker {
    /// Running from a disk image (read-only volume): install it first.
    DiskImage,
    /// App Translocation: move it to Applications and reopen.
    Translocated,
    /// On another volume and its folder can't be used for the update.
    OtherVolume,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallLocation {
    /// The bundle that is running (a translocated copy when translocated).
    pub path: String,
    /// Where the bundle really is, when macOS runs a translocated copy.
    pub original_path: Option<String>,
    /// Why the updater can't replace the app, if it can't.
    pub blocker: Option<Blocker>,
    /// The updater can replace the app in place.
    pub updatable: bool,
}

/// What the checks found, platform-independent so it can be tested.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
#[derive(Debug, Clone, Copy, Default)]
struct Facts {
    translocated: bool,
    /// The bundle, or its original when translocated, is on a read-only volume
    /// or under /Volumes/ while translocated (a disk image).
    on_disk_image: bool,
    same_volume_as_temp: bool,
    /// A temp folder next to the app could be set up for the updater.
    staging_ready: bool,
}

#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn blocker(f: Facts) -> Option<Blocker> {
    if f.on_disk_image {
        Some(Blocker::DiskImage)
    } else if f.translocated {
        Some(Blocker::Translocated)
    } else if f.same_volume_as_temp || f.staging_ready {
        None
    } else {
        Some(Blocker::OtherVolume)
    }
}

/// The `.app` bundle that contains `exe`, or `exe` itself when there is none.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
fn bundle_of(exe: &std::path::Path) -> std::path::PathBuf {
    exe.ancestors()
        .find(|p| p.extension().is_some_and(|e| e == "app"))
        .map(|p| p.to_path_buf())
        .unwrap_or_else(|| exe.to_path_buf())
}

#[cfg(target_os = "macos")]
mod mac {
    use std::ffi::CString;
    use std::os::unix::ffi::OsStrExt;
    use std::os::unix::fs::MetadataExt;
    use std::path::{Path, PathBuf};
    use std::sync::OnceLock;

    use core_foundation::base::TCFType;
    use core_foundation::url::{CFURL, CFURLRef};

    fn cpath(p: &Path) -> Option<CString> {
        CString::new(p.as_os_str().as_bytes()).ok()
    }

    pub fn dev(p: &Path) -> Option<u64> {
        std::fs::metadata(p).ok().map(|m| m.dev())
    }

    pub fn read_only_volume(p: &Path) -> bool {
        let Some(c) = cpath(p) else { return false };
        let mut st: libc::statfs = unsafe { std::mem::zeroed() };
        if unsafe { libc::statfs(c.as_ptr(), &mut st) } != 0 {
            return false;
        }
        st.f_flags & (libc::MNT_RDONLY as u32) != 0
    }

    pub fn writable_dir(p: &Path) -> bool {
        cpath(p).is_some_and(|c| unsafe { libc::access(c.as_ptr(), libc::W_OK) } == 0)
    }

    /// The real location of a translocated bundle. Security.framework exports
    /// SecTranslocateCreateOriginalPathForURL (since 10.12) without a public
    /// header, so it is looked up at run time; None when it isn't there.
    pub fn original_of_translocated(p: &Path) -> Option<PathBuf> {
        type F = unsafe extern "C" fn(CFURLRef, *mut *const std::ffi::c_void) -> CFURLRef;
        let sym = unsafe { libc::dlsym(libc::RTLD_DEFAULT, c"SecTranslocateCreateOriginalPathForURL".as_ptr()) };
        if sym.is_null() {
            return None;
        }
        let f: F = unsafe { std::mem::transmute(sym) };
        let url = CFURL::from_path(p, true)?;
        let out = unsafe { f(url.as_concrete_TypeRef(), std::ptr::null_mut()) };
        if out.is_null() {
            return None;
        }
        unsafe { CFURL::wrap_under_create_rule(out) }.to_path()
    }

    static STAGING: OnceLock<Option<PathBuf>> = OnceLock::new();

    /// Points the updater's temp folders (tempfile::env::temp_dir) at a folder
    /// next to the app, on the same volume. Set once per process.
    pub fn stage_next_to(bundle: &Path) -> bool {
        STAGING
            .get_or_init(|| {
                let parent = bundle.parent()?;
                if !writable_dir(parent) {
                    return None;
                }
                let dir = parent.join(".PatchMan-update");
                std::fs::create_dir_all(&dir).ok()?;
                match tempfile::env::override_temp_dir(&dir) {
                    Ok(()) => Some(dir),
                    Err(existing) if existing == dir => Some(dir),
                    Err(_) => None,
                }
            })
            .is_some()
    }
}

#[cfg(target_os = "macos")]
fn locate() -> Result<InstallLocation, String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let bundle = bundle_of(&exe);
    let path = bundle.to_string_lossy().into_owned();
    let translocated = path.contains("/AppTranslocation/");
    let original = if translocated { mac::original_of_translocated(&bundle) } else { None };

    let mut f = Facts { translocated, ..Facts::default() };
    f.on_disk_image = match &original {
        Some(o) => o.starts_with("/Volumes/") || mac::read_only_volume(o),
        None => !translocated && mac::read_only_volume(&bundle),
    };
    if !f.translocated && !f.on_disk_image {
        // The updater's temp folder as it is now (an earlier staging counts).
        let tmp = tempfile::env::temp_dir();
        f.same_volume_as_temp = mac::dev(&bundle).is_some() && mac::dev(&bundle) == mac::dev(&tmp);
        if !f.same_volume_as_temp {
            f.staging_ready = mac::stage_next_to(&bundle);
        }
    }
    let blocker = blocker(f);
    Ok(InstallLocation {
        path,
        original_path: original.map(|o| o.to_string_lossy().into_owned()),
        blocker,
        updatable: blocker.is_none(),
    })
}

#[cfg(not(target_os = "macos"))]
fn locate() -> Result<InstallLocation, String> {
    // Windows and Linux install through their own installers (NSIS / MSI,
    // AppImage / .deb); the in-place swap above is macOS-only.
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    Ok(InstallLocation {
        path: exe.to_string_lossy().into_owned(),
        original_path: None,
        blocker: None,
        updatable: true,
    })
}

/// Called right before an update is downloaded. On macOS it also moves the
/// updater's temp folder next to an app on another volume (see module docs).
#[tauri::command]
pub fn app_install_location() -> Result<InstallLocation, String> {
    locate()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    #[test]
    fn finds_the_app_bundle() {
        assert_eq!(
            bundle_of(Path::new("/Applications/PatchMan.app/Contents/MacOS/patchman-desktop")),
            Path::new("/Applications/PatchMan.app")
        );
        assert_eq!(bundle_of(Path::new("/usr/bin/patchman")), Path::new("/usr/bin/patchman"));
    }

    #[test]
    fn blockers() {
        let ok = Facts { same_volume_as_temp: true, ..Facts::default() };
        assert_eq!(blocker(ok), None);

        let staged = Facts { staging_ready: true, ..Facts::default() };
        assert_eq!(blocker(staged), None);

        assert_eq!(blocker(Facts::default()), Some(Blocker::OtherVolume));

        let tl = Facts { translocated: true, same_volume_as_temp: true, ..Facts::default() };
        assert_eq!(blocker(tl), Some(Blocker::Translocated));

        // A disk image wins over translocation: the advice is to install first.
        let dmg = Facts { translocated: true, on_disk_image: true, ..Facts::default() };
        assert_eq!(blocker(dmg), Some(Blocker::DiskImage));
    }

    /// Manual check: copy the test binary into a `.app` somewhere (a disk
    /// image, another volume) and run it with `--ignored --exact
    /// install_location::tests::live_location`. It prints what locate() found
    /// and, when the app counts as updatable, does the updater's swap: move
    /// the bundle into a tempfile folder with rename and back.
    #[cfg(target_os = "macos")]
    #[test]
    #[ignore]
    fn live_location() {
        let loc = locate().expect("locate");
        println!("LOCATION {}", serde_json::to_string(&loc).unwrap());
        if loc.updatable {
            let bundle = std::path::PathBuf::from(&loc.path);
            let tmp = tempfile::Builder::new().prefix("tauri_current_app").tempdir().expect("tempdir");
            let backup = tmp.path().join("current_app");
            std::fs::rename(&bundle, &backup).expect("rename to temp (the updater's first move)");
            std::fs::rename(&backup, &bundle).expect("rename back");
            println!("SWAP ok via {}", tmp.path().display());
        }
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn read_only_and_writable_checks() {
        assert!(!mac::read_only_volume(&std::env::temp_dir()));
        assert!(mac::writable_dir(&std::env::temp_dir()));
        // The symbol is found; for a path that is not translocated it returns
        // the path itself (locate() only asks for translocated bundles).
        let tmp = std::env::temp_dir();
        let got = mac::original_of_translocated(&tmp).expect("SecTranslocate symbol");
        assert_eq!(got.canonicalize().unwrap(), tmp.canonicalize().unwrap());
    }
}
