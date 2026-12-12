#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
python -m PyInstaller --clean -y --noupx --onedir --add-data "$PWD/bridge/dreame_models.json:." --name CloudBridge --specpath build --distpath build/dist --workpath build/tmp bridge/cloud.py
