#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
python3 -m PyInstaller --clean -y --noupx --onedir --name CloudBridge --specpath build --distpath build/dist --workpath build/tmp bridge/cloud.py
