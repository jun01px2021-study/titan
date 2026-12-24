"""A TF2 model as plain triangles, at rest or held still in one frame of one
of its own animations, for the scenes of the profile themes.
"""

import struct

import numpy as np

import mdl
import mdl_anim
import mdl_mesh
from stances import ROOT_TURN, quat_mul
from vpk import VTX_EXTENSIONS, clean_path


# studiohdr_t: flags, and the flag of a model built without moving bones.
_FLAGS, _STATIC = 152, 0x10


def turn(quat):
    """A quaternion (x, y, z, w) as a 3x3 matrix."""
    x, y, z, w = quat
    return np.array(
        [
            [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
            [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
            [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
        ]
    )


def _find(files, path, data, name):
    """The animation called `name` (a sequence, an activity or an animation)
    in the model or in the ones it includes: (mdl, ani, number, included)."""
    wanted = name.lower()
    sources = [(path, data, False)]
    sources += [(p, files.read(p), True) for p in map(clean_path, mdl.includes(data))]
    for source, body, included in sources:
        if body is None:
            continue
        index = mdl_anim.animation_index(body)
        for sequence in mdl.sequences(body):
            named = wanted in (sequence["name"].lower(), sequence["activity"].lower())
            if named and sequence["anim"] in index:
                ani = files.read(source[: -len(".mdl")] + ".ani")
                return body, ani, index[sequence["anim"]], included
        for key, number in index.items():
            if key.lower().lstrip("@") == wanted.lstrip("@"):
                return body, files.read(source[: -len(".mdl")] + ".ani"), number, included
    return None


def sequence_names(files, path):
    """Every (sequence, activity, frames) a model can be held in."""
    data = files.read(clean_path(path))
    out = []
    for body in [data, *(files.read(p) for p in mdl.includes(data))]:
        if body is not None:
            out += [(s["name"], s["activity"], s["frames"]) for s in mdl.sequences(body)]
    return out


def _skinning(files, path, data, model, anim, frame):
    """One matrix a bone: from the vertex at rest to the vertex in the pose."""
    found = _find(files, path, data, anim)
    if found is None:
        raise ValueError(f"{path} has no animation {anim}")
    body, ani, number, included = found
    posed = {}
    anim_bones = mdl_anim.bones(body)
    decoded = mdl_anim.frame_pose(body, ani, number, frame)
    for bone, (quat, pos) in zip(anim_bones, mdl_anim.local_pose(anim_bones, decoded)):
        if bone.parent < 0 and included:
            quat = quat_mul(ROOT_TURN, quat)
            pos = (pos[1], pos[2], pos[0])
        posed.setdefault(bone.name, (quat, pos))
    world, out = [], []
    for bone in model.bones:
        quat, pos = posed.get(bone.name, (bone.quat, bone.pos))
        local = np.eye(4)
        local[:3, :3] = turn(quat)
        local[:3, 3] = pos
        world.append(local if bone.parent < 0 else world[bone.parent] @ local)
        rest = np.eye(4)
        rest[:3, :4] = np.array(bone.pose_to_bone).reshape(3, 4)
        out.append(world[-1] @ rest)
    return np.array(out)


def read(files, library, path, skin=0, anim=None, frame=0, groups=None):
    """[(places, normals, texture spots, material)] of a model, a row a
    triangle. `groups` picks a choice of a body group by its name. Without a
    pose a model stands as the game first shows it: in its first sequence."""
    path = clean_path(path)
    base = path[: -len(".mdl")]
    data, vvd = files.read(path), files.read(base + ".vvd")
    vtx = next((v for v in (files.read(base + end) for end in VTX_EXTENSIONS) if v), None)
    if data is None or vvd is None or vtx is None:
        library.missing.add(f"model {path}")
        return []
    model = mdl_mesh.read(data, vvd, vtx)
    if anim is None and not struct.unpack_from("<i", data, _FLAGS)[0] & _STATIC:
        anim = next((s["name"] for s in mdl.sequences(data)), None)
    names, folders = mdl.materials(data)
    families = mdl.skins(data)
    family = families[skin] if 0 <= skin < len(families) else names
    bones = _skinning(files, path, data, model, anim, frame) if anim else None
    out = []
    for name, choices in model.bodygroups:
        choice = (groups or {}).get(name, 0)
        for part in choices[choice].parts if choice < len(choices) else []:
            index = np.array(part.indices).reshape(-1, 3)
            places, normals = np.array(part.positions), np.array(part.normals)
            if bones is not None:
                joints, weights = np.array(part.joints), np.array(part.weights)
                move = (bones[joints] * weights[..., None, None]).sum(1)
                places = np.einsum("nij,nj->ni", move[:, :3, :3], places) + move[:, :3, 3]
                normals = np.einsum("nij,nj->ni", move[:, :3, :3], normals)
            material = family[part.material] if part.material < len(family) else names[0]
            found = mdl.material_path(material, folders, lambda p: files.read(p) is not None)
            found = found or clean_path(f"{(folders or [''])[0]}/{material}")
            out.append(
                (places[index], normals[index], np.array(part.uvs)[index], library.material(found))
            )
    return out
