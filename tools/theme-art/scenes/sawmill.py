"""Sawmill in the Rain: the mill of koth_sawmill under low cloud, its big saw
behind the open shed, the waterfall next to it. Refs #1836."""

import numpy as np

import packs
from bench import Look, around, bench_view

PACKS = ("map-koth_sawmill", "cast-sawmill")

SHED = {"eye": [-1050, 200, 290]}
STANDS = ["far", "land", "blade"]
CROWS = ("sit", "peck", "open", "fold", "rise", "up", "down", "glide")
CELL = 160
VIEWS = {
    # The shed with the saw stands left of the page's text, the waterfall right.
    "page": {**SHED, "yaw": 318.5, "pitch": -9, "fov": 88, "layers": STANDS},
    "banner": {"eye": [700, 3300, 800], "yaw": 268, "pitch": 3, "fov": 68, "layers": STANDS},
    "phone": {"eye": [-1000, 60, 280], "yaw": 350, "pitch": -12, "fov": 48, "layers": STANDS},
    "tile": {**SHED, "yaw": 335, "pitch": -6, "fov": 66, "layers": STANDS},
    "frame": bench_view("frame", 0),
    # What the act moves: the blade, a log and the poses of the crow.
    "saw": bench_view("saw", 1, 200, sharp=1.5),
    "log": bench_view("log", 2, 400, 60, sharp=1),
    "crows": bench_view("crows", 3, CELL * 4, CELL * 2, sharp=1),
}

# The blade of the first saw: its middle, how far its teeth reach, and the
# table it stands in. A log goes through it from left to right.
BLADE, REACH, TABLE = (184, 185.7, 98), 96, 97
SAW, BELT = 794, "sawblade_belt"
LOG = 172
# The windows upstairs over the yard: one is always lit, the others when the
# saw runs. Their dark panes have the same picture as the lit ones.
LIT, ROOMS = 213, (211, 212, 214, 215, 531)
WARM = "sawmill_windows_warm"

WOOD = Look("#a87a4c", dark="#7d5430", rough=0.3, bump=0.5, grain=9)
GROWTH = Look("#6f4727", dark="#54341b", rough=0.35, bump=0.3)
BARK = Look("#4a3626", dark="#241a12", rough=0.5, bump=2.6, grain=6)
MOSS = Look("#55702c", dark="#2f4418", rough=0.85, bump=2.0, grain=3)
IRON = Look("#4b4f50", dark="#6b3f24", rough=0.38, metal=0.75, bump=0.4)

LOOK = {
    "night": ({"sky": ("#4a5f5c", 0.95), "gap": ("#8fb0a4", 0.2), "inside": ("#ffa750", 1), "saw": ("#ffb566", 0.5), "window": ("#ffb050", 1), "rooms": ("#ffb050", 0.3), "lamps": ("#ffc080", 1)}, [(0, "#0a100f"), (1, "#25332f")]),
    "day": ({"sky": ("#dfe6df", 1.7), "gap": ("#f4f6ea", 0.22), "inside": ("#ffc27a", 0.5), "saw": ("#ffb566", 0), "window": ("#ffc27a", 0.5), "rooms": ("#ffb050", 0), "lamps": ("#ffd9a8", 0.5)}, [(0, "#b9c2bd"), (1, "#dfe5df")]),
}


def build(stage):
    from made import Bench
    from wet import wet

    world = stage.world("koth_sawmill")
    stage.add("far", world.pick(world.far))
    near = world.pick(~world.far & ~world.made_of("tools/"))
    warm = next(i for i, m in enumerate(near.pack.materials) if m["path"].endswith(WARM))
    rooms = np.isin(near.part, ROOMS)
    near.material = np.where(rooms, warm, near.material)
    saw = (near.part == SAW) & ~near.made_of(BELT)
    apart = saw | rooms | (near.part == LIT) | near.made_of("sawblade_blur")
    stage.add("land", near.pick(~apart))
    for parts, group in ((rooms, "rooms"), (near.part == LIT, "window")):
        stage.add("land", near.pick(parts))
        stage.layers["land"][-1].lightgroup = stage._group(group)
    blade = near.pick(saw & near.made_of("sawblade_moving"))
    stage.add("blade", blade)
    for material in stage.shaders.made.values():
        wet(material)

    stage.sky()
    # A lighter place in the clouds behind the mill: wet roofs shine.
    stage.sun("gap", yaw=112, pitch=24, soft=26, strength=3.0)
    # Work lamps under the roof of the shed; and what the saw throws out.
    for at, watts in (((60, 420, 250), 700), ((420, 120, 270), 900), ((420, -260, 270), 700)):
        stage.lamp("inside", at, watts, 8, (1.0, 0.72, 0.45), reach=1600)
    for at, watts in (((120, 60, 190), 420), ((260, 330, 210), 420)):
        stage.lamp("saw", at, watts, 14, reach=1500)
    stage.map_lamps(around=(200, 200, 200), reach=3200)

    held = Bench(stage, "saw", 1)
    held.put(middled(blade, BLADE))
    log = near.pick(near.part == LOG)
    places = log.place.reshape(-1, 3)
    Bench(stage, "log", 2).put(middled(log, (places.min(0) + places.max(0)) / 2), turn=(0, 88, 0))
    crows, cast = Bench(stage, "crows", 3), packs.load("cast-sawmill")
    for number, name in enumerate(CROWS):
        across, down = number % 4 - 1.5, 0.5 - number // 4
        crows.put(cast.mesh(f"crow-{name}"), (across * CELL, down * CELL - 52), 5.6, (0, -78, 0))
    frame(Bench(stage, "frame", 0), cast)


def middled(mesh, at):
    """The same shape around the origin, for the bench."""
    out = packs.Mesh(mesh.pack, {key: getattr(mesh, key) for key in packs.KEYS})
    out.place = mesh.place - np.array(at, np.float32)
    return out


def frame(bench, cast):
    """A slice of a wet trunk: growth rings, bark and moss down its left side,
    two iron clamps, and a crow on top."""
    bench.rough(bench.ring(110, 22, WOOD, flat=0.72), 1.6, 18, 3)
    for radius, thick in ((101.5, 1.2), (105.2, 0.9), (109, 1.3), (113.4, 1.0), (117.2, 1.1)):
        bench.rough(bench.ring(radius, thick, GROWTH, at=(0, 0, 7.4 - abs(radius - 110) * 0.26), flat=1.0), 1.3, 26, 5)
    random = np.random.default_rng(11)
    # Bark in plates, thick on the left and thin at its two ends.
    for right, up, turn in around(84, 1.0, 0):
        side = (turn - 262 + 180) % 360 - 180
        much = np.clip(1.25 - abs(side) / 98, 0, 1)
        if much <= 0:
            continue
        for row in range(2):
            far = 117 + row * 4.6 * much + random.uniform(-1, 1)
            size = (random.uniform(8, 12), 5.5 + 5 * much, random.uniform(11, 17))
            plate = bench.box(size, BARK, (right * far, up * far, random.uniform(-1, 4)), turn + random.uniform(-9, 9), (random.uniform(-9, 9), 0), bevel=1.6)
            bench.rough(plate, 2.4, 6, row)
    for turn, big in ((236, 15), (244, 11), (229, 9), (286, 12), (293, 8), (204, 9), (318, 8)):
        spin = np.radians(turn)
        far = random.uniform(113, 121)
        bench.rough(bench.ball((big * 1.4, big, 11), MOSS, (far * np.sin(spin), far * np.cos(spin), 7), turn), 2.6, 4, 7)
    for turn in (64, 152):
        spin = np.radians(turn)
        at = (110 * np.sin(spin), 110 * np.cos(spin))
        bench.box((9, 30, 6), IRON, (*at, 7.5), turn, bevel=1.2)
        for along in (-10, 10):
            bench.disc(3, 4, IRON, (at[0] + along * np.sin(spin), at[1] + along * np.cos(spin), 11), sides=6)
    spin = np.radians(24)
    bench.put(cast.mesh("crow-sit"), (112 * np.sin(spin), 112 * np.cos(spin) + 8, 10), 2.7, (0, 108, 0))
