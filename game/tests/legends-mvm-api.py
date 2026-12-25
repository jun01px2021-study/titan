#!/usr/bin/env python3
"""The website's answers for game/tests/legends-mvm.sh (titantf/titan#1974, #1975, #1982): a local stand-in, not the API.

legends-mvm-api.py <port> <dir>

GET /legends answers by the word in <dir>/mode, read at each request:
  beaten    no legend awake, all seven in the roster without health
  rows      the same, and the seven are listed as well, each with 0 health
  standing  the fourth stands, the other six are beaten
Every request goes to <dir>/requests.log. The legends are made up. It listens on 127.0.0.1 only.
"""
import json
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

DIR = Path(sys.argv[2])
STANDING = 4
MAX_HEALTH = 100000
# numeral, name, class, a weapon of that class (its item number)
LEGENDS = [
    ("I", "One", "soldier", 205),
    ("II", "Two", "spy", 194),
    ("III", "Three", "pyro", 208),
    ("IV", "Four", "demoman", 206),
    ("V", "Five", "scout", 200),
    ("VI", "Six", "sniper", 201),
    ("VII", "Seven", "heavy", 202),
]


def rows(mode):
    out = []
    for slot, (numeral, name, cls, weapon) in enumerate(LEGENDS, 1):
        health = MAX_HEALTH if mode == "standing" and slot == STANDING else 0
        out.append({
            "id": f"{slot:024x}", "slot": slot, "numeral": numeral, "name": name, "className": cls,
            "team": "blu", "power": "none", "phase": "armour" if health else "beaten",
            "health": health, "maxHealth": MAX_HEALTH, "robotHealth": 3000,
            "weapons": [{"defindex": weapon}], "cosmetics": [],
        })
    return out


def legends(mode):
    if mode not in ("beaten", "rows", "standing"):
        raise ValueError(f"no such mode: {mode!r}")
    roster = rows(mode)
    awake = roster if mode == "rows" else [row for row in roster if row["health"] > 0]
    return {"legends": awake, "roster": roster}


class Api(BaseHTTPRequestHandler):
    def answer(self, status, body, note=""):
        with open(DIR / "requests.log", "a", encoding="utf-8") as log:
            log.write(f"{self.command} {self.path.split('?')[0]} {status} {note}\n")
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path, now = self.path.split("?")[0], int(time.time())
        if path == "/ping":
            self.answer(200, {"serverTime": now})
        elif path == "/bootstrap":
            self.answer(200, {"api": {}, "flat": {}, "sections": {}, "serverTime": now})
        elif path == "/legends":
            mode = (DIR / "mode").read_text(encoding="utf-8").strip()
            self.answer(200, legends(mode), mode)
        else:
            self.answer(404, {"error": "not in this test"})

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        if self.path.split("?")[0] != "/events:batch":
            self.answer(404, {"error": "not in this test"})
            return
        events = json.loads(body).get("events", [])
        self.answer(200, {
            "serverTime": int(time.time()), "notices": [],
            "results": [{"id": event.get("id"), "status": "applied"} for event in events],
        }, " ".join(str(event.get("type")) for event in events))

    def log_message(self, format, *args):
        pass


ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), Api).serve_forever()
