"""Where places of the map lie on a scene's layers, for the acts on the site.

  python spots.py skull-island mouth=240,5190,760 eye=335,5520,1290
"""

import math
import sys

import scenes
from tf_places import looking


def spot(view, place):
    """(x, y, how many pixels one unit is there) in the layer's pixels."""
    turn = looking((0, 0, 0), view["yaw"], view["pitch"])
    right, up, back = turn[:3, 0], turn[:3, 1], turn[:3, 2]
    way = [a - b for a, b in zip(place, view["eye"])]
    far = -sum(way * back)
    width, height = view["size"]
    scale = width / 2 / (math.tan(math.radians(view["fov"]) / 2) * view["over"]) / far
    return round(width / 2 + sum(way * right) * scale, 1), round(height / 2 - sum(way * up) * scale, 1), round(scale, 4)


def main():
    theme = scenes.load(sys.argv[1])
    for name in ("page", "banner"):
        view = scenes.view(theme, name)
        for asked in sys.argv[2:]:
            word, _, place = asked.partition("=")
            print(name, word, *spot(view, [float(x) for x in place.split(",")]))


if __name__ == "__main__":
    main()
