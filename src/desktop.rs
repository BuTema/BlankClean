// Notices are opt-in. The UI sends only changes of state for connected robots.
#[tauri::command]
pub async fn desktop(message: serde_json::Value) -> Result<(), String> {
    if message["kind"] != "notice" {
        return Ok(());
    }
    let body = message["text"]
        .as_str()
        .unwrap_or("")
        .chars()
        .take(240)
        .collect::<String>();
    tauri::async_runtime::spawn_blocking(move || {
        notify_rust::Notification::new()
            .summary("BlankClean")
            .body(&body)
            .show()
            .map(|_| ())
            .map_err(|_| "Notification unavailable".to_string())
    })
    .await
    .map_err(|_| "Notification unavailable".to_string())?
}
