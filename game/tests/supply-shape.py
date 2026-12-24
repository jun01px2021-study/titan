"""Compares the solid boxes of the supply props (titantf/titan#925) with their models. supply-shape.sh runs it with what
supply-shape-test.sp wrote about the props on a real server. The model decides, not the numbers in globals.sp:

  walking   how far from the visible model a player stops, from 16 directions, in the middle and 20 units to each side
  shots     how far from it a level shot at the middle stops, at 12 heights
  traces    the server's own traces stop where its boxes are
  pickups   the area that takes a holiday gem is the visible gem

It also draws every model from the front and the side with the server's boxes over it.

  supply-shape.py <tf folder> <dump of the test plugin> <out dir>     exit code 1 when something is off
"""
import os
import struct
import sys

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tools", "tf-assets"))
import mdl_anim  # noqa: E402
import mdl_mesh  # noqa: E402
import vmt  # noqa: E402
import vtf  # noqa: E402
from mdl import materials  # noqa: E402
from vpk import Vpk  # noqa: E402

PLAYER_HALF, PLAYER_TALL = 24.5, 82.0
# (walking, shots): units of air they may meet, units a branch tip or a bow may stick out, and the mean either way
AIR, INSIDE, MEAN = (16.0, 60.0), (32.0, 32.0), (15.0, 16.0)
STATIC_PROP = 0x10
MISS = -1000  # what the dump says when a trace met nothing


class Models:
    """The visible surface of models at scale 1, as points with their colour."""

    def __init__(self, tf):
        hl2 = os.path.join(tf, "..", "hl2")
        packs = [os.path.join(folder, name) for folder, name in (
            (tf, "tf2_textures_dir.vpk"), (tf, "tf2_misc_dir.vpk"), (hl2, "hl2_textures_dir.vpk"), (hl2, "hl2_misc_dir.vpk"))]
        self.vpk = Vpk([pack for pack in packs if os.path.exists(pack)])
        self.cache = {}

    def text(self, path):
        data = self.vpk.read(path)
        return data and data.decode("latin1")

    def texture(self, name, folders):
        """RGBA of a material and the alpha below which it is a hole (None: no holes)."""
        for folder in folders:
            path = f"materials/{folder}/{name}.vmt".replace("\\", "/").replace("//", "/").lower()
            params = vmt.params(self.text, path)
            if not params:
                continue
            try:
                image = np.asarray(vtf.load(self.vpk.read("materials/" + vmt.texture_key(params["$basetexture"]) + ".vtf")))
            except FileNotFoundError:  # a dedicated server has no textures: grey, and leaves without holes
                return None, None
            holes = params.get("$alphatest") == "1" or params.get("$translucent") == "1"
            return image, float(params.get("$alphatestreference") or 0.5) if holes else None
        return None, None

    @staticmethod
    def pose(data):
        """Rotation and move of the first frame of the first sequence: bent models rest in another pose than their mesh."""
        if struct.unpack_from("<i", data, 152)[0] & STATIC_PROP:
            return np.eye(3), np.zeros(3)
        bones = mdl_anim.bones(data)
        rest = np.array(mdl_mesh._bones(data)[0].pose_to_bone).reshape(3, 4)
        (x, y, z, w), move = mdl_anim.local_pose(bones, mdl_anim.frame_pose(data, None, 0, 0))[0]
        turn = np.array([
            [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
            [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
            [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]])
        return turn @ rest[:, :3], turn @ rest[:, 3] + np.array(move)

    def points(self, path):
        if path in self.cache:
            return self.cache[path]
        base, data = path[:-4], self.vpk.read(path)
        mesh = mdl_mesh.read(data, self.vpk.read(base + ".vvd"), self.vpk.read(base + ".dx90.vtx"))
        names, folders = materials(data)
        parts = [part for _, choices in mesh.bodygroups for part in choices[0].parts]
        size = np.ptp(np.concatenate([np.array(part.positions) for part in parts]), axis=0).max()
        step, rng = size / 330, np.random.default_rng(1)
        places, colours = [], []
        for part in parts:
            corners = np.array(part.indices).reshape(-1, 3)
            tri, uvs = np.array(part.positions)[corners], np.array(part.uvs)[corners]
            area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1) / 2
            which = np.repeat(np.arange(len(tri)), np.maximum(1, np.ceil(area / step**2)).astype(int))
            mix = rng.random((len(which), 2))
            over = mix.sum(1) > 1
            mix[over] = 1 - mix[over]
            a, b = mix[:, :1], mix[:, 1:]
            spot = tri[which, 0] + a * (tri[which, 1] - tri[which, 0]) + b * (tri[which, 2] - tri[which, 0])
            uv = uvs[which, 0] + a * (uvs[which, 1] - uvs[which, 0]) + b * (uvs[which, 2] - uvs[which, 0])
            image, hole = self.texture(names[part.material], folders)
            if image is None:
                colour = np.full((len(spot), 4), 160, np.uint8)
            else:
                tall, wide = image.shape[:2]
                colour = image[np.floor(uv[:, 1] * tall).astype(int) % tall, np.floor(uv[:, 0] * wide).astype(int) % wide]
            if hole is not None:
                keep = colour[:, 3] / 255 >= hole
                spot, colour = spot[keep], colour[keep]
            places.append(spot)
            colours.append(colour[:, :3])
        turn, move = self.pose(data)
        self.cache[path] = np.concatenate(places) @ turn.T + move, np.concatenate(colours)
        return self.cache[path]


def turned(points, yaw):
    c, s = np.cos(np.radians(yaw)), np.sin(np.radians(yaw))
    return points @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])


def stops(boxes, direction, low, high, half, off=0.0):
    """Distance from the axis at which a square of 2 × `half` that comes in along `direction` meets `boxes` between two heights."""
    boxes = boxes[(boxes[:, 5] > low) & (boxes[:, 2] < high)]
    d = np.array([np.cos(np.radians(direction)), np.sin(np.radians(direction))])
    side = np.array([-d[1], d[0]]) * off
    lo, hi = boxes[:, 0:2] - half - side, boxes[:, 3:5] + half - side
    flat = np.where(np.abs(d) < 1e-9, 1e-9, d)
    a, b = lo / flat, hi / flat
    enter, leave = np.maximum(a, b).min(1), np.minimum(a, b).max(1)
    hit = enter >= leave
    return enter[hit].max() if hit.any() else np.nan


def draw(points, colours, boxes, out, title, floor):
    """Front (seen along y) and side (seen along x) of the model with the boxes over it."""
    lo = np.minimum(points.min(0), boxes[:, :3].min(0))
    hi = np.maximum(points.max(0), boxes[:, 3:].max(0))
    zoom, edge = 620 / max(hi[2] - lo[2], (hi - lo)[:2].max()), 30
    tall = int((hi[2] - lo[2]) * zoom) + 2 * edge
    views = []
    for across, depth, name in ((0, 1, "front"), (1, 0, "side")):
        wide = max(int((hi[across] - lo[across]) * zoom) + 2 * edge, 230)
        middle = wide / 2 - (lo[across] + hi[across]) / 2 * zoom
        px = lambda v: v * zoom + middle  # noqa: E731, B023
        py = lambda v: tall - edge - (v - lo[2]) * zoom  # noqa: E731
        order = np.argsort(-points[:, depth])
        x, y = px(points[order, across]).astype(int), py(points[order, 2]).astype(int)
        shot = np.full((tall, wide, 3), (24, 27, 33), np.uint8)
        for dx, dy in ((0, 0), (1, 0), (0, 1), (1, 1)):
            shot[np.clip(y + dy, 0, tall - 1), np.clip(x + dx, 0, wide - 1)] = colours[order]
        image = Image.fromarray(shot)
        pen = ImageDraw.Draw(image)
        pen.line([(0, py(floor)), (wide, py(floor))], fill=(120, 130, 150))
        for box in boxes:
            pen.rectangle([px(box[across]), py(box[5]), px(box[across + 3]), py(box[2])], outline=(255, 70, 60), width=2)
        pen.text((8, 6), f"{title}, {name}", fill=(255, 255, 255))
        views.append(image)
    sheet = Image.new("RGB", (sum(v.width for v in views) + 10, tall), (255, 255, 255))
    sheet.paste(views[0], (0, 0))
    sheet.paste(views[1], (views[0].width + 10, 0))
    sheet.save(out)


def read(path):
    """The dump: `prop name model scale yaw floor`, then its `box`, `walk` and `shot` lines; and `gem` lines."""
    props, gems = [], []
    for line in open(path, encoding="utf8"):
        kind, *rest = line.split()
        if kind == "prop":
            props.append({"name": rest[0], "model": rest[1], "scale": float(rest[2]), "yaw": float(rest[3]),
                          "floor": float(rest[4]), "box": [], "walk": [], "shot": []})
        elif kind == "gem":
            gems.append((rest[0], rest[1], float(rest[2]), np.array(rest[3:9], float)))
        else:
            props[-1][kind].append([float(n) for n in rest])
    return props, gems


def main(tf, dump, out):
    models, bad, drawn = Models(tf), [], set()
    props, gems = read(dump)
    table = ["| prop | boxes | walking: mean, most air, most inside | shots: mean, most air, most inside |", "|---|---|---|---|"]
    for prop in props:
        name, boxes = f"{prop['name']} at {prop['yaw']:.0f}°", np.array(prop["box"])
        raw, colours = models.points(prop["model"])
        points = turned(raw * prop["scale"], prop["yaw"])
        skin = np.concatenate([points, points], 1)
        cells = []
        for k, (kind, half, tolerance) in enumerate((("walk", PLAYER_HALF, 0.6), ("shot", 0.0, 0.6))):
            gaps = []
            for line in prop[kind]:
                direction, off, low, server = line
                high = low + (PLAYER_TALL if kind == "walk" else 0.01)
                here = stops(boxes, direction, low, high, half, off)
                if (server == MISS) != np.isnan(here) or abs(server - np.nan_to_num(here, nan=server)) > tolerance:
                    bad.append(f"{name}: the server stops a {kind} from {direction:.0f}° at {server:.1f}, its boxes are at {here:.1f}")
                # a level shot against points needs a little thickness
                thin = np.ptp(points[:, 2]) / 120
                seen = stops(skin, direction, low, high, half, off) if kind == "walk" else \
                    stops(skin, direction, low - thin, low + thin, max(thin, 0.4), off)
                if server != MISS and not np.isnan(seen):
                    gaps.append(server - seen)
            gaps = np.array(gaps)
            if not len(gaps):
                bad.append(f"{name}: no {kind} met the prop and its model")
                continue
            # every walk counts; of the shots 1 in 20 may slip between two branches
            inside, air = (gaps.min(), gaps.max()) if kind == "walk" else np.quantile(gaps, (0.05, 0.95))
            cells.append(f"{gaps.mean():.1f}, {max(air, 0):.1f}, {max(-inside, 0):.1f}")
            if air > AIR[k] or -inside > INSIDE[k] or abs(gaps.mean()) > MEAN[k]:
                bad.append(f"{name}: {kind} is off the model: mean {gaps.mean():.1f}, {inside:.1f} to {air:.1f}")
        table.append(f"| {name} | {len(boxes)} | " + " | ".join(cells) + " |")
        if prop["name"] not in drawn:
            drawn.add(prop["name"])
            draw(points, colours, boxes, os.path.join(out, prop["name"] + ".png"), name, prop["floor"])
    for name, model, scale, box in gems:
        raw, colours = models.points(model)
        points = raw * scale
        off = np.abs(np.concatenate([points.min(0), points.max(0)]) - box)
        table.append(f"| {name} (pickup) | 1 | area against the model: at most {off.max():.1f} off | |")
        if off.max() > 6:
            bad.append(f"{name}: the pickup area is {off.max():.1f} units off the model")
        draw(points, colours, box.reshape(1, 6), os.path.join(out, name + ".png"), name, points[:, 2].min())
    with open(os.path.join(out, "table.md"), "w", encoding="utf8") as file:
        file.write("\n".join(table) + "\n")
    print("\n".join(table))
    print("\n".join("WRONG " + line for line in bad) or f"all {len(props)} props and {len(gems)} pickups follow their models")
    return 1 if bad or not props else 0


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:4]))
