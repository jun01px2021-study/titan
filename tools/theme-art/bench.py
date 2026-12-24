"""Where the things of made.py stand, and what they are made of. Without
Blender, so the cameras can be read anywhere."""

import math
from dataclasses import dataclass

MIDDLE = (0, 0, 60000.0)  # far above every map
APART = 4000.0
AWAY = 5000.0  # how far the camera stands from a bench


@dataclass(frozen=True)
class Look:
    """What something is made of."""

    colour: str = "#808080"
    dark: str = ""  # the colour in its cracks and stains
    rough: float = 0.6
    metal: float = 0.0
    bump: float = 0.0  # depth of its grain
    grain: float = 8.0  # size of its grain, in pixels
    glow: float = 0.0
    group: str = ""  # the pass its glow goes to


def bench_view(layer, spot=0, size=264, tall=None, sharp=2):
    """The camera that sees one bench, `size` pixels across, drawn `sharp`
    times as large."""
    return {
        "eye": [MIDDLE[0] - AWAY, MIDDLE[1] + spot * APART, MIDDLE[2]],
        "yaw": 0,
        "pitch": 0,
        "fov": math.degrees(2 * math.atan(size / 2 / AWAY)),
        "size": (round(size * sharp), round((tall or size) * sharp)),
        "layers": [layer],
    }


def around(count, radius, start=0.0):
    """(right, up, degrees clockwise from the top) for things on a ring."""
    for number in range(count):
        turn = start + 360 * number / count
        yield radius * math.sin(math.radians(turn)), radius * math.cos(math.radians(turn)), turn
