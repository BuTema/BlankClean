// The UI builds a fixed-size, aggregate-only card. It cannot select a path or
// overwrite an existing report. No external service participates in export.
use base64::{Engine as _, engine::general_purpose::STANDARD};
use std::io::Write;
use std::path::Path;
use tauri::Manager;

fn save(dir: &Path, image: &str, month: &str) -> Result<String, ()> {
    let (year, number) = month.split_once('-').ok_or(())?;
    if year.len() != 4
        || !year.bytes().all(|n| n.is_ascii_digit())
        || number.len() != 2
        || !number.bytes().all(|n| n.is_ascii_digit())
        || !(1..=12).contains(&number.parse::<u8>().map_err(|_| ())?)
        || image.len() > 5_600_000
    {
        return Err(());
    }
    let bytes = STANDARD.decode(image).map_err(|_| ())?;
    if !bytes.starts_with(b"\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR\x00\x00\x04\x38\x00\x00\x05\x46")
        || !bytes.ends_with(b"IEND\xaeB\x60\x82")
    {
        return Err(());
    }
    for i in 1..=999 {
        let suffix = if i == 1 {
            String::new()
        } else {
            format!(" ({i})")
        };
        let name = format!("BlankClean-{month}{suffix}.png");
        let path = dir.join(&name);
        let mut file = match std::fs::File::create_new(&path) {
            Ok(f) => f,
            Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(_) => return Err(()),
        };
        if file.write_all(&bytes).and_then(|_| file.flush()).is_err() {
            drop(file);
            let _ = std::fs::remove_file(path);
            return Err(());
        }
        return Ok(name);
    }
    Err(())
}

#[tauri::command]
pub fn save_activity(
    app: tauri::AppHandle,
    image: String,
    month: String,
) -> Result<String, String> {
    app.path()
        .download_dir()
        .ok()
        .and_then(|dir| save(&dir, &image, &month).ok())
        .ok_or_else(|| "export".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn report_is_bounded_and_never_replaces_files() {
        let dir = std::env::temp_dir().join(format!("bc-report-{:x}", rand::random::<u64>()));
        std::fs::create_dir(&dir).unwrap();
        let data=STANDARD.encode(b"\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR\x00\x00\x04\x38\x00\x00\x05\x46IEND\xaeB\x60\x82");
        for bad in ["../../../out", "0001-00", "2026-13", "2026-+1", "key-01"] {
            assert!(save(&dir, &data, bad).is_err());
        }
        assert!(save(&dir, "YWJj", "2026-12").is_err());
        let name = save(&dir, &data, "2026-12").unwrap();
        assert_eq!(name, "BlankClean-2026-12.png");
        std::fs::write(dir.join(&name), b"keep").unwrap();
        assert_eq!(
            save(&dir, &data, "2026-12").unwrap(),
            "BlankClean-2026-12 (2).png"
        );
        assert_eq!(std::fs::read(dir.join(name)).unwrap(), b"keep");
        std::fs::remove_dir_all(dir).unwrap();
    }
}
