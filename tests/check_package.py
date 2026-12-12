"""Check the installed adapter layout offline using an invalid region."""
import json
from pathlib import Path
import subprocess
import sys

root = Path(sys.argv[1]).resolve()
notice = root / "licenses" / "BlankClean.txt"
assert notice.read_bytes() == (Path(__file__).resolve().parents[1] / "LICENSE").read_bytes()
print("PASS · package includes the BlankClean license")
name = "CloudBridge.exe" if sys.platform == "win32" else "CloudBridge"
exe = root / "CloudBridge" / name
assert exe.is_file(), f"Missing bundled helper: {exe}"
result = subprocess.run(
    [str(exe)], input=b'{"op":"map","region":"test-invalid"}\n',
    capture_output=True, timeout=30, check=True,
)
assert json.loads(result.stdout) == {"error": "Проверьте регион Xiaomi Home."}
print("PASS · packaged helper runs without credentials or network access")

result = subprocess.run(
    [str(exe)], input=b'{"op":"dreame","region":"test-invalid"}\n',
    capture_output=True, timeout=30, check=True,
)
assert json.loads(result.stdout) == {"error": "Проверьте аккаунт и регион Dreamehome."}
assert b"BC_REQUEST" not in result.stderr
print("PASS · Dreamehome adapter and model data loaded offline")
