"""Minimal Dreamehome cloud support: sign-in, device list, status and basic commands.

Protocol details follow Tasshack/dreame-vacuum (MIT), see licenses/dreame-vacuum.txt.
"""
from .client import REGIONS, DreameHomeClient, DreameHomeError
from .robot import ACTIONS, read_status, send_action

__all__ = ["ACTIONS", "REGIONS", "DreameHomeClient", "DreameHomeError", "read_status", "send_action"]
