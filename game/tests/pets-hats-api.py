#!/usr/bin/env python3
"""The website's answers for game/tests/pets-hats.sh (titantf/titan#1998): a local stand-in, not the API.

pets-hats-api.py <port> <dir>

The players are Person 1 to 9, SteamID64 7656119800000000<n>. What each has equipped is in <dir>/<n>.txt, one slot a line:

  pet 77                                a pet, by its number in pets.cfg
  pethat2 bmoc hat superrare_burning1   a Mini Hat and, for an Unusual one, its effect

A change of that file reaches the game as a change on the website does: the open POST /players:revs is answered, and the
game asks for the loadout again. Every request goes to <dir>/requests.log. It listens on 127.0.0.1 only.
"""
import json
import sys
import time
import zlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

DIR = Path(sys.argv[2])
STEAM = "7656119800000000"
HOLD = 20


def worn(person):
    path = DIR / f"{person}.txt"
    return path.read_text(encoding="utf-8") if path.exists() else ""


def rev(person):
    """When the file was written, in digits of one length: the game asks again only for a higher rev, as on the website."""
    path = DIR / f"{person}.txt"
    return f"{path.stat().st_mtime_ns if path.exists() else 0:019d}"


def loadout(person):
    """The loadout section, in the shape of loadLoadoutSection (apps/server)."""
    slots = {}
    for line in worn(person).splitlines():
        slot, what, *effect = line.split(" ", 2)
        if slot == "pet":
            slots[slot] = {
                "type": "Pet", "name": "Test pet", "quality": "Rare",
                "pet": {"species": int(what), "copy": f"copy-{person}-{what}", "name": "Hopper", "size": 100, "level": 3, "mood": "calm", "hunger": "fed"},
            }
        else:
            slots[slot] = {"type": "Mini Hat", "name": f"Mini Hat: {what}", "function": what}
        if effect:
            slots[slot]["unusual"] = effect[0]
    return {"slots": slots}


def flat(value, path, out):
    """As the website flattens a section: text values by their path."""
    if isinstance(value, dict):
        for key, inner in value.items():
            flat(inner, f"{path}.{key}", out)
    else:
        out[path] = str(value)
    return out


def snapshot(person):
    section = loadout(person)
    return {
        "flat": {"loadout": flat(section, "loadout", {})},
        "sections": {"loadout": section},
        "revs": {"loadout": rev(person)},
    }


class Api(BaseHTTPRequestHandler):
    def answer(self, status, body, note="", headers=()):
        with open(DIR / "requests.log", "a", encoding="utf-8") as log:
            log.write(f"{self.command} {self.path.split('?')[0]} {status} {note}\n")
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        for name, value in headers:
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = self.path.split("?")[0]
        parts = path.strip("/").split("/")
        if path == "/ping":
            self.answer(200, {"serverTime": int(time.time())})
        elif path == "/bootstrap":
            self.answer(200, {"api": {"events": {}, "tuning": {}}, "flat": {}, "sections": {}, "serverTime": int(time.time())})
        elif len(parts) == 3 and parts[0] == "players" and parts[1].startswith(STEAM) and parts[2] == "snapshot":
            body = snapshot(int(parts[1][len(STEAM):]))
            is_rev = body["revs"]["loadout"]
            self.answer(200, body, is_rev, headers=[("ETag", f'"{is_rev}"')])
        else:
            self.answer(404, {"error": "not in this test"})

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)) or b"{}")
        path = self.path.split("?")[0]
        if path == "/players:revs":
            self.revs(body.get("steamIds", []))
        elif path == "/events:batch":
            self.answer(200, {
                "serverTime": int(time.time()), "notices": [], "hot": {}, "revs": {}, "config": {},
                "results": [{"id": event.get("id"), "status": "applied"} for event in body.get("events", [])],
            })
        else:
            self.answer(404, {"error": "not in this test"})

    def revs(self, ids):
        """Held until something changed since the game's last cursor, as the website does."""
        since = parse_qs(urlsplit(self.path).query).get("since", [""])[0]
        people = {steam: int(steam[len(STEAM):]) for steam in ids if steam.startswith(STEAM)}
        end = time.monotonic() + HOLD
        while True:
            revs = {steam: {"loadout": rev(person)} for steam, person in people.items()}
            cursor = f"c{zlib.crc32(json.dumps(revs, sort_keys=True).encode()):08x}"
            if cursor != since or time.monotonic() > end:
                break
            time.sleep(0.1)
        self.answer(200, {"revs": revs, "hot": {}, "notices": [], "cursor": cursor, "wait": HOLD, "serverTime": int(time.time())})

    def log_message(self, format, *args):
        pass


ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), Api).serve_forever()
