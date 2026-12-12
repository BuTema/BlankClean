// Device-specific protocol. See licenses/ha-xiaomi-vacuum.txt and
// licenses/xiaomi-vacuum-sdk.txt for the two reference implementations.
use crate::Result;
use aes::cipher::{BlockDecryptMut, BlockEncryptMut, KeyIvInit, block_padding::Pkcs7};
use md5::{Digest, Md5};
use rand::Rng;
use serde_json::{Value, json};
use std::{
    net::{Ipv4Addr, UdpSocket},
    thread,
    time::{Duration, Instant},
};

#[path = "diagnostics.rs"]
mod diagnostics;

pub const MODEL: &str = "xiaomi.vacuum.ov71gl";
const BAD: &str = "Получен некорректный ответ miIO.";
const NO_ACK: &str = "Нет подтверждения от пылесоса. Проверьте его состояние и Wi-Fi.";
use crate::profiles::{self, Profile, UNAVAILABLE};
use std::collections::HashSet;
pub struct Robot {
    pub saved_account: Option<String>,
    pub map_enabled: bool,
    pub model: String,
    seen: HashSet<String>,
    pub ip: Ipv4Addr,
    token: [u8; 16],
    pub fw: String,
    pub rooms: Vec<u32>,
    pub object: String,
    pub status: u64,
    pub remote: bool,
    id: u32,
    pub did: [u8; 4],
}
pub fn address(ip: &str) -> Result<Ipv4Addr> {
    let a: Ipv4Addr = ip
        .trim()
        .parse()
        .map_err(|_| "Введите IPv4-адрес пылесоса.")?;
    if !a.is_private() && !a.is_link_local() && !(cfg!(test) && a.is_loopback()) {
        return Err("Укажите локальный адрес в домашней сети.".into());
    }
    if a.octets()[3] == 255 {
        return Err("Укажите адрес одного пылесоса.".into());
    }
    Ok(a)
}
fn md5(parts: &[&[u8]]) -> [u8; 16] {
    let mut h = Md5::new();
    for p in parts {
        h.update(p)
    }
    h.finalize().into()
}
fn pack(key: &[u8; 16], head: &[u8; 8], payload: Value) -> Vec<u8> {
    let k = md5(&[key]);
    let iv = md5(&[&k, key]);
    let mut plain = payload.to_string().into_bytes();
    plain.push(0);
    let body = cbc::Encryptor::<aes::Aes128>::new(&k.into(), &iv.into())
        .encrypt_padded_vec_mut::<Pkcs7>(&plain);
    let mut out = vec![0x21, 0x31];
    out.extend(((32 + body.len()) as u16).to_be_bytes());
    out.extend([0; 4]);
    out.extend(head);
    out.extend(md5(&[&out, key, &body]));
    out.extend(body);
    out
}
fn decode(key: &[u8; 16], buf: &[u8]) -> Result<Value> {
    if buf.len() <= 32
        || buf[..2] != [0x21, 0x31]
        || u16::from_be_bytes([buf[2], buf[3]]) as usize != buf.len()
    {
        return Err(BAD.into());
    }
    if md5(&[&buf[..16], key, &buf[32..]]) != buf[16..32] {
        return Err("Пылесос не подтвердил токен miIO.".into());
    }
    let k = md5(&[key]);
    let iv = md5(&[&k, key]);
    let mut raw = cbc::Decryptor::<aes::Aes128>::new(&k.into(), &iv.into())
        .decrypt_padded_vec_mut::<Pkcs7>(&buf[32..])
        .map_err(|_| BAD)?;
    while raw.last() == Some(&0) {
        raw.pop();
    }
    serde_json::from_slice(&raw).map_err(|_| BAD.into())
}
struct Link<'a> {
    socket: UdpSocket,
    key: [u8; 16],
    head: [u8; 8],
    id: &'a mut u32,
}
impl Link<'_> {
    fn send(&mut self, method: &str, params: Value) -> Result<u32> {
        *self.id = (*self.id % 9998) + 1;
        let id = *self.id;
        let timestamp = u32::from_be_bytes(self.head[4..].try_into().unwrap()).wrapping_add(1);
        self.head[4..].copy_from_slice(&timestamp.to_be_bytes());
        let msg = pack(
            &self.key,
            &self.head,
            json!({"id":id,"method":method,"params":params}),
        );
        self.socket.send(&msg).map_err(|_| NO_ACK)?;
        Ok(id)
    }
    fn receive(&mut self, id: u32, limit: Duration) -> Result<Value> {
        let mut buf = [0; 65535];
        let end = Instant::now() + limit;
        while let Some(left) = end.checked_duration_since(Instant::now()) {
            self.socket
                .set_read_timeout(Some(left))
                .map_err(|_| NO_ACK)?;
            let n = self.socket.recv(&mut buf).map_err(|_| NO_ACK)?;
            if n <= 32 || buf[8..12] != self.head[..4] {
                continue;
            }
            let response = decode(&self.key, &buf[..n])?;
            if response["id"] != id {
                continue;
            }
            self.head[4..8].copy_from_slice(&buf[12..16]);
            if let Some(code) = response["error"]["code"].as_i64() {
                return Err(format!("Ошибка miIO {code}. Проверьте состояние робота."));
            }
            return response
                .get("result")
                .cloned()
                .ok_or_else(|| BAD.to_string());
        }
        Err(NO_ACK.into())
    }
    fn request(&mut self, method: &str, params: Value) -> Result<Value> {
        let id = self.send(method, params)?;
        self.receive(id, Duration::from_secs(4))
    }
    fn action(&mut self, s: u8, a: u8, input: Value) -> Result<()> {
        let result = self.request("action", action(s, a, input))?;
        check(&result)
    }
    // Send release on the same socket after a short pulse, without waiting
    // for the press reply. No automatic retries of commands that start motion.
    fn pulse(&mut self, key: u8) -> Result<()> {
        let button = |n| action(2, 26, json!([{"piid":39,"value":n}]));
        let id = self.send("action", button(key))?;
        thread::sleep(Duration::from_millis(220));
        let release = self.send("action", button(key + 1))?;
        let press = self
            .receive(id, Duration::from_millis(450))
            .and_then(|r| check(&r));
        let up = self
            .receive(release, Duration::from_millis(600))
            .and_then(|r| check(&r));
        press.and(up)
    }
}
fn check(r: &Value) -> Result<()> {
    match r["code"].as_i64() {
        Some(0) => Ok(()),
        Some(c) => Err(format!("Команда отклонена, код {c}.")),
        None => Err(NO_ACK.into()),
    }
}
fn action(s: u8, a: u8, input: Value) -> Value {
    json!({"did":format!("call-{s}-{a}"),"siid":s,"aiid":a,"in":input})
}
fn inner(raw: &Value) -> Value {
    raw.as_str()
        .and_then(|v| serde_json::from_str(v).ok())
        .unwrap_or_else(|| raw.clone())
}
fn parse_rooms(raw: &Value) -> Vec<Value> {
    let x = inner(raw);
    let mut out = vec![];
    let mut add = |id: &Value, name: &Value| {
        let Some(number) = id
            .as_str()
            .and_then(|v| v.parse::<u32>().ok())
            .or_else(|| id.as_u64()?.try_into().ok())
        else {
            return;
        };
        if out.iter().any(|r: &Value| r["id"] == number) {
            return;
        }
        let label = name
            .as_str()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string)
            .unwrap_or_else(|| format!("Комната {number}"));
        out.push(json!({"id":number,"name":label}));
    };
    let ids = ["id", "room_id", "roomId", "roomid"];
    let names = ["name", "room_name", "roomName", "roomname"];
    if let Some(rows) = x["room_attrs"].as_array() {
        if let Some(keys) = rows.first().and_then(|e| e.as_array()) {
            let idx = |ns: &[&str]| {
                keys.iter()
                    .position(|k| ns.iter().any(|n| k == n))
                    .unwrap_or(keys.len())
            };
            let (id, n) = (idx(&ids), idx(&names));
            for row in rows.iter().skip(1) {
                add(&row[id], &row[n])
            }
        }
    } else if let Some(rows) = [&x, &x["rooms"], &x["list"], &x["data"]]
        .into_iter()
        .find_map(|r| r.as_array())
    {
        for row in rows {
            let find = |keys: &[&str]| keys.iter().find_map(|k| row.get(k)).unwrap_or(&Value::Null);
            add(find(&ids), find(&names))
        }
    }
    out
}
// A diagnostic contains only recognised schema keys and byte counts. Map names,
// coordinates, service URLs and unknown fields stay in the native process.
fn plan_field(value: &Value) -> Value {
    let obj = inner(value);
    if value.is_null() || value == "" || obj.is_null() {
        return Value::Null;
    }
    let bytes = value
        .as_str()
        .map_or_else(|| value.to_string().len(), str::len);
    let known = [
        "obj_name",
        "object_name",
        "map_id",
        "id",
        "map_data",
        "width",
        "height",
        "resolution",
        "origin_x",
        "origin_y",
        "data",
        "x",
        "y",
        "angle",
        "position",
        "robot",
        "rooms",
        "room_attrs",
        "points",
        "walls",
        "map",
        "path",
        "floor",
        "maps",
        "list",
        "map_list",
        "map_name",
        "version",
        "url",
        "map_url",
        "map3d",
        "info",
        "files",
        "name",
        "value",
        "pos",
        "theta",
        "robot_pos",
        "charger",
        "furniture",
    ];
    let mut keys = vec![];
    if let Some(record) = obj.as_object() {
        for name in known {
            if record.contains_key(name) {
                keys.push(name)
            }
        }
    }
    let kind = if obj.is_object() {
        "object"
    } else if obj.is_array() {
        "list"
    } else if obj.is_number() {
        "number"
    } else {
        "text"
    };
    json!({"bytes":bytes,"keys":keys,"kind":kind})
}
impl Robot {
    pub fn connect(ip: &str, token: &str, expected: Option<[u8; 4]>) -> Result<(Self, Value)> {
        let mut key = [0; 16];
        hex::decode_to_slice(token.trim(), &mut key)
            .map_err(|_| "Нужен токен miIO из 32 шестнадцатеричных символов.")?;
        Self::authenticate(address(ip)?, key, expected)
    }
    fn authenticate(
        ip: Ipv4Addr,
        key: [u8; 16],
        expected: Option<[u8; 4]>,
    ) -> Result<(Self, Value)> {
        let mut r = Self {
            ip,
            saved_account: None,
            map_enabled: false,
            model: String::new(),
            seen: HashSet::new(),
            token: key,
            fw: String::new(),
            id: rand::thread_rng().gen_range(1..9000),
            did: expected.unwrap_or_default(),
            rooms: vec![],
            status: 0,
            object: String::new(),
            remote: false,
        };
        let info=r.link()?.request("miIO.info",json!([])).map_err(|_|"Нет ответа на проверку модели. Сверьте IP, токен и разрешение локальной сети для BlankClean.")?;
        r.model = info["model"]
            .as_str()
            .ok_or("Устройство не сообщило модель.")?
            .to_owned();
        profiles::find(&r.model)?;
        r.fw = info["fw_ver"].as_str().unwrap_or("—").to_owned();
        let state = r.poll()?;
        Ok((r, state))
    }
    // Only status reads may initiate recovery. Never retry a movement or setting.
    pub fn refresh(&mut self, finder: &crate::lan::Finder) -> Result<Value> {
        let problem = match self.poll() {
            Ok(d) => return Ok(d),
            Err(e) => e,
        };
        if self.remote {
            return Err(problem);
        }
        let old = self.ip.to_string();
        let Some(ip) = finder.moved(self.did, &old) else {
            return Err(problem);
        };
        let (mut verified, mut data) = Self::authenticate(ip, self.token, Some(self.did))?;
        if self.model != verified.model {
            return Err("Модель изменилась. Подключитесь вручную.".into());
        }
        verified.map_enabled = self.map_enabled;
        verified.saved_account = self.saved_account.take();
        *self = verified;
        data["relocated"] = json!(true);
        if let Some(account) = &self.saved_account
            && !crate::remember_address(account, self)
        {
            data["saveFailed"] = json!(true);
        }
        Ok(data)
    }
    pub fn profile(&self) -> Result<&'static Profile> {
        profiles::find(&self.model)
    }
    pub fn unit(&self) -> String {
        hex::encode(self.did)
    }
    fn link(&mut self) -> Result<Link<'_>> {
        let socket = UdpSocket::bind("0.0.0.0:0").map_err(|_| NO_ACK)?;
        socket.connect((self.ip, 54321)).map_err(|_| NO_ACK)?;
        socket
            .set_read_timeout(Some(Duration::from_secs(2)))
            .map_err(|_| NO_ACK)?;
        let hello = crate::lan::HELLO;
        let mut reply = [0; 64];
        socket.send(&hello).map_err(|_| NO_ACK)?;
        let n = socket.recv(&mut reply).map_err(
            |_| "Пылесос не отвечает. Проверьте адрес, Wi-Fi и доступ к локальной сети в macOS.",
        )?;
        let did = crate::lan::identity(&reply[..n]).ok_or(BAD)?;
        if self.did != [0; 4] && self.did != did {
            return Err(
                "По прежнему адресу отвечает другое устройство. Проверьте сеть робота.".into(),
            );
        }
        self.did = did;
        Ok(Link {
            socket,
            key: self.token,
            head: reply[8..16].try_into().unwrap(),
            id: &mut self.id,
        })
    }
    pub fn plan_report(&mut self) -> Result<Value> {
        if self.model != MODEL || self.remote {
            return Err(UNAVAILABLE.into());
        }
        let mut link = self.link()?;
        let mut report = json!({});
        for group in [&[1_u8, 4, 6][..], &[5][..], &[9][..]] {
            let items: Vec<_> = group
                .iter()
                .map(|p| json!({"did":format!("map-{p}"),"siid":10,"piid":p}))
                .collect();
            let Ok(reply) = link.request("get_properties", json!(items)) else {
                continue;
            };
            for p in group {
                if let Some(row) = reply.as_array().and_then(|v| {
                    v.iter()
                        .find(|r| r["siid"] == 10 && r["piid"] == *p && r["code"] == 0)
                }) {
                    report[p.to_string()] = plan_field(&row["value"]);
                }
            }
        }
        Ok(report)
    }
    pub fn diagnostics(&mut self) -> Result<Value> {
        if self.remote {
            return Err("Выйдите из пульта перед диагностикой.".into());
        }
        let start = Instant::now();
        let model = self.model.clone();
        let mut link = self.link()?;
        let info = link.request("miIO.info", json!([]))?;
        if info["model"] != model {
            return Err("Изменилась модель устройства.".into());
        }
        let mut result = diagnostics::metadata(&info);
        if model != MODEL {
            let data = self.poll()?;
            let profile = self.profile()?;
            let mut rows = Vec::new();
            for (key, (s, p)) in &profile.read {
                if key == "object" || key == "rooms" {
                    continue;
                }
                let value = &data[key];
                let ok = if key == "faults" {
                    value.is_array()
                } else {
                    value.is_boolean() || value.is_number()
                };
                rows.push(json!({"id":format!("{s}.{p}"),"state":if ok{"ok"}else{"missing"},"value":if ok{value.clone()}else{Value::Null}}))
            }
            if profile.kind == "miio" {
                for k in ["status", "battery", "time", "area", "faults"] {
                    rows.push(json!({"id":k,"state":if data[k].is_null(){"missing"}else{"ok"},"value":data[k]}));
                }
            }
            result["rows"] = json!(rows);
            result["durationMs"] = json!(start.elapsed().as_millis());
            return Ok(result);
        }
        let mut rows = Vec::new();
        let mut failures = 0;
        for chunk in diagnostics::ADDRESSES.chunks(8) {
            if failures >= 2 {
                rows.extend(
                    chunk
                        .iter()
                        .map(|(s, p)| json!({"id":format!("{s}.{p}"),"state":"skipped"})),
                );
                continue;
            }
            let items: Vec<_> = chunk
                .iter()
                .map(|(s, p)| json!({"did":format!("diag-{s}-{p}"),"siid":s,"piid":p}))
                .collect();
            let response = link
                .send("get_properties", json!(items))
                .and_then(|id| link.receive(id, Duration::from_millis(1700)));
            if response.is_err() {
                failures += 1
            } else {
                failures = 0
            }
            rows.extend(diagnostics::values(chunk, response));
        }
        result["rows"] = json!(rows);
        result["durationMs"] = json!(start.elapsed().as_millis());
        Ok(result)
    }
    pub fn poll(&mut self) -> Result<Value> {
        let profile = self.profile()?;
        let mut out = json!({"ip":self.ip.to_string(),"fw":self.fw,"model":self.model});
        let mut l = self.link()?;
        if profile.kind == "miio" {
            let reply = l.request("get_status", json!([]))?;
            let d = &reply[0];
            out["status"] = d["state"].clone();
            out["battery"] = d["battery"].clone();
            out["time"] = d["clean_time"].clone();
            out["faults"] = d["error_code"].clone();
            if let Some(n) = d["clean_area"].as_u64() {
                out["area"] = json!(n / 10000);
            }
        } else {
            let mut fields: Vec<_> = profile
                .read
                .iter()
                .map(|(k, &(s, p))| (k.as_str(), s, p))
                .collect();
            fields.sort_by_key(|(name, s, p)| (!matches!(*name, "status" | "battery"), *s, *p));
            for chunk in fields.chunks(8) {
                let items: Vec<_> = chunk
                    .iter()
                    .map(|(name, s, p)| json!({"did":name,"siid":s,"piid":p}))
                    .collect();
                let response = l.request("get_properties", json!(items))?;
                for row in response.as_array().ok_or(BAD)? {
                    if row["code"] != 0 || row["value"].is_null() {
                        continue;
                    }
                    if let Some((name, _, _)) = chunk
                        .iter()
                        .find(|(_, s, p)| row["siid"] == *s && row["piid"] == *p)
                    {
                        let v = &row["value"];
                        if v.is_boolean()
                            || v.is_number()
                            || matches!(*name, "rooms" | "object" | "faults")
                        {
                            out[*name] = v.clone()
                        }
                    }
                }
            }
        }
        profile.normalize(&mut out)?;
        self.seen = out.as_object().unwrap().keys().cloned().collect();
        self.status = out["status"]
            .as_u64()
            .ok_or("Робот не сообщил состояние.")?;
        if self.status != 8 {
            self.remote = false
        }
        let object = inner(&out["object"]);
        self.object = object["obj_name"]
            .as_str()
            .or(object["object_name"].as_str())
            .or(object.as_str())
            .unwrap_or_default()
            .into();
        out.as_object_mut().unwrap().remove("object");
        let faults = inner(&out["faults"]);
        let codes: Vec<_> = faults["fault"]
            .as_array()
            .or_else(|| faults.as_array())
            .into_iter()
            .flatten()
            .filter_map(Value::as_u64)
            .chain(faults.as_u64())
            .filter(|&n| n != 0 && (n != 100027 || self.model != MODEL))
            .collect();
        out["faults"] = json!(codes);
        let rooms = parse_rooms(&out["rooms"]);
        self.rooms = rooms
            .iter()
            .filter_map(|r| r["id"].as_u64().map(|v| v as u32))
            .collect();
        out["rooms"] = json!(rooms);
        // Preserve the difference between an empty reading and a synthesized
        // fallback (in particular the empty fault and room lists).
        let reported: Vec<_> = profile
            .read
            .keys()
            .map(String::as_str)
            .chain(
                if profile.kind == "miio" {
                    &["status", "battery", "time", "area", "faults"][..]
                } else {
                    &[][..]
                }
                .iter()
                .copied(),
            )
            .filter(|&key| {
                self.seen.contains(key)
                    && match key {
                        "object" => !self.object.is_empty(),
                        "faults" => {
                            faults.as_u64().is_some()
                                || faults.is_array()
                                || faults["fault"].is_array()
                        }
                        "rooms" => !self.rooms.is_empty(),
                        _ => !out[key].is_null(),
                    }
            })
            .collect();
        out["reported"] = json!(reported);
        out["unit"] = json!(hex::encode(self.did));
        Ok(out)
    }
    pub fn zone(&mut self, [x, y, a, b]: [i32; 4]) -> Result<()> {
        if self.remote || !matches!(self.status, 1 | 2 | 9) {
            return Err("Дождитесь ожидания или зарядки.".into());
        }
        self.profile()?.action("zone")?;
        let blocks = json!([{"blocks_region":[x,b,x,y,a,y,a,b],"blocks_attr":0}]);
        self.link()?
            .action(2, 37, json!([{"piid":12,"value":blocks.to_string()}]))?;
        Ok(())
    }
    pub fn command(&mut self, op: &str, v: u8, rooms: &[u32]) -> Result<()> {
        if self.remote && !matches!(op, "forward" | "left" | "right" | "exit") {
            return Err("Сначала выйдите из режима пульта.".into());
        }
        let profile = self.profile()?;
        if self.status == 0 && !matches!(op, "stop" | "home" | "locate" | "exit") {
            return Err("Неизвестный режим робота.".into());
        }
        if profile.kind == "miio" {
            if !rooms.is_empty() {
                return Err(UNAVAILABLE.into());
            }
            let method = profile
                .actions
                .get(op)
                .and_then(Value::as_str)
                .ok_or(UNAVAILABLE)?;
            if self.model == "rockrobo.vacuum.v1"
                && op == "home"
                && matches!(self.status, 4 | 16 | 17)
            {
                let ack = self.link()?.request("app_pause", json!([]))?;
                if ack[0] != "ok" {
                    return Err(NO_ACK.into());
                }
            }
            let reply = self.link()?.request(
                method,
                if op == "locate" {
                    json!([""])
                } else {
                    json!([])
                },
            )?;
            return if reply[0] == "ok" {
                Ok(())
            } else {
                Err(NO_ACK.into())
            };
        }
        if let Some(&(s, p)) = profile.read.get(op) {
            if !self.seen.contains(op) {
                return Err(UNAVAILABLE.into());
            }
            let v = profile.encode(op, v)?;
            let r = self.link()?.request(
                "set_properties",
                json!([{"did":format!("set-{s}-{p}"),"siid":s,"piid":p,"value":v}]),
            )?;
            return check(&r[0]);
        }
        let mut input = json!([]);
        let (s, a) = match op {
            "start" if !rooms.is_empty() => {
                if rooms.len() > 64 || !rooms.iter().all(|n| self.rooms.contains(n)) {
                    return Err("Список комнат изменился. Обновите карту.".into());
                }
                let list = rooms
                    .iter()
                    .map(u32::to_string)
                    .collect::<Vec<_>>()
                    .join(",");
                input = json!([{"piid":15,"value":list}]);
                profile.action("rooms")?
            }
            "spot" if matches!(self.status, 1 | 2 | 9) => profile.action("spot")?,
            "skip"
                if matches!(self.status, 4 | 16 | 17)
                    && rooms.len() == 1
                    && self.rooms.contains(&rooms[0]) =>
            {
                input = json!([{"piid":15,"value":rooms[0].to_string()}]);
                profile.action("skip")?
            }
            "start" | "stop" | "home" | "pause" | "resume" | "locate" => profile.action(op)?,
            "dust" | "wash" | "dry" if matches!(self.status, 2 | 9) => profile.action(op)?,
            "stopWash" | "stopDry" if matches!(self.status, 2 | 9 | 12 | 14 | 20) => {
                profile.action(op)?
            }
            "enter"
                if (self.status == 1 || self.status == 8)
                    && profile.actions.contains_key("drive")
                    && profile.actions.contains_key("exit") =>
            {
                profile.action(op)?
            }
            "exit" => profile.action(op)?,
            "forward" | "left" | "right" if self.remote => {
                profile.action("drive")?;
                let key = match op {
                    "forward" => 1,
                    "left" => 3,
                    _ => 5,
                };
                let mut l = self.link()?;
                if l.pulse(key).is_err() {
                    let _ = l.action(2, 29, json!([]));
                    self.remote = false;
                    return Err("Нет подтверждения движения. Проверьте остановку робота.".into());
                }
                return Ok(());
            }
            _ => return Err("Команда недоступна в текущем режиме.".into()),
        };
        self.link()?.action(s, a, input)?;
        if op == "enter" {
            self.remote = true
        }
        if op == "exit" {
            self.remote = false
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn report_does_not_expose_map_payload() {
        let meta =
            plan_field(&json!({"obj_name":"PRIVATE","position":[123,45],"PRIVATE":"PRIVATE"}));
        assert_eq!(meta["keys"], json!(["obj_name", "position"]));
        assert!(!meta.to_string().contains("PRIVATE"));
        assert!(plan_field(&json!("")).is_null());
    }
    #[test]
    fn packets_and_integrity() {
        let key = [42; 16];
        let payload = json!({"id":8,"result":"Готово"});
        let mut packet = pack(&key, &[4; 8], payload.clone());
        assert_eq!(decode(&key, &packet).unwrap(), payload);
        assert!(decode(&[7; 16], &packet).is_err());
        packet[41] ^= 4;
        assert!(decode(&key, &packet).is_err());
        assert!(decode(&key, &[0; 31]).is_err());
    }
    #[test]
    fn private_addresses_only() {
        assert!(address("192.168.3.40").is_ok());
        assert!(address("8.8.8.8").is_err());
        assert!(address("10.0.0.255").is_err());
    }
    #[test]
    fn rooms() {
        let input =
            json!({"rooms":[{"roomId":"3","roomName":"Пол"},{"id":3},{"id":9},{"id":"NaN"}]});
        assert_eq!(
            parse_rooms(&input),
            vec![
                json!({"id":3,"name":"Пол"}),
                json!({"id":9,"name":"Комната 9"})
            ]
        );
    }
    #[test]
    fn simulator() {
        use std::{
            io::{BufRead, BufReader},
            process::{Command, Stdio},
        };
        let mut sim = Command::new(if cfg!(windows) { "python" } else { "python3" })
            .arg("tests/simulator.py")
            .env("PYTHONPATH", "bridge")
            .stdout(Stdio::piped())
            .spawn()
            .unwrap();
        let mut ready = String::new();
        BufReader::new(sim.stdout.take().unwrap())
            .read_line(&mut ready)
            .unwrap();
        assert_eq!(ready.trim(), "ready");
        let (mut r, s) =
            Robot::connect("127.0.0.1", "000102030405060708090a0b0c0d0e0f", None).unwrap();
        assert_eq!(s["battery"], 87);
        // The loopback peer remains on 127.0.0.1 while a stored address goes stale.
        let moved = || {
            crate::lan::Finder::fixture(vec![crate::lan::Nearby {
                ip: Ipv4Addr::LOCALHOST,
                unit: r.unit(),
                model: None,
            }])
        };
        let mut saved = crate::Saved {
            model: Some(MODEL.into()),
            ip: "127.0.0.2".into(),
            key: "000102030405060708090a0b0c0d0e0f".into(),
            did: Some(r.did),
            cloud: Some(json!({"session":"unused"})),
        };
        let (mut active, restored) = crate::reconnect(&moved(), &mut saved).unwrap();
        assert_eq!(restored["relocated"], true);
        assert_eq!(saved.ip, "127.0.0.1");
        assert_eq!(restored["cloud"], false);
        assert_eq!(restored["battery"], 87);
        active.ip = Ipv4Addr::new(127, 0, 0, 2);
        let fresh = active.refresh(&moved()).unwrap();
        assert_eq!(active.ip, Ipv4Addr::LOCALHOST);
        assert_eq!(fresh["unit"], s["unit"]);
        assert_eq!(fresh["relocated"], true);
        assert_eq!(fresh["status"], 1);
        assert!(!active.map_enabled);
        assert!(Robot::connect("127.0.0.1", &saved.key, Some([0, 2, 7, 9])).is_err());
        saved.model = Some("roborock.vacuum.s5".into());
        assert!(crate::reconnect(&moved(), &mut saved).is_err());

        let diag = r.diagnostics().unwrap();
        assert_eq!(diag["rows"].as_array().unwrap().len(), 44);
        assert_eq!(diag["rows"][1]["value"], 87);
        assert_eq!(diag["rows"][3]["code"], -704042011);
        assert_eq!(diag["rows"][7]["value"], json!([100027, 210020]));
        assert_eq!(diag["hardware"], "sim-2");
        assert!(!diag.to_string().contains("PRIVATE"));
        assert_eq!(s["faults"], json!([210020]));
        assert_eq!(s["rooms"][0]["name"], "Кухня");
        assert_eq!(r.object, "demo.map");
        let fields = s["reported"].as_array().unwrap();
        for field in ["rooms", "object", "battery", "faults"] {
            assert!(fields.contains(&json!(field)));
        }
        assert!(!fields.contains(&json!("ip")));
        assert!(s.get("object").is_none());
        assert!(r.command("forward", 0, &[]).is_err());
        assert!(r.command("fan", 8, &[]).is_err());
        assert!(r.command("start", 0, &[99]).is_err());
        assert!(r.command("volume", 101, &[]).is_err());
        assert!(r.command("skip", 0, &[10]).is_err());
        r.command("brushSwing", 1, &[]).unwrap();
        r.zone([-100, 200, 600, 900]).unwrap();
        r.command("spot", 0, &[]).unwrap();
        r.status = 4;
        r.command("skip", 0, &[11]).unwrap();
        r.status = 1;
        r.command("fan", 4, &[]).unwrap();
        r.command("start", 0, &[11, 10]).unwrap();
        for op in ["pause", "resume", "stop", "home", "locate", "enter", "left"] {
            r.command(op, 0, &[]).unwrap();
        }
        assert!(r.command("forward", 0, &[]).is_err());
        assert!(!r.remote);
        assert!(sim.wait().unwrap().success());
        let key = "000102030405060708090a0b0c0d0e0f";
        let app = crate::State::default();
        for model in [
            "xiaomi.vacuum.c102gl",
            "roborock.vacuum.s5",
            "unknown.vacuum.test",
        ] {
            let mut sim = Command::new(if cfg!(windows) { "python" } else { "python3" })
                .args(["tests/simulator.py", model])
                .env("PYTHONPATH", "bridge")
                .stdout(Stdio::piped())
                .spawn()
                .unwrap();
            ready.clear();
            BufReader::new(sim.stdout.take().unwrap())
                .read_line(&mut ready)
                .unwrap();
            assert_eq!(ready.trim(), "ready");
            let result = crate::pair_inner(
                &app,
                "local".into(),
                "127.0.0.1".into(),
                key.into(),
                0,
                false,
                None,
            );
            if model.starts_with("unknown") {
                assert!(result.is_err());
                assert_eq!(
                    app.robot.lock().unwrap().as_ref().unwrap().model,
                    "roborock.vacuum.s5"
                );
            } else {
                let state = result.unwrap();
                assert_eq!(state["model"], model);
                assert_eq!(state["area"], 2300);
                assert_eq!(state["status"], 2);
                assert_eq!(state["time"], 480);
                let mut active = app.robot.lock().unwrap();
                let robot = active.as_mut().unwrap();
                assert!(crate::require_unit(robot, "ffffffff").is_err());
                assert!(crate::require_unit(robot, &robot.unit()).is_ok());
                assert!(robot.zone([0, 0, 500, 500]).is_err());
                assert!(robot.command("enter", 0, &[]).is_err());
                if model.starts_with("xiaomi") {
                    assert_eq!(state["fan"], 1);
                    assert!(robot.command("volume", 50, &[]).is_err());
                    robot.command("fan", 4, &[]).unwrap();
                    robot.command("dry", 0, &[]).unwrap();
                    robot.command("pause", 0, &[]).unwrap();
                    robot.command("stop", 0, &[]).unwrap();
                } else {
                    assert_eq!(app.others.lock().unwrap().len(), 1);
                    assert!(robot.command("fan", 1, &[]).is_err());
                    robot.command("locate", 0, &[]).unwrap();
                    robot.command("home", 0, &[]).unwrap();
                }
            }
            assert!(sim.wait().unwrap().success());
        }
    }
}
