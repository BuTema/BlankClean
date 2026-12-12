"""Dreame MIoT addresses mapped to the state format of the BlankClean UI."""
from .client import DreameHomeError

PROPERTIES = {
    "state": (2, 1),
    "error": (2, 2),
    "battery": (3, 1),
    "time": (4, 2),
    "area": (4, 3),
}
ACTIONS = {
    "start": (2, 1),
    "pause": (2, 2),
    "home": (3, 1),
    "stop": (4, 2),
    "locate": (7, 1),
}
# Dreame state -> BlankClean status (index into `states` in ui/app.js). 0 is unknown.
STATUS = {
    1: 4, 2: 1, 3: 5, 4: 15, 5: 6, 6: 2, 7: 17, 8: 12, 9: 7, 10: 6,
    11: 10, 12: 16, 13: 9, 14: 11, 22: 12, 23: 8, 27: 4,
}


def _number(value):
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _direct(client, device):
    request = [{"did": name, "siid": s, "piid": p} for name, (s, p) in PROPERTIES.items()]
    rows = client.command(device, "get_properties", request)
    by_address = {address: name for name, address in PROPERTIES.items()}
    values = {}
    for row in rows if isinstance(rows, list) else []:
        name = by_address.get((row.get("siid"), row.get("piid")))
        if name and row.get("code") == 0:
            values[name] = row.get("value")
    return values


def _cached(client, device):
    keys = {f"{s}.{p}": name for name, (s, p) in PROPERTIES.items()}
    stored = client.cached_properties(device, list(keys))
    return {keys[key]: value for key, value in stored.items() if key in keys}


def read_status(client, device):
    cached = False
    try:
        values = _direct(client, device)
    except DreameHomeError:
        values = {}
    if _number(values.get("state")) is None:
        values, cached = _cached(client, device), True
    state = _number(values.get("state"))
    if state is None:
        raise DreameHomeError("The robot did not report its state.")
    battery = _number(values.get("battery"))
    minutes = _number(values.get("time"))
    meters = _number(values.get("area"))
    error = _number(values.get("error"))
    return {
        "model": device["model"],
        "status": STATUS.get(state, 0),
        "rawStatus": state,
        "battery": battery if battery is not None and 0 <= battery <= 100 else None,
        # Same units as the miIO profiles: seconds and hundredths of a square metre.
        "time": None if minutes is None else minutes * 60,
        "area": None if meters is None else meters * 100,
        "faults": [error] if error else [],
        "cached": cached,
    }


def send_action(client, device, name):
    if name not in ACTIONS:
        raise DreameHomeError("Unknown command.")
    siid, aiid = ACTIONS[name]
    result = client.command(
        device, "action", {"did": device["did"], "siid": siid, "aiid": aiid, "in": []}
    )
    code = result.get("code") if isinstance(result, dict) else None
    if code != 0:
        raise DreameHomeError(f"The robot refused the command (code {code}).")
