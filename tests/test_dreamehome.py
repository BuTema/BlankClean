"""Offline checks of the Dreamehome adapter against a fake cloud."""
import hashlib
import json

import requests

from dreamehome import DreameHomeClient, DreameHomeError, read_status, send_action
from dreamehome.client import signed


class Response:
    def __init__(self, payload, status=200):
        self.payload, self.status_code = payload, status

    def json(self):
        return self.payload


class Cloud:
    def __init__(self):
        self.calls, self.asleep, self.action_code = [], False, 0

    def post(self, url, data, headers, timeout, allow_redirects):
        assert url.startswith("https://eu.iot.dreame.tech:13267/") and not allow_redirects
        self.calls.append((url, data, headers))
        if url.endswith("/oauth/token"):
            assert "dreame-auth" not in headers and "secret" not in data
            return Response({"access_token": "TOKEN", "refresh_token": "REFRESH"})
        assert headers["dreame-auth"] == "TOKEN"
        if url.endswith("/listV2"):
            records = [
                {"did": 42, "model": "dreame.vacuum.r5039h", "bindDomain": "10000.mt.example:19973",
                 "customName": "", "deviceInfo": {"displayName": "L50s Pro Ultra"}},
                {"did": 7, "model": "dreame.mower.p2255"},
            ]
            return Response({"code": 0, "data": {"page": {"records": records}}})
        body = json.loads(data)
        assert body["sign"] == signed({k: v for k, v in body.items() if k not in ("sign", "timestamp")},
                                      body["timestamp"])["sign"]
        if url.endswith("/iotstatus/props"):
            rows = [{"key": "2.1", "value": "6"}, {"key": "3.1", "value": "90"}]
            return Response({"code": 0, "data": rows})
        assert "/dreame-iot-com-10000/device/sendCommand" in url
        if self.asleep:
            return Response({"code": 80001, "msg": "timeout"})
        command = body["data"]
        if command["method"] == "action":
            return Response({"code": 0, "data": {"result": {"code": self.action_code}}})
        values = {(2, 1): 6, (2, 2): 0, (3, 1): 81, (4, 2): 3, (4, 3): 12}
        rows = [{**p, "code": 0, "value": values[p["siid"], p["piid"]]} for p in command["params"]]
        return Response({"code": 0, "data": {"result": rows}})


def fails(function, *args):
    try:
        function(*args)
    except DreameHomeError as error:
        return str(error)
    raise AssertionError("expected DreameHomeError")


# Fixed vector: nested lists are excluded from the signature, strings are quoted.
body = {"did": "1", "id": 2, "data": {"method": "action", "params": [1]}}
expected = hashlib.md5(b'data=[method="action"]&did=1&id=21000EETjszu*XI5znHsI').hexdigest()
assert signed(body, 1000)["sign"] == expected

cloud = Cloud()
client = DreameHomeClient("eu", cloud)
fails(client.devices)
client.login("user+a@example.com", "secret")
assert "username=user%2Ba%40example.com" in cloud.calls[-1][1]
devices = client.devices()
assert [d["model"] for d in devices] == ["dreame.vacuum.r5039h"]
robot = devices[0]
assert robot["did"] == "42" and robot["name"] == "L50s Pro Ultra"

state = read_status(client, robot)
assert state == {"model": "dreame.vacuum.r5039h", "status": 2, "rawStatus": 6, "battery": 81,
                 "time": 180, "area": 1200, "faults": [], "cached": False}
send_action(client, robot, "locate")
assert json.loads(cloud.calls[-1][1])["data"]["params"] == {"did": "42", "siid": 7, "aiid": 1, "in": []}

cloud.asleep = True
state = read_status(client, robot)
assert state["cached"] and state["battery"] == 90 and state["status"] == 2 and state["time"] is None
before = len(cloud.calls)
fails(send_action, client, robot, "start")
assert len(cloud.calls) == before + 1, "a movement command must not be retried"

cloud.asleep, cloud.action_code = False, -1
fails(send_action, client, robot, "start")
fails(send_action, client, robot, "unknown")
fails(DreameHomeClient, "evil.example/")


class Offline:
    def post(self, *args, **kwargs):
        raise requests.ConnectionError("password=private")


message = fails(DreameHomeClient("eu", Offline()).login, "user", "private")
assert "private" not in message
print("PASS · Dreamehome sign-in, discovery, status and commands (offline)")
