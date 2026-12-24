"""Carrier Down: the robot carrier, shot out of the sky, nose down in the
desert behind Coal Town (mvm_coaltown). Refs #1782, #1836."""

import numpy as np

import packs
from bench import Look, around, bench_view

PACKS = ("map-mvm_coaltown", "cast-carrier-down")
SHIP, TURN = (1784, 4960, 496), (6, 194, 0)
ROOF = {"eye": [0, 300, 1000], "yaw": 70, "pitch": -2}

VIEWS = {
    # Down the main street; the ship's bridge in the outer right of the page.
    "page": {"eye": [0, 527, 570], "yaw": 101, "pitch": 1, "fov": 75},
    "banner": {**ROOF, "yaw": 74, "pitch": -3, "fov": 70},
    "phone": {**ROOF, "fov": 32},
    "tile": {**ROOF, "fov": 42},
}
# What the canvas and the small pictures need, each alone.
for number, layer in enumerate(("frame", "plate", "bill")):
    VIEWS[layer] = bench_view(layer, number)

FIRE, CYAN = "#ff7a2e", "#4fd8e8"
STEEL = Look("#6f7a80", dark="#3f3a36", rough=0.42, metal=0.75, bump=0.35, grain=16)
BURNT = Look("#4a4038", dark="#1c1512", rough=0.7, metal=0.5, bump=0.8, grain=9)
RUST = Look("#8a5a3c", dark="#4a2c1e", rough=0.8, metal=0.3, bump=0.7, grain=7)
LIGHT = Look("#ffffff", glow=6, group="gap")

NIGHT = {"moon": ("#a3b8dc", 1.1), "sky": ("#4d6590", 1.0), "lamps": ("#ffd29a", 0.55), "glow": ("#ffffff", 1.0)}
DAY = {"sun": ("#fff0d2", 1.0), "sky": ("#bcd2ea", 0.9), "glow": ("#ffffff", 0.5)}
SKIES = {
    "night": [(0, "#0c1730"), (0.5, "#182c4e"), (0.8, "#33496a"), (0.93, "#6b5450"), (1, "#8d5a42")],
    "day": [(0, "#7fa6cf"), (0.6, "#b4cad9"), (1, "#eadfc6")],
}
ORDER = ("land", "ship", "rocks", "town")
LIT = {"fire": (FIRE, 1), "cyan": (CYAN, 0.5), "gap": (CYAN, 1)}
LOOK = {"night": (NIGHT | LIT, SKIES["night"]), "day": (DAY | LIT, SKIES["day"])}


def build(stage):
    from made import Bench

    world = stage.world("mvm_coaltown")
    ship = world.made_of("boss_bot/carrier")
    far, beyond = world.far, world.middle[:, 1] > 3000
    stage.add("land", world.pick(far))
    stage.add("rocks", world.pick(~far & beyond & ~ship))
    stage.add("town", world.pick(~far & ~beyond))
    cast = packs.load("cast-carrier-down")
    for part in ("carrier", "parts"):
        stage.add("ship", cast.mesh(part), at=SHIP, turn=TURN)
    stage.sky()
    stage.sun("moon", yaw=20, pitch=35)
    stage.sun("sun", yaw=60, pitch=48)
    for x, y, strength in ((1150, 4350, 2500), (1900, 4500, 4000), (2500, 5000, 2500)):
        stage.lamp("fire", np.array([x, y, 640]), strength, 50)
    stage.lamp("cyan", (1450, 4350, 700), 1200, 20)
    stage.lamp("blast", (1784, 4960, 1100), 8000, 60)
    stage.lamp("blast", (1500, 4300, 900), 5000, 60)
    stage.map_lamps(around=(0, 1500, 500), reach=4000)
    lantern(stage, world, (-645, 1168, 618))
    frame(Bench(stage, "frame", 0))
    torn(Bench(stage, "plate", 1))
    bill(Bench(stage, "bill", 2))


def lantern(stage, world, at):
    """One of the map's bulbs under the Commissary's roof, for the light that
    lies on the ground there."""
    bulbs = world.pick(world.prop("hangingbulb"))
    bulb = bulbs.pick(bulbs.part == bulbs.part.min())
    corners = bulb.place.reshape(-1, 3)
    bulb.place = bulb.place - (corners.min(0) + corners.max(0)) / 2
    stage.add("town", bulb, at=at, scale=1.7)
    stage.lamp("lamps", np.add(at, (0, -22, -14)), 220, 8, (1, 0.5, 0.2))


def rivets(bench, places, look=STEEL, size=3.4):
    for right, up in places:
        bench.ball((size * 2, size * 2, size * 1.3), look, (right, up, 9))


def frame(bench):
    """Hull plates riveted to a ring, one bent open at the top right."""
    bench.ring(113, 22, BURNT, flat=0.45)
    turns = [turn for _, _, turn in around(9, 113, 0)]
    for number, turn in enumerate(turns):
        spin = np.radians(turn)
        bent = number == 1
        out = 121 if bent else 114
        at = (out * np.sin(spin), out * np.cos(spin), 13 if bent else 4)
        tip = (-24, 12) if bent else (0, 0)
        look = RUST if number in (4, 7) else STEEL
        plate = bench.box((72, 23, 5), look, at, turn + (9 if bent else 0), tip)
        bench.rough(plate, 1.2 if bent else 0.5, 22, number)
        if not bent:
            sides = [(turn + side, 114 + rise) for side in (-14, 14) for rise in (-7, 7)]
            rivets(bench, [(r * np.sin(np.radians(t)), r * np.cos(np.radians(t))) for t, r in sides])
    # What shows where the plate has bent away.
    steps = np.radians(np.linspace(24, 57, 7))
    for out, thick in ((107, 2.6), (114, 3.4), (120, 2.2)):
        bench.cord([(out * np.sin(t), out * np.cos(t), 5.5) for t in steps], thick, LIGHT)


def torn(bench):
    """The plate that falls off the hull."""
    plate = bench.box((190, 130, 8), BURNT, turn=-8, tip=(18, -14))
    bench.rough(plate, 14, 60, 5)
    bench.box((190, 9, 14), RUST, (4, 34, 8), -8, (18, -14))
    bench.box((9, 126, 14), RUST, (-52, 0, 8), -8, (18, -14))


def bill(bench):
    """A robot's dollar."""
    paper = Look("#7fb27a", dark="#6a9c66", rough=0.8, grain=20)
    ink = Look("#2f5a34", rough=0.8)
    bench.box((210, 96, 2), paper, bevel=0.5)
    for wide, tall in ((196, 82), (188, 74)):
        bench.box((wide, tall, 2.4), ink if wide == 196 else paper, (0, 0, 0.4 if wide == 196 else 0.8), bevel=0.3)
    bench.disc(27, 3, ink, (0, 0, 1))
    bench.disc(22, 3, paper, (0, 0, 1.6))
    bench.rod(3, 34, ink, (0, 0, 3))
    for side in (-1, 1):
        bench.disc(9, 3, ink, (side * 74, 0, 1))
