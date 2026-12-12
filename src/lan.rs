// Local miIO discovery only. No generic host enumeration, credential parsing or control messages.
use crate::{Result, miot, profiles};
use serde::Serialize;
use std::{
    collections::{BTreeMap, BTreeSet},
    net::{Ipv4Addr, SocketAddr, UdpSocket},
    sync::Mutex,
    thread,
    time::{Duration, Instant},
};

const PORT: u16 = 54321;
pub const HELLO: [u8; 32] = {
    let mut h = [255; 32];
    h[0] = 0x21;
    h[1] = 0x31;
    h[2] = 0;
    h[3] = 32;
    h
};
pub fn identity(packet: &[u8]) -> Option<[u8; 4]> {
    if packet.len() != 32 || packet[..4] != HELLO[..4] {
        return None;
    }
    let id = packet[8..12].try_into().ok()?;
    (id != [0; 4] && id != [255; 4]).then_some(id)
}
#[derive(Clone, Copy, Debug, Eq, PartialEq, Ord, PartialOrd)]
struct Network {
    host: Ipv4Addr,
    mask: u32,
}
impl Network {
    fn contains(self, addr: Ipv4Addr) -> bool {
        let local = u32::from(self.host);
        let remote = u32::from(addr);
        addr != self.host
            && (remote & self.mask) == (local & self.mask)
            && (remote & !self.mask) != 0
            && addr != self.broadcast()
            && miot::address(&addr.to_string()).is_ok()
    }
    fn broadcast(self) -> Ipv4Addr {
        (u32::from(self.host) | !self.mask).into()
    }
}
#[cfg(not(target_os = "macos"))]
fn networks() -> Vec<Network> {
    let mut result = BTreeSet::new();
    for nic in if_addrs::get_if_addrs().unwrap_or_default() {
        let if_addrs::IfAddr::V4(addr) = nic.addr else {
            continue;
        };
        let host = addr.ip;
        let mask = u32::from(addr.netmask);
        if nic.is_p2p
            || addr.broadcast.is_none()
            || !(host.is_private() || host.is_link_local())
            || !(8..=30).contains(&mask.leading_ones())
            || mask.count_ones() != mask.leading_ones()
        {
            continue;
        }
        let name = nic.name.to_lowercase();
        if [
            "docker",
            "veth",
            "virbr",
            "br-",
            "tun",
            "tap",
            "wg",
            "vmnet",
            "vbox",
            "tailscale",
            "zt",
            "vethernet",
        ]
        .iter()
        .any(|prefix| name.starts_with(prefix))
        {
            continue;
        }
        result.insert(Network { host, mask });
    }
    result.into_iter().take(6).collect()
}
#[cfg(target_os = "macos")]
fn networks() -> Vec<Network> {
    use std::ffi::CStr;
    let mut result = BTreeSet::new();
    let mut first = std::ptr::null_mut();
    // Darwin owns all pointers in the list until freeifaddrs. Check the family before casting.
    unsafe {
        if libc::getifaddrs(&mut first) != 0 {
            return vec![];
        }
        let mut it = first;
        while let Some(n) = it.as_ref() {
            it = n.ifa_next;
            let flags = (libc::IFF_UP | libc::IFF_RUNNING | libc::IFF_BROADCAST) as u32;
            if n.ifa_flags & flags != flags
                || n.ifa_name.is_null()
                || n.ifa_addr.is_null()
                || n.ifa_netmask.is_null()
                || (*n.ifa_addr).sa_family as i32 != libc::AF_INET
            {
                continue;
            }
            // Wired and Wi-Fi adapters on macOS, excluding VPNs, bridges and peer-to-peer interfaces.
            let name = CStr::from_ptr(n.ifa_name).to_bytes();
            if !name.starts_with(b"en") || !name[2..].iter().all(u8::is_ascii_digit) {
                continue;
            }
            let ip = |a: *const libc::sockaddr| {
                u32::from_be((*a.cast::<libc::sockaddr_in>()).sin_addr.s_addr)
            };
            let host = Ipv4Addr::from(ip(n.ifa_addr));
            let mask = ip(n.ifa_netmask);
            if (host.is_private() || host.is_link_local())
                && (8..=30).contains(&mask.leading_ones())
                && mask.count_ones() == mask.leading_ones()
            {
                result.insert(Network { host, mask });
            }
        }
        libc::freeifaddrs(first);
    }
    result.into_iter().take(6).collect()
}
#[cfg(target_os = "macos")]
unsafe extern "C" {
    fn bc_bonjour(buf: *mut u8, len: usize) -> usize;
}
#[cfg(not(target_os = "macos"))]
fn bonjour() -> BTreeMap<Ipv4Addr, String> {
    BTreeMap::new()
}
#[cfg(target_os = "macos")]
fn bonjour() -> BTreeMap<Ipv4Addr, String> {
    let mut data = [0u8; 16384];
    // The Swift function writes at most data.len() bytes and does not retain the pointer.
    let len = unsafe { bc_bonjour(data.as_mut_ptr(), data.len()) };
    serde_json::from_slice(&data[..len]).unwrap_or_default()
}
fn model_hint(name: &str) -> Option<String> {
    let text = name
        .split('_')
        .next()?
        .to_ascii_lowercase()
        .replace('-', ".");
    let code = text.split('.').take(3).collect::<Vec<_>>().join(".");
    profiles::find(&code).ok().map(|_| code)
}
#[derive(Debug, Clone, Serialize)]
pub struct Nearby {
    pub ip: Ipv4Addr,
    pub unit: String,
    pub model: Option<String>,
}
type Hits = BTreeMap<Ipv4Addr, [u8; 4]>;
fn receive(socket: &UdpSocket, network: Network, hits: &mut Hits, wait: Duration) {
    receive_from(socket, network, hits, wait, PORT);
}
fn receive_from(socket: &UdpSocket, network: Network, hits: &mut Hits, wait: Duration, port: u16) {
    let deadline = Instant::now() + wait;
    // The last 16 bytes of hello replies are intentionally ignored.
    let mut buf = [0u8; 33];
    while let Some(left) = deadline.checked_duration_since(Instant::now()) {
        if left.is_zero() || socket.set_read_timeout(Some(left)).is_err() || hits.len() >= 64 {
            break;
        }
        let Ok((n, peer)) = socket.recv_from(&mut buf) else {
            break;
        };
        if let SocketAddr::V4(peer) = peer
            && peer.port() == port
            && network.contains(*peer.ip())
            && let Some(unit) = identity(&buf[..n])
        {
            hits.insert(*peer.ip(), unit);
        }
    }
}
fn broadcast(network: Network) -> Option<(UdpSocket, Network, Hits)> {
    let sock = UdpSocket::bind((network.host, 0)).ok()?;
    sock.set_broadcast(true).ok()?;
    let mut hits = Hits::new();
    let mut sent = false;
    for ms in [520, 1020] {
        sent |= sock.send_to(&HELLO, (network.broadcast(), PORT)).is_ok();
        receive(&sock, network, &mut hits, Duration::from_millis(ms));
    }
    sent.then_some((sock, network, hits))
}
fn search() -> Result<Vec<Nearby>> {
    let nets = networks();
    if nets.is_empty() {
        return Err("Нет домашней сети. Подключите компьютер к Wi-Fi или Ethernet.".into());
    }
    let (names, sockets) = thread::scope(|scope| {
        let names = scope.spawn(bonjour);
        let jobs: Vec<_> = nets
            .into_iter()
            .map(|net| scope.spawn(move || broadcast(net)))
            .collect();
        let sockets: Vec<_> = jobs
            .into_iter()
            .filter_map(|j| j.join().ok().flatten())
            .collect();
        (names.join().unwrap_or_default(), sockets)
    });
    if sockets.is_empty() {
        return Err("Проверьте доступ BlankClean к локальной сети в настройках системы.".into());
    }
    let mut all = Hits::new();
    for (sock, net, mut hits) in sockets {
        let mut sent = false;
        for (ip, name) in &names {
            if net.contains(*ip) && !hits.contains_key(ip) && name.to_lowercase().contains("vacuum")
            {
                sent |= sock.send_to(&HELLO, (*ip, PORT)).is_ok();
            }
        }
        if sent {
            receive(&sock, net, &mut hits, Duration::from_millis(450))
        }
        all.extend(hits);
    }
    Ok(all
        .into_iter()
        .filter_map(|(ip, did)| {
            let name = names.get(&ip);
            if name.is_some_and(|s| !s.to_lowercase().contains("vacuum")) {
                return None;
            }
            Some(Nearby {
                ip,
                unit: hex::encode(did),
                model: name.and_then(|s| model_hint(s)),
            })
        })
        .collect())
}
#[derive(Default)]
pub struct Finder(Mutex<Option<(Instant, Vec<Nearby>)>>);
impl Finder {
    pub fn list(&self) -> Result<Vec<Nearby>> {
        let mut cache = crate::lock(&self.0)?;
        if let Some((at, hits)) = &*cache
            && at.elapsed() < Duration::from_secs(3)
        {
            return Ok(hits.clone());
        }
        let hits = search()?;
        *cache = Some((Instant::now(), hits.clone()));
        Ok(hits)
    }
    pub fn moved(&self, id: [u8; 4], old: &str) -> Option<Ipv4Addr> {
        let unit = hex::encode(id);
        let mut ips = self
            .list()
            .ok()?
            .into_iter()
            .filter(|h| h.unit == unit)
            .map(|h| h.ip);
        let ip = ips.next()?;
        (ips.next().is_none() && ip.to_string() != old).then_some(ip)
    }
    #[cfg(test)]
    pub fn fixture(hits: Vec<Nearby>) -> Self {
        Self(Mutex::new(Some((Instant::now(), hits))))
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_valid_local_hello() {
        let mut packet = HELLO;
        assert_eq!(identity(&packet), None);
        packet[8..12].copy_from_slice(&[0, 2, 7, 3]);
        assert_eq!(identity(&packet), Some([0, 2, 7, 3]));
        assert!(identity(&packet[..31]).is_none());
        packet[1] = 0;
        assert!(identity(&packet).is_none());
        let net = Network {
            host: Ipv4Addr::new(192, 168, 13, 16),
            mask: 0xffff_ff80,
        };
        assert_eq!(net.broadcast(), Ipv4Addr::new(192, 168, 13, 127));
        for n in [0, 16, 127, 128, 243] {
            assert!(!net.contains(Ipv4Addr::new(192, 168, 13, n)))
        }
        assert!(net.contains(Ipv4Addr::new(192, 168, 13, 39)));
        assert_eq!(
            model_hint("xiaomi-vacuum-ov71gl_miio123").as_deref(),
            Some(miot::MODEL)
        );
        assert!(model_hint("other-product").is_none());
    }
    #[test]
    fn replies_never_expose_reserved_bytes() {
        let socket = UdpSocket::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        let reply = UdpSocket::bind((Ipv4Addr::LOCALHOST, 0)).unwrap();
        let mut packet = HELLO;
        packet[8..12].copy_from_slice(&[0, 2, 7, 3]);
        packet[16..].copy_from_slice(b"NEVER-PUBLISH-ME");
        reply
            .send_to(&packet, socket.local_addr().unwrap())
            .unwrap();
        let mut hits = Hits::new();
        let net = Network {
            host: Ipv4Addr::new(127, 0, 0, 2),
            mask: 0xffffff00,
        };
        receive_from(
            &socket,
            net,
            &mut hits,
            Duration::from_millis(80),
            reply.local_addr().unwrap().port(),
        );
        assert_eq!(hits.len(), 1);
        let did = hits.get(&Ipv4Addr::LOCALHOST).unwrap();
        assert_eq!(hex::encode(did), "00020703");
        let hit = Nearby {
            ip: Ipv4Addr::LOCALHOST,
            unit: hex::encode(did),
            model: None,
        };
        let response = serde_json::to_value(&hit).unwrap();
        assert_eq!(
            response,
            serde_json::json!({"ip":"127.0.0.1","unit":"00020703","model":null})
        );
    }
    #[test]
    fn reject_ambiguous_hints() {
        let id = [1, 2, 3, 4];
        let hit = |x| Nearby {
            ip: Ipv4Addr::new(192, 168, 1, x),
            unit: hex::encode(id),
            model: None,
        };
        let f = Finder::fixture(vec![hit(11), hit(12)]);
        assert!(f.moved(id, "192.168.1.10").is_none());
        let f = Finder::fixture(vec![hit(11)]);
        assert!(f.moved([3; 4], "192.168.1.10").is_none());
        assert_eq!(f.moved(id, "192.168.1.10"), Some(hit(11).ip))
    }
}
