"""Medic's Lab: TF2's own Medic, with his medigun, in a surgery in an old
dovecote. The room, its lamps, the flower and the doves that sit are built here.
Refs #1836."""

import math

import numpy as np

import packs
from bench import MIDDLE, Look, around, bench_view
from dovecote import BLOOM, BLOOMS, DOVE, KINDS, MEDIC, POSES, WHITE, blooms, dove, doves, faces, flower, medic

PACKS = ("cast-dovecote-surgery",)


def at(right, up, near):
    """A place in the room, from the foot of the middle of its back wall."""
    return [MIDDLE[0] - near, MIDDLE[1] - right, MIDDLE[2] + up]


def eye(right, up, near, **more):
    """A camera in the room."""
    return {"eye": at(right, up, near), "yaw": 0, "pitch": 0, "layers": ["room", "front"], **more}


VIEWS = {
    "page": eye(0, 165, 430, pitch=-2, fov=80),
    "banner": eye(0, 158, 430, fov=90),
    "phone": eye(24, 178, 430, fov=43),
    "tile": eye(30, 165, 430, fov=56),
    "frame": bench_view("frame", 1),
    "doves": bench_view("doves", 2, DOVE * POSES, DOVE * KINDS * 2, sharp=1),
    "bloom": bench_view("bloom", 3, BLOOM[0] * BLOOMS, BLOOM[1], sharp=1),
    "face": bench_view("face", 4, 640, 160, sharp=2),
    "medic": bench_view("medic", 5, MEDIC[0] * 6, MEDIC[1] * 2, sharp=1),
}

PLASTER = Look("#d9b083", dark="#c1926a", rough=0.9, bump=0.7, grain=26)
TIMBER = Look("#6a4128", dark="#452818", rough=0.75, bump=0.7, grain=5)
FLOOR = Look("#9a6338", dark="#74452a", rough=0.5, bump=0.5, grain=7)
OAK = Look("#b77a42", dark="#8f5a30", rough=0.6, bump=0.4, grain=6)
TILE = Look("#5f9c8a", dark="#4b8576", rough=0.16, bump=0.15, grain=30)
TRIM = Look("#e8d9b4", dark="#d5c196", rough=0.2, bump=0.1, grain=20)
GROUT = Look("#cdbf9f", rough=0.9)
BRASS = Look("#d6a24a", dark="#a87430", rough=0.4, metal=0.8, grain=16)
COPPER = Look("#c9764a", dark="#8f4f36", rough=0.34, metal=0.9, grain=14)
ENAMEL = Look("#efe6d2", dark="#dccfb2", rough=0.2, grain=30)
IRON = Look("#3c3733", dark="#24201d", rough=0.5, metal=0.6, bump=0.3, grain=8)
DARK = Look("#1d130d", rough=0.95)
STRAW = Look("#d9b45c", dark="#a98236", rough=0.9)
LINEN = Look("#efe5d0", dark="#dccdaf", rough=0.95, bump=0.5, grain=12)
CLAY = Look("#c06a41", dark="#9b4f30", rough=0.8, bump=0.3, grain=8)
LEAF = Look("#5d7f3a", dark="#42622a", rough=0.7, grain=8)
PAPER = Look("#f0e4c4", dark="#e2d1a6", rough=0.95, grain=20)
INK = Look("#5a3a2a", rough=0.9)
HEAL = Look("#ffffff", glow=1, group="heal")
BULB = Look("#ffffff", glow=1, group="bulbs")
PANE = Look("#ffffff", glow=1, group="pane")
PLATE, FILM = (Look("#ffffff", glow=glow, group="xray") for glow in (1.0, 0.1))
BONE, SHADE = (Look("#ffffff", glow=glow, group="xray") for glow in (0.85, 0.24))
GLASS = [Look(c, rough=0.1) for c in ("#2f6f62", "#a8481f", "#7c8f3a", "#d9992e", "#38556e", "#e6d8b8", "#7d2f2a")]

LOOK = {
    "night": ({"sky": ("#4a5f92", 0.35), "window": ("#8fb0ea", 0.8), "pane": ("#31508c", 0.6), "lamps": ("#ffbe78", 1), "bulbs": ("#ffd9a0", 1.6), "xray": ("#a8e2e0", 1), "heal": ("#6fb8ff", 1), "heal-side": ("#6fb8ff", 1), "front": ("#ffd9a8", 0.7), "rim": ("#7fa3e0", 0.4)}, [(0, "#0a1424"), (1, "#1c3350")]),
    "day": ({"sky": ("#fff0dc", 0.9), "window": ("#fff0cc", 1.2), "pane": ("#cfe8f4", 1.3), "lamps": ("#ffd9a8", 0.4), "bulbs": ("#ffe6c0", 1.2), "xray": ("#c8f0ee", 0.8), "heal": ("#6fb8ff", 0.7), "heal-side": ("#6fb8ff", 0.7), "front": ("#fff2dc", 0.9), "rim": ("#fff6e4", 0.4)}, [(0, "#a9c3d6"), (1, "#e6ebea")]),
}

# Where a dove can sit: (right, up, near).
PIPE, BEAM, OPERATING = 226, 292, (6, 226, 190)
PERCHES = {
    "pipe-a": (-176, PIPE + 4, 16),
    "pipe-b": (-132, PIPE + 4, 16),
    "pipe-c": (-88, PIPE + 4, 16),  # left of the lamp in every view
    "pipe-d": (262, PIPE + 4, 16),
    "pipe-e": (-262, PIPE + 4, 16),
    "lamp": (-8, 252, 190),
    "sill": (112, 214, 18),
    "cabinet": (-240, 114, 58),
    "beam": (74, BEAM + 9, 159),
}
# Where the Medic and the flower's pot stand: behind the operating table, that
# hides him below `cut`, or on the right, where the page leaves room.
TABLE = {"medic": (56, 0, 146), "pot": (-48, 96, 196), "cut": (6, 96, 160), "light": "heal"}
SIDE = {"medic": (304, 0, 14), "pot": (205, 24, 60), "cut": None, "light": "heal-side"}


def act_of(view):
    return SIDE if view == "page" else TABLE


def build(stage):
    from made import Bench

    cast = packs.load(PACKS[0])
    room = Bench(stage, "room")
    walls(room)
    timber(room)
    nests(room)
    window(room)
    lightbox(room)
    left_side(room)
    shelves(room)
    operating(room)
    stool(room)
    front(Bench(stage, "front"))
    lights(stage)
    doves(Bench(stage, "doves", 2), cast)
    blooms(Bench(stage, "bloom", 3))
    faces(Bench(stage, "face", 4))
    frame(Bench(stage, "frame", 1))
    medic(Bench(stage, "medic", 5), cast)


def lights(stage):
    # The open side of the room, behind the viewer, lets this in.
    stage.sky("sky", 1.0, 0.8, 0.3)
    stage.spot("window", at(100, 262, 40), 172, 38, 75, 420, 26, 0.7)
    stage.lamp("window", at(100, 262, 60), 60, 30)
    right, up, near = OPERATING
    stage.spot("lamps", at(right, up - 14, near), 0, 90, 120, 260, 24, 0.8)
    stage.lamp("lamps", at(right, up + 70, near + 60), 60, 30)
    for place in ((-196, 236, 118), (168, 262, 110)):
        stage.lamp("lamps", at(*place), 62, 9)
    stage.lamp("xray", at(-268, 182, 46), 34, 26)
    # What the medigun's beam lights up, in its two places.
    for place in (TABLE, SIDE):
        right, up, near = place["pot"]
        stage.lamp(place["light"], at(right, up + 28, near + 14), 12, 9)
        stage.lamp(place["light"], at(right + 26, up + 40, near - 6), 12, 5)
    # Only for the benches: from the viewer's left, and from behind.
    stage.sun("front", yaw=335, pitch=36, soft=10, strength=3.0)
    stage.sun("rim", yaw=150, pitch=20, soft=10, strength=4.0)


# --- the room -------------------------------------------------------------------


def walls(room):
    from shapes import boards

    random = np.random.default_rng(4)
    room.box((700, 4, 480), DARK, (0, -9, 230), bevel=0)
    room.box((700, 360, 12), PLASTER, (0, 170, -8), bevel=0)
    for side in (-1, 1):
        room.box((12, 360, 480), PLASTER, (side * 340, 170, 230), bevel=0)
        room.box((4, 112, 480), GROUT, (side * 333, 56, 230), bevel=0)
    room.box((700, 112, 4), GROUT, (0, 56, -1), bevel=0)
    # Glazed tiles up to the hip, a pale row on top.
    tiles = [((20.6, 16.6, 3), (-319 + 22 * x, 9 + 18 * y, 2)) for x in range(30) for y in range(5)]
    boards(room, tiles, TILE, 0.9)
    boards(room, [((20.6, 14, 4.4), (-319 + 22 * x, 106, 2.6)) for x in range(30)], TRIM, 1.2)
    for side in (-1, 1):
        boards(room, [((3, 16.6, 20.6), (side * 330, 9 + 18 * y, 12 + 22 * z)) for z in range(20) for y in range(5)], TILE, 0.9)
        boards(room, [((4.4, 14, 20.6), (side * 330, 106, 12 + 22 * z)) for z in range(20)], TRIM, 1.2)
    planks = [((25.4, 6, 480), (-325 + 26 * x, -3 + random.uniform(-0.3, 0.3), 230)) for x in range(26)]
    boards(room, planks[::2], FLOOR, 0.7)
    boards(room, planks[1::2], OAK, 0.7)
    boards(room, [((700, 6, 25), (0, 346, 12 + 26 * z)) for z in range(18)], TIMBER, 0.8)


def timber(room):
    from shapes import boards

    posts = [((20, 238, 12), (x, 232, 3)) for x in (-322, -206, 24, 172, 322)]
    boards(room, posts + [((680, 14, 12), (0, 120, 4)), ((680, 18, 14), (0, 332, 5))], TIMBER, 1.6)
    # The beams under the ceiling; the doves like the lower one.
    boards(room, [((20, 22, 480), (x, 334, 230)) for x in (-230, -80, 80, 230)], TIMBER, 1.8)
    boards(room, [((690, 18, 18), (0, BEAM, 150))], TIMBER, 1.8)
    boards(room, [((8, 46, 8), (x, 320, 150)) for x in (-230, -80, 80, 230)], TIMBER, 1)
    # A copper pipe on brackets along the wall.
    room.rod(4, 660, COPPER, (0, PIPE, 16), turn=90, bevel=0)
    for x in (-300, -190, -118, 40, 160, 300):
        room.ring(4.6, 3, BRASS, (x, PIPE, 16))
        room.box((4, 5, 16), BRASS, (x, PIPE - 5, 8), bevel=0.6)
    for x in (-206, 150):
        room.rod(3.4, 118, COPPER, (x, PIPE - 59, 16), bevel=0)
        room.ball((10, 10, 10), COPPER, (x, PIPE, 16))
    room.ring(9, 2.6, CLAY, (150, 172, 24))
    room.rod(1.6, 14, BRASS, (150, 172, 19), tip=(90, 0))


def nests(room):
    """The holes of the dovecote in the wall, each with its ledge."""
    from shapes import boards, eggs, feather

    random = np.random.default_rng(9)
    left, across = -178, 36
    room.box((186, 78, 8), OAK, (-91, 283, 4), bevel=1.6)
    ledges = []
    for row in range(2):
        for column in range(5):
            x, y = left + 15 + column * across, 266 + row * 36
            room.disc(12, 2, DARK, (x, y, 8), bevel=0)
            room.ring(12.4, 2.6, TIMBER, (x, y, 9))
            ledges.append(((26, 2.6, 11), (x, y - 13.6, 13)))
            straw = []
            for _ in range(16 if (row + column) % 2 else 6):
                way = (random.uniform(-1, 1), random.uniform(-0.5, 0.35), random.uniform(0.1, 0.7))
                straw.append(feather((x + random.uniform(-6, 6), y - 11, 8), way, (0, 0.2, 1), random.uniform(7, 13), 0.7, 0.7))
            eggs(room, straw, STRAW, sides=6)
    boards(room, ledges, TIMBER, 0.6)


def window(room):
    from shapes import boards

    x, y, size = 100, 262, 43
    room.disc(size, 2, PANE, (x, y, 0), bevel=0)
    room.ring(size + 3, 11, TIMBER, (x, y, 3))
    room.ring(size * 0.45, 3, TIMBER, (x, y, 3))
    for turn in (0, 45, 90, 135):
        bar = size * 2
        room.box((3, bar, 4), TIMBER, (x, y, 3), turn, bevel=0.5)
    boards(room, [((98, 5, 24), (x + 2, 211, 12))], OAK, 1)


def lightbox(room):
    """An X-ray of a dove that swallowed a key."""
    x, y = -262, 184
    room.box((104, 78, 14), ENAMEL, (x, y, 8), bevel=3)
    room.box((94, 66, 2), PLATE, (x, y, 15), bevel=0.4)
    room.box((82, 58, 1), FILM, (x, y, 16.4), bevel=0.4)
    for side in (-1, 1):
        room.box((10, 5, 4), IRON, (x + side * 26, y + 32, 17), bevel=0.8)
        room.disc(3, 4, BRASS, (x + side * 44, y - 36.5, 16))
    room.cord([(x - 40, y - 38, 12), (x - 44, y - 60, 10), (x - 30, y - 82, 8), (x - 34, y - 108, 6)], 2, IRON)

    def line(places, thick, look=BONE):
        room.cord([(x + a, y + b, 17.4) for a, b in places], thick, look)

    # Its body as a pale shade, then the bones, looking right.
    room.ball((44, 28, 0.4), SHADE, (x - 2, y - 3, 17.1), turn=-22)
    room.ball((15, 13, 0.4), SHADE, (x + 21, y + 17, 17.1))
    line([(14, 10), (19, 17), (24, 19)], 9, SHADE)
    line([(-20, -11), (-10, -4), (2, 3), (11, 7), (14, 13), (18, 17)], 2)
    room.ring(4.6, 1.8, BONE, (x + 21, y + 18, 17.4), flat=0.1)
    line([(25, 18), (29, 17), (33, 15.4)], 1.7)
    for number in range(5):
        a = -7 + number * 4.4
        line([(a, -2 + number * 1.9), (a + 3.4, -8 + number * 1.2), (a + 1, -14 + number * 1.6)], 1.1)
    line([(-9, -16), (0, -16), (9, -9), (13, -1)], 2)
    line([(9, 5), (-1, 6), (-10, 11)], 1.8)
    line([(-10, 11), (-1, 13), (7, 17)], 1.5)
    line([(7, 17), (-4, 20), (-20, 18)], 1.2)
    for number in range(4):
        line([(-20, -11), (-27, -14 + number * 1.6), (-36, -19 + number * 3.6)], 0.9)
    line([(-4, -15), (-1, -20), (-5, -25)], 1.4)
    line([(-5, -25), (1, -26)], 1)
    line([(-5, -25), (-10, -26)], 1)
    room.ring(2.8, 1.5, PLATE, (x - 2, y - 6, 18), flat=0.2)
    room.box((9, 1.5, 0.6), PLATE, (x + 5, y - 6, 18), bevel=0)
    for a in (6, 9):
        room.box((1.3, 3.6, 0.6), PLATE, (x + a, y - 8, 18), bevel=0)


BOTTLES = {
    "tall": [(5, 0), (5.4, 1), (5.4, 13), (2, 17), (1.9, 22), (2.6, 22.4), (2.6, 24)],
    "round": [(4, 0), (8, 3), (9, 8), (7.4, 13), (2.4, 16.5), (2.2, 22), (3, 22.4), (3, 23.6)],
    "jar": [(6.6, 0), (7.2, 1), (7.2, 13), (6, 15), (6, 16)],
    "flask": [(9, 0), (9.4, 1.4), (2.4, 14), (2.2, 20), (3, 20.5), (3, 21.5)],
}


def bottles(room, places, seed):
    """Bottles of every shape and colour, corks and lids on them."""
    from shapes import lathe

    random = np.random.default_rng(seed)
    for right, up, near in places:
        kind = random.choice(list(BOTTLES))
        scale = random.uniform(0.85, 1.25)
        line = BOTTLES[kind]
        lathe(room, line, GLASS[random.integers(len(GLASS))], (right, up, near), scale=scale)
        top = line[-1]
        lid = [(top[0] * 0.8, 0), (top[0] * 0.9, 3.4)] if kind != "jar" else [(top[0] * 1.1, 0), (top[0] * 1.1, 3), (1.4, 3.4), (1.6, 5)]
        lathe(room, lid, OAK if kind != "jar" else BRASS, (right, up + top[1] * scale, near), sides=24, scale=scale)
        if random.random() < 0.7:
            wide = line[1][0] * scale
            room.box((wide * 1.1, 6 * scale, 0.6), PAPER, (right, up + 7 * scale, near + wide * 0.97), bevel=0)


def books(room, right, up, near, count, seed):
    from shapes import boards

    random = np.random.default_rng(seed)
    looks = [Look(c, rough=0.7, bump=0.2, grain=5) for c in ("#7d3b2a", "#36594f", "#b98a3e", "#4d3a52", "#86774f")]
    for _ in range(count):
        wide, tall = random.uniform(4, 8), random.uniform(20, 29)
        boards(room, [((wide, tall, 18), (right + wide / 2, up + tall / 2, near), random.uniform(-1, 3))], looks[random.integers(5)], 0.6)
        boards(room, [((wide * 1.02, 1.2, 18.4), (right + wide / 2, up + tall * 0.78, near))], BRASS, 0)
        right += wide + 0.7


def left_side(room):
    """A cabinet of drawers under the lightbox, a lantern, a chart of a wing."""
    from shapes import boards, feather, eggs

    x, near = -262, 34
    boards(room, [((112, 104, 52), (x, 56, near))], OAK, 2)
    boards(room, [((122, 6, 60), (x, 111, near))], TIMBER, 1.6)
    drawers = [((33, 21, 4), (x - 36 + 36 * a, 16 + 25 * b, near + 27)) for a in range(3) for b in range(4)]
    boards(room, drawers, TIMBER, 1.4)
    for size, (a, b, c) in drawers:
        room.ball((5, 5, 5), BRASS, (a, b - 2, c + 4))
        room.box((14, 5, 1), PAPER, (a, b + 5, c + 2.2), bevel=0)
    books(room, x - 54, 114, 30, 6, 3)
    bottles(room, [(x + 2, 114, 28), (x + 20, 114, 42), (x + 40, 114, 26), (x + 50, 114, 46)], 12)
    lantern(room, (-196, 236, 118), 292)
    # The chart hangs on the left wall's post, seen from the side.
    room.box((56, 74, 1), PAPER, (-150, 172, 3), bevel=0)
    boards(room, [((62, 3.4, 3.4), (-150, y, 4)) for y in (210, 134)], TIMBER, 0.8)
    wing = [feather((-168, 188, 4), (math.cos(a), -math.sin(a), 0), (0, 0, 1), 26 + 22 * a, 4.4, 0.8) for a in np.linspace(0.12, 1.5, 11)]
    eggs(room, wing, INK, sides=10)
    room.cord([(-172, 194, 4.4), (-158, 197, 4.4), (-138, 193, 4.4), (-126, 186, 4.4)], 2.4, CLAY)
    for a in (146, 151, 156):
        room.box((30, 1, 0.6), INK, (-142 + (a - 151) * 0.8, a - 6, 4), bevel=0)


def lantern(room, at, top):
    from shapes import lathe

    right, up, near = at
    lathe(room, [(3.6, 0), (6.4, 3), (7, 9), (5, 15), (3, 17)], BULB, (right, up - 9, near))
    lathe(room, [(13, 0), (12.6, 1.4), (5, 9), (3, 13), (1.4, 14)], COPPER, (right, up + 6, near))
    room.rod(6.6, 3, BRASS, (right, up - 10, near))
    for number in range(4):
        way = math.pi * (number / 2 + 0.25)
        room.rod(0.7, 18, BRASS, (right + 8 * math.cos(way), up - 1, near + 8 * math.sin(way)), bevel=0)
    room.cord([(right, up + 19, near), (right, (up + top) / 2, near), (right, top, near)], 1.6, IRON)


def shelves(room):
    """Shelves of bottles right of the window, and a wash basin."""
    from shapes import boards

    rows = (212, 252)
    boards(room, [((94, 4, 26), (246, y, 13)) for y in rows], OAK, 0.9)
    boards(room, [((3, 16, 18), (x, y - 10, 10)) for y in rows for x in (206, 286)], TIMBER, 0.8)
    bottles(room, [(208 + 17 * n, y + 2, 13) for y in rows for n in range(5)], 21)
    # A wash basin under the window.
    from shapes import lathe

    lathe(room, [(8, 0), (10, 4), (26, 16), (30, 26), (31, 28), (27, 28), (22, 18), (4, 13)], ENAMEL, (92, 74, 34))
    room.rod(5, 74, ENAMEL, (92, 37, 34), end=7)
    room.cord([(84, 122, 6), (84, 126, 20), (84, 122, 32), (84, 112, 34)], 4, BRASS)
    room.cord([(100, 122, 6), (100, 126, 20), (100, 122, 32), (100, 112, 34)], 4, BRASS)
    lantern(room, (168, 262, 110), 340)


def operating(room):
    """The table with its linen, and the large lamp over it."""
    from shapes import boards, lathe

    right, up, near = OPERATING
    boards(room, [((168, 8, 66), (right, 84, near))], ENAMEL, 2.6)
    boards(room, [((158, 8, 60), (right, 92, near))], LINEN, 3.4)
    boards(room, [((60, 40, 1.6), (right + 26, 74, near + 34))], LINEN, 0.6)
    room.rod(10, 74, BRASS, (right, 42, near))
    lathe(room, [(36, 0), (36, 4), (14, 10), (11, 16)], IRON, (right, 0, near))
    # The lamp: a wide enamel shade with seven bulbs that looks down a little
    # towards the viewer.
    hood = lathe(room, [(40, 0), (41, 1.6), (39, 6), (26, 15), (10, 20), (8, 24)], TILE, (right, up, near))
    tilt(hood, room, (right, up, near), -24)
    parts = [room.ring(40, 3.4, BRASS, (right, up, near))]
    for a, b in [(0, 0)] + [(24 * math.cos(math.radians(d)), 24 * math.sin(math.radians(d))) for d in range(0, 360, 60)]:
        parts.append(room.disc(8.4, 3, BULB, (right + a, up + b, near + 1), bevel=1))
        parts.append(room.ring(9, 1.8, BRASS, (right + a, up + b, near + 2)))
    parts.append(room.disc(38, 2, ENAMEL, (right, up, near - 1.4), bevel=0))
    for part in parts:
        tilt(part, room, (right, up, near), 90 - 24)
    room.cord([(right, up + 22, near - 10), (right, up + 34, near - 14), (right + 30, up + 58, near - 14)], 5, BRASS)
    room.ball((11, 11, 11), IRON, (right + 30, up + 58, near - 14))
    room.rod(3, 70, BRASS, (right + 30, up + 92, near - 14))


def tilt(thing, bench, at, degrees):
    """Turns a thing on the line to the right through `at`: its top comes
    towards the viewer."""
    from mathutils import Matrix

    middle = Matrix.Translation(bench.spot(at))
    thing.matrix_world = middle @ Matrix.Rotation(math.radians(degrees), 4, "Y").inverted() @ middle.inverted() @ thing.matrix_world


def stool(room):
    """A low stool for the flower beside the Medic."""
    from shapes import lathe

    right, up, near = SIDE["pot"]
    lathe(room, [(17, -5), (18, -4), (18, -1), (17, 0)], OAK, (right, up, near))
    for number in range(3):
        way = 2 * math.pi * (number / 3 + 0.08)
        a, b = math.cos(way), math.sin(way)
        room.cord([(right + 10 * a, up - 4, near + 10 * b), (right + 18 * a, 0, near + 18 * b)], 4, TIMBER)


def front(room):
    """What hangs close to the viewer: dried herbs from the ceiling, left."""
    from shapes import eggs, feather, lathe

    random = np.random.default_rng(17)
    x, y, near = -106, 212, 300
    room.cord([(x, y, near), (x + 1, y + 40, near), (x, y + 130, near)], 1.4, STRAW)
    stems = []
    for _ in range(130):
        way = (random.normal(0, 0.24), -1, random.normal(0, 0.24))
        stems.append(feather((x + random.normal(0, 2), y - random.uniform(0, 16), near + random.normal(0, 2)), way, (random.normal(), 0.2, 1), random.uniform(7, 15), random.uniform(1.4, 3), 0.7))
    eggs(room, stems, LEAF, sides=8)
    lathe(room, [(3.4, 0), (3.8, 1), (3.4, 4)], STRAW, (x, y - 4, near))


# --- the frame ----------------------------------------------------------------------


def on_ring(turn, radius):
    spin = math.radians(turn)
    return radius * math.sin(spin), radius * math.cos(spin)


def frame(bench):
    """A ring of glazed tiles between two of brass, glowing glasses on its
    sides, a dove on top and a flower at its foot."""
    bench.ring(113, 15, GROUT, flat=0.5)
    for right, up, turn in around(36, 113, 5):
        bench.box((17.6, 13, 6), TILE, (right, up, 4), turn, bevel=1.6)
    bench.ring(104, 5, BRASS)
    bench.ring(122, 5, BRASS)
    for side in (-1, 1):
        for turn in (62, 90, 118):
            right, up = on_ring(side * turn, 113)
            bench.rod(7, 21, HEAL, (right, up, 12), side * turn + 90, bevel=2.4)
            for far in (-11, 11):
                a, b = on_ring(side * turn + far * 0.5, 113)
                bench.rod(8.4, 4, BRASS, (a, b, 12), side * turn + 90, bevel=1)
        for turn in (40, 140):
            bench.disc(8, 8, BRASS, (*on_ring(side * turn, 113), 8), bevel=1.6)
            bench.disc(3.6, 4, COPPER, (*on_ring(side * turn, 113), 13), sides=6)
    dove(bench, (-6, 92, 34), 1.32, WHITE, "look", yaw=26)
    flower(bench, (0, -137, 30), 1, 0.8)
