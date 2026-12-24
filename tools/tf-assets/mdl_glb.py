"""A TF2 model as the GLB the worn look viewer reads, in plain Python (no
Blender, runs in seconds on any PC):

  python -I mdl_glb.py --game <folder with models/ and materials/> \
      --out <folder> models/bots/headless_hatman.mdl [more .mdl ...]
  python -I mdl_glb.py --vpk <TF2>/tf/tf2_misc_dir.vpk --vpk <TF2>/tf/tf2_textures_dir.vpk ...

Writes <out>/<model path with "/" as "__">.glb, the layout of the class models
on the Play page (generator "titan mdl2glb spike", apps/web worn-look):

- Node 0 "source_root" scales inches to metres; the bones hang under it with
  their rest place exactly as the model stores it. One skin binds them.
- One mesh node per body group choice, named "<group>/<choice>", with extras
  {bodygroup, choice}; a primitive per material, extras {skinref}.
- One material per model texture in the model's order, extras {vmt, shader,
  kv, tex: {bump, warp, exponent}}, eye: true for eyes; PNG textures, the
  longest side at most --size.
- Root extras: source, skins (the skin table: material numbers per family),
  bodygroups, attachments, warnings.

--centre puts the middle of the model on the origin, for a loose piece such as
a robot's head, which turns on the spot in the viewer.

--web keeps only what the site's 3D stage draws, so a phone loads it fast: the
colour textures of the RED skin as WebP, and see-through only where the
material is (the game reads other alpha as a paint or shine mask).

No animations: the viewer plays the class's own (as `!skins` does in game).
Game files are Valve's: the output is served to players, never committed.
"""

import argparse
import io
import json
import os
import struct
import sys
from array import array

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import mdl  # noqa: E402
import mdl_mesh  # noqa: E402
import vmt  # noqa: E402

GENERATOR = "titan mdl2glb spike"
INCH = 0.0254
FLOAT, UBYTE, USHORT, UINT = 5126, 5121, 5123, 5125
ARRAY_BUFFER, INDEX_BUFFER = 34962, 34963
_SIDE = {"bump": "$bumpmap", "warp": "$lightwarptexture", "exponent": "$phongexponenttexture"}


def _skin_table(data):
    refs, families, index = struct.unpack_from("<3i", data, 220)
    return [
        list(struct.unpack_from(f"<{refs}h", data, index + f * refs * 2)) for f in range(families)
    ]


def _shader(text):
    for token in vmt.strip_comments(text).replace('"', " ").split():
        return token.lower()
    return ""


def _ibm(m):
    """A 3x4 row-by-row matrix as a glTF 4x4, column by column."""
    return [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0, m[3], m[7], m[11], 1]


class _Glb:
    def __init__(self):
        self.bin = bytearray()
        self.gltf = {
            "asset": {"version": "2.0", "generator": GENERATOR},
            "scene": 0,
            "scenes": [{"nodes": [0]}],
            "nodes": [],
            "meshes": [],
            "materials": [],
            "textures": [],
            "images": [],
            "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}],
            "accessors": [],
            "bufferViews": [],
            "buffers": [],
        }

    def view(self, data, target=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        view = {"buffer": 0, "byteOffset": len(self.bin), "byteLength": len(data)}
        if target:
            view["target"] = target
        self.bin += data
        self.gltf["bufferViews"].append(view)
        return len(self.gltf["bufferViews"]) - 1

    def accessor(self, values, kind, width, component=FLOAT, target=ARRAY_BUFFER, bounds=False):
        flat = [x for v in values for x in v] if width > 1 else list(values)
        code = {FLOAT: "f", UBYTE: "B", USHORT: "H", UINT: "I"}[component]
        acc = {
            "bufferView": self.view(array(code, flat).tobytes(), target),
            "componentType": component,
            "count": len(values),
            "type": kind,
        }
        if bounds:
            acc["min"] = [min(v[k] for v in values) for k in range(width)]
            acc["max"] = [max(v[k] for v in values) for k in range(width)]
        self.gltf["accessors"].append(acc)
        return len(self.gltf["accessors"]) - 1

    def write(self):
        g = self.gltf
        g["buffers"] = [{"byteLength": len(self.bin)}]
        for key in ("textures", "images"):
            if not g[key]:
                del g[key]
        text = json.dumps(g, separators=(",", ":")).encode()
        text += b" " * (-len(text) % 4)
        data = bytes(self.bin) + b"\0" * (-len(self.bin) % 4)
        total = 12 + 8 + len(text) + 8 + len(data)
        return b"".join(
            [
                struct.pack("<4sII", b"glTF", 2, total),
                struct.pack("<I4s", len(text), b"JSON"),
                text,
                struct.pack("<I4s", len(data), b"BIN\0"),
                data,
            ]
        )


class _Textures:
    """Each game texture once, as a PNG in the GLB (a WebP for the web)."""

    def __init__(self, glb, read, size, warnings, web=False):
        self.glb, self.read, self.size, self.warnings = glb, read, size, warnings
        self.web = web
        self.done = {}

    def _source(self, image, see_through):
        """The picture's type, its bytes, and how a glTF texture names it."""
        out = io.BytesIO()
        if not self.web:
            image.save(out, "PNG", optimize=True)
            return "image/png", out.getvalue(), lambda number: {"source": number}
        image.convert("RGBA" if see_through else "RGB").save(out, "WEBP", quality=82, method=6)
        return (
            "image/webp",
            out.getvalue(),
            lambda number: {"extensions": {"EXT_texture_webp": {"source": number}}},
        )

    def get(self, name, see_through=True):
        key = vmt.texture_key(name)
        if key in self.done:
            return self.done[key]
        self.done[key] = None
        data = self.read(f"materials/{key}.vtf")
        if data is None:
            self.warnings.append(f"missing texture {key}")
            return None
        try:
            import vtf

            image = vtf.load(data)
        except Exception as error:  # an odd format: left off, noted
            self.warnings.append(f"texture {key}: {error}")
            return None
        if max(image.size) > self.size:
            scale = self.size / max(image.size)
            image = image.resize(
                (max(1, round(image.width * scale)), max(1, round(image.height * scale))), 1
            )
        mime, data, named = self._source(image, see_through)
        g = self.glb.gltf
        g["images"].append(
            {"bufferView": self.glb.view(data), "mimeType": mime, "name": key.split("/")[-1]}
        )
        g["textures"].append({**named(len(g["images"]) - 1), "sampler": 0})
        if self.web:
            g["extensionsUsed"] = g["extensionsRequired"] = ["EXT_texture_webp"]
        self.done[key] = len(g["textures"]) - 1
        return self.done[key]


# How much of a pane of glass ($additive) is seen: its texture is opaque.
GLASS_OPACITY = 0.35


def _alpha_mode(kv):
    if kv.get("$translucent") == "1" or kv.get("$additive") == "1":
        return "BLEND"
    return "MASK" if kv.get("$alphatest") == "1" else None


def _material(name, folders, read, textures, warnings, drawn=True):
    """`drawn`: False for a material no shown triangle uses, which gets no textures."""

    def text(path):
        data = read(path)
        return None if data is None else data.decode("latin-1")

    path = mdl.material_path(name, folders, lambda p: read(p) is not None)
    if path is None:
        warnings.append(f"missing material {name}")
        return {"name": name, "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": 0.75}}
    vmt_path = f"materials/{path}.vmt"
    kv = vmt.params(text, vmt_path) or {}
    shader = _shader(text(vmt_path) or "")
    eye = shader == "eyerefract"
    base_name = kv.get("$iris" if eye else "$basetexture")
    pbr = {"metallicFactor": 0, "roughnessFactor": 0.75}
    alpha = _alpha_mode(kv)
    base = textures.get(base_name, alpha is not None) if base_name and drawn else None
    if base is not None:
        pbr["baseColorTexture"] = {"index": base}
    side = {}
    for slot, param in () if textures.web else _SIDE.items():
        found = textures.get(kv[param]) if kv.get(param) else None
        if found is not None:
            side[slot] = found
    out = {"name": path, "pbrMetallicRoughness": pbr}
    if alpha:
        out["alphaMode"] = alpha
    if alpha == "MASK":
        out["alphaCutoff"] = float(kv.get("$alphatestreference") or 0.5)
    elif kv.get("$additive") == "1":  # glass: the game adds it to what is behind it
        pbr["baseColorFactor"] = [1, 1, 1, GLASS_OPACITY]
    if kv.get("$nocull") == "1":
        out["doubleSided"] = True
    extras = {"vmt": vmt_path, "shader": shader}
    if eye:
        extras["eye"] = True
    extras["kv"] = kv
    extras["tex"] = side
    out["extras"] = extras
    return out


def _centre(gltf):
    """The middle of every vertex of the model, in the model's inches."""
    bounds = [
        gltf["accessors"][primitive["attributes"]["POSITION"]]
        for mesh in gltf["meshes"]
        for primitive in mesh["primitives"]
    ]
    return [
        (min(b["min"][axis] for b in bounds) + max(b["max"][axis] for b in bounds)) / 2
        for axis in range(3)
    ]


def _outward(indices):
    """The triangles the glTF way round: the game lists a face clockwise, glTF
    counter-clockwise, and a viewer hides the faces that are the wrong way."""
    return [indices[at + corner] for at in range(0, len(indices), 3) for corner in (0, 2, 1)]


def _drawn_materials(model):
    """The numbers of the materials the model's triangles use."""
    return {
        part.material for _, choices in model.bodygroups for choice in choices for part in choice.parts
    }


def convert(read, model_path, size=1024, centre=False, web=False):
    """The GLB of the model at game path `model_path` ("models/...mdl").
    `read(game_path)` answers a game file's bytes or None."""
    base = model_path[: -len(".mdl")]
    data = read(model_path)
    if data is None:
        raise FileNotFoundError(model_path)
    vvd, vtx = read(base + ".vvd"), read(base + ".dx90.vtx")
    if vvd is None or vtx is None:
        raise FileNotFoundError(base + (".vvd" if vvd is None else ".dx90.vtx"))
    model = mdl_mesh.read(data, vvd, vtx)
    glb = _Glb()
    g = glb.gltf
    warnings = []

    # Bones under the root, in the model's order (node 1 + bone number).
    g["nodes"].append({"name": "source_root", "scale": [INCH, INCH, INCH], "children": []})
    for bone in model.bones:
        g["nodes"].append(
            {"name": bone.name, "translation": list(bone.pos), "rotation": list(bone.quat)}
        )
    for i, bone in enumerate(model.bones):
        parent = g["nodes"][0 if bone.parent < 0 else bone.parent + 1]
        parent.setdefault("children", []).append(i + 1)
    ibm = [_ibm(bone.pose_to_bone) for bone in model.bones]
    g["skins"] = [
        {
            "joints": list(range(1, len(model.bones) + 1)),
            "inverseBindMatrices": glb.accessor(ibm, "MAT4", 16, target=None),
            "skeleton": 0,
        }
    ]

    names, folders = mdl.materials(data)
    textures = _Textures(glb, read, size, warnings, web)
    drawn = _drawn_materials(model) if web else range(len(names))
    g["materials"] = [
        _material(name, folders, read, textures, warnings, number in drawn)
        for number, name in enumerate(names)
    ]

    groups = []
    for group, choices in model.bodygroups:
        groups.append({"name": group, "choices": [c.name if c.parts else "" for c in choices]})
        for number, choice in enumerate(choices):
            if not choice.parts:
                continue
            primitives = []
            for part in choice.parts:
                count = len(part.positions)
                attributes = {
                    "POSITION": glb.accessor(part.positions, "VEC3", 3, bounds=True),
                    "NORMAL": glb.accessor(part.normals, "VEC3", 3),
                    "TEXCOORD_0": glb.accessor(part.uvs, "VEC2", 2),
                    "JOINTS_0": glb.accessor(part.joints, "VEC4", 4, UBYTE),
                    "WEIGHTS_0": glb.accessor(part.weights, "VEC4", 4),
                }
                wide = UINT if count > 65535 else USHORT
                indices = glb.accessor(_outward(part.indices), "SCALAR", 1, wide, INDEX_BUFFER)
                primitives.append(
                    {
                        "attributes": attributes,
                        "indices": indices,
                        "material": part.material,
                        "extras": {"skinref": part.material},
                    }
                )
            g["meshes"].append({"name": f"{group}/{number}", "primitives": primitives})
            g["nodes"].append(
                {
                    "name": f"{group}/{number}",
                    "mesh": len(g["meshes"]) - 1,
                    "skin": 0,
                    "extras": {"bodygroup": group, "choice": number},
                }
            )
            g["scenes"][0]["nodes"].append(len(g["nodes"]) - 1)

    if centre:
        g["nodes"][0]["translation"] = [-middle * INCH for middle in _centre(g)]
    g["extras"] = {
        "source": model_path[len("models/") :] if model_path.startswith("models/") else model_path,
        "skins": _skin_table(data),
        "bodygroups": groups,
        "attachments": model.attachments,
        "warnings": warnings,
    }
    return glb.write(), warnings


def _reader(game, vpks):
    if vpks:
        from vpk import Vpk

        pack = Vpk(vpks)

        def read(path):
            try:
                return pack.read(path.lower())
            except (KeyError, FileNotFoundError, OSError):
                return None

        return read

    def read(path):
        full = os.path.join(game, *path.split("/"))
        if not os.path.isfile(full):
            return None
        with open(full, "rb") as handle:
            return handle.read()

    return read


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("models", nargs="+", help='game paths such as "models/bots/headless_hatman.mdl"')
    parser.add_argument("--game", help="folder holding the game's models/ and materials/")
    parser.add_argument("--vpk", action="append", default=[], help="a *_dir.vpk to read from")
    parser.add_argument("--out", required=True)
    parser.add_argument("--size", type=int, default=1024, help="longest texture side")
    parser.add_argument("--centre", action="store_true", help="the middle of the model on the origin")
    parser.add_argument("--web", action="store_true", help="only what the site's 3D stage draws, as WebP")
    args = parser.parse_args(argv)
    if not (args.game or args.vpk):
        parser.error("--game or --vpk")
    read = _reader(args.game, args.vpk)
    os.makedirs(args.out, exist_ok=True)
    for path in args.models:
        glb, warnings = convert(read, path, args.size, args.centre, args.web)
        name = path[: -len(".mdl")].replace("/", "__") + ".glb"
        with open(os.path.join(args.out, name), "wb") as handle:
            handle.write(glb)
        print(f"{name}: {len(glb) // 1024} KB" + "".join(f"\n  {w}" for w in warnings))


if __name__ == "__main__":
    main()
