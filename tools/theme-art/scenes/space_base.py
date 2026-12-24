"""Space Base: RED's radar station and BLU's tower on a rock without air, a
blue planet over the ridge (rd_asteroid). Refs #1836."""

import numpy as np

import packs
from bench import Look, around, bench_view

PACKS = ("map-rd_asteroid", "cast-space-base")
EYE = {"eye": [4600, -200, 900]}
STANDS = ["far", "hill", "dish"]
# The dish on RED's roof turns on the canvas: its props, and where it turns.
RADAR, DISH_BOX = 323, ((395, -1201, 814), (662, -1010, 1071))
PIVOT = (531, -1165, 942)
# Sheets of one thing turned step by step, seen the way the scene is.
DISH = {"across": 5, "down": 3, "step": -5.5, "cell": 160, "reach": 330}
ROCK = {"across": 6, "down": 4, "step": 15, "cell": 80, "reach": 215}
SHEET_YAW = 176


def sheet_view(layer, spot, sheet):
    """A camera far off that sees a whole sheet of things."""
    wide = sheet["across"] * sheet["reach"]
    middle, way = sheet_middle(spot), np.radians(SHEET_YAW)
    return {
        "eye": [middle[0] - 40000 * np.cos(way), middle[1] - 40000 * np.sin(way), middle[2]],
        "yaw": SHEET_YAW,
        "pitch": 0,
        "fov": float(np.degrees(2 * np.arctan(wide / 2 / 40000))),
        "size": (sheet["across"] * sheet["cell"], sheet["down"] * sheet["cell"]),
        "layers": [layer],
    }


def sheet_middle(spot):
    return np.array([0.0, 60000.0 + spot * 9000, 60000.0])


VIEWS = {
    "page": {**EYE, "yaw": 178, "pitch": 4, "fov": 37, "layers": STANDS},
    "banner": {**EYE, "yaw": 173, "pitch": 0, "fov": 62, "layers": STANDS},
    "phone": {**EYE, "yaw": 168, "pitch": -3, "fov": 28, "layers": STANDS},
    "tile": {**EYE, "yaw": 176, "pitch": 1, "fov": 50, "layers": STANDS},
    "frame": bench_view("frame", 0),
    "dishes": sheet_view("dishes", 0, DISH),
    "rocks": sheet_view("rocks", 1, ROCK),
}

PANEL = Look("#e9ecef", dark="#c4cad1", rough=0.45, bump=0.25, grain=22)
SEAM = Look("#3b424b", rough=0.7)
RED = Look("#b8322a", dark="#8f241f", rough=0.5, grain=18)
BLUE = Look("#2f64a8", dark="#234c82", rough=0.5, grain=18)
STEEL = Look("#8d949c", dark="#5e656d", rough=0.4, metal=0.7)
LAMP = Look("#ffffff", glow=6, group="beacon")

NIGHT = {"planet": ("#b0c8f4", 0.5), "sky": ("#a4bbe4", 0.035)}
DAY = {"sun": ("#fff6e6", 1.35), "planet": ("#9cc3ff", 0.12), "sky": ("#dfe8f5", 0.13)}
LIGHTS = {"lamps": ("#ffe3b8", 1.0), "flood": ("#ffe9c8", 1.0), "glow": ("#ffe2ae", 1.2), "ring": ("#a9d4ff", 1.0)}
SKIES = {"night": [(0, "#010204"), (1, "#03060d")], "day": [(0, "#020306"), (1, "#070b14")]}
ORDER = ("far", "hill", "dish", "frame", "dishes", "rocks")
BEACON = {"beacon": ("#ff5a4a", 1)}
LOOK = {"night": (NIGHT | LIGHTS | BEACON, SKIES["night"]), "day": (DAY | LIGHTS | BEACON, SKIES["day"])}


def build(stage):
    from made import Bench
    from trims import Trims

    world = stage.world("rd_asteroid")
    # Nothing of the sky but its hills: the stars and the planet are drawn.
    away = world.made_of("tools/", "horizonglow", "moon_nebula", "moon_asteroids", "moon_stars", "mountains")
    # The map paints its hills high for who stands in the valley. From up here
    # they lie low, so the black sky shows.
    world.place[world.far, :, 2] = world.place[world.far, :, 2] * 0.6 - 2500
    corners = world.place
    low, high = (np.array(side, np.float32) for side in DISH_BOX)
    dish = (world.part == RADAR) & ~world.far & np.all((corners >= low) & (corners <= high), (1, 2))
    stage.add("far", world.pick(world.far & ~away))
    stage.add("hill", world.pick(~world.far & ~away & ~dish))
    turning = world.pick(dish)
    stage.add("dish", turning)

    stage.sky()
    stage.sun("sun", yaw=-128, pitch=24, soft=0.4)
    stage.sun("planet", yaw=62, pitch=30, soft=1.2)
    stage.map_lamps(around=(0, 0, 300), reach=2400)
    # Floodlights at the foot of RED's wall and of BLU's tower.
    for at, yaw, pitch, watts in (
        ((900, -700, 60), 215, -38, 2600),
        ((1500, -1000, 150), 200, -24, 2200),
        ((1250, 640, 190), 148, -34, 3600),
        ((-300, 700, 160), 80, -55, 2600),
        ((1700, 1500, 230), 170, -20, 900),
    ):
        stage.spot("flood", at, yaw, pitch, wide=70, strength=watts, size=10, edge=0.8)
    trims = Trims(stage)
    # The rim of BLU's tower: lamps all around, set a little below its edge.
    rim = [(-56 + 574 * np.cos(t), 1401 + 574 * np.sin(t), 1020) for t in np.linspace(0, 2 * np.pi, 40, endpoint=False)]
    trims.beads("hill", rim, 12, "#cfe6ff", "ring", 9)

    hull(trims)

    # The dish and a rock, each turned step by step, on sheets.
    dishes = packs.Mesh(turning.pack, {key: getattr(turning, key) for key in packs.KEYS})
    dishes.place = turning.place - np.array(PIVOT, np.float32)
    sheet(stage, "dishes", 0, DISH, dishes, lambda turn: (0, turn, 0))
    rock = packs.load("cast-space-base").mesh("rock")
    places = rock.place.reshape(-1, 3)
    rock.place = rock.place - (places.min(0) + places.max(0)) / 2
    sheet(stage, "rocks", 1, ROCK, rock, lambda turn: (turn, 25, 12))
    frame(Bench(stage, "frame", 0))


def hull(trims):
    """BLU's hall next to the tower has one large blank wall: it gets a stripe,
    seams and windows, all along its sloping roof."""
    import bmesh
    import bpy
    from trims import UNIT

    def panels(deep, colour, all_of, group=None, power=0.0):
        shape = bmesh.new()
        for left, right, down, tall in all_of:
            line = [(y, 858 - (y - 1722) * 0.2548 - z) for y, z in ((left, down), (right, down), (right, down + tall), (left, down + tall))]
            back, front = ([shape.verts.new((x * UNIT, y * UNIT, z * UNIT)) for y, z in line] for x in (800, 802 + deep))
            shape.faces.new(front)
            for i in range(4):
                shape.faces.new((back[i], back[(i + 1) % 4], front[(i + 1) % 4], front[i]))
        bmesh.ops.recalc_face_normals(shape, faces=shape.faces)
        data = bpy.data.meshes.new("hull")
        shape.to_mesh(data)
        shape.free()
        return trims._stand("hill", data, colour, group, power)

    panels(5, "#28559a", [(1724, 2866, 62, 74), (1724, 2866, 150, 12)])
    panels(2, "#8f959d", [(y, y + 6, 4, 700) for y in range(1890, 2860, 196)])
    windows = [(y, y + 104, 212, 74) for y in range(1938, 2760, 196)]
    panels(7, "#3a424c", [(a - 13, b + 13, down - 13, tall + 26) for a, b, down, tall in windows])
    panels(9, "#ffdf9e", windows, "glow", 1.6)


def sheet(stage, layer, spot, held, mesh, turned):
    way = np.radians(SHEET_YAW)
    right = np.array([np.sin(way), -np.cos(way), 0])
    for number in range(held["across"] * held["down"]):
        across = number % held["across"] - (held["across"] - 1) / 2
        down = number // held["across"] - (held["down"] - 1) / 2
        at = sheet_middle(spot) + right * across * held["reach"] - np.array([0, 0, down * held["reach"]])
        stage.add(layer, mesh, at=at, turn=turned(number * held["step"]))


def frame(bench):
    """White hull panels with a red and a blue stripe, a mast at the top right."""
    bench.ring(113, 25, PANEL, flat=0.62)
    bench.ring(119.5, 5, RED, at=(0, 0, 5.6), flat=0.7)
    bench.ring(107, 5, BLUE, at=(0, 0, 5.6), flat=0.7)
    for right, up, turn in around(12, 113, 15):
        bench.box((1.6, 27, 9), SEAM, (right, up, 4.4), turn, bevel=0.4)
    for number, (right, up, turn) in enumerate(around(24, 113.3, 7.5)):
        if number % 2 == 0 or number in (3, 15):
            bench.disc(1.7, 3, STEEL, (right, up, 9), bevel=0.4)
    # A hatch at the lower left, an air tank at the lower right.
    for turn in (218,):
        spin = np.radians(turn)
        at = (113 * np.sin(spin), 113 * np.cos(spin))
        bench.disc(16, 12, PANEL, (*at, 6), bevel=2)
        bench.disc(10.5, 5, SEAM, (*at, 12), bevel=1)
        bench.disc(7, 6, Look("#ffffff", glow=2.2, group="ring"), (*at, 13), bevel=1)
    spin = np.radians(140)
    at = (114 * np.sin(spin), 114 * np.cos(spin))
    bench.ball((50, 17, 17), PANEL, (*at, 9), 50)
    for side in (-1, 1):
        shift = (side * 11 * np.sin(np.radians(140)), -side * 11 * np.sin(np.radians(140)))
        bench.rod(9.2, 3.5, RED if side < 0 else BLUE, (at[0] + shift[0] * 0.9, at[1] + shift[1] * 0.9, 9), 135, bevel=0.5)
    # The foot and the mast of the radar; its dish turns on top (space-base.css).
    spin = np.radians(43)
    at = (110 * np.sin(spin), 110 * np.cos(spin))
    bench.disc(13, 10, PANEL, (*at, 7), bevel=2)
    bench.rod(4, 22, STEEL, (at[0] + 3, at[1] + 9, 12), 14, end=2.4)
    for turn in (-52, 90, 180, 262):
        spin = np.radians(turn)
        bench.ball((6.5, 6.5, 6), LAMP, (113 * np.sin(spin), 113 * np.cos(spin), 9))
