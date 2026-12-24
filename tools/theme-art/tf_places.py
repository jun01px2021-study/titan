"""The game's angles as matrices."""

import math

import numpy as np


def angles(pitch_yaw_roll):
    """The game's angles (degrees) as a 3x3 matrix."""
    p, y, r = (math.radians(a) for a in pitch_yaw_roll)
    sp, cp, sy, cy, sr, cr = math.sin(p), math.cos(p), math.sin(y), math.cos(y), math.sin(r), math.cos(r)
    return np.array(
        [
            [cp * cy, sr * sp * cy - cr * sy, cr * sp * cy + sr * sy],
            [cp * sy, sr * sp * sy + cr * cy, cr * sp * sy - sr * cy],
            [-sp, sr * cp, cr * cp],
        ]
    )


def looking(eye, yaw, pitch):
    """A 4x4 matrix of something at `eye` that looks towards yaw (left) and
    down by pitch, the way Blender holds cameras and lights: along -Z."""
    turn = angles((pitch, yaw, 0))
    out = np.eye(4)
    out[:3, 0], out[:3, 1], out[:3, 2], out[:3, 3] = -turn[:, 1], turn[:, 2], -turn[:, 0], eye
    return out
