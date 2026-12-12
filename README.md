# BlankClean

[Русский](README.ru.md) · [Downloads](https://github.com/tbhworld/BlankClean/releases/latest) · [Builds](https://github.com/tbhworld/BlankClean/actions/workflows/desktop.yml) · [Build from source](docs/build.md)

BlankClean is an independent desktop app for compatible Xiaomi robot vacuums. Find a robot on your network, check its battery, pick rooms and start cleaning from your computer. You can try the interface in **Demo** without connecting anything.

![BlankClean overview with the demo S40 Pro](docs/overview.png)

## Choose a package

| System | Download | Saved connections |
| --- | --- | --- |
| macOS 14 or newer on Apple silicon | ZIP containing BlankClean.app | Keychain |
| Windows x64 | Setup EXE or MSI | Credential Manager |
| Linux x86-64 | AppImage, DEB or RPM | Desktop Secret Service |

Use one package for your system. Windows needs WebView2. Linux needs a running, unlocked Secret Service to remember credentials. If storage is unavailable, you can still connect for the current session. These are independent builds. The Mac app is ad hoc signed and has not been notarized. Windows installers have no publisher signature.

Open the **monitor icon → Language** to switch between English and Russian. Existing connections keep Russian by default. When switching would interrupt a temporary connection or active task, the new language applies at next launch.

## Connect locally

1. Put your already configured robot and computer on the same home network. Allow local network access if prompted.
2. Open **Connect → Nearby** and select the robot. Some routers block discovery. You can also use **IP and token**.
3. Enter your own 32-character miIO token once, then choose whether to save the connection. Discovery locates the device and does not provide its credential.
4. With auto-connect enabled, BlankClean retries after a network interruption and can find a saved robot at a new IP address. Cleaning commands are never replayed automatically.

**Xiaomi Home** is optional for local control. QR sign-in is available for compatible accounts and devices. It enables map updates on supported models. Turn off **Connection → Map from Xiaomi Home** to keep BlankClean local. This setting only controls the desktop client's requests.

## Maps and tools

![Demo 3D floor plan with sample rooms](docs/map.png)

- **Map → Rooms** can work over Wi-Fi when the robot supplies room IDs. Up-to-date walls, movement and zone coordinates require a supported map and Xiaomi Home session.
- **Map → Local plan** lets you import a screenshot or save the current map. BlankClean reopens the plan automatically. It can also use geometry from a previously recorded run. These plans are static, with coordinate-based cleaning disabled.
- **Insights** uses local history and comparable runs. Optional route recording retains up to 20 route maps. Delete these in History and delete a separately saved plan in Local plan.
- **Diagnostics** reads device properties and shows command acknowledgments. The separate remote control is experimental. Keep the robot in sight and verify that it stops.
- The Mac app also includes a menu bar item, mini widget, local voice commands and an optional Shortcuts signal. These integrations are specific to macOS.

The catalog has **173 model profiles**. Actual controls depend on firmware, local protocol support and device responses. S40 Pro discovery and read-only status have been checked on physical hardware with macOS. Other profiles and platforms have varying levels of simulator and build coverage. The screenshots use demo data.

## Privacy and credits

Never post tokens, sign-in codes, local addresses, home maps or personal device logs in a public issue. Review any diagnostic report before sharing. Removing a saved connection does not erase local history, presets or plans.

Built with [Tauri](https://v2.tauri.app/), Rust, Swift, Python and Three.js. The project includes code adapted from [ha-xiaomi-vacuum](https://github.com/roquerodrigo/ha-xiaomi-vacuum) and [xiaomi-vacuum-sdk](https://github.com/roquerodrigo/xiaomi-vacuum-sdk), and uses [MIoT profiles](https://miot-spec.org/miot-spec-v2/instances?status=all). See [third-party notices](licenses/). BlankClean is independent of Xiaomi.
