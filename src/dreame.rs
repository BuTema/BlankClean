// Cloud sessions stay in a private helper. Only sanctioned actions and the selected unit
// cross this boundary. The WebView never receives the account's refresh token or broker.
use super::{EXPIRED, Login, Result, Robot, State, lock, open_pipe, parse};
use serde_json::{Value, json};
use std::io::{BufRead, BufReader, Write};
use std::sync::mpsc;
use std::time::Duration;

const OFFLINE: &str = "Нет ответа от Dreamehome. Проверьте подключение.";
const UNSUPPORTED: &str = "Это устройство Dreamehome пока не поддерживается.";

#[tauri::command]
pub fn dreame_begin(
    state: tauri::State<State>,
    account: String,
    password: String,
    region: String,
) -> Result<()> {
    let mut pending = lock(&state.auth)?;
    *pending = None;
    let req = json!({"op":"dreame","account":account,"password":password,"region":region});
    let (child, input) = open_pipe(&state, &req)?;
    *pending = Some(session(child, input)?);
    Ok(())
}

fn session(child: super::privacy::Worker, input: std::process::ChildStdin) -> Result<Login> {
    let output = lock(&child)?.stdout.take().ok_or(OFFLINE)?;
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        for line in BufReader::new(output).lines() {
            if tx
                .send(line.map_err(|_| OFFLINE.to_owned()).and_then(|s| parse(&s)))
                .is_err()
            {
                break;
            }
        }
    });
    Ok(Login {
        child,
        input: Some(input),
        rx,
        found: None,
    })
}

pub fn choices(login: &mut Login, reply: Value) -> Result<Value> {
    let devices: Vec<_> = reply["devices"]
        .as_array()
        .ok_or(OFFLINE)?
        .iter()
        .map(|d| json!({"name": d["name"],"model":d["model"],"supported":d["supported"] == true}))
        .collect();
    let result = json!({"devices":devices,"provider":"dreamehome"});
    login.found = Some(result.clone());
    Ok(result)
}

fn exchange(login: &mut Login, req: Value) -> Result<Value> {
    let input = login.input.as_mut().ok_or(EXPIRED)?;
    writeln!(input, "{req}").map_err(|_| OFFLINE)?;
    // Discard the whole pipe on timeout. A late reply must never acknowledge a new action.
    match login.rx.recv_timeout(Duration::from_secs(50)) {
        Ok(reply) => reply,
        Err(_) => {
            login.input.take();
            let _ = lock(&login.child)?.kill();
            Err(OFFLINE.into())
        }
    }
}

pub fn select(state: &State, current: &mut Option<Robot>, index: usize) -> Result<Value> {
    lock(&state.gate)?.allow()?;
    let mut login = lock(&state.auth)?.take().ok_or(EXPIRED)?;
    let item = &login.found.as_ref().ok_or(EXPIRED)?["devices"][index];
    if login.input.is_none() || item["supported"] != true {
        return Err(UNSUPPORTED.into());
    }
    let model = item["model"].clone();
    let data = exchange(&mut login, json!({"op":"select", "index":index}))?;
    if data["model"] != model
        || data["provider"] != "dreamehome"
        || !data["unit"].as_str().is_some_and(|s| s.starts_with("dh"))
    {
        return Err(OFFLINE.into());
    }
    let mut others = lock(&state.others)?;
    let mut cloud = lock(&state.cloud)?;
    let mut map = lock(&state.map)?;
    let mut active = lock(&state.dreame)?;
    lock(&state.gate)?.allow()?;
    if let Some(old) = current.take() {
        others.insert(old.unit(), (old, cloud.take()));
    }
    *map = None;
    login.found = Some(data["unit"].clone());
    *active = Some(login);
    Ok(data)
}

pub fn device(state: &State, unit: &str, op: &str, value: u8, rooms: &[u32]) -> Result<Value> {
    let mut active = lock(&state.dreame)?;
    let login = active.as_mut().ok_or(EXPIRED)?;
    if login.found.as_ref().and_then(Value::as_str) != Some(unit) {
        return Err(EXPIRED.into());
    }
    if op == "disconnect" {
        *active = None;
        return Ok(Value::Null);
    }
    let allowed = match op {
        "fan" | "mode" => (1..=4).contains(&value),
        "water" => (1..=3).contains(&value),
        "poll" | "refresh" | "start" | "resume" | "pause" | "home" | "stop" | "locate" | "dust"
        | "wash" | "dry" | "stopWash" | "stopDry" => value == 0,
        _ => false,
    };
    if !allowed || !rooms.is_empty() {
        return Err(UNSUPPORTED.into());
    }
    lock(&state.gate)?.allow()?;
    let result = exchange(login, json!({"op":op,"unit":unit,"value":value}))?;
    match op {
        "poll" | "refresh" if result["unit"] == unit && result["provider"] == "dreamehome" => {
            Ok(result)
        }
        "poll" | "refresh" => Err(OFFLINE.into()),
        _ if result["ok"] == true => Ok(Value::Null),
        _ => Err(OFFLINE.into()),
    }
}

#[test]
#[cfg(unix)]
fn selected_robot_only_and_no_unrequested_actions() {
    use std::process::{Command, Stdio};
    let state = State::default();
    let mut child = Command::new("sh")
        .args(["-c", r#"
          echo '{"devices":[{"name":"Test","model":"dreame.vacuum.r502ka","supported":true,"did":"private"}]}'
          while IFS= read -r line; do
            case "$line" in
              *'"op":"select"'*|*'"op":"poll"'*) echo '{"provider":"dreamehome","model":"dreame.vacuum.r502ka","unit":"dh01","status":2}' ;;
              *'"op":"home"'*) echo '{"ok":true}' ;;
              *) exit 1 ;;
            esac
          done
        "#])
        .stdin(Stdio::piped()).stderr(Stdio::piped()).stdout(Stdio::piped()).spawn().unwrap();
    let input = child.stdin.take().unwrap();
    let worker = lock(&state.gate)
        .unwrap()
        .register(child, "dreame")
        .unwrap();
    let mut login = session(worker.clone(), input).unwrap();
    let reply = login
        .rx
        .recv_timeout(Duration::from_secs(3))
        .unwrap()
        .unwrap();
    assert!(
        !choices(&mut login, reply)
            .unwrap()
            .to_string()
            .contains("private")
    );
    *lock(&state.auth).unwrap() = Some(login);
    let mut current = None;
    let selected = select(&state, &mut current, 0).unwrap();
    assert_eq!(selected["unit"], "dh01");
    assert_eq!(
        device(&state, "other", "home", 0, &[]).unwrap_err(),
        EXPIRED
    );
    assert_eq!(
        device(&state, "dh01", "start", 0, &[3]).unwrap_err(),
        UNSUPPORTED
    );
    assert_eq!(
        device(&state, "dh01", "drive", 0, &[]).unwrap_err(),
        UNSUPPORTED
    );
    for (op, value) in [("fan", 0), ("fan", 5), ("water", 4), ("home", 1)] {
        assert_eq!(
            device(&state, "dh01", op, value, &[]).unwrap_err(),
            UNSUPPORTED
        );
    }
    assert_eq!(device(&state, "dh01", "poll", 0, &[]).unwrap()["status"], 2);
    assert!(device(&state, "dh01", "home", 0, &[]).is_ok());
    lock(&state.gate).unwrap().blocked = true;
    assert_eq!(
        device(&state, "dh01", "home", 0, &[]).unwrap_err(),
        super::privacy::BLOCKED
    );
    assert!(device(&state, "dh01", "disconnect", 0, &[]).is_ok());
    assert!(lock(&worker).unwrap().try_wait().unwrap().is_some());
    assert_eq!(device(&state, "dh01", "poll", 0, &[]).unwrap_err(), EXPIRED);
}
