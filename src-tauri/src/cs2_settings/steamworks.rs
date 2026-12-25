//! The few Steamworks calls a cloud write needs, loaded at run time from the
//! `steam_api64.dll` that ships with CS2 itself. Roster bundles no Valve binary.
//!
//! Only the short-lived helper process loads this: Steam treats whichever
//! process initializes as app 730 as the running game until it exits.

use std::ffi::{c_char, c_void, CString};
use std::os::windows::ffi::OsStrExt;
use std::path::Path;

use windows_sys::Win32::Foundation::HMODULE;
use windows_sys::Win32::System::LibraryLoader::{
    GetProcAddress, LoadLibraryExW, LOAD_WITH_ALTERED_SEARCH_PATH,
};

type InitFlat = unsafe extern "C" fn(*mut c_char) -> i32;
type NoArgs = unsafe extern "C" fn();
type Accessor = unsafe extern "C" fn() -> *mut c_void;
type GetSteamId = unsafe extern "C" fn(*mut c_void) -> u64;
type FileWrite = unsafe extern "C" fn(*mut c_void, *const c_char, *const c_void, i32) -> bool;
type GetFlag = unsafe extern "C" fn(*mut c_void) -> bool;
type SetFlag = unsafe extern "C" fn(*mut c_void, bool);

pub struct Steamworks {
    init: InitFlat,
    shutdown: NoArgs,
    storage: Accessor,
    user: Accessor,
    steam_id: GetSteamId,
    write: FileWrite,
    account_cloud: GetFlag,
    app_cloud: GetFlag,
    set_app_cloud: SetFlag,
}

/// A live Steamworks connection. Shuts down on drop.
pub struct Connected<'a> {
    api: &'a Steamworks,
    storage: *mut c_void,
}

impl Steamworks {
    pub fn load(dll: &Path) -> Result<Self, String> {
        let wide: Vec<u16> = dll.as_os_str().encode_wide().chain(Some(0)).collect();
        // SAFETY: `wide` is a NUL-terminated path; the full path pins which DLL loads.
        let module = unsafe {
            LoadLibraryExW(
                wide.as_ptr(),
                std::ptr::null_mut(),
                LOAD_WITH_ALTERED_SEARCH_PATH,
            )
        };
        if module.is_null() {
            return Err("Could not load CS2's Steam library.".into());
        }
        // SAFETY: each symbol is cast to the signature the Steamworks flat API declares.
        unsafe {
            Ok(Self {
                init: symbol(module, c"SteamAPI_InitFlat")?,
                shutdown: symbol(module, c"SteamAPI_Shutdown")?,
                storage: symbol(module, c"SteamAPI_SteamRemoteStorage_v016")?,
                user: symbol(module, c"SteamAPI_SteamUser_v023")?,
                steam_id: symbol(module, c"SteamAPI_ISteamUser_GetSteamID")?,
                write: symbol(module, c"SteamAPI_ISteamRemoteStorage_FileWrite")?,
                account_cloud: symbol(
                    module,
                    c"SteamAPI_ISteamRemoteStorage_IsCloudEnabledForAccount",
                )?,
                app_cloud: symbol(module, c"SteamAPI_ISteamRemoteStorage_IsCloudEnabledForApp")?,
                set_app_cloud: symbol(
                    module,
                    c"SteamAPI_ISteamRemoteStorage_SetCloudEnabledForApp",
                )?,
            })
        }
    }

    /// Connect to the running Steam client as the app in `SteamAppId`.
    pub fn connect(&self) -> Option<Connected<'_>> {
        let mut message = [0 as c_char; 1024];
        // SAFETY: the SDK writes at most 1024 bytes of error text into `message`.
        if unsafe { (self.init)(message.as_mut_ptr()) } != 0 {
            return None;
        }
        // SAFETY: valid once init succeeded.
        let storage = unsafe { (self.storage)() };
        if storage.is_null() {
            // SAFETY: balances the successful init above.
            unsafe { (self.shutdown)() };
            return None;
        }
        Some(Connected { api: self, storage })
    }
}

impl Connected<'_> {
    /// The SteamID64 signed in to Steam right now.
    pub fn steam_id(&self) -> Option<u64> {
        // SAFETY: interface accessors are valid while connected.
        let user = unsafe { (self.api.user)() };
        if user.is_null() {
            return None;
        }
        // SAFETY: `user` came from the accessor above.
        Some(unsafe { (self.api.steam_id)(user) })
    }

    /// Turn on cloud sync for the game. Returns whether the account allows the cloud at all.
    pub fn enable_cloud(&self) -> bool {
        // SAFETY: `storage` is a live interface pointer.
        unsafe {
            if !(self.api.app_cloud)(self.storage) {
                (self.api.set_app_cloud)(self.storage, true);
            }
            (self.api.account_cloud)(self.storage)
        }
    }

    pub fn write(&self, name: &str, data: &[u8]) -> bool {
        let (Ok(name), Ok(len)) = (CString::new(name), i32::try_from(data.len())) else {
            return false;
        };
        // SAFETY: both buffers outlive the synchronous call.
        unsafe { (self.api.write)(self.storage, name.as_ptr(), data.as_ptr().cast(), len) }
    }
}

impl Drop for Connected<'_> {
    fn drop(&mut self) {
        // SAFETY: balances the successful init in `connect`.
        unsafe { (self.api.shutdown)() };
    }
}

/// # Safety
/// `T` must be the function pointer type matching the export's real signature.
unsafe fn symbol<T: Copy>(module: HMODULE, name: &std::ffi::CStr) -> Result<T, String> {
    // SAFETY: `name` is NUL-terminated; the caller vouches for `T`.
    let address = unsafe { GetProcAddress(module, name.as_ptr().cast()) };
    match address {
        Some(function) => Ok(unsafe { std::mem::transmute_copy(&function) }),
        None => Err(format!(
            "CS2's Steam library is missing {}. Update CS2.",
            name.to_string_lossy()
        )),
    }
}
