# Dreamehome support (work in progress)

For Dreame robots set up in the Dreamehome app, such as the L50s Pro Ultra
(`dreame.vacuum.r5039*`, `r502k*`). This stage is a Python adapter and a
command-line check. It is not yet connected to the BlankClean window.

## Check with a real robot

```sh
python3 -m venv .venv
source .venv/bin/activate
pip install requests
PYTHONPATH=bridge python bridge/dreame_probe.py            # sign in, list, status
PYTHONPATH=bridge python bridge/dreame_probe.py --locate   # the robot makes a sound
```

Other commands: `--start`, `--pause`, `--stop`, `--home`. Use `--region` if your
account is not in `eu`. If you sign in to Dreamehome with Google or Apple, set a
password for the account first.

The password is read from the terminal and is not stored. The output holds no
token, device ID or account name.

## Offline test

```sh
PYTHONPATH=bridge python tests/test_dreamehome.py
```

## Credits

The protocol follows [Tasshack/dreame-vacuum](https://github.com/Tasshack/dreame-vacuum)
(MIT). Its notice is in `licenses/dreame-vacuum.txt`.

## Next

1. Confirm sign-in, status and commands on real hardware.
2. Connect the adapter to the Rust side and the connection screen.
3. Live updates over MQTT, then maps.
