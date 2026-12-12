#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]
mod activity;
mod dreame;
#[cfg(not(target_os = "macos"))]
mod keychain;
mod lan;
#[cfg(target_os = "macos")]
mod mac;
#[cfg(not(target_os = "macos"))]
#[path = "desktop.rs"]
mod mac;
mod miot;
mod privacy;
mod profiles;
use miot::Robot;
#[cfg(target_os = "macos")]
use security_framework::passwords as keychain;
use serde_json::{Value, json};
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::process::{Command, Stdio};
use std::sync::{Mutex, MutexGuard, mpsc};
use std::thread;
use tauri::Manager;
type Result<T> = std::result::Result<T, String>;
const SERVICE: &str = "world.blank.clean";
const ACCOUNT: &str = "Xiaomi S40 Pro";
const FAILED: &str = "Не удалось запустить модуль Xiaomi Home.";
const EXPIRED: &str = "Сеанс подключения завершён.";
type Sessions = HashMap<String, (Robot, Option<Value>)>;
#[derive(Default)]
struct State {
    gate: Mutex<privacy::Gate>,
    finder: lan::Finder,
    robot: Mutex<Option<Robot>>,
    others: Mutex<Sessions>,
    cloud: Mutex<Option<Value>>,
    auth: Mutex<Option<Login>>,
    dreame: Mutex<Option<Login>>,
    map: Mutex<Option<Frame>>,
}
struct Login {
    input: Option<std::process::ChildStdin>,
    child: privacy::Worker,
    rx: mpsc::Receiver<Result<Value>>,
    found: Option<Value>,
}
impl Drop for Login {
    fn drop(&mut self) {
        if let Ok(mut c) = self.child.lock() {
            let _ = c.kill();
            let _ = c.wait();
        }
    }
}
fn lock<T>(x: &Mutex<T>) -> Result<MutexGuard<'_, T>> {
    x.lock().map_err(|_| "Перезапустите BlankClean.".into())
}
static BRIDGE: std::sync::OnceLock<std::path::PathBuf> = std::sync::OnceLock::new();
fn helper(state: &State, req: &Value) -> Result<privacy::Worker> {
    Ok(open_pipe(state, req)?.0)
}
fn open_pipe(state: &State, req: &Value) -> Result<(privacy::Worker, std::process::ChildStdin)> {
    let mut gate = lock(&state.gate)?;
    gate.allow()?;
    let mut cmd = Command::new(BRIDGE.get().ok_or(FAILED)?);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    let mut child = cmd
        .env("PYTHONUTF8", "1")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|_| FAILED)?;
    let mut input = child.stdin.take().ok_or(FAILED)?;
    if writeln!(input, "{req}").is_err() {
        let _ = child.kill();
        let _ = child.wait();
        return Err(FAILED.into());
    }
    Ok((
        gate.register(child, req["op"].as_str().unwrap_or_default())?,
        input,
    ))
}
fn parse(s: &str) -> Result<Value> {
    let result: Value = serde_json::from_str(s).map_err(|_| FAILED)?;
    if let Some(error) = result["error"].as_str() {
        return Err(error.to_owned());
    }
    Ok(result)
}
#[tauri::command]
fn qr_begin(region: String, state: tauri::State<State>) -> Result<()> {
    let mut auth = lock(&state.auth)?;
    *auth = None;
    let child = helper(&state, &json!({"op":"login","region":region}))?;
    let output = lock(&child)?.stdout.take().ok_or(FAILED)?;
    let (tx, rx) = mpsc::channel();
    thread::spawn(move || {
        for line in BufReader::new(output).lines().take(2) {
            if tx
                .send(line.map_err(|_| FAILED.to_owned()).and_then(|s| parse(&s)))
                .is_err()
            {
                break;
            }
        }
    });
    *auth = Some(Login {
        input: None,
        child,
        rx,
        found: None,
    });
    Ok(())
}
#[tauri::command]
fn qr_read(state: tauri::State<State>) -> Result<Value> {
    let mut auth = lock(&state.auth)?;
    let login = auth.as_mut().ok_or(EXPIRED)?;
    match login.rx.try_recv() {
        Ok(Ok(reply)) if login.input.is_some() => dreame::choices(login, reply),
        Ok(Ok(reply)) if reply["qr"].is_string() => Ok(json!({"qr":reply["qr"]})),
        Ok(Ok(reply)) => {
            let devices: Vec<_> = reply["devices"]
                .as_array()
                .ok_or(EXPIRED)?
                .iter()
                .map(|d| json!({"ip":d["ip"],"name":d["name"],"model":d["model"],"supported":profiles::find(d["model"].as_str().unwrap_or_default()).is_ok()}))
                .collect();
            login.found = Some(reply);
            Ok(json!({"devices":devices}))
        }
        Ok(Err(e)) => Err(e),
        Err(mpsc::TryRecvError::Empty) => Ok(Value::Null),
        Err(_) => Err(FAILED.into()),
    }
}
#[tauri::command]
fn cancel(state: tauri::State<State>) -> Result<()> {
    *lock(&state.auth)? = None;
    Ok(())
}
fn account(slot: Option<&str>) -> Result<String> {
    match slot {
        None | Some("legacy") => Ok(ACCOUNT.into()),
        Some(s) if s.len() == 8 && s.bytes().all(|b| b.is_ascii_hexdigit()) => {
            Ok(format!("BlankClean {s}"))
        }
        _ => Err(EXPIRED.into()),
    }
}
#[tauri::command]
fn forget(state: tauri::State<State>, slot: Option<String>) -> Result<()> {
    let name = account(slot.as_deref())?;
    let mut current = lock(&state.robot)?;
    keychain::delete_generic_password(SERVICE, &name)
        .map_err(|_| "Нет сохранённого подключения или доступ запрещён.")?;
    if let Some(robot) = current.as_mut()
        && robot.saved_account.as_deref() == Some(&name)
    {
        robot.saved_account = None
    }
    Ok(())
}
async fn task<T: Send + 'static>(f: impl FnOnce() -> Result<T> + Send + 'static) -> Result<T> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|_| "Операция прервана.".to_string())?
}
#[derive(serde::Serialize, serde::Deserialize)]
struct Saved {
    #[serde(default)]
    model: Option<String>,
    ip: String,
    key: String,
    cloud: Option<Value>,
    did: Option<[u8; 4]>,
}
fn decode_saved(bytes: &[u8]) -> Result<Saved> {
    if let Ok(saved) = serde_json::from_slice(bytes) {
        return Ok(saved);
    }
    let (ip, key): (String, String) = serde_json::from_slice(bytes).map_err(|_| EXPIRED)?;
    Ok(Saved {
        model: None,
        ip,
        key,
        cloud: None,
        did: None,
    })
}
fn store(saved: &Saved, account: &str) -> bool {
    serde_json::to_vec(saved)
        .is_ok_and(|bytes| keychain::set_generic_password(SERVICE, account, &bytes).is_ok())
}
fn remember_address(name: &str, r: &Robot) -> bool {
    // Do not recreate a forgotten record or replace credentials changed in another session.
    let Ok(bytes) = keychain::get_generic_password(SERVICE, name) else {
        return false;
    };
    let Ok(mut saved) = decode_saved(&bytes) else {
        return false;
    };
    if saved.did != Some(r.did) || saved.model.as_ref().is_some_and(|m| m != &r.model) {
        return false;
    }
    saved.ip = r.ip.to_string();
    store(&saved, name)
}
fn reconnect(finder: &lan::Finder, saved: &mut Saved) -> Result<(Robot, Value)> {
    let (r, mut data) = match Robot::connect(&saved.ip, &saved.key, saved.did) {
        Ok(ok) => ok,
        Err(e) => {
            let ip = saved
                .did
                .and_then(|id| finder.moved(id, &saved.ip))
                .ok_or(e)?;
            let (r, mut data) = Robot::connect(&ip.to_string(), &saved.key, saved.did)?;
            data["relocated"] = json!(true);
            (r, data)
        }
    };
    if saved.did.is_some_and(|id| id != r.did)
        || saved.model.as_ref().is_some_and(|model| model != &r.model)
    {
        return Err("Пылесос изменился. Подключитесь вручную.".into());
    }
    saved.ip = r.ip.to_string();
    data["cloud"] = json!(false);
    Ok((r, data))
}
fn annotate(data: &mut Value, r: &Robot, cloud: bool) {
    data["cloud"] = json!(r.map_enabled && cloud);
    data["hasCloud"] = json!(cloud);
}
#[tauri::command]
async fn map_access(app: tauri::AppHandle, unit: String, enabled: bool) -> Result<()> {
    task(move || {
        let state = app.state::<State>();
        let mut guard = lock(&state.robot)?;
        let robot = guard.as_mut().ok_or(EXPIRED)?;
        require_unit(robot, &unit)?;
        if enabled {
            lock(&state.gate)?.allow()?;
        }
        if enabled && (lock(&state.cloud)?.is_none() || robot.profile()?.map.is_empty()) {
            return Err("Для загрузки этой карты нужен сеанс Xiaomi Home.".into());
        }
        robot.map_enabled = enabled;
        *lock(&state.map)? = None;
        Ok(())
    })
    .await
}
#[tauri::command]
async fn pair(
    app: tauri::AppHandle,
    method: String,
    ip: String,
    token: String,
    index: usize,
    save: bool,
    slot: Option<String>,
) -> Result<Value> {
    task(move || {
        let state = app.state::<State>();
        pair_inner(&state, method, ip, token, index, save, slot)
    })
    .await
}
fn pair_inner(
    state: &State,
    method: String,
    ip: String,
    token: String,
    index: usize,
    save: bool,
    slot: Option<String>,
) -> Result<Value> {
    let mut current = lock(&state.robot)?;
    if current.as_ref().is_some_and(|r| r.remote) {
        return Err("Сначала выйдите из пульта.".into());
    }
    if method == "dreame" {
        return dreame::select(state, &mut current, index);
    }
    let selected = slot.as_deref();
    let account_name = account(selected)?;
    if method == "switch" {
        let unit = selected.ok_or(EXPIRED)?;
        let mut others = lock(&state.others)?;
        let (target, cloud) = others.get_mut(unit).ok_or(EXPIRED)?;
        let mut data = target.refresh(&state.finder)?;
        annotate(&mut data, target, cloud.is_some());
        let target = others.remove(unit).ok_or(EXPIRED)?;
        activate(state, &mut current, &mut others, target)?;
        return Ok(data);
    }
    let mut profile = match method.as_str() {
        "saved" => {
            let bytes = keychain::get_generic_password(SERVICE, &account_name).map_err(|e| {
                #[cfg(target_os = "macos")]
                let missing = e.code() == -25300;
                #[cfg(not(target_os = "macos"))]
                let missing = matches!(e, keyring::Error::NoEntry);
                if missing {
                    "Нет сохранённого подключения."
                } else {
                    "Проверьте доступ BlankClean к Связке ключей."
                }
            })?;
            let saved = decode_saved(&bytes)?;
            if let Some(unit) = selected.filter(|s| *s != "legacy")
                && saved.did.map(hex::encode).as_deref() != Some(unit)
            {
                return Err(EXPIRED.into());
            }
            saved
        }
        "qr" => {
            let auth = lock(&state.auth)?;
            if auth.as_ref().is_some_and(|login| login.input.is_some()) {
                return Err(EXPIRED.into());
            }
            let v = auth
                .as_ref()
                .and_then(|l| l.found.as_ref())
                .ok_or(EXPIRED)?;
            let d = &v["devices"][index];
            profiles::find(d["model"].as_str().ok_or(EXPIRED)?)?;
            Saved {
                model: d["model"].as_str().map(str::to_string),
                ip: if ip.trim().is_empty() {
                    d["ip"].as_str().unwrap_or("").into()
                } else {
                    ip
                },
                key: d["token"].as_str().ok_or(EXPIRED)?.to_string(),
                cloud: Some(
                    json!({"session":v["session"],"region":v["region"],"did":d["did"],"model":d["model"],"op":"map"}),
                ),
                did: None,
            }
        }
        "local" => Saved {
            model: None,
            ip,
            key: token,
            cloud: None,
            did: selected
                .map(|s| {
                    let mut id = [0; 4];
                    hex::decode_to_slice(s, &mut id).map_err(|_| EXPIRED)?;
                    if id == [0; 4] || id == [255; 4] {
                        return Err(EXPIRED);
                    }
                    Ok(id)
                })
                .transpose()?,
        },
        _ => return Err(EXPIRED.into()),
    };
    let original = profile.ip.clone();
    let (mut robot, mut data) = if method == "saved" {
        reconnect(&state.finder, &mut profile)?
    } else {
        Robot::connect(&profile.ip, &profile.key, profile.did)?
    };
    if let Some(c) = &profile.cloud
        && c["model"]
            .as_str()
            .is_some_and(|model| model != robot.model)
    {
        return Err("По этому адресу другая модель робота.".into());
    }
    let unit = robot.unit();
    let destination = if method == "saved" {
        selected.unwrap_or("legacy")
    } else {
        &unit
    };
    let name = account(Some(destination))?;
    let missing_id = profile.did.is_none();
    profile.did = Some(robot.did);
    profile.model = Some(robot.model.clone());
    if method == "saved" || save {
        let changed = method != "saved" || original != profile.ip || missing_id;
        if changed && !store(&profile, &name) {
            data["saveFailed"] = json!(true)
        } else {
            robot.saved_account = Some(name)
        }
    }
    robot.map_enabled =
        method == "qr" && !lock(&state.gate)?.blocked && !robot.profile()?.map.is_empty();
    data["slot"] = json!(destination);
    annotate(&mut data, &robot, profile.cloud.is_some());
    let mut others = lock(&state.others)?;
    others.remove(&unit);
    activate(state, &mut current, &mut others, (robot, profile.cloud))?;
    *lock(&state.auth)? = None;
    Ok(data)
}
fn activate(
    state: &State,
    current: &mut Option<Robot>,
    others: &mut Sessions,
    target: (Robot, Option<Value>),
) -> Result<()> {
    let mut cloud = lock(&state.cloud)?;
    let mut map = lock(&state.map)?;
    if let Some(old) = current.take()
        && old.did != target.0.did
    {
        others.insert(old.unit(), (old, cloud.take()));
    }
    *lock(&state.dreame)? = None;
    *current = Some(target.0);
    *cloud = target.1;
    *map = None;
    Ok(())
}
// Poll idle sessions separately. No commands or secrets are accepted by this endpoint.
#[tauri::command]
async fn background(app: tauri::AppHandle, unit: String, slot: Option<String>) -> Result<Value> {
    task(move || {
        let state = app.state::<State>();
        if let Some((r, _)) = lock(&state.others)?.get_mut(&unit) {
            let data = r.refresh(&state.finder)?;
            return Ok(summary(&data));
        }
        let name = account(Some(slot.as_deref().ok_or(EXPIRED)?))?;
        let bytes = keychain::get_generic_password(SERVICE, &name).map_err(|_| EXPIRED)?;
        let mut saved = decode_saved(&bytes)?;
        let original = saved.ip.clone();
        let (mut robot, data) = reconnect(&state.finder, &mut saved)?;
        if robot.unit() != unit {
            return Err(EXPIRED.into());
        }
        let current = lock(&state.robot)?;
        if original != saved.ip {
            saved.did = Some(robot.did);
            saved.model = Some(robot.model.clone());
            store(&saved, &name);
        }
        robot.saved_account = Some(name);
        if current.as_ref().is_none_or(|r| r.unit() != unit) {
            lock(&state.others)?
                .entry(unit)
                .or_insert((robot, saved.cloud));
        }
        Ok(summary(&data))
    })
    .await
}
fn summary(d: &Value) -> Value {
    json!({"unit":d["unit"],"status":d["status"],"battery":d["battery"],"model":d["model"]})
}
fn require_unit(robot: &Robot, unit: &str) -> Result<()> {
    if robot.unit() != unit {
        return Err("Выбран другой робот. Повторите действие.".into());
    }
    Ok(())
}
struct Frame {
    stamp: u32,
    object: String,
    did: [u8; 4],
    at: std::time::Instant,
    bounds: [i32; 4],
}
impl Frame {
    fn validate(&self, stamp: u32, area: [i32; 4]) -> Result<()> {
        let [x, y, a, b] = area;
        let [l, d, r, u] = self.bounds;
        if self.stamp != stamp || self.at.elapsed().as_secs() > 150 {
            return Err("Обновите карту и снова выделите зону.".into());
        }
        if x < l
            || y < d
            || a > r
            || b > u
            || a.saturating_sub(x) < 500
            || b.saturating_sub(y) < 500
        {
            return Err("Зона должна быть в пределах карты и не меньше 50 × 50 см.".into());
        }
        Ok(())
    }
}
#[tauri::command]
async fn clean_zone(app: tauri::AppHandle, unit: String, stamp: u32, area: [i32; 4]) -> Result<()> {
    task(move || {
        let state = app.state::<State>();
        let mut guard = lock(&state.robot)?;
        let r = guard.as_mut().ok_or(EXPIRED)?;
        require_unit(r, &unit)?;
        let map = lock(&state.map)?;
        let frame = map.as_ref().ok_or("Сначала загрузите карту.")?;
        frame.validate(stamp, area)?;
        if r.did != frame.did || r.object != frame.object {
            return Err("Карта изменилась.".into());
        }
        r.zone(area)
    })
    .await
}
#[tauri::command]
async fn fetch_map(app: tauri::AppHandle, unit: String) -> Result<Value> {
    task(move || {
        let state = app.state::<State>();
        let (mut req, did, object) = {
            let guard = lock(&state.robot)?;
            let r = guard.as_ref().ok_or(EXPIRED)?;
            require_unit(r, &unit)?;
            if !r.map_enabled {
                return Err("Загрузка карты из Xiaomi Home выключена.".into());
            }
            if r.profile()?.map.is_empty() {
                return Err("Нет декодера карты для этой модели.".into());
            }
            if r.object.is_empty() {
                return Err("В Xiaomi Home пока нет сохранённой карты.".into());
            }
            let mut req = lock(&state.cloud)?
                .clone()
                .ok_or("Для карты нужен вход по QR-коду.")?;
            req["object"] = json!(r.object);
            req["model"] = json!(r.model);
            (req, r.did, r.object.clone())
        };
        let worker = helper(&state, &req)?;
        let reader = lock(&worker)?.stdout.take().ok_or(FAILED)?;
        let mut line = String::new();
        let read = BufReader::new(reader).read_line(&mut line);
        let mut child = lock(&worker)?;
        let _ = child.kill();
        let _ = child.wait();
        drop(child);
        lock(&state.gate)?.allow()?;
        read.map_err(|_| FAILED)?;
        req.take();
        let decoded = parse(&line)?;
        let mut scene = decoded["scene"].clone();
        let bounds = serde_json::from_value(scene["bounds"].clone()).map_err(|_| FAILED)?;
        let stamp = rand::random::<u32>();
        let guard = lock(&state.robot)?;
        let robot = guard.as_ref().ok_or(EXPIRED)?;
        if !robot.map_enabled || robot.did != did || robot.object != object {
            return Err("Карта обновляется.".into());
        }
        *lock(&state.map)? = Some(Frame {
            stamp,
            bounds,
            object,
            did,
            at: std::time::Instant::now(),
        });
        scene["stamp"] = json!(stamp);
        Ok(json!({"scene":scene,"png":decoded["png"]}))
    })
    .await
}
#[tauri::command]
async fn plan_report(app: tauri::AppHandle, unit: String) -> Result<Value> {
    task(move || {
        let state = app.state::<State>();
        let mut robot = lock(&state.robot)?;
        let r = robot.as_mut().ok_or(EXPIRED)?;
        require_unit(r, &unit)?;
        r.plan_report()
    })
    .await
}
#[tauri::command]
async fn diagnose(app: tauri::AppHandle, unit: String) -> Result<Value> {
    task(move || {
        let state = app.state::<State>();
        let mut robot = lock(&state.robot)?;
        let r = robot.as_mut().ok_or(EXPIRED)?;
        require_unit(r, &unit)?;
        r.diagnostics()
    })
    .await
}
#[tauri::command]
async fn device(
    app: tauri::AppHandle,
    unit: String,
    op: String,
    value: u8,
    rooms: Vec<u32>,
) -> Result<Value> {
    task(move || {
        let state = app.state::<State>();
        let mut guard = lock(&state.robot)?;
        if guard.is_none() && unit.starts_with("dh") {
            return dreame::device(&state, &unit, &op, value, &rooms);
        }
        let robot = guard.as_mut().ok_or(EXPIRED)?;
        require_unit(robot, &unit)?;
        if op == "disconnect" {
            if robot.remote {
                robot.command("exit", 0, &[])?
            }
            *guard = None;
            *lock(&state.map)? = None;
            *lock(&state.cloud)? = None;
        } else if op == "poll" {
            let mut data = robot.refresh(&state.finder)?;
            if data["relocated"] == true {
                *lock(&state.map)? = None;
            }
            annotate(&mut data, robot, lock(&state.cloud)?.is_some());
            return Ok(data);
        } else {
            robot.command(&op, value, &rooms)?
        }
        Ok(Value::Null)
    })
    .await
}
#[tauri::command]
async fn discover(app: tauri::AppHandle) -> Result<Vec<lan::Nearby>> {
    task(move || app.state::<State>().finder.list()).await
}
fn main() {
    tauri::Builder::default()
        .manage(State::default())
        .setup(|app| {
            app.state::<State>()
                .gate
                .lock()
                .unwrap()
                .init(app.path().app_config_dir()?.join("local-only"));
            let dir = app.path().resource_dir()?;
            let helper = if cfg!(windows) {
                "CloudBridge.exe"
            } else {
                "CloudBridge"
            };
            let _ = BRIDGE.set(dir.join("CloudBridge").join(helper));
            #[cfg(target_os = "macos")]
            mac::boot(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            privacy::cloud_privacy,
            activity::save_activity,
            mac::desktop,
            discover,
            map_access,
            dreame::dreame_begin,
            qr_begin,
            qr_read,
            cancel,
            pair,
            background,
            fetch_map,
            device,
            forget,
            diagnose,
            plan_report,
            clean_zone
        ])
        .on_window_event(|w, e| {
            if matches!(e, tauri::WindowEvent::Destroyed) {
                let state = w.state::<State>();
                if let Ok(mut g) = state.gate.lock() {
                    g.stop_all()
                }
                if let Ok(mut a) = state.auth.lock() {
                    *a = None
                }
                if let Ok(mut r) = state.robot.lock()
                    && let Some(bot) = r.as_mut()
                    && bot.remote
                {
                    let _ = bot.command("exit", 0, &[]);
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("BlankClean");
}

#[cfg(test)]
mod profile_tests {
    use super::*;
    #[test]
    fn connection_formats() {
        let old = decode_saved(br#"["192.168.3.8","SIM"]"#).unwrap();
        assert!(old.cloud.is_none());
        let p = Saved {
            cloud: Some(json!({"session":{"user_id":"example"}})),
            did: Some([1, 2, 3, 4]),
            ..old
        };
        let new = decode_saved(&serde_json::to_vec(&p).unwrap()).unwrap();
        assert_eq!(new.cloud, p.cloud);
        assert_eq!(new.did, p.did);
        assert!(decode_saved(b"bad").is_err());
    }
    #[test]
    fn credentials_are_scoped() {
        assert_eq!(account(None).unwrap(), ACCOUNT);
        assert_eq!(account(Some("legacy")).unwrap(), ACCOUNT);
        assert_ne!(
            account(Some("00000001")).unwrap(),
            account(Some("00000002")).unwrap()
        );
        assert!(account(Some("arbitrary")).is_err());
        let d = summary(&json!({"unit":"00000002","ip":"LOCAL","fw":"PRIVATE","token":"SECRET"}));
        assert_eq!(
            d,
            json!({"unit":"00000002","model":null,"status":null,"battery":null})
        );
    }
    #[test]
    fn zone_matches_map() {
        let f = Frame {
            stamp: 71,
            object: "map".into(),
            did: [0; 4],
            at: std::time::Instant::now(),
            bounds: [-500, -500, 1500, 2000],
        };
        assert!(f.validate(71, [-500, 0, 500, 700]).is_ok());
        assert!(f.validate(72, [-500, 0, 500, 700]).is_err());
        assert!(f.validate(71, [-600, 0, 500, 700]).is_err());
        assert!(f.validate(71, [0, 0, 100, 700]).is_err());
    }
}
