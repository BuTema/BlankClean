use std::ffi::{CStr, CString, c_char};
use std::sync::OnceLock;
use tauri::{Emitter, Manager};
static APP: OnceLock<tauri::AppHandle> = OnceLock::new();
unsafe extern "C" {
    fn bc_boot(callback: extern "C" fn(*const c_char));
    fn bc_desktop(message: *const c_char);
}
extern "C" fn receive(msg: *const c_char) {
    if msg.is_null() {
        return;
    }
    // Swift's withCString borrows the text for the entire call.
    let text = unsafe { CStr::from_ptr(msg) }.to_string_lossy();
    if let Some(app) = APP.get() {
        if matches!(text.as_ref(), "open" | "map" | "voice" | "toggle" | "home")
            && let Some(w) = app.get_webview_window("main")
        {
            let _ = w.show();
            let _ = w.unminimize();
            let _ = w.set_focus();
        }
        let _ = app.emit_to("main", "desktop-action", text.as_ref());
    }
}
pub fn boot(app: &tauri::AppHandle) {
    let _ = APP.set(app.clone());
    unsafe { bc_boot(receive) }
}
#[tauri::command]
pub fn desktop(message: serde_json::Value) {
    if let Ok(msg) = CString::new(message.to_string()) {
        unsafe { bc_desktop(msg.as_ptr()) }
    }
}
