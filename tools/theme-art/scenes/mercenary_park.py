"""Mercenary Park, out of the map cp_mercenarypark: the visitor centre under the
big sign on the hill, the Mann Co. hall, the helipad, the yeti and the electric
fence, moved closer together round one lagoon. The volcano, the sea, the gulls
and the cable line for the park's tram cars are made here. Refs #1836."""

import math

import numpy as np

from bench import Look, bench_view

PACKS = ("map-cp_mercenarypark",)
STANDS = ["far", "hill", "near"]
EYE = {"eye": [0, 0, 250]}
# The volcano: its middle, how high its rim is, how wide its foot and crater.
CONE = (4290.0, 9000.0)
RIM, FOOT, CRATER = 2900.0, 4500.0, 430.0
SHORE = 4300.0  # the lagoon ends here and the open sea begins
WET = -192.0  # the height of the map's water
BEACH = (-2640.0, -2150.0)  # where the ground of the island goes down to it
# The rock beside the Mann Co. hall: from here it would hide the first letter.
ROCK = ((-4090.0, -670.0), (-2900.0, 800.0))
LOOSE = -5300.0
FENCE_WET = 151.0  # how deep the fence stands in it
# The cable: it comes in from the right, over the park, up to a stop on the
# flank of the volcano. The profile hides the middle of the page, so the sign
# stands left of it, and the crater and the cable right of it.
CABLE = ((1800.0, 1650.0, 700.0), (1830.0, 2700.0, 800.0), (1960.0, 5000.0, 1040.0), (2174.0, 6900.0, 1204.0))
# Parts of the map: layer, its low and high corner, its middle, where that goes
# as (right, far, up), turn, size. The island with the visitor centre, the
# Mann Co. hall with its quay, the helipad, and the gift shop as the last stop.
PARTS_OF_MAP = (
    ("hill", (-2650, -3300), (900, 1900), (-1388, -768), (-2200, 5000, 0), 0, 1.0),
    ("hill", (-5700, -1300), (-3000, 700), (-4430, -688), (2360, 4500, 0), 90, 0.8),
    ("hill", (-3950, -2720), (-3020, -1640), (-3488, -2196), (460, 2700, -186), 90, 1.0),
    ("far", (-1720, -230), (-1270, 110), (-1496, -56), (2174, 6960, 980), 0, 1.4),
)
# Single props of the map: layer, name, right, far, up, turn, size.
PROPS = (
    ("hill", "sign_yetipark01", -2490, 5560, 1350, 0, 0.56),
    ("hill", "island_atrium_posed_yeti", -650, 1330, 24, 180, 1.0),
    ("hill", "crocodile", 770, 1640, 34, 20, 1.0),
    ("hill", "island_buoy", -980, 2700, -34, 0, 1.0),
    ("hill", "island_buoy", 1330, 2850, -34, 40, 1.0),
    ("near", "electric_fence01d", 600, 1000, -150, 90, 1.0),
    ("near", "electric_fence01b", 200, 1000, -150, -90, 1.0),
)
MAST = 1.0
WARNINGS = ((-2130, 5450, 1050),)
FLOODS = ((-3000, 5250, 1180, 4500), (-2150, 5250, 1180, 4500))
# One more shines on the yeti: from (right, far, up), yaw, pitch.
YETI_LIGHT = ((-560, 150, 520), 4, 19)
ISLES = ((-650, 1330, 210), (770, 1640, 230))
# The tram cars on their sheet: size, turns, and how far the roof is from their middle.
CAR, CAR_TURNS, CAR_ROOFS = 0.45, (-40, 75), (16, 3)
# Sprites, one cell each.
CELL = 150
PARTS = ("cabin-up", "cabin-down", "stone-a", "stone-b", "stone-c", "gull-0", "gull-1", "gull-2", "gull-3")

VIEWS = {
    "page": {**EYE, "yaw": 0, "pitch": -6, "fov": 60, "layers": STANDS},
    "banner": {**EYE, "yaw": 0, "pitch": -7, "fov": 80, "layers": STANDS},
    "phone": {**EYE, "yaw": -21, "pitch": 11, "fov": 42, "layers": STANDS},
    "tile": {**EYE, "yaw": 0, "pitch": -7, "fov": 66, "layers": STANDS},
    "frame": bench_view("frame", 0),
    "parts": bench_view("parts", 1, size=CELL * len(PARTS), tall=CELL, sharp=1.5),
}

BASALT = Look("#4a4550", dark="#2c2932", rough=0.9, bump=9, grain=260)
ASH = Look("#6d5f5e", dark="#443c42", rough=0.95, bump=9, grain=300)
SCRUB = Look("#4f7a3c", dark="#2f5636", rough=0.95, bump=14, grain=120)
SAND = Look("#ead6a4", dark="#d3b57e", rough=0.95, bump=1, grain=60)
WATER = Look("#1ba3a3", dark="#138b98", rough=0.09, bump=3.2, grain=90)
FOAM = Look("#ffffff", dark="#cfeeee", rough=0.8, grain=50)
RUST = Look("#b8412c", dark="#94321f", rough=0.55, grain=90)
SUNNY = Look("#ffc64a", dark="#f2ad35", rough=0.5, grain=60)
STEEL = Look("#5b6670", dark="#48525c", rough=0.5, metal=0.5, grain=40)
SEA = Look("#1ba3a3", dark="#138b98", rough=0.16, bump=1.0, grain=140)
LAVA = Look("#ffffff", glow=5, group="lava")
# What the lava looks like while it is off.
CRUST = "#7d2c1a"

NIGHT = {"moon": ("#9cc4e6", 0.4), "sky": ("#4d7ea6", 0.2)}
DAY = {"sun": ("#fff1d6", 1.5), "sky": ("#bfe3f5", 0.8)}
LIGHTS = {"lamps": ("#ffc47a", 1.0), "glow": ("#ffffff", 0.8), "lava": ("#ff6a22", 1.0), "alarm": ("#ffb02e", 1.0)}
LOOK = {
    "night": (NIGHT | LIGHTS, [(0, "#071826"), (1, "#1d4a5e")]),
    "day": (DAY | {"glow": ("#ffffff", 0.3), "lamps": ("#ffc47a", 0.2), "lava": ("#ff6a22", 0.25)}, [(0, "#2f8fd0"), (1, "#c5ecf2")]),
}
ORDER = ("far", "hill", "near", "frame", "parts")


def world(right, far, up):
    """A place (right, far, up) in the game's numbers, for lamps and cameras."""
    return far, -right, up


def build(stage):
    stage.sky()
    stage.sun("sun", yaw=-34, pitch=44, soft=0.6)
    stage.sun("moon", yaw=36, pitch=34, soft=1.0)
    volcano(stage)
    lagoon(stage)
    whole = park(stage)
    frame(stage, whole)
    parts(stage, whole)


# --- land ---------------------------------------------------------------------


def height(right, far):
    """The volcano: steeper towards its rim, with gullies down its sides."""
    from grounds import bumps

    x, y = right - CONE[0], far - CONE[1]
    out = math.hypot(x, y)
    if out < CRATER:
        return RIM - 420 * (1 - (out / CRATER) ** 3)
    down = min(1.0, (out - CRATER) / (FOOT - CRATER))
    way = math.atan2(y, x)
    cut = bumps(math.cos(way) * 1000, math.sin(way) * 1000, 190, 3.7, 4)
    rough = bumps(right, far, 900, 1.3, 7)
    lip = bumps(math.cos(way) * 1000, math.sin(way) * 1000, 520, 9.1, 3) * 130 * (1 - down) ** 4
    return RIM * (1 - down) ** 1.75 + lip + (cut * 260 + rough * 210) * math.sin(math.pi * down) ** 0.8 - 30 * down


def volcano(stage):
    from grounds import bumps
    from grounds import Site

    rows = []
    for out in np.concatenate([np.linspace(0, CRATER, 14), CRATER + (FOOT - CRATER) * np.linspace(0, 1, 190)[1:] ** 1.15]):
        ways = np.linspace(0, 2 * math.pi, 621)
        row = [(CONE[0] + out * math.cos(way), CONE[1] + out * math.sin(way)) for way in ways]
        rows.append([(right, far, height(right, far)) for right, far in row])

    def band(at):
        high = at[2] + bumps(at[0], at[1], 420, 5.5, 5) * 420
        return 0 if high < 820 else 1 if high < 1500 else 2

    for number, look in enumerate((SCRUB, ASH, BASALT)):
        with Site(stage, "far", look, smooth=True) as land:
            land.sheet(rows, lambda at, number=number: band(at) == number)
    with Site(stage, "far", LAVA, body=CRUST) as lava:
        lava.round([(CRATER * 0.86, 0), (1, 6)], (*CONE, RIM - 190))
    streams(stage)
    stage.lamp("lava", (CONE[1], -CONE[0], RIM + 260), 9000, 260)
    # Low islands on the horizon.
    for right, far, wide, tall in ((-7600, 21000, 3600, 900), (-3300, 26000, 2600, 560), (13500, 24000, 4200, 1100)):
        rows = [[(right + x * wide, far + y * 900, max(0, (1 - x * x) * (1 - y * y)) * tall * (1 + bumps(x * 900, y * 900, 320, right) * 0.7) - 20) for x in np.linspace(-1, 1, 90)] for y in np.linspace(-1, 1, 12)]
        with Site(stage, "far", SCRUB, smooth=True) as land:
            land.sheet(rows)


def streams(stage):
    """Lava that runs down the side of the viewer, thinner on its way."""
    from grounds import bumps
    from grounds import Site

    with Site(stage, "far", LAVA, body=CRUST) as lava:
        for start, reach, wide, seed in ((-116, 2350, 74, 2.0), (-138, 1500, 52, 5.0), (-90, 1250, 46, 8.0)):
            rows = []
            for step in np.linspace(0, 1, 150):
                out = CRATER * 0.93 + reach * step
                way = math.radians(start + bumps(out, 0, 600, seed, 4) * 13)
                half = wide / 2 * (1 - step) ** 0.7 * (1 + 0.5 * bumps(out, 50, 130, seed, 3)) / out
                spots = [(CONE[0] + out * math.cos(way + a), CONE[1] + out * math.sin(way + a)) for a in (-half, 0, half)]
                rows.append([(right, far, height(right, far) + 16) for right, far in spots])
            lava.sheet(rows)


def lagoon(stage):
    from grounds import bumps
    from grounds import Site

    for layer, look, near, end in (("hill", WATER, -400, SHORE), ("far", SEA, SHORE, 60000)):
        with Site(stage, layer, look) as water:
            water.sheet([[(-60000, near, 0), (60000, near, 0)], [(-60000, end, 0), (60000, end, 0)]])
    # Surf on the reef, where the lagoon ends: it hides the seam of the layers.
    with Site(stage, "hill", FOAM, smooth=True) as surf:
        rows = []
        for deep, tall in ((-70, 0), (-26, 13), (6, 15), (40, 0)):
            rows.append([(x, SHORE + deep + bumps(x, 0, 260, 8) * 34, tall * (1.1 + bumps(x, 40, 90, 6) * 0.8)) for x in np.linspace(-9000, 9000, 900)])
        surf.sheet(rows)
    with Site(stage, "hill", SAND, smooth=True) as sand:
        for right, far, wide in ISLES:
            rows = []
            for out in np.linspace(0, 1, 16):
                ring = [(right + out * wide * math.cos(a), far + out * wide * 0.62 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 73)]
                rows.append([(x, y, 46 * (1 - out**2) + bumps(x, y, 130, 4) * 12 * out - 9) for x, y in ring])
            sand.sheet(rows)


# --- the park, out of the map -------------------------------------------------------


def on_turn(part, spot):
    """Where a spot of the map stands in the scene, for one part."""
    from tf_places import angles

    _, _, _, middle, (right, far, up), turn, size = part
    moved = angles((0, turn, 0)) @ (np.array(spot, float) - (*middle, WET)) * size
    return moved + world(right, far, up)


def cut(whole, low, high):
    """A part of the map, down to its water. The swing on the old tree stays
    out: from afar its rope with a tyre looks like something else."""
    keep = whole.box((*low, -2000), (*high, 3000)) & (whole.place[..., 2].max(1) > WET)
    keep &= ~whole.made_of("tools/", "dev/", "water/", "skybox", "lightshaft", "models/items/", "soho/stain", "blood")
    leaves = whole.prop("tree", "leaves", "plant", "fern", "bush", "rock")
    if low[0] < ROCK[0][0]:
        rock = whole.box((*ROCK[0], 70), (*ROCK[1], 3000))
        keep &= ~(rock & (leaves | whole.made_of("nature/", "foliage", "rock")))
        # Leaves that hang from a cliff outside this part.
        keep &= ~(leaves & whole.box((*low, 330), (LOOSE, high[1], 3000)))
    mesh = whole.pick(keep & ~whole.prop("yeti_tree", "sign_yetipark", "light_cone", "waterfall"))
    mesh.place = mesh.place.copy()
    mesh.place[..., 2] = np.maximum(mesh.place[..., 2], WET - 1)
    if high[0] < BEACH[0]:
        # Long floors end at the edge of the part.
        ground = mesh.part < 0
        mesh.place[ground, :, :2] = np.clip(mesh.place[ground, :, :2], np.subtract(low, 60), np.add(high, 60))
        # Beside the hall the ground runs down into the water.
        x, y = np.moveaxis(mesh.place[..., :2], -1, 0)
        soil = (mesh.part < 0) & mesh.made_of("nature/") & (x.min(1) > ROCK[0][0] - 60) & (y.max(1) > ROCK[0][1])
        share = np.clip((y - ROCK[0][1]) / 560, 0, 1) * soil[:, None]
        mesh.place[..., 2] += (WET - 1 - mesh.place[..., 2]) * share * share * (3 - 2 * share)
    return mesh


def shored(mesh):
    """The island ends here in a beach. In the map the land goes on to the
    middle, so its ground runs down into the water over the last steps."""
    front = mesh.place[..., 0].min(1) < BEACH[1]
    mesh = mesh.pick(~front | (mesh.part < 0) & mesh.made_of("nature/"))
    share = np.clip((mesh.place[..., 0] - BEACH[0]) / (BEACH[1] - BEACH[0]), 0, 1)
    share = np.where((mesh.part < 0)[:, None], share * share * (3 - 2 * share), 1)
    mesh.place[..., 2] = WET - 1 + (mesh.place[..., 2] - WET + 1) * share
    return mesh


def fenced(mesh):
    """The fence without its feet, which stand under water."""
    mesh = mesh.pick(mesh.place[..., 2].max(1) > FENCE_WET)
    mesh.place[..., 2] = np.maximum(mesh.place[..., 2], FENCE_WET)
    return mesh


def one(whole, name, near=None):
    """One prop of the map on its own place, with its middle over (0, 0)."""
    mesh = whole.pick(whole.prop(f"/{name}.mdl", near=near))
    mesh = mesh.pick(mesh.part == mesh.part[0])
    spots = mesh.place.reshape(-1, 3)
    low, high = spots.min(0), spots.max(0)
    mesh.place = (mesh.place - np.array(((low[0] + high[0]) / 2, (low[1] + high[1]) / 2, low[2]))).astype(np.float32)
    return mesh


def mended(whole):
    """What the reader of the map cannot know: the marks on the walls have
    their shape in the picture's alpha, and the big sign is lit like the rest."""
    for material in whole.pack.materials:
        if material["path"].startswith("overlays/") and material["alpha"] == "solid":
            material["alpha"] = "glass"
        if "sign_yetipark" in material["path"]:
            material["glow"] = False
    return whole


def pieces(whole):
    """All that comes from the map: (layer, mesh, place, angles, size)."""
    out = []
    for part in PARTS_OF_MAP:
        layer, low, high, middle, (right, far, up), turn, size = part
        mesh = cut(whole, low, high)
        mesh = shored(mesh) if low[0] < BEACH[0] < high[0] else mesh
        mesh.place = mesh.place - np.array((*middle, WET), np.float32)
        out.append((layer, mesh, world(right, far, up), (0, turn, 0), size))
    for layer, name, right, far, up, turn, size in PROPS:
        mesh = fenced(one(whole, name)) if layer == "near" else one(whole, name)
        out.append((layer, mesh, world(right, far, up), (0, turn, 0), size))
    girder = one(whole, "island_gantry_support01")
    for right, far, up in CABLE[1:]:
        foot = max(0.0, height(right, far)) if far > SHORE else -20
        long = 256 * MAST
        for number in range(math.ceil((up - foot) / long)):
            at = world(right, far, up - 20 - long * (number + 0.5))
            out.append(("far" if far > SHORE else "hill", girder, at, (90, 0, 0), MAST))
    return out


def park(stage):
    from grounds import Site

    whole = stage.world("cp_mercenarypark")
    whole = mended(whole.pick(~whole.far))
    for layer, mesh, at, turn, size in pieces(whole):
        stage.add(layer, mesh, at=at, turn=turn, scale=size)
    # The map's own lamps, in their own colours.
    for part in PARTS_OF_MAP:
        _, low, high, _, _, _, size = part
        for lamp in stage.world_pack.meta["lights"]:
            spot = np.array([float(x) for x in lamp["origin"].split()])
            tone = [float(x) for x in lamp.get("_light", "").split()]
            inside = np.all(spot[:2] > low) and np.all(spot[:2] < high)
            if lamp["classname"] in ("light", "light_spot") and inside and len(tone) > 3 and tone[3] > 0:
                colour = tuple((c / 255) ** 2.2 for c in tone[:3])
                stage.lamp("lamps", on_turn(part, spot), tone[3] * 0.5 * size, 8, colour)
        # The sirens of the map warn of the volcano.
        for path, *spot in stage.world_pack.props:
            if "spytech/siren" in path and np.all(np.array(spot[:2]) > low) and np.all(np.array(spot[:2]) < high):
                stage.lamp("alarm", on_turn(part, spot[:3]) + (-60, 0, 20), 1600, 14)
    for right, far, up in WARNINGS:
        stage.lamp("alarm", world(right, far, up), 5200, 20)
    for right, far, up, power in FLOODS:
        stage.lamp("lamps", world(right, far, up), power, 24)
    spot, yaw, pitch = YETI_LIGHT
    stage.spot("lamps", world(*spot), yaw, pitch, wide=15, strength=4200, size=24)
    # The fence in front stands too close to throw a shadow on the water.
    for thing in stage.layers["near"]:
        thing.visible_shadow = thing.visible_glossy = False
    # The helipad's house is cut between two rooms: a plain edge for its floor.
    with Site(stage, "hill", STEEL) as edge:
        edge.box((768, 8, 19), (428, 2086, 253))
    cable(stage)
    return whole


def cable(stage):
    """The cable line up the volcano, on girders of the map's bridge."""
    from grounds import Site

    for x, y, z in CABLE[1:]:
        with Site(stage, "hill" if y < SHORE else "far", STEEL) as arm:
            arm.box((190, 26, 22), (x, y, z + 12))
    for start, end in zip(CABLE, CABLE[1:]):
        middle = (start[1] + end[1]) / 2
        with Site(stage, "hill" if middle < SHORE else "far", STEEL) as line:
            for side in (-62, 62):
                spots = [tuple(a + (b - a) * t - (4 * t * (1 - t) * 46 if i == 2 else 0) + (side if i == 0 else 0) for i, (a, b) in enumerate(zip(start, end))) for t in np.linspace(0, 1, 13)]
                for near, next_one in zip(spots, spots[1:]):
                    line.beam(near, next_one, 7 + middle / 1100, sides=6)


# --- on the bench ------------------------------------------------------------------


def middled(bench, mesh, at, scale, turn):
    """A model with the middle of its picture at a place of the bench."""
    from tf_places import angles

    seen = mesh.place.reshape(-1, 3) @ angles(turn).T * scale
    _, side, up = (seen.min(0) + seen.max(0)) / 2
    bench.put(mesh, (at[0] + side, at[1] - up, *at[2:]), scale, turn)


def frame(stage, whole):
    """A ring of basalt with lava in its cracks, discs in the colours of the
    park, a small volcano on top, and the park's sign with the paw below."""
    from made import Bench

    bench, random = Bench(stage, "frame", 0), np.random.default_rng(3)
    stone = Look("#4d4854", dark="#2e2b35", rough=0.85, bump=1.2, grain=12)
    bench.rough(bench.ring(112, 21, stone, flat=0.7), 3.2, 11, 5)
    for start in range(8, 360, 30):
        line = []
        for step in range(6):
            turn = math.radians(start + step * 3.6)
            out = 112 + random.uniform(-6, 6)
            line.append((out * math.sin(turn), out * math.cos(turn), 8.6 - abs(out - 112) * 0.2))
        bench.cord(line, 2.1, LAVA)
    for side, look in ((-1, SUNNY), (1, RUST)):
        for number, turn in enumerate(np.linspace(108, 142, 5)):
            spin = math.radians(turn * side)
            size = 25 - abs(number - 2) * 4
            at = (114 * math.sin(spin), 114 * math.cos(spin))
            bench.disc(size / 2, 8, stone, (*at, 9), bevel=1.5)
            bench.disc(size / 2 - 3, 8, look, (*at, 11), bevel=1.5)
    # The cone stands inside the width of the ring, so its foot is out of sight.
    ash = Look("#75666c", dark="#4a4048", rough=0.9, bump=1.6, grain=14)
    bench.rod(36, 31, ash, (0, 110, 6), end=11, sides=40, bevel=1)
    bench.ball((20, 7, 20), LAVA, (0, 125, 6))
    for lean in (-0.62, 0.05, 0.66):
        stream = []
        for down in np.linspace(0, 1, 6):
            wide = 11 + 25 * down * 0.86
            turn = lean + 0.13 * math.sin(down * 9 + lean * 5)
            stream.append((wide * math.sin(turn), 125 - 26.5 * down, 6.8 + wide * math.cos(turn)))
        bench.cord(stream, 4.2, LAVA)
    middled(bench, one(whole, "island_park_signage01_large"), (0, -106, 14), 0.2, (0, 0, 0))


def parts(stage, whole):
    """The tram cars, the stones and four strokes of a gull, side by side."""
    from made import Bench
    from shapes import eggs, feather

    bench = Bench(stage, "parts", 1)
    middle = [(number - (len(PARTS) - 1) / 2) * CELL for number in range(len(PARTS))]
    # The tram car of the map: seen from behind on its way up, from the front
    # on its way down. A rod holds it on the cable.
    for x, turn, roof in zip(middle[:2], CAR_TURNS, CAR_ROOFS):
        middled(bench, one(whole, "tram_car01"), (x - roof, -34), CAR, (0, turn, 0))
        bench.rod(1.8, 62, STEEL, (x, 36, 0))
        bench.box((24, 5, 9), STEEL, (x, 66, 0), bevel=1.5)
    crust = Look("#3a3238", dark="#221d22", rough=0.9, bump=2.5, grain=14)
    for number, x in enumerate(middle[2:5]):
        random = np.random.default_rng(20 + number)
        bench.rough(bench.ball((82, 74, 74), LAVA, (x, 0, 0)), 7, 26, 30 + number)
        for _ in range(17):
            turn, up = random.uniform(0, 2 * math.pi), random.uniform(-0.2, 1)
            flat = math.sqrt(max(0, 1 - up * up))
            at = (x + 34 * flat * math.cos(turn), 32 * flat * math.sin(turn), 34 * up)
            bench.rough(bench.ball((random.uniform(24, 38), random.uniform(20, 34), 22), crust, at, random.uniform(0, 180)), 6, 15, 50 + number)
    white, grey = Look("#ffffff", dark="#eef2f4", rough=0.7, grain=30), Look("#8b98a5", dark="#74818f", rough=0.7, grain=30)
    for lift, x in zip((56, 24, -34, -6), middle[5:]):
        eggs(bench, [feather((-34, 0, 0), (1, 0.06, 0), (0, 0, 1), 62, 17, 15), feather((18, 3, 0), (1, 0.12, 0), (0, 0, 1), 20, 13, 12), feather((-50, -2, 0), (1, 0.08, 0), (0, 1, 0), 24, 14, 3)], white, (x, 0))
        for near in (-1, 1):
            slope = math.tan(math.radians(lift))
            root, along = np.array((2, 2, near * 4)), np.array((-0.25, slope, near))
            bend = root + along / np.linalg.norm(along) * 37
            eggs(bench, [feather(tuple(root), tuple(along), (0.3, 1, 0), 42, 21, 3), feather(tuple(bend), (-0.75, slope * 0.45 - 0.12, near), (0.3, 1, 0), 46, 13, 2.4)], grey, (x, 0))
        eggs(bench, [feather((36, 5, 0), (1, -0.1, 0), (0, 0, 1), 9, 4, 4)], SUNNY, (x, 0))
