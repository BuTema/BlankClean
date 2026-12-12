"""HTTP client for the Dreamehome cloud.

Ported in reduced form from the Dreame protocol in Tasshack/dreame-vacuum (MIT).
The values below are the public identifiers of the Dreamehome mobile app, not
user secrets.
"""
import hashlib
import json
import random
import time
from urllib.parse import quote

import requests

REGIONS = ("eu", "us", "cn", "ru", "sg", "kr")
_PORT = 13267
_PASSWORD_SALT = "RAylYC%fmSKp7%Tq"
_SIGN_KEY = "EETjszu*XI5znHsI"
_BASIC = "Basic ZHJlYW1lX2FwcHYxOkFQXmR2QHpAU1FZVnhOODg="
_AGENT = "Dreame_Smarthome/2.1.9 (iPhone; iOS 18.4.1; Scale/3.00)"
_TENANT = "000000"
_TIMEOUT = 10


class DreameHomeError(Exception):
    """A failure that is safe to show: it never contains credentials or tokens."""


def _spliced(obj, top=True):
    """Canonical form of a request body, as the cloud expects it to be signed."""
    parts = []
    for key in sorted(obj):
        value = obj[key]
        if isinstance(value, dict):
            inner = _spliced(value, False)
            parts.append(f"{key}=[{inner}]" if inner else f"{key}=]")
        elif isinstance(value, list):
            if top:
                text = json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
                parts.append(f"{key}={text}")
        elif isinstance(value, bool):
            parts.append(f"{key}={'true' if value else 'false'}")
        elif value is None:
            parts.append(f"{key}=null")
        elif top:
            parts.append(f"{key}={value}")
        else:
            parts.append(f"{key}={json.dumps(value, ensure_ascii=False)}")
    return "&".join(parts)


def signed(params, ms=None):
    ms = int(time.time() * 1000) if ms is None else ms
    base = _spliced(params) + str(ms) + _SIGN_KEY
    return {**params, "sign": hashlib.md5(base.encode()).hexdigest(), "timestamp": ms}


class DreameHomeClient:
    def __init__(self, region="eu", session=None):
        if region not in REGIONS:
            raise DreameHomeError("Unknown Dreamehome region.")
        self._base = f"https://{region}.iot.dreame.tech:{_PORT}"
        self._session = session or requests.Session()
        self._token = None
        self._request_id = random.randint(1, 9000)
        self.refresh_token = None

    def _post(self, path, body, content_type):
        headers = {
            "User-Agent": _AGENT,
            "authorization": _BASIC,
            "tenant-id": _TENANT,
            "content-type": content_type,
        }
        if self._token:
            headers["dreame-auth"] = self._token
        try:
            response = self._session.post(
                self._base + path, data=body, headers=headers, timeout=_TIMEOUT, allow_redirects=False
            )
        except requests.RequestException as error:
            raise DreameHomeError(f"No connection to Dreamehome ({type(error).__name__}).") from None
        try:
            payload = response.json()
        except ValueError:
            payload = None
        if response.status_code != 200 or not isinstance(payload, dict):
            code = payload.get("code") if isinstance(payload, dict) else None
            raise DreameHomeError(f"Dreamehome rejected the request (HTTP {response.status_code}, code {code}).")
        return payload

    def login(self, username, password):
        digest = hashlib.md5((password + _PASSWORD_SALT).encode()).hexdigest()
        body = (
            "grant_type=password&scope=all&platform=ANDROID&type=account"
            f"&username={quote(username, safe='')}&password={digest}"
        )
        try:
            payload = self._post("/dreame-auth/oauth/token", body, "application/x-www-form-urlencoded")
        except DreameHomeError as error:
            raise DreameHomeError(f"{error} Check the account, password and region.") from None
        if not payload.get("access_token"):
            raise DreameHomeError("Dreamehome did not return a session. Check the account and region.")
        self._token = payload["access_token"]
        self.refresh_token = payload.get("refresh_token")

    def call(self, path, params=None):
        """Signed API call. Returns the `data` field of a successful answer."""
        if not self._token:
            raise DreameHomeError("Sign in first.")
        body = None if params is None else json.dumps(signed(params), separators=(",", ":"))
        payload = self._post(path, body, "application/json")
        if payload.get("code") != 0:
            raise DreameHomeError(f"Dreamehome error code {payload.get('code')}.")
        return payload.get("data")

    def devices(self):
        data = self.call("/dreame-user-iot/iotuserbind/device/listV2")
        records = ((data or {}).get("page") or {}).get("records") or []
        return [
            {
                "did": str(item["did"]),
                "model": item.get("model") or "",
                "name": item.get("customName") or (item.get("deviceInfo") or {}).get("displayName") or "",
                "domain": item.get("bindDomain") or "",
            }
            for item in records
            if ".vacuum." in (item.get("model") or "")
        ]

    def command(self, device, method, params):
        """Relay one command to the robot. Never retried: it may move the robot."""
        prefix = device["domain"].split(".")[0]
        suffix = f"-{prefix}" if prefix else ""
        self._request_id += 1
        did = device["did"]
        data = self.call(
            f"/dreame-iot-com{suffix}/device/sendCommand",
            {
                "did": did,
                "id": self._request_id,
                "data": {"did": did, "id": self._request_id, "method": method, "params": params},
            },
        )
        if not isinstance(data, dict) or "result" not in data:
            raise DreameHomeError("The robot did not answer. Check that it is online.")
        return data["result"]

    def cached_properties(self, device, keys):
        """Last values the cloud has stored. Works while the robot is asleep."""
        data = self.call(
            "/dreame-user-iot/iotstatus/props", {"did": device["did"], "keys": ",".join(keys)}
        )
        return {row["key"]: row.get("value") for row in data or [] if "key" in row}
