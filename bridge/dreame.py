"""One private pipe, one Dreamehome session. Never send credentials to the WebView."""
import hashlib
import json
from pathlib import Path
import re
from threading import Lock
from time import monotonic

from dreame_api import Cloud, Failure, OFFLINE

MODELS = json.loads(Path(__file__).with_name("dreame_models.json").read_text(encoding="utf-8"))
UNSUPPORTED = "Это устройство Dreamehome пока не поддерживается."
REJECTED = "Dreamehome не подтвердил команду. Проверьте состояние робота."
# Property and action IDs from Tasshack/dreame-vacuum, types.py (MIT).
FIELDS = {(2, 1): ("status", "0"), (2, 2): ("faults", "1"), (3, 1): ("battery", "2"),
          (4, 2): ("time", "6"), (4, 3): ("area", "7")}
ACTIONS = {"start": (2, 1), "resume": (2, 1), "pause": (2, 2), "stop": (4, 2), "home": (3, 1)}
STATES = {1: 4, 2: 1, 3: 5, 4: 15, 5: 6, 6: 2, 7: 17, 8: 12, 9: 7, 10: 6, 11: 10, 12: 16,
          13: 9, 14: 11, 16: 12, 17: 6, 18: 6, 21: 12, 22: 12, 23: 8, 24: 2, 25: 4, 27: 4,
          28: 6, 29: 1, 30: 12, 31: 6, 32: 12, 33: 12, 34: 12, 35: 12, 36: 12, 38: 4}


def readings(rows):
    out = {}
    if not isinstance(rows, list):
        return out
    for row in rows:
        if not isinstance(row, dict) or row.get("code", 0) != 0:
            continue
        key = (row.get("siid"), row.get("piid"))
        value = row.get("value")
        if not all(type(v) is int for v in key) or key not in FIELDS or type(value) is not int:
            continue
        name = FIELDS[key][0]
        if name == "status":
            out[name] = STATES.get(value, 0)
        elif name == "battery" and 0 <= value <= 100:
            out[name] = value
        elif name == "faults" and 0 <= value <= 65535:
            out[name] = [value] if value else []
        elif name in ("time", "area") and 0 <= value <= 100000:
            out[name] = value * (60 if name == "time" else 100)
    return out


class Robot:
    def __init__(self, api):
        self.api = api
        self.robots = []
        self.unit = None
        self.lock = Lock()
        self.pending = {}
        self.values = {}
        self.last = None

    def discover(self):
        choices = []
        for d in self.api.devices():
            model, did = d.get("model", ""), str(d.get("did") or "")
            if not model.startswith("dreame.vacuum.") or not re.fullmatch("[a-zA-Z0-9_-]{1,80}", did):
                continue
            self.robots.append((did, model))
            choices.append({"name": str(d.get("customName") or MODELS.get(model) or model)[:80],
                            "model": model, "supported": model in MODELS})
        return {"devices": choices}

    def changed(self, rows):
        with self.lock:
            self.pending.update(readings(rows))

    def poll(self, force=False):
        if force or self.last is None or monotonic() - self.last >= (60 if self.api.subscribed else 15):
            self.last = None
            with self.lock:
                self.pending.clear()
            params = [{"did": ref, "siid": s, "piid": p} for (s, p), (_, ref) in FIELDS.items()]
            fresh = readings(self.api.send("get_properties", params))
            if "status" not in fresh or "battery" not in fresh:
                raise Failure(OFFLINE)
            self.values = fresh
            self.last = monotonic()
        with self.lock:
            self.values.update(self.pending)
            self.pending.clear()
        return {**self.values, "reported": list(self.values), "model": self.api.model,
                "unit": self.unit, "provider": "dreamehome", "mqtt": self.api.subscribed,
                "rooms": [], "cloud": False, "hasCloud": False}

    def request(self, req):
        op = req.get("op")
        if not self.unit:
            index = req.get("index")
            if op != "select" or type(index) is not int or not 0 <= index < len(self.robots):
                raise Failure(UNSUPPORTED)
            did, model = self.robots[index]
            if model not in MODELS:
                raise Failure(UNSUPPORTED)
            self.api.select(did, model)
            self.unit = "dh" + hashlib.sha256(f"{self.api.region}:{did}".encode()).hexdigest()[:16]
            self.robots.clear()
            self.api.subscribe(self.changed)
            return self.poll()
        if req.get("unit") != self.unit:
            raise Failure(UNSUPPORTED)
        if op in ("poll", "refresh"):
            return self.poll(op == "refresh")
        if op not in ACTIONS or self.last is None:
            raise Failure(UNSUPPORTED)
        siid, aiid = ACTIONS[op]
        self.last = None  # force a read even when the acknowledgement is lost
        result = self.api.send("action", {"did": self.api.did, "siid": siid, "aiid": aiid, "in": []})
        if not isinstance(result, dict) or result.get("code") != 0:
            raise Failure(REJECTED)
        return {"ok": True}


def serve(req, http, stream, output):
    api = None
    try:
        account = req.pop("account", "").strip()
        api = Cloud(http, req.get("region"), account)
        api.login(account, req.pop("password", ""))
        del account
        robot = Robot(api)
        output(**robot.discover())
        for line in stream:
            try:
                output(**robot.request(json.loads(line)))
            except Failure as err:
                output(error=str(err))
            except Exception:
                output(error=OFFLINE)
    except Failure as err:
        output(error=str(err))
    except Exception:
        output(error=OFFLINE)
    finally:
        if api:
            api.close()
