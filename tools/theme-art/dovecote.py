"""What moves in Medic's Lab, as sheets of pictures: the doves that sit and the
flower, modelled from eggs and feathers (shapes.py), and TF2's own Medic and
dove in flight."""

import math

import numpy as np

from bench import Look

# The sheets: the size of one cell in pixels, how many, and pixels for a unit
# of the room.
DOVE, POSES, KINDS, DOVE_UNIT = 220, 8, 2, 4.7
BLOOM, BLOOMS, BLOOM_UNIT = (200, 290), 12, 4.25
MEDIC, MEDIC_UNIT = (320, 570), 2.8
# Where the pot and the Medic stand in their cells: pixels right of the middle,
# and over the lower edge.
POT_AT, MEDIC_AT = (-37, 12), (48, 14)
# The Medic's twelve pictures: three of his breath, seven of how he turns and
# takes aim, two of how he heals. How far each is turned (90 looks left), and
# where the muzzle is, from his feet in units of the room.
TALL = 2.3  # of the room for one of the game
TURNS = (135, 135, 135, 128, 118, 108, 99, 92, 88, 88, 88, 88)
MUZZLES = ((2, 151), (2, 151), (2, 151), (-7, 155), (-19, 141), (-34, 115), (-51, 98), (-60, 97), (-62, 103), (-61, 114), (-58, 112), (-58, 112))

WHITE = {"body": Look("#f6f1e6", dark="#ece3d2", rough=0.85, grain=24), "wing": Look("#efe8da", rough=0.8), "tail": Look("#e6ddcc", rough=0.8)}
RUST = {"body": Look("#e8d6bd", dark="#dcc3a4", rough=0.85, grain=24), "wing": Look("#b27a55", rough=0.8), "tail": Look("#8d5a40", rough=0.8)}
BEAK, LEG = Look("#c98f7c", rough=0.5), Look("#d0635a", rough=0.6)
CLAY = Look("#c06a41", dark="#9b4f30", rough=0.8, bump=0.3, grain=8)
SOIL = Look("#3b2618", dark="#22140c", rough=1.0, bump=1.0, grain=3)
LINEN = Look("#efe5d0", dark="#dccdaf", rough=0.95, bump=0.5, grain=12)
PUPIL, IRIS = Look("#17100c", rough=0.08), Look("#d8742e", rough=0.3)

# How each pose sits: the place of its head, where it looks (turned to the
# viewer, and down), how puffed up it is, and how far it leans forward.
SITS = {
    "sit": ((10, 23.5, 0), 8, 0, 1.0, 0),
    "look": ((9.4, 24, 1), 74, 0, 1.0, 0),
    "alert": ((9.6, 26.4, 0), -18, -6, 0.96, 0),
    "doze": ((8, 20.4, 0), 14, 10, 1.14, 0),
    "preen": ((4, 20.4, 4.6), 152, 40, 1.05, 0),
    "nibble": ((5.4, 19, 5.4), 140, 58, 1.08, 0),
    "puff": ((8.6, 22, 0), 30, 4, 1.24, 0),
    "crouch": ((12.4, 17.6, 0), 0, 0, 0.96, -22),
}


def whole(at, scale, yaw):
    """Puts a dove, whose feet are at 0 and that looks right, on its place."""
    from mathutils import Matrix

    return (
        Matrix.Translation(at)
        @ Matrix.Rotation(math.radians(-yaw), 4, "Y")
        @ Matrix.Scale(scale, 4)
    )


def head(bench, place, middle, turn, down, scale):
    """Beak and eyes; the skull itself belongs to the body."""
    from mathutils import Matrix

    from shapes import egg, eggs

    here = place @ Matrix.Translation(middle) @ Matrix.Rotation(math.radians(-turn), 4, "Y") @ Matrix.Rotation(math.radians(-down), 4, "Z")
    sides = max(16, round(scale * 3))
    eggs(bench, [egg((5.2, -0.9, 0), (5.4, 1.9, 2.0), -10), egg((4.3, 0.0, 0), (2.4, 1.8, 2.2))], BEAK, whole=here, sides=sides)
    for side in (-1, 1):
        eggs(bench, [egg((1.5, 0.8, side * 2.85), (2.3, 2.3, 1.5))], IRIS, whole=here, sides=sides)
        eggs(bench, [egg((1.6, 0.8, side * 3.15), (1.6, 1.6, 1.3))], PUPIL, whole=here, sides=sides)


def folded(side, puff):
    """The feathers of a wing at rest, three rows and the long tips."""
    from shapes import feather

    out, deep = [], side * 5.4 * puff
    for number in range(6):
        share = number / 5
        out.append(feather((1 - 7 * share, 9.6 + 3.4 * (1 - share), deep * 1.0), (-1, -0.42, -side * 0.1), (0, 0.15, side), 15 - share, 4.2, 1))
    for number in range(7):
        share = number / 6
        out.append(feather((5.5 - 6 * share, 9.6 + 6.6 * share, deep * 1.13), (-1, -0.5, -side * 0.06), (0, 0.2, side), 9.5, 4.2, 1.1))
    for number in range(8):
        share = number / 7
        out.append(feather((7.6 - 6.4 * share, 10.4 + 6.8 * share, deep * 1.2), (-1, -0.55, 0), (0, 0.25, side), 5.8, 3.4, 1.2))
    for number in range(4):
        out.append(feather((-5 + number * 0.5, 9.6 - number * 0.9, deep * 0.86), (-1, -0.3 - number * 0.04, -side * 0.18), (0, 0.2, side), 15.5 - number * 1.6, 2.7, 0.8))
    return out


def dove(bench, at, scale, looks, pose, yaw=20):
    """One dove that sits; `pose` is one of SITS."""
    from shapes import egg, eggs, feather

    at = (*at, 0)[:3]
    middle, aside, down, puff, lean = SITS[pose]
    place = whole((0, 0, 0), scale, yaw)
    skull = [egg(middle, (8, 7.8, 7.2)), egg((middle[0] + 1.4, middle[1] - 0.5, middle[2]), (6, 5.6, 5.4))]
    chest = np.array((5 + (3 if lean else 0), 13, 0))
    neck = [egg(chest + (np.array(middle) - chest) * share, (8.6 - 1.6 * share, 8.6 - 1.4 * share, 8 - share)) for share in (0.25, 0.5, 0.75)]
    trunk = [egg((0, 11, 0), (21 * puff, 13 * puff, 12.4 * puff), 26 + lean), egg((4.4, 12.6, 0), (13.4 * puff, 13.6 * puff, 12.6 * puff)), egg((-8, 8, 0), (13, 7.4 * puff, 8), 18)]
    eggs(bench, trunk + neck + skull, looks["body"], at, place, melt=0.36 * scale, sides=32)
    head(bench, whole(at, scale, yaw), middle, aside, down, scale)
    fan = 0.1 if pose == "puff" else 0.045
    tail = [feather((-11, 7.6 - abs(n) * 0.12, n * 0.7), (-1, -0.34, n * fan), (0, 1, 0.45), 14 - abs(n) * 0.5, 3.6, 0.6) for n in range(-4, 5)]
    eggs(bench, tail, looks["tail"], at, place)
    for side in (-1, 1):
        eggs(bench, folded(side, puff), looks["wing"], at, place)
        foot = side * 2.6
        legs = [feather((0.6, 6.4, foot), (0.02, -1, 0), (0, 0, 1), 6.6, 1.3, 1.3)]
        legs += [feather((0.4, 0.6, foot), (math.cos(a), -0.06, math.sin(a)), (0, 1, 0), 4.6, 1.1, 1.1) for a in (-0.5, 0, 0.5, math.pi)]
        eggs(bench, legs, LEG, at, place, sides=12)


FOOT = 34  # pixels under the feet in a cell
FLIGHT = 10  # pixels for one unit of the game's dove
STEPS = 6  # the pictures of a beat that the game has


def flight(cast, number, tint):
    """The game's dove at one of our eight steps of a beat, between two of its
    own; `tint` colours its wings and tail."""
    step = number * STEPS / POSES
    now, gone = int(step), step % 1
    one, two, flat = (cast.mesh(f"dove-{n}") for n in (now, (now + 1) % STEPS, 2))
    one.place = one.place * (1 - gone) + two.place * gone
    one.normal = one.normal * (1 - gone) + two.normal * gone
    if tint:
        dyed = next((n for n, held in enumerate(cast.materials) if held["tint"] == tint), None)
        if dyed is None:
            dyed = len(cast.materials)
            cast.materials.append({**cast.materials[one.material[0]], "tint": tint})
        # While its wings are level, they and the tail are what is far out.
        out = (np.abs(flat.place[..., 1]).max(1) > 3.4) | (flat.place[..., 0].max(1) < -3)
        one.material = np.where(out, dyed, one.material).astype(one.material.dtype)
    return one


def doves(bench, cast):
    """Eight ways to sit and eight steps of a flight, for both kinds."""
    for kind, (looks, tint) in enumerate(((WHITE, None), (RUST, "#c98a62"))):
        for number, pose in enumerate(SITS):
            left = (number - (POSES - 1) / 2) * DOVE
            top = ((KINDS * 2 - 1) / 2 - kind * 2) * DOVE
            dove(bench, (left + 6, top - DOVE / 2 + FOOT), DOVE_UNIT, looks, pose)
            bench.put(flight(cast, number, tint), (left, top - DOVE - 9), FLIGHT, (0, -114, 0))


def faces(bench):
    """For the nameplate: a dove from close by, that then looks at you."""
    for number, pose in enumerate(("sit", "look")):
        dove(bench, ((number - 0.5) * 320 - 20, -84), 5.7, WHITE, pose, yaw=26)


# --- the flower -------------------------------------------------------------------


def between(one, two, share):
    pair = [[int(c[i : i + 2], 16) for i in (1, 3, 5)] for c in (one, two)]
    return "#" + "".join(f"{round(a + (b - a) * share):02x}" for a, b in zip(*pair))


def flower(bench, foot, life, scale):
    """From wilted (0) to well (1): the stem straightens, the petals open."""
    from shapes import egg, eggs, feather

    right, up, near = (*foot, 0)[:3]
    green, gold = between("#7f7a42", "#5c9440", life), between("#9b7038", "#f5ab2b", life)
    stem_look = Look(green, dark=between("#665c33", "#427030", life), rough=0.6, grain=8)
    bend, long, steps = math.radians(8 + 158 * (1 - life)), 44, 16
    x, y, places, ways = 0.0, 0.0, [], []
    for number in range(steps + 1):
        turn = bend * (number / steps) ** 1.6
        places.append((right + x * scale, up + y * scale, near))
        ways.append(turn)
        x, y = x + math.sin(turn) * long / steps, y + math.cos(turn) * long / steps
    bench.cord(places, 2.3 * scale, stem_look)
    leaves = []
    for step, side, size in ((4, -1, 17), (6, 1, 16), (9, -1, 13)):
        px, py, _ = places[step]
        way = (side, -0.9 + 1.5 * life, 0.35)
        leaves.append(feather((px, py, near), way, (-way[1] * side, 1, 0.9), size * scale, 6.4 * scale, 0.8 * scale))
    eggs(bench, leaves, stem_look, sides=20)
    turn = ways[-1]
    axis = np.array([math.sin(turn), math.cos(turn), 0]) * (0.9 - 0.35 * life) + np.array([0, 0, 0.55 + 0.6 * life])
    axis /= np.linalg.norm(axis)
    side = np.cross(axis, [0, 0, 1.0])
    side /= np.linalg.norm(side)
    over = np.cross(axis, side)
    middle = np.array(places[-1]) + axis * 2 * scale
    petals = {0: [], 1: []}
    for number in range(26):
        way = 2 * math.pi * number / 26
        out = side * math.cos(way) + over * math.sin(way)
        lift = (1 - life) * 1.5 + (0.12 if number % 2 else 0.3)
        petals[number % 2].append(feather(middle + out * 3 * scale, out + axis * lift, axis - out * lift, (10.5 + 2 * life) * scale, (2.6 + 1.7 * life) * scale, 0.7 * scale))
    eggs(bench, petals[0], Look(gold, dark=between("#7f5529", "#e88f1c", life), rough=0.7, grain=10), sides=16)
    eggs(bench, petals[1], Look(between("#8b6130", "#ea8f1e", life), rough=0.7), sides=16)
    spin = feather(middle - axis * 2.6 * scale, axis, side, 5.4 * scale, 10.5 * scale, 10.5 * scale)
    eggs(bench, [spin], Look("#5b3018", dark="#33190c", rough=0.9, bump=1.4, grain=2.4), sides=32)


def blooms(bench):
    """The flower in its pot, that was mended with a bandage before."""
    from shapes import lathe

    unit = 3.4
    for number in range(BLOOMS):
        left = (number - (BLOOMS - 1) / 2) * BLOOM[0] + POT_AT[0]
        low = POT_AT[1] - BLOOM[1] / 2
        lathe(bench, [(10, 0), (11, 0.6), (14, 15), (15.6, 15.4), (15.6, 19), (13.6, 19), (13.4, 17)], CLAY, (left, low), scale=unit)
        lathe(bench, [(13.4, 0), (12, 1), (2, 2)], SOIL, (left, low + 16.1 * unit), scale=unit)
        lathe(bench, [(13.2, 0), (13.6, 0.4), (14.1, 5.6), (13.6, 6)], LINEN, (left, low + 6.5 * unit), scale=unit)
        flower(bench, (left, low + 18.5 * unit), number / (BLOOMS - 1), unit)


# --- TF2's own --------------------------------------------------------------------


def upright(mesh):
    """Poses from an included model lie on their back: this stands one up."""
    mesh = mesh.pick(np.ones(len(mesh), bool))
    mesh.place, mesh.normal = mesh.place[..., [2, 0, 1]], mesh.normal[..., [2, 0, 1]]
    return mesh


def medic(bench, cast):
    for number, turn in enumerate(TURNS):
        left = (number % 6 - 2.5) * MEDIC[0] + MEDIC_AT[0]
        low = -(number // 6) * MEDIC[1] + MEDIC_AT[1]
        for name in ("medic", "medigun"):
            bench.put(upright(cast.mesh(f"{name}-{number}")), (left, low), TALL * MEDIC_UNIT, (0, turn, 0))
