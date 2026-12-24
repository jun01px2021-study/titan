"""Dances kept as data (titantf/titan#1696): "<slug>.json" in FOLDER holds how a body moves, not a class's bones, so one
dance fits all nine classes. `tracks` puts it on a class. The site plays the same files in the taunts' previews
(packages/tf-stage/src/dance-file.ts).

The file: "frames" (one loop, 30 a second, the frame after the last is the first), "aims" (which way each limb points when
the dancer stands with the arms out; y is up, z the front, x the left), "turns" (per bone the turn away from that stand,
x y z of a quaternion with w above zero, 1/32000), "hips" (their way) and "clear" (the lower foot's height), both in leg
lengths, 1/10000. "title", "author", "source" and "licence" say whose dance it is.
"""

import base64
import json
import os
import struct

import numpy as np

FOLDER = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../apps/web/public/art/taunts")
# The Kazotsky Kick's length: the client stops a shorter taunt before its end.
FRAMES, FPS = 386, 30
FEET = tuple(f"bip_{part}_{side}" for part in ("foot", "toe") for side in "LR")
# The game's x is the front, y the left, z up.
WORLD = np.array([[0.0, 0, 1], [1, 0, 0], [0, 1, 0]])
NEXT = {}
for _s in "LR":
    for _a, _b in (("collar", "upperArm"), ("upperArm", "lowerArm"), ("lowerArm", "hand"), ("hip", "knee"), ("knee", "foot")):
        NEXT[f"bip_{_a}_{_s}"] = f"bip_{_b}_{_s}"
    NEXT[f"bip_hand_{_s}"] = f"bip_middle_0_{_s}"
    for _f in ("thumb", "index", "middle", "ring", "pinky"):
        for _i in range(2):
            NEXT[f"bip_{_f}_{_i}_{_s}"] = f"bip_{_f}_{_i + 1}_{_s}"


def _numbers(text, width, scale):
    return np.frombuffer(base64.b64decode(text), "<i2").reshape(-1, width) / scale


def _matrices(q):
    """x y z of a quaternion (n, 3) -> (n, 3, 3)."""
    x, y, z = q.T
    w = np.sqrt(np.clip(1 - x * x - y * y - z * z, 0, 1))
    rows = [
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    ]
    return np.moveaxis(np.array(rows), 2, 0)


def _resample(values, turns=False):
    """One loop stretched to whole loops over FRAMES; the last frame is the first again."""
    count = len(values)
    if count == 1:
        return np.repeat(values, FRAMES, 0)
    loops = max(1, round((FRAMES - 1) / count))
    at = np.arange(FRAMES) * loops * count / (FRAMES - 1)
    low = np.floor(at + 1e-9).astype(int)
    part = (at - low)[:, None]
    a, b = values[low % count], values[(low + 1) % count]
    if not turns:
        return a * (1 - part) + b * part
    wa, wb = (np.sqrt(np.clip(1 - (v * v).sum(1, keepdims=True), 0, 1)) for v in (a, b))
    a, b = np.hstack([a, wa]), np.hstack([b, wb])
    b = np.where((a * b).sum(1, keepdims=True) < 0, -b, b)
    q = a * (1 - part) + b * part
    q /= np.linalg.norm(q, axis=1, keepdims=True)
    return np.where(q[:, 3:] < 0, -q, q)[:, :3]


def load(path):
    with open(path, encoding="utf-8") as file:
        raw = json.load(file)
    for key in ("title", "author", "source", "licence"):
        if not raw.get(key):
            raise SystemExit(f"{path}: no {key}")
    return {
        "aims": {k: np.array(v) for k, v in raw["aims"].items()},
        "clear": _resample(_numbers(raw["clear"], 1, 10000))[:, 0],
        "hips": _resample(_numbers(raw["hips"], 3, 10000)),
        "turns": {k: _matrices(_resample(_numbers(v, 3, 32000), True)) for k, v in raw["turns"].items()},
    }


def _from_angles(r):
    sr, cr, sp, cp, sy, cy = (f(a) for a in r for f in (np.sin, np.cos))
    return np.array(
        [
            [cp * cy, sr * sp * cy - cr * sy, cr * sp * cy + sr * sy],
            [cp * sy, sr * sp * sy + cr * cy, cr * sp * sy - sr * cy],
            [-sp, sr * cp, cr * cp],
        ]
    )


def _to_angles(m):
    pitch = np.arcsin(np.clip(-m[:, 2, 0], -1, 1))
    return np.stack([np.arctan2(m[:, 2, 1], m[:, 2, 2]), pitch, np.arctan2(m[:, 1, 0], m[:, 0, 0])], 1)


def _between(a, b):
    """The shortest turn that brings one way to the other."""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    x, y, z = np.cross(a, b)
    k = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + k + k @ k / max(1 + a @ b, 1e-6)


def tracks(dance, bones, model):
    """(fps, frames, box, {bone: (moves, turns)}) for taunt_models.dance_mdl; bones is taunt_models.bones(model)."""
    parent, rest, stand = {}, {}, {}
    for name, at in bones:
        up = struct.unpack_from("<i", model, at + 4)[0]
        place, angles = (np.array(struct.unpack_from("<3f", model, at + o)) for o in (32, 60))
        parent[name] = bones[up][0] if up >= 0 else None
        rest[name] = (place, angles, _from_angles(angles))
        r, p = stand[parent[name]] if up >= 0 else (np.eye(3), np.zeros(3))
        stand[name] = (r @ rest[name][2], p + r @ place)
    root = bones[0][0]
    leg = stand[root][1][1]
    arms, turned, placed, local = {}, {}, {}, {}
    for name, _ in bones:
        up = parent[name]
        a = arms.get(up, np.eye(3))
        if name in dance["aims"] and NEXT.get(name) in stand:
            a = _between(a @ (stand[NEXT[name]][1] - stand[name][1]), dance["aims"][name]) @ a
        elif name.startswith(("bip_foot", "bip_toe")):
            a = np.eye(3)
        arms[name] = a
        r = turned[up] if up else np.repeat(np.eye(3)[None], FRAMES, 0)
        moving = name in dance["turns"]
        turned[name] = dance["turns"][name] @ (a @ stand[name][0]) if moving else r @ rest[name][2]
        placed[name] = (r @ rest[name][0] + placed[up]) if up else rest[name][0] + dance["hips"] * leg
        if moving:
            local[name] = np.swapaxes(r, 1, 2) @ turned[name]
    # The lower foot is as far off the ground as in the dance, whatever the class's legs.
    low = np.min([placed[b][:, 1] - stand[b][1][1] for b in FEET], 0)
    rise = np.outer(dance["clear"] * leg - low, [0, 1, 0])
    out = {}
    for name in local:
        moves = None
        turn = local[name]
        if name == root:
            turn = WORLD @ turn
            moves = ((placed[root] + rise) @ WORLD.T - rest[root][0]).tolist()
        angles = _to_angles(turn) - rest[name][1]
        out[name] = (moves, ((angles + np.pi) % (2 * np.pi) - np.pi).tolist())
    points = np.concatenate([(placed[n] + rise) @ WORLD.T for n in local])
    return FPS, FRAMES, (*(points.min(0) - 10).tolist(), *(points.max(0) + 10).tolist()), out
