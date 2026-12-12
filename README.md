<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/art/hero-dark-en.png"><img src="docs/art/hero-light-en.png" width="100%" alt="BlankClean — Control your Xiaomi robot vacuum from your desktop"></picture>
</p>

<p align="center">
  <a href="https://github.com/tbhworld/BlankClean/releases/latest"><img alt="release" src="https://img.shields.io/github/v/release/tbhworld/BlankClean?label=release&amp;style=flat&amp;labelColor=303b4b&amp;color=2272d5"></a>  <a href="https://github.com/tbhworld/BlankClean/releases/latest"><img alt="downloads" src="https://img.shields.io/github/downloads/tbhworld/BlankClean/total?label=downloads&amp;style=flat&amp;labelColor=303b4b&amp;color=187990"></a>  <a href="https://github.com/tbhworld/BlankClean/stargazers"><img alt="stars" src="https://img.shields.io/github/stars/tbhworld/BlankClean?label=stars&amp;style=flat&amp;labelColor=303b4b&amp;color=966716"></a>  <a href="https://github.com/tbhworld/BlankClean/actions/workflows/desktop.yml"><img alt="build" src="https://img.shields.io/github/actions/workflow/status/tbhworld/BlankClean/desktop.yml?label=build&amp;style=flat&amp;labelColor=303b4b&amp;color=238458"></a>
</p>

<p align="center">
  <a href="https://github.com/tbhworld/BlankClean/releases/download/v1.1.5/BlankClean-macOS-arm64.zip"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/art/mac-dark.png"><img src="docs/art/mac-light.png" width="31.3%" alt="Download for macOS · Apple silicon"></picture></a>&nbsp; <a href="https://github.com/tbhworld/BlankClean/releases/download/v1.1.5/BlankClean_1.1.5_x64-setup.exe"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/art/win-dark.png"><img src="docs/art/win-light.png" width="31.3%" alt="Download for Windows · x64"></picture></a>&nbsp; <a href="https://github.com/tbhworld/BlankClean/releases/download/v1.1.5/BlankClean_1.1.5_amd64.AppImage"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/art/linux-dark.png"><img src="docs/art/linux-light.png" width="31.3%" alt="Download for Linux · AppImage"></picture></a>
</p>

<p align="center">
  <a href="README.ru.md"><strong>Русский</strong></a> &nbsp; · &nbsp; <a href="https://github.com/tbhworld/BlankClean/releases/latest">All downloads</a> &nbsp; · &nbsp; <a href="#quick-start">Quick start</a> &nbsp; · &nbsp; <a href="https://github.com/tbhworld/BlankClean/issues/new">Report an issue</a>
</p>

## [Dreamehome in v1.1.5](https://github.com/tbhworld/BlankClean/releases/tag/v1.1.5)

Experimental support for the **Dreame L50s Pro Ultra** and **L50s Pro Ultra Complete** is here. Open **Connect → Dreamehome** and choose a robot from your account. Commands go through the Dreame cloud. Sign in again after restarting. Maps and room selection are unavailable for this connection. [Setup and testing guide](docs/dreamehome.md)

## Inside BlankClean

<p align="center">
  <a href="docs/overview.png"><img width="48.5%" src="docs/overview.png" alt="Cleaning controls"></a>&nbsp; <a href="docs/map.png"><img width="48.5%" src="docs/map.png" alt="3D floor plan"></a>
</p>

**Local control.** Discover your robot over Wi-Fi, check its charge and select rooms. With auto-connect enabled, BlankClean can find a saved robot even after its IP address changes.

**Maps and routes.** Rotate the 3D floor plan, replay a cleaning run or see which areas got the most passes. Live maps require a compatible model and a Xiaomi Home session. A saved plan stays available offline for reference.

**Robot features.** Open **Overview → Features** to see commands listed for the model, readings received from your robot and which features need Xiaomi Home.

## [What's new in v1.1](https://github.com/tbhworld/BlankClean/releases/tag/v1.1.0)

<p align="center">
  <a href="docs/activity.png"><img width="48.5%" src="docs/activity.png" alt="Weekly goals and cleaning calendar"></a>&nbsp; <a href="docs/health.png"><img width="48.5%" src="docs/health.png" alt="Robot health and supply life"></a>
</p>

- **Insights → Activity.** Set weekly goals, pick a date in the calendar and export a monthly PNG with totals only. Maps and room names stay out of the report.
- **Insights → Health.** Compare battery use and check brush, filter and mop life. When the robot reports remaining hours, the app can estimate replacement dates from past runs.
- **Map → Map insights.** Compare routes, see pass frequency over up to 30 days, place furniture and link rooms. Gaps show where the app has no recorded pass.
- **Settings → General.** Enable warnings about possible stalls and low supply life. Choose how many observed runs should trigger a dustbin reminder.
- **Settings → Privacy.** Local only mode ends the Dreamehome session and blocks Xiaomi Home sign-in and map requests for all robots. The counter shows cloud requests since launch.

## Quick start

**Dreamehome** · [Sign in and select a robot](docs/dreamehome.md)

**Local control and Xiaomi Home**

1. Connect your configured robot and computer to the same home network. Allow local network access if prompted.
2. Open **Connect → Nearby** and select the robot. If discovery is blocked, use **IP and token**.
3. For local control without a Xiaomi Home account, enter your robot’s 32-character hexadecimal miIO token. Discovery finds the address only. You can also sign in by QR under **Xiaomi Home** on supported devices.
4. Save the connection and turn on **Connect automatically at launch** to reconnect after a restart. BlankClean never repeats a cleaning command automatically.

Try **Demo** without connecting a robot. To change the language, select the **monitor icon → Language**. If switching would interrupt a temporary connection or a task, the change takes effect at next launch.

<details>
<summary><strong>Downloads and system requirements</strong></summary>

| System | Package | Credential storage |
| --- | --- | --- |
| macOS 14+ · Apple silicon | [ZIP](https://github.com/tbhworld/BlankClean/releases/download/v1.1.5/BlankClean-macOS-arm64.zip) | Keychain |
| Windows x64 · WebView2 | [EXE](https://github.com/tbhworld/BlankClean/releases/download/v1.1.5/BlankClean_1.1.5_x64-setup.exe) or [MSI](https://github.com/tbhworld/BlankClean/releases/download/v1.1.5/BlankClean_1.1.5_x64_en-US.msi) | Credential Manager |
| Linux x86-64 | [AppImage](https://github.com/tbhworld/BlankClean/releases/download/v1.1.5/BlankClean_1.1.5_amd64.AppImage), [DEB](https://github.com/tbhworld/BlankClean/releases/download/v1.1.5/BlankClean_1.1.5_amd64.deb) or [RPM](https://github.com/tbhworld/BlankClean/releases/download/v1.1.5/BlankClean-1.1.5-1.x86_64.rpm) | Secret Service |

The macOS build has an ad hoc signature and is not notarized. Windows installers are unsigned. On Linux, unlock Secret Service to save credentials. If storage is unavailable, you can still connect for this session.

Use the SHA-256 values in `SHA256SUMS` on the [release page](https://github.com/tbhworld/BlankClean/releases/latest) to check your download. The counter includes every release asset, including `SHA256SUMS`. One person can account for several downloads.

</details>

<details>
<summary><strong>Compatibility and offline use</strong></summary>

The catalog lists 173 local profiles and 8 experimental Dreamehome profiles. Dreamehome has been tested with simulated devices only. Features depend on model, firmware and local protocol support. Physical hardware checks covered discovery and status on an S40 Pro with macOS. Windows and Linux builds were tested with a simulator. The screenshots use demo data.

Room selection works without a map when the robot supplies room IDs. Turn off **Connection → Map from Xiaomi Home** to stop cloud map requests from BlankClean. This leaves the robot’s own settings unchanged. Under **Map → Local plan**, import a screenshot or save the current map. BlankClean can also reuse the layout of a recorded run. Static plans are for viewing only.

Menu bar controls, the widget, voice commands and Shortcuts are macOS-specific. Remote control is experimental. Keep the robot in sight and verify that it stops.

</details>

<details>
<summary><strong>Privacy and troubleshooting</strong></summary>

To receive alerts, keep BlankClean open and allow notifications in system settings. You can minimize the window.

Activity totals use complete runs from the last 250 local records. The time saved estimate uses your manual cleaning speed. Route recording is optional and retains up to 20 route maps. Delete them in **History**. Delete a separate saved plan in **Local plan**. Removing a saved connection leaves history, plans and presets in place.

Before sharing a diagnostic report, review it for personal details. Keep tokens, QR codes, network addresses, maps and personal logs out of public issues.

</details>

## Development

[Build from source](docs/build.md) · [Automated checks](https://github.com/tbhworld/BlankClean/actions/workflows/desktop.yml) · [Third-party notices](licenses/)

BlankClean is independent of Xiaomi and Dreame. Built with Rust, Tauri, Swift, Python and Three.js. Includes code adapted from [ha-xiaomi-vacuum](https://github.com/roquerodrigo/ha-xiaomi-vacuum) and [xiaomi-vacuum-sdk](https://github.com/roquerodrigo/xiaomi-vacuum-sdk) and uses [MIoT profiles](https://miot-spec.org/miot-spec-v2/instances?status=all).

[MIT license](LICENSE) · [Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security](SECURITY.md) · [Accessibility](ACCESSIBILITY.md)

Dreamehome support is based on [dreame-vacuum](https://github.com/Tasshack/dreame-vacuum) by Tasshack and uses [Eclipse Paho](https://github.com/eclipse-paho/paho.mqtt.python) for MQTT.
