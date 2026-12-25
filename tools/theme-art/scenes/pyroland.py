"""Pyroland: a land of sweets with a bubble organ on its hill, a rope of
sugar in five colours over it, and a balloon snail that drifts past. All of it
is made here, from the shapes of sweets.py; no game file is read. Refs #1836."""

import math

import numpy as np

import sweets
from bench import MIDDLE, Look, bench_view
from sweets import ball, blend, cloud, horn, join, land, plain, smooth, stripes, swirl, tone, tube, turned

PACKS = ()

CORAL, APRICOT, BUTTER, MINT, SKY = "#ff6f61", "#ffa95e", "#ffd966", "#6fd8ac", "#58b9ec"
CREAM, BISCUIT, LEAF, SODA = "#fff4dc", "#e0a45c", "#a9ecca", "#1d9fe2"
BANDS = (CORAL, APRICOT, BUTTER, MINT, SKY)

LAKE = (-330, 830, 470, 250, -16)  # right, deep, half across, half deep, height
ORGAN = (330, 1480)
# right, deep, half across, half deep, high, two colours, stripes round it
HILLS = (
    (330, 1520, 420, 330, 150, "#5fd6a2", "#a4efc8", 9),
    (-960, 1950, 620, 480, 330, "#ffc94f", "#ffe58f", 11),
    (1560, 2150, 640, 520, 400, "#49b9ec", "#8fdaf8", 11),
    (-2300, 2500, 800, 600, 420, "#5fd6a2", "#a4efc8", 11),
    (2900, 2700, 800, 600, 430, "#ff9a70", "#ffc7a0", 11),
)
FAR = (
    (-1500, 4300, 1300, 700, 560, "#7fdcc0", "#b5f0dc", 13),
    (700, 4700, 1500, 700, 430, "#ffd47a", "#ffe9b0", 13),
    (2700, 4400, 1300, 700, 640, "#86cdf0", "#b8e6fb", 13),
    (-3700, 4600, 1500, 800, 700, "#ffab80", "#ffd0b0", 13),
    (4900, 4900, 1500, 800, 560, "#7fdcc0", "#b5f0dc", 13),
)
STANDS = ["far", "hill", "near"]
STAND = 140  # how far right the viewer is, so that a phone shows the organ too
EYE = [0, -STAND, 150]
VIEWS = {
    "page": {"eye": EYE, "yaw": 0, "pitch": -6, "fov": 68, "layers": ["bow", *STANDS]},
    "banner": {"eye": EYE, "yaw": 0, "pitch": -6.8, "fov": 84, "layers": ["bow-wide", *STANDS]},
    "phone": {"eye": EYE, "yaw": -3.5, "pitch": -3, "fov": 36, "layers": ["bow-tall", *STANDS]},
    "tile": {"eye": EYE, "yaw": 0, "pitch": -8, "fov": 54, "layers": ["bow", *STANDS]},
    "snail": bench_view("snail", 1, 960, 960, sharp=1.25),
    "puffs": bench_view("puffs", 3, 960, 480, sharp=1),
    "frame": bench_view("frame", 0),
    "rider": bench_view("rider", 2),
}
CELL, TURNS, ACROSS = 240, 16, 4  # the snail's sheet: a full turn in steps


def place(right, deep, up):
    """A place of this land in the game's axes (stage.py)."""
    return deep, -right, up


# --- the land ---------------------------------------------------------------------


def bumps(hills, right, deep):
    """How much of each hill is there."""
    return [np.exp(-((((right - x) / wide) ** 2 + ((deep - d) / long) ** 2) ** 1.25)) for x, d, wide, long, *_ in hills]


def height(right, deep):
    right, deep = np.asarray(right, float), np.asarray(deep, float)
    up = 9 * np.sin(right / 210 + 0.6) * np.cos(deep / 260) + 6 * np.sin(right / 95 + deep / 140)
    for share, hill in zip(bumps(HILLS, right, deep), HILLS):
        up = up + share * hill[4]
    x, d, wide, long, _ = LAKE
    basin = 1 / (1 + np.exp((np.hypot((right - x) / wide, (deep - d) / long) - 1.0) * 14))
    return up * (1 - basin) - 60 * basin


def path_at(deep):
    """The middle of the butter path, from the viewer to the organ."""
    return np.interp(deep, [250, 600, 900, 1150, 1330], [210, 330, 190, 300, 330])


def painted(hills, base, right, deep):
    """Every hill has soft stripes from its top down, like a boiled sweet."""
    colour, total = blend(*base, stripes(right / 260 + deep / 420, 0.3)) * 0.12, 0.12
    for share, (x, d, wide, long, _, one, two, arms) in zip(bumps(hills, right, deep), hills):
        spot = np.arctan2((deep - d) / long, (right - x) / wide) / (2 * np.pi)
        out = np.hypot((right - x) / wide, (deep - d) / long)
        colour = colour + blend(one, two, stripes(spot * arms + out * 0.7, 0.16)) * share[..., None] ** 1.5
        total = total + share**1.5
    return colour / (np.asarray(total)[..., None] if np.ndim(total) else total)


def meadow(right, deep, up):
    colour = painted(HILLS, ("#5bd19d", "#86e4b8"), right, deep)
    side = np.abs(right - smoothed(deep))
    lane = np.clip((46 - side) / 8, 0, 1) * (deep < 1400)
    rim = np.clip((60 - side) / 8, 0, 1) * (deep < 1400)
    shore = np.hypot((right - LAKE[0]) / LAKE[2], (deep - LAKE[1]) / LAKE[3])
    rim = np.maximum(rim, np.clip((1.13 - shore) * 25, 0, 1))
    colour = colour * (1 - rim[..., None]) + tone(CREAM) * rim[..., None]
    tiles = blend("#ffd05c", "#ffe08c", stripes(deep / 70, 0.2))
    return colour * (1 - lane[..., None]) + tiles * lane[..., None]


def smoothed(deep):
    return np.mean([path_at(np.asarray(deep) + step) for step in np.linspace(-90, 90, 9)], 0)


def beyond(right, deep, up):
    return painted(FAR, ("#a6e6cf", "#c4f1e0"), right, deep)


def ridge(right, deep):
    return sum(share * hill[4] for share, hill in zip(bumps(FAR, right, deep), FAR)) - 30


# --- what grows on it -------------------------------------------------------------


def stem(high, wide, one, two=CREAM):
    rows, winds = max(24, int(high / 2)), high / 60
    path = np.stack([np.zeros(rows), np.linspace(-20, high, rows), np.zeros(rows)], 1)
    return tube(path, wide, lambda way, along: blend(one, two, stripes(way + along * winds)), 48, twist=np.linspace(0, -winds, rows))


def swirl_tree(high, wide, one, two, yaw=0):
    """A round flat sweet on a stick, with a bow under it."""
    disc = swirl(wide, wide * 0.2, one, two, glow=0.9).moved((0, high + wide * 0.42, 0), (0, yaw, 0))
    knots = [ball((wide * 0.3, wide * 0.15, wide * 0.1), plain(CREAM), 20).moved((side * wide * 0.13, high - wide * 0.06, wide * 0.1), (0, 0, side * -18)) for side in (-1, 1)]
    return join([stem(high, wide * 0.045, one), disc, *knots])


def cream_tree(high, wide, tip, one=CREAM):
    """Whipped cream with folds that wind up to a point, on a wafer stick."""
    along = np.linspace(0, 1, 60)
    line = np.stack([wide / 2 * np.sin(np.pi * np.clip(along * 0.5 + 0.5, 0, 1)) ** 0.9 * np.clip(along * 14, 0, 1) ** 0.5, high * (0.2 + 0.8 * along)], 1)

    def folds(way, up):
        return 1 + 0.16 * np.cos((way + up * 0.9) * 7 * 2 * np.pi) * np.clip(1.15 - up, 0, 1)

    body = turned(line, lambda way, up: blend(one, tip, np.clip(up * 1.5 - 0.35, 0, 1) + 0.25 * stripes((way + up * 0.9) * 7, 0.6)), 112, folds, twist=-0.9 * along)
    return join([stem(high * 0.24, wide * 0.09, BISCUIT, "#f3cf95"), body])


def gumdrop(wide, colour):
    along = np.linspace(0, 1, 26)
    line = np.stack([wide / 2 * (1 - along**3.2) ** 0.5 * (1 + 0.1 * (1 - along)), wide * 0.95 * along - 4], 1)
    return turned(line, plain(colour), 40, glow=0.8)


def macaron(wide, colour, cream=CREAM):
    shell = lambda flip: ball((wide, wide * 0.42, wide), plain(colour), 40).moved((0, wide * (0.27 + 0.2 * flip), 0))
    filling = ball((wide * 0.93, wide * 0.3, wide * 0.93), plain(cream), 40).moved((0, wide * 0.36, 0))
    return join([shell(-0.4), filling, shell(1.1)])


def wrapped(wide, one, two):
    """A sweet in its paper: a striped ball and two pleated fans."""
    parts = [ball((wide, wide, wide), lambda way, along: blend(one, two, stripes(way * 6 + along)), 160, 0.6, -1 / 6)]
    for side in (-1, 1):
        fan = turned([(wide * 0.08, 0), (wide * 0.16, wide * 0.12), (wide * 0.42, wide * 0.42)], lambda way, along: blend(one, two, stripes(way * 9, 0.4)), 72, lambda way, along: 1 + 0.16 * np.cos(way * 18 * np.pi) * along, 0.3)
        parts.append(fan.moved((side * wide * 0.44, 0, 0), (0, 0, side * 90)))
    return join(parts).moved((0, wide * 0.47, 0), (0, 0, 9))


def sprinkles(count, seed):
    """Little sugar sticks that lie on the meadow."""
    random, parts = np.random.default_rng(seed), []
    while len(parts) < count:
        right, deep = random.uniform(-1300, 1300), random.uniform(260, 1500)
        shore = math.hypot((right - LAKE[0]) / LAKE[2], (deep - LAKE[1]) / LAKE[3])
        if shore < 1.2 or abs(right - smoothed(deep)) < 70:
            continue
        one = ball((22, 6, 6), plain(BANDS[random.integers(5)]), 10)
        parts.append(one.moved((right, height(right, deep) + 2, -deep), (0, random.uniform(0, 180), 0)))
    return join(parts)


# --- the bubble organ -------------------------------------------------------------

HORNS = ((-66, 150), (-45, 205), (-23, 170), (0, 235), (23, 170), (45, 205), (66, 150))
FOOT = float(height(*ORGAN)) - 8


def one_horn(turn, long, colour):
    spin = math.radians(turn)
    out = np.array([math.sin(spin), math.cos(spin)])
    start = np.array([62 * math.sin(spin), 196 + 26 * math.cos(spin)])
    knots = [(*(start + out * long * at + np.array([0, bend])), near) for at, bend, near in ((0, 0, 0), (0.4, 0, 0), (0.75, 6, 8), (1, 6, 46))]
    path = smooth(knots, 160)
    along = np.linspace(0, 1, 160)
    wide = 11 + 5 * along + 34 * np.clip((along - 0.62) / 0.38, 0, 1) ** 1.8
    paint = lambda way, up: blend(colour, CREAM, stripes(up * 5 + way) * (up < 0.72) + (up > 0.965))
    return horn(path, wide, paint, "#ffe9a8", 0.55, 72, twist=-5 * np.minimum(along, 0.72)), path[-1]


def organ():
    base = turned([(0, -20), (150, -20), (158, 0), (158, 34), (148, 46), (0, 48)], lambda way, up: blend(BISCUIT, "#f0c582", stripes(way * 18, 0.5)), 144, lambda way, up: 1 + 0.035 * np.cos(way * 36 * np.pi))
    icing = turned([(0, 60), (128, 58), (142, 50), (138, 42), (120, 40)], plain(CREAM), 144, lambda way, up: 1 + 0.05 * np.cos(way * 26 * np.pi))
    pot = turned(smooth([(96, 48), (122, 74), (128, 116), (112, 162), (92, 184)], 40), lambda way, up: blend(SKY, BUTTER, stripes(way * 10, 0.1)), 144)
    lid = turned(smooth([(104, 180), (106, 192), (86, 214), (46, 232), (0, 238)], 30), lambda way, up: blend(CORAL, "#ff8d7c", stripes(way * 12, 0.4)), 96)
    face = join([ball((92, 92, 26), plain(CREAM), 48).moved((0, 118, 118)), swirl(72, 20, CORAL, CREAM, 2, glow=0.9).moved((0, 118, 128))])
    axle = tube([(118, 112, 20), (170, 112, 20), (176, 112, 20)], 9, plain(BISCUIT))
    wheel = swirl(96, 18, MINT, CREAM, 3, glow=0.6).moved((184, 112, 20), (0, 62, 0))
    grip = join([tube([(188, 146, 20), (222, 146, 34)], 5, plain(BISCUIT)), ball((22, 22, 22), plain(CORAL), 24, 0.6).moved((226, 146, 36))])
    colours = (SKY, CORAL, BUTTER, MINT, APRICOT, SKY, CORAL)
    horns = [one_horn(turn, long, colour) for (turn, long), colour in zip(HORNS, colours)]
    beads = [ball((20, 20, 20), plain(BANDS[n % 5]), 20, 0.9).moved((146 * math.sin(n * math.pi / 10), 62, 146 * math.cos(n * math.pi / 10))) for n in range(20)]
    return join([base, icing, pot, lid, face, axle, wheel, grip, *(made for made, _ in horns), *beads]), [end for _, end in horns]


# --- the sugar rope, the snail ----------------------------------------------------

BOWS = {  # right, half across, high, how thick one rope is; all at BOW deep
    "bow": (-10, 1750, 1500, 62),
    "bow-wide": (40, 2350, 880, 50),
    "bow-tall": (350, 900, 1330, 46),
}
BOW = 3300


def bow(right, wide, high, thick):
    parts = []
    for number, colour in enumerate(BANDS):
        spin = np.linspace(-0.12, math.pi + 0.12, 440)
        inner = number * thick * 1.72
        path = np.stack([right - (wide - inner) * np.cos(spin), (high - inner) * np.sin(spin) - 40, np.full(440, -BOW)], 1)
        long = wide * 2.6 / (thick * 5)
        parts.append(tube(path, thick, lambda way, along, c=colour: blend(c, CREAM, 0.34 * stripes(way + along * long, 0.3)), 28, 1.0, np.linspace(0, -long, 440)))
    return join(parts)


def snail(yaw=0):
    """A balloon in the shape of a snail, with seams, a swirl for its house
    and a ribbon; it looks to the right."""
    seam = lambda one, two, count: lambda way, along: blend(one, two, stripes(way * count, 0.12))
    along = np.linspace(0, 1, 60)
    path = smooth([(-92, -34, 0), (-50, -46, 0), (10, -46, 0), (52, -30, 0), (68, 6, 0), (70, 30, 0)], 60)
    wide = 24 * np.clip(along * 5, 0.05, 1) ** 0.7 * (1 + 0.1 * np.cos(along * 9 * 2 * np.pi))
    body = tube(path, wide, lambda way, up: blend(BUTTER, "#ffeaa6", stripes(up * 9, 0.4)), 36)
    head = ball((62, 56, 56), seam(BUTTER, "#ffeaa6", 8), 40).moved((74, 34, 0))
    house = join([swirl(128, 84, CORAL, "#ffd7b0", 2, 1.5).moved((-14, 18, 0)), tube([(-14 + 65 * math.sin(a), 18 + 65 * math.cos(a), 0) for a in np.linspace(0, 6.4, 60)], 5, plain(MINT))])
    parts = [body, head, house]
    for side in (-1, 1):
        parts.append(tube(smooth([(78, 54, side * 12), (84, 74, side * 17), (92, 88, side * 20)], 14), 4, plain(APRICOT), 14))
        parts.append(ball((17, 17, 17), plain(MINT), 20).moved((93, 93, side * 21)))
        parts.append(ball((13, 17, 8), plain("#2c3a4a"), 20).moved((89, 41, side * 21), (0, side * 40, 0)))
        parts.append(ball((4, 4, 4), plain("#ffffff"), 12).moved((92, 45, side * 22.4)))
        parts.append(ball((12, 8, 5), plain(CORAL), 16).moved((82, 26, side * 24.5)))
    parts.append(tube(smooth([(103, 27, -8), (103.5, 23.5, 0), (103, 27, 8)], 12), 1.7, plain("#2c3a4a"), 10))
    ribbon = smooth([(-92, -36, 0), (-104, -58, 4), (-92, -78, -4), (-106, -98, 3)], 40)
    parts.append(tube(ribbon, 2.6, plain(SKY), 10))
    return join(parts).moved((0, 0, 0), (0, yaw, 0))


# --- where everything stands ------------------------------------------------------

TREES = (  # right, deep, high, wide, two colours, yaw
    (-700, 1500, 250, 190, CORAL, CREAM, 10),
    (-930, 1720, 220, 170, SKY, CREAM, -8),
    (-540, 1720, 170, 130, APRICOT, CREAM, 14),
    (770, 1520, 230, 180, SKY, "#eafaff", -12),
    (960, 1400, 260, 200, CORAL, "#ffe3c9", -16),
    (1280, 1900, 220, 180, MINT, CREAM, -14),
    (-1500, 1900, 260, 210, MINT, CREAM, 18),
    (1750, 1800, 270, 220, APRICOT, CREAM, -20),
    (-60, 1650, 160, 120, MINT, CREAM, 6),
)
CREAMS = (  # right, deep, high, wide, tip
    (-1060, 1380, 300, 170, MINT),
    (-820, 1290, 200, 120, BUTTER),
    (60, 1560, 210, 120, BUTTER),
    (610, 1640, 230, 130, "#ffb29c"),
    (1180, 1480, 330, 190, MINT),
    (1420, 1620, 250, 150, BUTTER),
    (-1330, 1560, 260, 160, "#ffb29c"),
    (-330, 1500, 190, 110, MINT),
    (1900, 1560, 320, 190, "#ffb29c"),
    (-1900, 1600, 330, 190, BUTTER),
)
DROPS = (  # right, deep, wide, colour
    (110, 1210, 62, CORAL),
    (170, 1130, 46, BUTTER),
    (560, 1230, 70, SKY),
    (505, 1160, 48, APRICOT),
    (-820, 1010, 74, BUTTER),
    (-900, 930, 52, CORAL),
    (740, 1050, 80, MINT),
    (830, 980, 54, CORAL),
    (1080, 1130, 76, BUTTER),
    (-1150, 1120, 80, SKY),
    (20, 1090, 44, SKY),
)


def on(right, deep, sunk=0.0):
    return right, float(height(right, deep)) - sunk, -deep


def middle():
    rows = [swirl_tree(high, wide, one, two, yaw).moved(on(x, d)) for x, d, high, wide, one, two, yaw in TREES]
    rows += [cream_tree(high, wide, tip).moved(on(x, d, 6)) for x, d, high, wide, tip in CREAMS]
    drops = join([gumdrop(wide, colour).moved(on(x, d, 3)) for x, d, wide, colour in DROPS])
    made, _ = organ()
    ground = land((-3600, 3600), (150, 3000), height, meadow, (1100, 560))
    water = turned([(0, 0), (LAKE[2] * 1.2, 0)], plain(SODA), 96)
    water.place *= np.array([1, 1, LAKE[3] / LAKE[2]])
    return [
        (ground, {"rough": 0.55, "coat": 0.12, "grain": 0.8, "size": 5}),
        (water.moved((LAKE[0], LAKE[4], -LAKE[1])), {"rough": 0.05, "coat": 0.3}),
        (join(rows), {"group": "candy", "rough": 0.24, "coat": 0.7}),
        (drops, {"group": "candy", "rough": 0.5, "coat": 0.1, "grain": 1.6, "size": 2.2}),
        (made.moved((ORGAN[0], FOOT, -ORGAN[1])), {"group": "horn", "rough": 0.22, "coat": 0.8}),
        (sprinkles(260, 5), {"rough": 0.3}),
    ]


def trim(hill, shape):
    """Cuts a hill where it goes under the meadow or the lake, for its layer
    is drawn alone. The last points move onto the line of the cut."""

    def over(right, deep):
        return shape(right, deep) - np.maximum(height(right, deep), LAKE[4])

    right, deep = hill.place[:, 0].copy(), -hill.place[:, 2]
    high = over(right, deep)
    hill.faces = hill.faces[(high > 0)[hill.faces].any(1)]
    slope = np.stack([over(right + 1, deep) - high, over(right, deep + 1) - high])
    step = np.clip(-high / np.maximum((slope**2).sum(0), 1e-4) * slope, -5, 5) * (high < 0)
    right, deep = right + step[0], deep + step[1]
    ground = np.maximum(height(right, deep), LAKE[4]) + 0.4
    hill.place = np.stack([right, np.maximum(shape(right, deep), ground), -deep], 1)


def front():
    """What stands close to the viewer, in the corners."""
    parts = []
    for side in (-1, 1):
        parts += [
            swirl_tree(150, 118, CORAL if side < 0 else SKY, CREAM, side * -14).moved((side * 395, 30, -520)),
            swirl_tree(95, 80, MINT if side < 0 else APRICOT, CREAM, side * -8).moved((side * 318, 14, -500)),
            macaron(74, "#ffb29c" if side < 0 else LEAF).moved((side * 300, 16, -430), (0, 0, side * 6)),
            macaron(66, BUTTER if side < 0 else CORAL).moved((side * 372, 28, -425), (10, 0, side * -9)),
            wrapped(50, SKY if side < 0 else CORAL, CREAM).moved((side * 232, 0, -420), (0, side * 20, 0)),
        ]
    sugar = join([gumdrop(wide, colour).moved((x, up, -d)) for x, up, d, wide, colour in ((-450, 34, 450, 84, BUTTER), (452, 34, 450, 88, MINT), (-262, 10, 485, 46, SKY), (262, 8, 480, 44, BUTTER), (-520, 40, 500, 90, SKY), (530, 40, 505, 92, CORAL))])
    mound = lambda right, deep: 62 * np.clip((np.abs(right) - 190) / 260, 0, 1) ** 0.8 * np.exp(-(((deep - 490) / 150) ** 2)) - 26
    paint = lambda right, deep, up: blend(CREAM, "#ffe9bd", stripes(right / 90 + deep / 200, 0.5))
    hill = land((-1300, 1300), (330, 760), mound, paint, (420, 150))
    hill.place[:, 0] += STAND
    trim(hill, lambda right, deep: mound(right - STAND, deep))
    return [
        (hill, {"rough": 0.5, "grain": 1.0, "size": 4}),
        (join(parts).moved((STAND, 0, 0)), {"group": "candy", "rough": 0.24, "coat": 0.7}),
        (sugar.moved((STAND, 0, 0)), {"group": "candy", "rough": 0.5, "coat": 0.1, "grain": 1.6, "size": 2.2}),
    ]


def bench(spot, right=0, up=0, near=0):
    """A place on a bench (made.py) in this file's (right, up, near)."""
    from bench import APART

    return -(MIDDLE[1] + spot * APART) + right, MIDDLE[2] + up, near - MIDDLE[0]


def sheet():
    out = []
    for number in range(TURNS):
        right = (number % ACROSS - (ACROSS - 1) / 2) * CELL
        up = ((TURNS // ACROSS - 1) / 2 - number // ACROSS) * CELL
        out.append(snail(number * 360 / TURNS).moved(bench(1, right, up)))
    return join(out)


def puffs():
    """Two clouds of whipped cream beside each other."""
    shapes = ((3, 320, 150, 60, 20), (8, 310, 105, 50, 18))
    return join([cloud(seed, wide, high, deep, count, "#ffffff", 40).moved(bench(3, side * 240, -40)) for side, (seed, wide, high, deep, count) in zip((-1, 1), shapes)])


def frame():
    """A ring of twisted sugar with sweets on it."""
    spin = np.linspace(0, 2 * math.pi, 480)
    path = np.stack([112 * np.sin(spin), 112 * np.cos(spin), np.zeros(480)], 1)
    parts = [tube(path, 9.5, lambda way, along: blend(MINT, CREAM, stripes(way * 2 + along * 22, 0.12)), 60, twist=np.linspace(0, -11, 480))]
    inner = path * (99.5 / 112) + np.array([0, 0, 4])
    parts.append(tube(inner, 3, plain(CORAL), 20))
    for number in range(12):
        turn = math.radians(number * 30 + 15)
        parts.append(gumdrop(17, BANDS[number % 5]).moved((112 * math.sin(turn), 112 * math.cos(turn), 6), (90, 0, 0)))
    parts.append(swirl(46, 14, CORAL, CREAM, 3, glow=0.9).moved((84, -84, 18)))
    parts.append(swirl(32, 11, SKY, CREAM, 3, glow=0.9).moved((52, -104, 16)))
    return join(parts).moved(bench(0))


def parts():
    """{layer: [(shape, how put() takes it)]}"""
    glossy = {"rough": 0.2, "coat": 0.8}
    return {
        **{name: [(bow(*shape), {"group": "bow", "rough": 0.25, "coat": 0.6, "shade": False})] for name, shape in BOWS.items()},
        "far": [(land((-9000, 9000), (3100, 6200), ridge, beyond, (420, 160)), {"rough": 0.6})],
        "hill": middle(),
        "near": front(),
        "snail": [(sheet(), glossy)],
        "puffs": [(puffs(), {"rough": 0.8, "coat": 0.0})],
        "frame": [(frame(), glossy | {"group": "candy"})],
        "rider": [(snail(-24).moved(bench(2, -82, 82, 0), (0, 0, -36), 0.34), glossy)],
    }


SUNLIGHT = {"sun": ("#fff0d0", 1.0), "sky": ("#cfeaf5", 0.8)}
DUSK = {"moon": ("#b9dcf0", 0.6), "sky": ("#5f8ea6", 0.4), "candy": ("#ffffff", 1.0), "horn": ("#ffffff", 1.0), "bow": ("#ffffff", 0.4)}
LOOK = {"day": (SUNLIGHT, [(0, "#58bdea"), (1, "#fff1c4")]), "night": (DUSK, [(0, "#123650"), (1, "#5fa39a")])}


def build(stage):
    for layer, shapes in parts().items():
        for shape, how in shapes:
            sweets.put(stage, layer, shape, **how)
    stage.sky()
    stage.sun("sun", yaw=-38, pitch=40, soft=4, strength=3.0)
    stage.sun("moon", yaw=35, pitch=35, soft=6, strength=2.5)
    _, ends = organ()
    for right, up, near in ends:
        stage.lamp("horn", place(ORGAN[0] + right, ORGAN[1] - near - 26, FOOT + up + 6), 60, 14)
    for x, d, high, wide, *_ in TREES:
        stage.lamp("candy", place(x, d - wide * 0.5, float(height(x, d)) + high + wide * 0.4), 90, 40)
    for x, d, wide, _ in DROPS:
        stage.lamp("candy", place(x, d - wide, float(height(x, d)) + wide * 0.6), 14, 14)
    # The lamps light the land, but they are not to be seen in the lake.
    for thing in stage.scene.collection.objects:
        if thing.type == "LIGHT" and thing.data.type == "POINT":
            thing.visible_glossy = False
