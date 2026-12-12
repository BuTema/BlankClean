"""Dreamehome HTTP and MQTT for a single account and selected robot.

Wire vocabulary, signing and request formats adapted from Tasshack/dreame-vacuum
fec086caf064f2681e8bcc7be20a0d0ef54f444d, protocol.py (MIT, see licenses/dreame-vacuum.txt).
Uses standard TLS with peer and hostname verification. No API responses are logged.
"""
import base64
import hashlib
import json
import re
import secrets
import ssl
import time
import zlib
from urllib.parse import quote

import certifi
import paho.mqtt.client as mqtt
from cryptography.hazmat.primitives import padding
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

DREAME_STRINGS = (
    "H4sIAAAAAAAC/41U23LiOBD9FSpVQ81uLcYy4eJN8UDCMDCzCRtuAbamKCEJW4ksOZaAwNevWjYJzFN4MH36pu6jbv135XFlPJoxnDDPMBJf/XWFakGjaf9HnYNY3H3ZJOOfafPL5NWqus5xNU5wZmKVsGrgIS8sfeX/xkqymxIfjkuo5V176KY0Jliwas3z/T9s5C3WnJSW/R9i8YTEPOjtSX/xNnzpPc6TUfDYTztT1FvOZDwcdqO2DfDdzwraYLPVVkiwNiybcmrlNZe0qxLMpQVpplKWmYMVbTcDsJdTrPVeZRRSVfP+Knhr4qpyX6NeGIRiQpjWqxPM2CZjOn7H7C3lVrHiuTHiCgTDJJZm5QopUm81yyr28LwEQFBhjt4bKCwUGwyRbMcJs4Lg2swCsMuNyg3Dyd0gB8qQQkpxhhNd+DscQXSiKBOuOmLb1R8l2dMqRCXAIJP0TiUJPlW04QJC4U9a14JCiDWHFGBsj1AZEBox03WFdvOq9W/4jFqLpkBDJ2ISCgSdyvgRm3PaKo42oqSFplKch9NUcOIcq8/aeaer4nS1l0JhOs1Erhhqjeil1g1xona4AiPs5V3fW3w2qcgLvOvPTKpLZjK13dlezvJNctVFSv9zw18FpivrjNOIVWEEqo5WDjz28rv49m3yrI/bP+eD+lH29QB65dGbSF73y19N9bSc9qCne+oHz4fR63G7QY+3448LSJi7DrJr49WHNhPkA6QamJdsD9fII3clPGF2PJMU1t4P/IZfczuHrFSv13LRquo1mE/1EhuTVm2DgQemriXC9oj80ldqxb+5gmbXT2GwmIUx6Xcas2f6z9p/UJMeuaYv8e1jrddfRG1YyhuC5Q7rPtaxg3u2jsQ72nHN7QQO6EkTZbByMC7t02qXNbF738ZClFOBzUZlSbvz0B0NB92yc7TLrbbSlIFxmHPIU3aq7OBkgWX0W/KLF+DTJ1xEQUba/7Gj86UgIifiYX7r33+fNai/R5PjqH//PWzgvSOiYDG8ILFQNi6U9dOTiNw3Vu4dOK2S3eXILaGx3eiNHV4miaJcRmdOlyrJSLGb8A6ml+ZNgDBtXrN6iBsIoTVDtEX8ALFGfd0KEQlwYNWNJl6vW6TO/GbI/JAFpIVbtVoIc5e8GnP163+JjsKlZAYAAA=="
)

# Some Dreame brokers serve a private chain. Trust its specific root only on
# the MQTT connection to the validated vendor hostname, never for account HTTP.
BROKER_ROOT = """-----BEGIN CERTIFICATE-----
MIIDDzCCAfegAwIBAgIJAPvMK3fFXUEgMA0GCSqGSIb3DQEBCwUAMB0xGzAZBgNV
BAMMEkdsb2JhbFNpZ24gUm9vdCBDQTAgFw02OTEyMzExNjAwMDBaGA8yOTY5MDUw
MjE2MDAwMFowHTEbMBkGA1UEAwwSR2xvYmFsU2lnbiBSb290IENBMIIBIjANBgkq
hkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAtdVI+1rZpIpB8YlmnzWFnvJyGzlBbxEh
RwgSanox6OypwX27htEFFJzMxz5YGv9nABm3b3SUB+0zcAkJYw/Q9lZoT1w0m9Cr
5KJMxofpD8JjsZWFE5hvJ5NIyRS4tOgimGsIfvHGMzihZ9sLnq7kBtX7u5hIv/A5
eSvifaroS2NombTFMQrV6ZNIvpFALbMUbp02+mexm7P59c7OzJVupQAWJSFOepIu
UwhyYLe1oR/HTiKcIuzDSp49QxhSNYuLpSUOYo/YU4GTMoKEhXD7u+AyeOzuHrnV
H7+/U7TlXFtMkyt+ZwQw+s8+/jzi4v9jG5XL82uVbr2FN0EC0PEhrwIDAQABo1Aw
TjAdBgNVHQ4EFgQUQXiLQz2aun8vl2Hy1RCja8nZ4qMwHwYDVR0jBBgwFoAUQXiL
Qz2aun8vl2Hy1RCja8nZ4qMwDAYDVR0TBAUwAwEB/zANBgkqhkiG9w0BAQsFAAOC
AQEAaAuVj1RNRRXfV7wk2VtLr6aKPoi7mlG9OSijHxAbmwV1KMyGR6gUpqToBpe/
xQN+AjJK1Unex0hkN7+RZhpe8ajWqtniZ+oq9Xd+be0JW2KqZmA18r5arJj4DiCt
Asa557/RNxuiIMc/uwvPtVq2C9uPX562esS02e2bRODH+l+aKcFzeCKotccJGej7
NrfwypYpmoqrwko/4pe9cMBc3O1CLl2ZYy+YreHMFitmL6xGnC4a6HuTcZgK/ntj
zewB8u+e2dMQwnBclahtLtb8oMmCHCWlgMTVU1MrjlWldvULalpMnIE5gsHKNXeC
z0PJitlGIfun4TuQQhVCf5B2aA==
-----END CERTIFICATE-----
"""

S = json.loads(zlib.decompress(base64.b64decode(DREAME_STRINGS), 47))
REGIONS = {"eu", "cn", "us", "ru", "sg", "kr", "by"}
LOGIN = "Проверьте аккаунт и регион Dreamehome."
OFFLINE = "Нет ответа от Dreamehome. Проверьте подключение."
EXPIRED = "Сеанс Dreamehome истёк. Подключитесь заново."


class Failure(Exception):
    """Only these fixed messages may cross the IPC boundary."""


def digest(text):
    return hashlib.md5(text.encode()).hexdigest()


def splice(obj, top=True):
    parts = []
    for key, value in sorted(obj.items()):
        if isinstance(value, dict):
            inner = splice(value, False)
            parts.append(f"{key}=[{inner}]" if inner else f"{key}=]")
        elif isinstance(value, list):
            if top:
                parts.append(f"{key}=" + json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False))
        elif top and isinstance(value, str):
            parts.append(f"{key}={value}")
        else:
            parts.append(f"{key}=" + json.dumps(value, ensure_ascii=False))
    return "&".join(parts)


class Cloud:
    def __init__(self, http, region, account):
        if region not in REGIONS or not account or len(account) > 320:
            raise Failure(LOGIN)
        self.http = http
        self.http.trust_env = False
        self.region = region
        self.base = f"https://{region}{S[0]}:{S[1]}"
        self.session = secrets.token_hex(16)
        self.tag = S[71] + digest(account + "c")[:8] + S[72] + digest(account + "w")[:8]
        self.auth = {}
        self.counter = secrets.randbelow(100)
        self.client = None
        self.subscribed = False
        self.expires = 0

    def headers(self, content_type):
        headers = {
            S[42].lower(): S[79], S[58]: S[59] + S[65] + self.tag + S[73] + self.session,
            S[88]: "gzip", S[44]: self.auth.get(S[17]) or S[5],
            S[43]: S[4], S[45]: content_type,
        }
        fields = [self.auth.get(k) for k in ("region", "lang", "country")]
        if all(fields):
            padder = padding.PKCS7(128).padder()
            data = padder.update("|".join(fields).encode()) + padder.finalize()
            cipher = Cipher(algorithms.AES(S[55].encode()), modes.ECB()).encryptor()
            headers[S[60]] = base64.b64encode(cipher.update(data) + cipher.finalize()).decode()
        return headers

    def post(self, path, headers, body):
        result = self.http.post(self.base + path, headers=headers, data=body,
                                allow_redirects=False, timeout=(5, 10), verify=certifi.where())
        if result.status_code in (400, 401, 403):
            raise Failure(EXPIRED if self.auth else LOGIN)
        if result.status_code != 200:
            raise Failure(OFFLINE)
        return result.json()

    def login(self, account=None, password=None):
        if self.auth:
            if not self.auth.get(S[14]):
                raise Failure(EXPIRED)
            form = S[77] + self.auth[S[14]]
        else:
            if not password or len(password) > 1024:
                raise Failure(LOGIN)
            form = S[74] + quote(account, safe="") + S[11] + digest(password + S[2])
        result = self.post(S[12], self.headers("application/x-www-form-urlencoded"), form)
        if not result.get(S[13]) or not result.get("uid"):
            raise Failure(EXPIRED if self.auth else LOGIN)
        self.auth = result
        self.expires = time.monotonic() + max(30, int(result[S[15]]) - 90)
        if self.client:
            self.client.username_pw_set(str(result["uid"]), result[S[13]])

    def call(self, path, params=None):
        if time.monotonic() >= self.expires:
            self.login()
        headers = self.headers(S[46])
        headers[S[41]] = self.auth[S[13]]
        body = None
        if params is not None:
            timestamp = int(time.time() * 1000)
            signature = digest(splice(params) + str(timestamp) + S[55])
            body = json.dumps({**params, S[63]: signature, S[64]: timestamp}, separators=(",", ":"))
        response = self.post("/" + path, headers, body)
        if response.get("code", 0) != 0 or response.get("success") is False or not response.get("data"):
            raise Failure(OFFLINE)
        return response["data"]

    def devices(self):
        return self.call("/".join(S[k] for k in (18, 19, 22, 23)))["page"]["records"]

    def select(self, did, model):
        info = self.call("/".join(S[k] for k in (18, 19, 22, 24)), {"did": did})
        if str(info.get("did")) != did or info.get("model") != model:
            raise Failure(OFFLINE)
        self.did = did
        self.model = model
        self.owner = str(info.get(S[7]) or "")
        # Broker information can only come from the authenticated device detail.
        host, _, port = (info.get(S[8]) or "").lower().partition(":")
        if host and not re.fullmatch(r"[a-z0-9-]+(?:\.[a-z0-9-]+)*\.dreame\.tech", host):
            raise Failure(OFFLINE)
        self.host = host
        self.port = int(port) if port.isdecimal() and 0 < int(port) <= 65535 else None

    def send(self, method, params):
        self.counter += 1
        shard = "-" + self.host.split(".")[0] if self.host else ""
        envelope = {"did": self.did, "id": self.counter}
        data = self.call(f"{S[32]}{shard}/{S[22]}/{S[33]}", {
            **envelope, "data": {**envelope, "method": method, "params": params}
        })
        return data.get("result")

    def subscribe(self, callback):
        if not self.host or not self.port or not re.fullmatch("[a-zA-Z0-9_-]+", self.owner):
            return
        regions = [self.region, "sg"] if self.region == "kr" else [self.region]
        topics = [f"/{S[6]}/{self.did}/{self.owner}/{self.model}/{region}/" for region in regions]

        def connected(client, userdata, flags, code, properties):
            self.subscribed = False
            if not code.is_failure:
                client.subscribe([(topic, 0) for topic in topics])

        def subscribed(client, userdata, mid, codes, properties):
            self.subscribed = any(not c.is_failure for c in codes)

        def disconnected(*args):
            self.subscribed = False

        def receive(client, userdata, message):
            if message.topic not in topics or len(message.payload) > 512_000 or message.retain:
                return
            try:
                event = json.loads(message.payload)["data"]
                if event.get("method") == "properties_changed" and str(event.get("did", self.did)) == self.did:
                    callback(event["params"])
            except (TypeError, KeyError, ValueError, AttributeError):
                return

        key = S[47] + digest(self.did + S[90] + self.session)
        client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=key, clean_session=True)
        client.on_connect, client.on_disconnect = connected, disconnected
        client.on_subscribe, client.on_message = subscribed, receive
        context = ssl.create_default_context(cafile=certifi.where())
        context.load_verify_locations(cadata=BROKER_ROOT)
        client.tls_set_context(context)
        client.username_pw_set(str(self.auth["uid"]), self.auth[S[13]])
        client.reconnect_delay_set(2, 60)
        host = self.host.replace("10100", "10000") if self.region == "kr" else self.host
        client.connect_async(host, self.port, keepalive=60)
        self.client = client
        client.loop_start()

    def close(self):
        if self.client:
            self.client.disconnect()
            self.client.loop_stop()
        self.http.close()
