"""Manual check against a real robot. The output holds no token, ID or account name.

    PYTHONPATH=bridge python bridge/dreame_probe.py [--region eu] [--locate]
"""
import argparse
import getpass
import sys

from dreamehome import ACTIONS, REGIONS, DreameHomeClient, DreameHomeError, read_status, send_action


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--region", choices=REGIONS, default="eu")
    group = parser.add_mutually_exclusive_group()
    for name in ACTIONS:
        group.add_argument(f"--{name}", dest="action", action="store_const", const=name)
    args = parser.parse_args()

    try:
        username = input("Dreamehome account (email or phone): ").strip()
        password = getpass.getpass("Password (not shown, not saved): ")
        client = DreameHomeClient(args.region)
        client.login(username, password)
        print("Signed in.")
        devices = client.devices()
        if not devices:
            print("No vacuum found in this account and region.")
            return 1
        for index, device in enumerate(devices, 1):
            print(f"  {index}. {device['model']}")
        device = devices[0]
        if len(devices) > 1:
            choice = input("Robot number: ").strip()
            if not choice.isdigit() or not 1 <= int(choice) <= len(devices):
                print("No such robot.")
                return 1
            device = devices[int(choice) - 1]
        state = read_status(client, device)
        source = "cloud cache" if state["cached"] else "robot"
        print(f"State: {state['rawStatus']} (BlankClean status {state['status']}), from {source}")
        print(f"Battery: {state['battery']}%  Faults: {state['faults']}")
        if args.action:
            send_action(client, device, args.action)
            print(f"Command '{args.action}' accepted.")
    except DreameHomeError as error:
        print(f"Error: {error}")
        return 1
    except (EOFError, KeyboardInterrupt):
        print("\nCancelled.")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
