# BlankClean

Independent desktop app for compatible Xiaomi robot vacuums. The Rust client controls a paired robot on your local network. The optional Xiaomi Home adapter supplies QR sign-in and updated maps. Model profiles describe expected functions. Support depends on device firmware.

This repository contains source code for macOS (Apple silicon), Windows and Linux (x64). See [Desktop builds](https://github.com/tbhworld/BlankClean/actions/workflows/desktop.yml) for platform checks. Native macOS integrations use Swift. Windows and Linux use their own credential stores and native notifications.

Keep tokens, map files, device addresses and sign-in codes out of issues and pull requests. The simulator uses synthetic data on loopback. Third-party notices are in [licenses](licenses/).
