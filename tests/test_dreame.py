"""Offline transcript tests. Neither DNS nor a real robot is required."""
import hashlib
import io
import json
import ssl
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

import dreame
from dreame_api import Cloud, Failure, LOGIN, OFFLINE, S

MODEL = "dreame.vacuum.r502ka"
DID = "dev42"
INFO = {"did": DID, "model": MODEL, "masterUid": "owner", "bindDomain": "node.eu.iot.dreame.tech:8883"}
AUTH = {"uid": "user", S[13]: "access", S[14]: "renew", S[15]: 3600,
        "region": "eu", "country": "FR", "lang": "fr"}
ROWS = [{"siid": s, "piid": p, "value": v, "code": 0}
        for (s, p), v in zip(dreame.FIELDS, [12, 0, 62, 3, 5])]


def ok(data):
    return {"code": 0, "data": data}


def response(data):
    return SimpleNamespace(status_code=200, json=lambda: data)


class Protocol(unittest.TestCase):
    def setUp(self):
        self.http = Mock()
        self.api = Cloud(self.http, "eu", "test@example.invalid")
        self.robot = dreame.Robot(self.api)
        self.client = Mock()
        mock = patch("dreame_api.mqtt.Client", return_value=self.client)
        mock.start()
        self.addCleanup(mock.stop)

    def transcript(self, *extra):
        records = [dict(INFO, customName="Hall"), dict(INFO, model="dreame.vacuum.r5039x")]
        self.http.post.side_effect = [response(data) for data in (
            AUTH, ok({"page": {"records": records}}), ok(INFO), ok({"result": ROWS}), *extra)]
        self.api.login("test@example.invalid", "synthetic-password")
        choices = self.robot.discover()
        self.assertNotIn(DID, json.dumps(choices))
        self.assertEqual([True, False], [d["supported"] for d in choices["devices"]])
        return self.robot.request({"op": "select", "index": 0})

    def test_login_mqtt_action_fallback(self):
        d = self.transcript(ok({"result": {"code": 0}}), ok({"result": ROWS}))
        self.assertEqual([d[k] for k in ("status", "battery", "time", "area")], [16, 62, 180, 500])
        self.assertNotIn(DID, json.dumps(d))
        self.assertNotIn("access", json.dumps(d))
        context = self.client.tls_set_context.call_args.args[0]
        self.assertTrue(context.check_hostname)
        self.assertEqual(context.verify_mode, ssl.CERT_REQUIRED)
        for args in self.http.post.call_args_list:
            self.assertTrue(args.args[0].startswith("https://eu.iot.dreame.tech:"))
            self.assertTrue(args.kwargs["verify"])
            self.assertFalse(args.kwargs["allow_redirects"])
        self.assertNotIn("synthetic-password", str(self.http.post.call_args_list))
        code = SimpleNamespace(is_failure=False)
        self.client.on_connect(self.client, None, None, code, None)
        self.client.on_subscribe(self.client, None, 1, [code], None)
        topic = self.client.subscribe.call_args.args[0][0][0]
        def message(topic, did):
            event = {"method": "properties_changed", "did": did, "params": [dict(ROWS[0], value=3)]}
            self.client.on_message(None, None, SimpleNamespace(topic=topic, retain=False,
                                   payload=json.dumps({"data": event}).encode()))
        poll = {"op": "poll", "unit": d["unit"]}
        message(topic + "other", DID)
        message(topic, "other")
        self.assertEqual(self.robot.request(poll)["status"], 16)
        message(topic, DID)
        fresh = self.robot.request(poll)
        self.assertTrue(fresh["mqtt"])
        self.assertEqual(fresh["status"], 5)
        self.assertEqual(self.http.post.call_count, 4)
        self.client.on_disconnect()
        self.robot.request(dict(poll, op="resume"))
        rpc = json.loads(self.http.post.call_args.kwargs["data"])["data"]
        self.assertEqual(rpc["method"], "action")
        self.assertEqual(rpc["params"], {"did": DID, "siid": 2, "aiid": 1, "in": []})
        self.assertFalse(self.robot.request(poll)["mqtt"])
        self.assertEqual(self.http.post.call_count, 6)

    def test_reject_stale_unknown_or_failed_commands_without_replay(self):
        d = self.transcript(ok({"result": {"code": -1}}))
        for op, unit in (("home", "wrong"), ("drive", d["unit"]), ("select", d["unit"]),
                         ("home", d["unit"]), ("start", d["unit"])):
            with self.assertRaises(Failure):
                self.robot.request({"op": op, "unit": unit})
        self.assertEqual(self.http.post.call_count, 5)

    def test_profiles_and_invalid_session(self):
        self.assertEqual(len(dreame.MODELS), 8)
        self.assertNotIn("dreame.vacuum.r5039x", dreame.MODELS)
        self.robot.robots = [(DID, "dreame.vacuum.r5039x")]
        for index in (0, -1, True, 4):
            with self.assertRaises(Failure):
                self.robot.request({"op": "select", "index": index})
        results = []
        req = {"account": "fake", "password": "no", "region": "../invalid"}
        dreame.serve(req, self.http, io.StringIO(), lambda **r: results.append(r))
        self.http.post.assert_not_called()
        self.http.post.side_effect = ValueError("private account data")
        dreame.serve(dict(req, account="fake", region="eu"), self.http, io.StringIO(), lambda **r: results.append(r))
        self.assertEqual(results, [{"error": LOGIN}, {"error": OFFLINE}])

    def test_refresh_and_foreign_host(self):
        self.http.post.side_effect = [response(AUTH), response(AUTH),
                                      response(ok(dict(INFO, bindDomain="outside.invalid:1234")))]
        self.api.login("fake", "pass")
        self.api.expires = 0
        with self.assertRaises(Failure):
            self.api.select(DID, MODEL)
        self.assertEqual(self.http.post.call_args_list[1].kwargs["data"], S[77] + "renew")
        self.client.connect_async.assert_not_called()

    def test_pipe_from_sign_in_to_all_commands_and_disconnect(self):
        unit = "dh" + hashlib.sha256(f"eu:{DID}".encode()).hexdigest()[:16]
        records = [dict(INFO, customName="Hall")]
        sequence = [AUTH, ok({"page": {"records": records}}), ok(INFO), ok({"result": ROWS})]
        commands = [{"op": "select", "index": 0}]
        expected = {"start": (2, 1), "pause": (2, 2), "resume": (2, 1), "stop": (4, 2), "home": (3, 1)}
        for action in expected:
            commands.extend([{"op": action, "unit": unit}, {"op": "poll", "unit": unit}])
            sequence.extend([ok({"result": {"code": 0}}), ok({"result": ROWS})])
        self.http.post.side_effect = [response(data) for data in sequence]
        results = []
        req = {"op": "dreame", "account": "fake", "password": "no", "region": "eu"}
        stream = io.StringIO("".join(json.dumps(cmd) + "\n" for cmd in commands))
        dreame.serve(req, self.http, stream, lambda **r: results.append(r))
        self.assertEqual(len(results), len(commands) + 1)
        self.assertTrue(all("error" not in r for r in results))
        self.assertNotIn("password", req)
        self.assertEqual(results[1]["unit"], unit)
        self.assertEqual(results[2::2], [{"ok": True}] * 5)
        sent = [json.loads(c.kwargs["data"])["data"]["params"] for c in self.http.post.call_args_list[4::2]]
        self.assertEqual([(p["siid"], p["aiid"]) for p in sent], list(expected.values()))
        self.client.disconnect.assert_called_once()
        self.http.close.assert_called_once()

    def test_settings_station_and_consumables(self):
        def rows(**values):
            return [{"siid": s, "piid": p, "code": 0, "value": values[n]}
                    for (s, p), (n, _) in dreame.FIELDS.items() if n in values]
        # 0x02_0F_02: sweeping, with wash frequency and humidity packed above the mode.
        raw = 0x020F02
        state = rows(status=13, battery=80, fan=3, mode=raw, water=27, brush=91, side=80, filter=55, mop=40)
        d = self.transcript()
        self.api.send = Mock(return_value=state)
        fresh = self.robot.poll(True)
        self.assertEqual([fresh[k] for k in ("fan", "mode", "water", "brush", "side", "filter", "mop")],
                         [4, 1, 3, 91, 80, 55, 40])
        unit = d["unit"]
        done = [{"code": 0}]

        def sent(op, value, *replies):
            self.robot.last = 0
            self.api.send = Mock(side_effect=list(replies))
            self.assertEqual(self.robot.request({"op": op, "unit": unit, "value": value}), {"ok": True})
            self.assertIsNone(self.robot.last)
            return self.api.send.call_args.args

        self.api.did = DID
        method, params = sent("fan", 2, done)
        self.assertEqual((method, params[0]["siid"], params[0]["piid"], params[0]["value"]),
                         ("set_properties", 4, 4, 1))
        self.assertEqual(sent("water", 1, done)[1][0]["value"], 5)
        method, params = sent("mode", 3, rows(mode=raw), done)
        self.assertEqual(params[0]["value"], 0x020F00, "only the mode bits may change")
        for op, value in (("dust", []), ("wash", "2,1"), ("dry", "3,1"), ("stopWash", "1,0"), ("stopDry", "3,0")):
            self.robot.last = 0
            method, params = sent(op, 0, {"code": 0})
            self.assertEqual(params["in"], [{"piid": 10, "value": value}] if value else [])

        self.api.send = Mock(return_value=[{"code": -1}])
        for op, value in (("fan", 9), ("water", 0), ("fan", True), ("fan", 1)):
            with self.assertRaises(Failure):
                self.robot.request({"op": op, "unit": unit, "value": value})
        self.assertEqual(self.api.send.call_count, 1, "invalid values are never sent")
        self.robot.values["status"] = 4
        self.api.send = Mock()
        with self.assertRaises(Failure):
            self.robot.request({"op": "mode", "unit": unit, "value": 1})
        self.api.send.assert_not_called()

    def test_invalid_or_missing_readings(self):
        self.assertEqual(dreame.readings([dict(ROWS[0], code=4), dict(ROWS[2], value=123), None]), {})
        self.assertEqual(dreame.readings([dict(ROWS[1], value=15)]), {"faults": [15]})
        self.api.send = Mock(return_value=[ROWS[0]])
        with self.assertRaises(Failure):
            self.robot.poll()


if __name__ == "__main__":
    unittest.main()
