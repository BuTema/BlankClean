#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
out="${1:-build}/BlankClean.app"
if [ ! -x build/dist/CloudBridge/CloudBridge ]; then
  bash bridge/build.sh
fi
cargo build --release --locked -j 6
mkdir -p "$out/Contents/"{MacOS,Resources}
cp target/release/blankclean "$out/Contents/MacOS/BlankClean"
cp Info.plist "$out/Contents/"
cp icons/BlankClean.icns "$out/Contents/Resources/"
ditto build/dist/CloudBridge "$out/Contents/Resources/CloudBridge"
ditto locales "$out/Contents/Resources"
ditto licenses "$out/Contents/Resources/licenses"
cp LICENSE "$out/Contents/Resources/licenses/BlankClean.txt"
codesign --force --deep --sign - "$out"
codesign --verify --deep --strict --verbose=2 "$out"
