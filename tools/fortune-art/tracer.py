"""A small path tracer on the processor in the look of the first ten maps: seen
from the front and above without perspective, a warm key light from the upper
right, a cool sky, one bounce, nothing behind it. Faces seen from behind are
not drawn, so a room that is cut open shows its inside."""

import math

import numpy as np
from embreex import rtcore_scene
from embreex.mesh_construction import TriangleMesh
from PIL import Image
from scipy import ndimage

from clip import BLEND, NORMAL, PLACE, UV, clip
from textures import Textures, to_srgb

KEY, SKY = np.array([1.0, 0.9, 0.74]), np.array([0.62, 0.74, 0.95])
# How far a new ray starts from the face it leaves, in units.
LIFT = 0.15


def unit(vectors):
    return vectors / (np.linalg.norm(vectors, axis=-1, keepdims=True) + 1e-12)


def dot(one, two):
    return (one * two).sum(1)


class Tracer:
    def __init__(self, pack, corners, material, pixel):
        side_one, side_two = (corners[:, n, PLACE] - corners[:, 0, PLACE] for n in (1, 2))
        across = np.cross(side_one, side_two)
        area = np.linalg.norm(across, axis=1)
        real = area > 1e-6
        corners, self.material = corners[real], material[real]
        across, area = across[real], area[real]
        self.place, self.normal = corners[..., PLACE], corners[..., NORMAL]
        self.uv, self.blend = corners[..., UV], corners[..., BLEND]
        # The way a face looks is the way its normals point.
        self.face = across / area[:, None]
        way = np.sign(dot(self.face, self.normal.mean(1)))
        way[way == 0] = 1
        self.face *= way[:, None]
        self.textures = Textures(pack, np.unique(self.material))
        self.two_sided = self.textures.two_sided[self.material]
        one, two = self.uv[:, 1] - self.uv[:, 0], self.uv[:, 2] - self.uv[:, 0]
        self.density = np.abs(one[:, 0] * two[:, 1] - one[:, 1] * two[:, 0]) / area
        self.pixel = pixel
        self.chance = np.random.default_rng(7)
        self.scene = rtcore_scene.EmbreeScene()
        self.mesh = TriangleMesh(self.scene, self.place.astype(np.float32))

    def colour(self, hit, u, v):
        """(colour, alpha) at a spot of each triangle."""
        look, material = self.textures, self.material[hit]
        weights = np.stack([1 - u - v, u, v], -1)
        uv = (self.uv[hit] * weights[..., None]).sum(1)
        out = look.read(look.base[material], uv, self.density[hit], self.pixel, self.chance)
        rows = np.flatnonzero(look.over[material] >= 0)
        if len(rows):
            share = (self.blend[hit[rows]] * weights[rows]).sum(1)[:, None]
            over = look.read(
                look.over[material[rows]], uv[rows], self.density[hit[rows]], self.pixel, self.chance
            )
            out[rows] = out[rows] * (1 - share) + over * share
        flat = look.flat[material]
        return np.where(flat[:, :1] >= 0, flat, out[:, :3] * look.tint[material]), out[:, 3]

    def cast(self, origins, ways):
        """The first face each ray sees: (triangle or -1, u, v, how far).
        Backs and see-through spots are passed."""
        count = len(origins)
        hit = np.full(count, -1)
        u, v = np.zeros(count, np.float32), np.zeros(count, np.float32)
        far, gone = np.zeros(count), np.zeros(count)
        rows = np.arange(count)
        for _ in range(24):
            if not len(rows):
                break
            start = origins[rows] + ways[rows] * gone[rows, None]
            answer = self.scene.run(start.astype(np.float32), ways[rows].astype(np.float32), output=True)
            struck = answer["primID"] >= 0
            rows = rows[struck]
            if not len(rows):
                break
            face, at_u, at_v, step = (answer[key][struck] for key in ("primID", "u", "v", "tfar"))
            stops = self.two_sided[face] | (dot(self.face[face], ways[rows]) < 0)
            thin = np.flatnonzero(stops & self.textures.see_through[self.material[face]])
            if len(thin):
                alpha = self.colour(face[thin], at_u[thin], at_v[thin])[1]
                stops[thin] = alpha > self.chance.random(len(thin)) * 0.6 + 0.2
            done = rows[stops]
            hit[done], u[done], v[done] = face[stops], at_u[stops], at_v[stops]
            far[done] = gone[done] + step[stops]
            gone[rows] += step + 0.05
            rows = rows[~stops]
        return hit, u, v, far

    def _towards(self, way, degrees, count):
        """Ways to a round light, spread over its size."""
        radius = math.tan(math.radians(degrees / 2)) * np.sqrt(self.chance.random(count))
        turn = self.chance.random(count) * 2 * math.pi
        right = unit(np.cross(way, [0, 0, 1.0]))
        up = np.cross(way, right)
        return unit(way + (radius * np.cos(turn))[:, None] * right + (radius * np.sin(turn))[:, None] * up)

    def lit(self, places, normals, lights):
        """The light that comes straight from the lamps."""
        out = np.zeros((len(places), 3))
        for way, colour, degrees in lights:
            ways = self._towards(way, degrees, len(places))
            rows = np.flatnonzero(dot(normals, ways) > 0)
            if len(rows):
                clear = self.cast(places[rows] + normals[rows] * LIFT, ways[rows])[0] < 0
                out[rows] += colour * (dot(normals[rows], ways[rows]) * clear)[:, None]
        return out / math.pi

    def normals(self, hit, u, v, ways):
        """(smooth normal, face) of each spot, both towards the ray."""
        weights = np.stack([1 - u - v, u, v], -1)[..., None]
        smooth, face = unit((self.normal[hit] * weights).sum(1)), self.face[hit]
        turned = (dot(face, ways) > 0)[:, None]
        smooth, face = np.where(turned, -smooth, smooth), np.where(turned, -face, face)
        return np.where((dot(smooth, ways) > -0.02)[:, None], face, smooth), face

    def light(self, places, normals, faces, lights, sky, bounces):
        """All the light on each spot: the lamps, the sky and one bounce."""
        out, count = self.lit(places, normals, lights), len(places)
        helper = np.where(np.abs(normals[:, 2:]) < 0.9, [[0, 0, 1.0]], [[1.0, 0, 0]])
        right = unit(np.cross(normals, helper))
        up = np.cross(normals, right)
        soft = np.zeros_like(out)
        for bounce in range(bounces):
            spread = (bounce + self.chance.random(count)) / bounces
            turn, radius = 2 * math.pi * self.chance.random(count), np.sqrt(spread)
            ways = (radius * np.cos(turn))[:, None] * right + (radius * np.sin(turn))[:, None] * up
            ways += np.sqrt(1 - spread)[:, None] * normals
            starts = places + faces * LIFT
            hit, u, v, far = self.cast(starts, ways)
            soft[hit < 0] += sky
            rows = np.flatnonzero(hit >= 0)
            if len(rows):
                hit, u, v = hit[rows], u[rows], v[rows]
                there = starts[rows] + ways[rows] * far[rows, None]
                facing = self.normals(hit, u, v, ways[rows])[0]
                soft[rows] += self.colour(hit, u, v)[0] * (self.lit(there, facing, lights) + sky * 0.3)
        return out + soft / bounces


def smooth(light, normals, depth, mask, pixel, steps):
    """Takes the grain out of the light, never out of the textures: mixes only
    spots that face the same way, lie as deep and are about as bright."""
    for step in steps:
        total, weight = np.zeros_like(light), np.zeros_like(mask)
        bright = ndimage.uniform_filter(light.mean(-1, keepdims=True), (3, 3, 1))
        for down in range(-2, 3):
            for right in range(-2, 3):

                def moved(array):
                    return np.roll(array, (down * step, right * step), (0, 1))

                share = (3 - abs(right)) * (3 - abs(down)) * moved(mask)
                share = share * np.clip((normals * moved(normals)).sum(-1, keepdims=True), 0, 1) ** 32
                share = share * np.exp(-np.abs(depth - moved(depth)) / (pixel * step * 6))
                share = share * np.exp(-np.abs(bright - moved(bright)) / (0.18 / step + 0.02))
                total += moved(light) * share
                weight += share
        light = np.where(weight > 0, total / np.maximum(weight, 1e-6), light)
    return light


def _lamp(yaw, turn, height):
    flat, turned = math.cos(math.radians(height)), yaw + math.radians(turn)
    return np.array([flat * math.cos(turned), flat * math.sin(turned), math.sin(math.radians(height))])


def render(pack, mesh, piece, size=1100, sharp=2, bounces=6):
    """(picture with a clear background, share of it whose texture is lost)."""
    corners, material = clip(mesh, piece["box"], piece.get("cut", ()))
    yaw, pitch = math.radians(piece["yaw"]), math.radians(piece["pitch"])
    back = np.array([math.cos(pitch) * math.cos(yaw), math.cos(pitch) * math.sin(yaw), math.sin(pitch)])
    right = np.array([-math.sin(yaw), math.cos(yaw), 0])
    up = np.cross(back, right)

    points = corners[..., PLACE].reshape(-1, 3)
    x, y, depth = points @ right, points @ up, points @ back
    wide, tall = (x.max() - x.min()) * 1.03, (y.max() - y.min()) * 1.03
    unit_size = max(wide, tall) / size
    width, height = int(wide / unit_size), int(tall / unit_size)
    columns, rows = width * sharp, height * sharp
    pixel = unit_size / sharp
    tracer = Tracer(pack, corners, material, pixel)

    column, row = np.meshgrid(np.arange(columns), np.arange(rows))
    jitter = tracer.chance.random((rows, columns, 2))
    at_x = (x.max() + x.min()) / 2 + ((column + jitter[..., 0]) / columns - 0.5) * width * unit_size
    at_y = (y.max() + y.min()) / 2 - ((row + jitter[..., 1]) / rows - 0.5) * height * unit_size
    origins = at_x.reshape(-1, 1) * right + at_y.reshape(-1, 1) * up + (depth.max() + 40) * back
    ways = np.broadcast_to(-back, origins.shape)

    key, sky = piece.get("key", 4.0), SKY * piece.get("fill", 0.9)
    lights = [(_lamp(yaw, 55, 50), KEY * key, 4), (_lamp(yaw, -140, 35), SKY * key * 0.25, 10)]
    hit, u, v, far = tracer.cast(origins, ways)
    seen = np.flatnonzero(hit >= 0)
    if not len(seen):
        raise ValueError("the camera sees nothing")
    hit, u, v = hit[seen], u[seen], v[seen]
    places = origins[seen] + ways[seen] * far[seen, None]
    colour = tracer.colour(hit, u, v)[0]
    normals, faces = tracer.normals(hit, u, v, ways[seen])
    light = tracer.light(places, normals, faces, lights, sky, bounces)

    def picture(values):
        out = np.zeros((rows * columns, values.shape[-1]), np.float32)
        out[seen] = values
        return out.reshape(rows, columns, -1)

    mask, colour = picture(np.ones((len(seen), 1))), picture(colour)
    steps = (1, 2) if sharp == 1 else (1, 2, 4)
    light = smooth(picture(light), picture(normals), picture((places @ back)[:, None]), mask, pixel, steps)
    linear = np.clip(light * colour * 1.04 + 0.012 * light, 0, 1) * mask
    small = np.concatenate([linear, mask], -1).reshape(height, sharp, width, sharp, 4).mean((1, 3))
    alpha = small[..., 3:]
    shown = to_srgb(np.clip(small[..., :3] / np.maximum(alpha, 1e-6), 0, 1))
    pixels = (np.concatenate([shown, alpha], -1) * 255 + 0.5).astype(np.uint8)
    lost = tracer.textures.lost[tracer.material[hit]]
    return Image.fromarray(pixels), float(lost.mean())
