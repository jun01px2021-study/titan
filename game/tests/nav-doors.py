#!/usr/bin/env python3
"""Keeps bots out of rooms that players can lock from the inside (titantf/titan#1530).

    nav-doors.py <map.bsp> <map.nav>     changes the mesh in place; nav-mesh.sh runs it

The game makes a mesh as if every door is open. On achievement_engineer a player shuts the door of a room with a button, and
it opens again when the room is empty. Bots then kept running into the shut door for as long as somebody was inside. This
takes the way in through such a door out of the mesh. The way out stays, for a bot that got in from above.
"""
import re
import struct
import sys


class Reader:
	def __init__(self, data):
		self.data, self.at = data, 0

	def __call__(self, fmt):
		got = struct.unpack_from("<" + fmt, self.data, self.at)
		self.at += struct.calcsize("<" + fmt)
		return got[0] if len(got) == 1 else got


def read_nav(data):
	"""The areas of a TF2 mesh (version 16.2), each with where its four connection lists are in the file."""
	r = Reader(data)
	magic, version, sub = r("3I")
	if (magic, version, sub) != (0xFEEDFACE, 16, 2):
		sys.exit(f"not a TF2 mesh: {magic:#x} version {version}.{sub}")
	r("IB")
	for _ in range(r("H")):
		r(f"{r('H')}s")
	r("B")
	areas = {}
	for _ in range(r("I")):
		number, _flags = r("2I")
		x0, y0, z0, x1, y1, z1 = r("6f")
		r("2f")
		start = r.at
		out = [[r("I") for _ in range(r("I"))] for _ in range(4)]
		areas[number] = {"lo": (min(x0, x1), min(y0, y1), min(z0, z1)), "hi": (max(x0, x1), max(y0, y1), max(z0, z1)), "out": out, "span": (start, r.at)}
		for _ in range(r("B")):
			r("I3fB")
		for _ in range(r("I")):
			r("IBIB")
			for _ in range(r("B")):
				r("IB")
		r("H")
		for _ in range(2):
			for _ in range(r("I")):
				r("I")
		r("6f")
		for _ in range(r("I")):
			r("IB")
		r("2I")
	return areas


def read_doors(data):
	"""(name, low corner, high corner, middle of the room) of each door that opens when nobody is in its room any more."""
	at, size = struct.unpack_from("<2i", data, 8)
	texts = data[at : at + size].decode("latin1").split("{")[1:]
	models = struct.unpack_from("<2i", data, 8 + 16 * 14)[0]
	ents = [(dict(re.findall(r'"([^"]*)" "([^"]*)"', text)), text) for text in texts]

	def box(ent):
		low_high = struct.unpack_from("<6f", data, models + 48 * int(ent["model"][1:]))
		move = [float(v) for v in ent.get("origin", "0 0 0").split()]
		return [low_high[i] + move[i % 3] for i in range(6)]

	doors = {e["targetname"]: box(e) for e, _ in ents if e.get("classname") == "func_door" and e.get("targetname") and e.get("model", "").startswith("*")}
	for ent, text in ents:
		if ent.get("classname") != "trigger_multiple" or not ent.get("model", "").startswith("*"):
			continue
		for name in re.findall(r'"OnNotTouching" "([^",]+),Open', text):
			if name in doors:
				room, door = box(ent), doors[name]
				yield name, door[:3], door[3:], [(room[i] + room[i + 3]) / 2 for i in range(3)]


def main():
	bsp, nav = sys.argv[1:3]
	with open(nav, "rb") as f:
		data = f.read()
	with open(bsp, "rb") as f:
		doors = list(read_doors(f.read()))
	areas = read_nav(data)
	cut = set()
	for name, low, high, room in doors:
		thin = 0 if high[0] - low[0] < high[1] - low[1] else 1  # the door stands across x or y
		plane = (low[thin] + high[thin]) / 2
		inside = room[thin] > plane

		def is_in(area):
			return ((area["lo"][thin] + area["hi"][thin]) / 2 > plane) == inside

		def under(area):
			return all(area["hi"][i] > low[i] and area["lo"][i] < high[i] for i in (0, 1)) and low[2] - 32 < area["lo"][2] < high[2]

		found = 0
		for number, area in areas.items():
			for side in area["out"]:
				for to in side:
					if not is_in(area) and is_in(areas[to]) and (under(area) or under(areas[to])):
						cut.add((number, to))
						found += 1
		print(f"Door {name}: {found} ways in taken out")
	parts, done = [], 0
	for number, area in sorted(areas.items(), key=lambda kv: kv[1]["span"]):
		start, end = area["span"]
		parts.append(data[done:start])
		for side in area["out"]:
			keep = [to for to in side if (number, to) not in cut]
			parts.append(struct.pack(f"<I{len(keep)}I", len(keep), *keep))
		done = end
	parts.append(data[done:])
	with open(nav, "wb") as f:
		f.write(b"".join(parts))
	print(f"Mesh: {len(areas)} areas, {len(cut)} ways into rooms that can be locked taken out")


if __name__ == "__main__":
	main()
