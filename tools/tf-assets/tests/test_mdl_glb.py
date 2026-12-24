"""mdl_mesh.py and mdl_glb.py on a tiny model written here byte by byte (game
files are Valve's and stay out of the repo): two bones, one material with
two skin families, one body group with a triangle and an empty choice, one
attachment."""

import io
import json
import struct
import unittest

from PIL import Image

import mdl_glb
import mdl_mesh

HEADER = 408


class Blob:
    """A byte buffer with blocks appended at 4-byte steps."""

    def __init__(self, size):
        self.data = bytearray(size)

    def add(self, raw):
        while len(self.data) % 4:
            self.data.append(0)
        at = len(self.data)
        self.data += raw
        return at

    def put(self, fmt, at, *values):
        struct.pack_into(fmt, self.data, at, *values)


def make_mdl():
    m = Blob(HEADER)
    m.data[0:4] = b"IDST"
    m.put("<i", 4, 48)
    # Bones: root at the origin, child 10 up; poseToBone is the inverse rest.
    bones = m.add(bytes(216 * 2))
    for i, (name, parent, pos) in enumerate([("bip_pelvis", -1, (0, 0, 0)), ("bip_head", 0, (0, 10, 0))]):
        base = bones + i * 216
        text = m.add(name.encode() + b"\0")
        m.put("<i", base, text - base)
        m.put("<i", base + 4, parent)
        m.put("<3f", base + 32, *pos)
        m.put("<4f", base + 44, 0, 0, 0, 1)
        m.put("<12f", base + 96, 1, 0, 0, 0, 0, 1, 0, -sum(p[1] for p in [pos]), 0, 0, 1, 0)
    m.put("<2i", 156, 2, bones)
    # One material, looked for in one folder.
    texture = m.add(bytes(64))
    m.put("<i", texture, m.add(b"body\0") - texture)
    folder_name = m.add(b"models/test/\0")
    folders = m.add(struct.pack("<i", folder_name))
    m.put("<4i", 204, 1, texture, 1, folders)
    # Skin families: both use material 0.
    skins = m.add(struct.pack("<2h", 0, 0))
    m.put("<3i", 220, 1, 2, skins)
    # Body group "body": choice 0 a triangle, choice 1 empty.
    part = m.add(bytes(16))
    models = m.add(bytes(148 * 2))
    mesh = m.add(bytes(116))
    m.put("<i", part, m.add(b"body\0") - part)
    m.put("<3i", part + 4, 2, 1, models - part)
    m.data[models : models + 9] = b"tri.dmx\0\0"
    m.put("<4i", models + 72, 1, mesh - models, 3, 0)
    m.data[models + 148 : models + 148 + 6] = b"blank\0"
    m.put("<4i", mesh, 0, models - mesh, 3, 0)
    m.put("<2i", 232, 1, part)
    # Attachment "eyes" on the head.
    attachment = m.add(bytes(92))
    m.put("<i", attachment, m.add(b"eyes\0") - attachment)
    m.put("<i", attachment + 8, 1)
    m.put("<12f", attachment + 12, 1, 0, 0, 1, 0, 1, 0, 2, 0, 0, 1, 3)
    m.put("<2i", 240, 1, attachment)
    return bytes(m.data)


def make_vvd():
    v = Blob(64)
    v.data[0:4] = b"IDSV"
    v.put("<i", 12, 1)
    v.put("<i", 16, 3)
    v.put("<i", 56, 64)
    for pos, bone in [((0, 0, 0), 0), ((4, 0, 0), 0), ((0, 12, 0), 1)]:
        v.add(struct.pack("<3f3BB3f3f2f", 1, 0, 0, bone, 0, 0, 1, *pos, 0, 0, 1, 0.5, 0.25))
    return bytes(v.data)


def make_vtx():
    t = Blob(36)
    t.put("<i", 0, 7)
    body = t.add(bytes(8))
    model = t.add(bytes(8))
    lod = t.add(bytes(12))
    mesh = t.add(bytes(9))
    group = len(t.data)
    t.data += bytes(25)
    verts = len(t.data)
    for i in range(3):
        t.data += struct.pack("<3BBH3b", 0, 0, 0, 1, i, 0, 0, 0)
    indices = len(t.data)
    t.data += struct.pack("<3H", 0, 1, 2)
    strip = len(t.data)
    t.data += struct.pack("<4ihB2i", 3, 0, 3, 0, 1, 0x01, 0, 0)
    t.put("<2i", 28, 1, body)
    t.put("<2i", body, 1, model - body)
    t.put("<2i", model, 1, lod - model)
    t.put("<2i", lod, 1, mesh - lod)
    t.put("<2i", mesh, 1, group - mesh)
    t.put("<6i", group, 3, verts - group, 3, indices - group, 1, strip - group)
    return bytes(t.data)


VMT = b'"VertexLitGeneric"\n{\n "$basetexture" "models/test/body"\n "$phong" "1"\n}\n'


def files():
    return {
        "models/test.mdl": make_mdl(),
        "models/test.vvd": make_vvd(),
        "models/test.dx90.vtx": make_vtx(),
        "materials/models/test/body.vmt": VMT,
    }


def parse(glb):
    length = struct.unpack_from("<I", glb, 12)[0]
    return json.loads(glb[20 : 20 + length]), glb[20 + length + 8 :]


class MdlMeshTest(unittest.TestCase):
    def test_reads_bones_groups_and_triangles(self):
        f = files()
        model = mdl_mesh.read(f["models/test.mdl"], f["models/test.vvd"], f["models/test.dx90.vtx"])
        self.assertEqual([b.name for b in model.bones], ["bip_pelvis", "bip_head"])
        self.assertEqual(model.bones[1].parent, 0)
        (name, choices), = model.bodygroups
        self.assertEqual(name, "body")
        self.assertEqual([c.name for c in choices], ["tri.dmx", "blank"])
        self.assertEqual(choices[1].parts, [])
        part, = choices[0].parts
        self.assertEqual(part.positions, [(0, 0, 0), (4, 0, 0), (0, 12, 0)])
        self.assertEqual(part.indices, [0, 1, 2])
        self.assertEqual(part.joints[2], (1, 0, 0, 0))
        self.assertEqual(part.weights[2], (1.0, 0.0, 0.0, 0.0))
        self.assertEqual(model.attachments[0]["bone"], "bip_head")


class MdlGlbTest(unittest.TestCase):
    def setUp(self):
        f = files()
        self.glb, self.warnings = mdl_glb.convert(f.get, "models/test.mdl")
        self.gltf, self.bin = parse(self.glb)

    def test_layout_of_the_class_models(self):
        g = self.gltf
        self.assertEqual(g["asset"]["generator"], "titan mdl2glb spike")
        self.assertEqual(g["nodes"][0]["name"], "source_root")
        self.assertEqual(g["nodes"][0]["scale"], [0.0254] * 3)
        self.assertEqual(g["nodes"][0]["children"], [1])
        self.assertEqual(g["nodes"][1]["children"], [2])
        self.assertEqual(g["nodes"][2]["translation"], [0, 10, 0])
        mesh_node = g["nodes"][3]
        self.assertEqual(mesh_node["name"], "body/0")
        self.assertEqual(mesh_node["extras"], {"bodygroup": "body", "choice": 0})
        self.assertEqual(g["scenes"][0]["nodes"], [0, 3])
        self.assertEqual(g["skins"][0]["joints"], [1, 2])

    def test_centre_puts_the_middle_on_the_origin(self):
        self.assertNotIn("translation", self.gltf["nodes"][0])
        glb, _ = mdl_glb.convert(files().get, "models/test.mdl", centre=True)
        root = parse(glb)[0]["nodes"][0]
        for found, middle in zip(root["translation"], (2, 6, 0)):
            self.assertAlmostEqual(found, -middle * 0.0254)

    def test_faces_are_turned_the_gltf_way(self):
        self.assertEqual(mdl_glb._outward([0, 1, 2, 3, 4, 5]), [0, 2, 1, 3, 5, 4])

    def test_bind_matrices_are_the_inverse_rest(self):
        acc = self.gltf["accessors"][self.gltf["skins"][0]["inverseBindMatrices"]]
        view = self.gltf["bufferViews"][acc["bufferView"]]
        head = struct.unpack_from("<16f", self.bin, view["byteOffset"] + 64)
        self.assertEqual(head[12:16], (0, -10, 0, 1))

    def test_glass_is_seen_through(self):
        read = {"materials/models/glass.vmt": VMT.replace(b"$phong", b"$additive")}.get
        glass = mdl_glb._material("glass", ["models"], read, mdl_glb._Textures(None, read, 64, []), [])
        self.assertEqual(glass["alphaMode"], "BLEND")
        self.assertEqual(glass["pbrMetallicRoughness"]["baseColorFactor"][3], mdl_glb.GLASS_OPACITY)
        solid, = self.gltf["materials"]
        self.assertNotIn("baseColorFactor", solid["pbrMetallicRoughness"])

    def test_web_keeps_colour_as_webp_and_alpha_only_where_seen_through(self):
        image = Image.new("RGBA", (4, 4), (200, 40, 40, 90))
        for see_through, mode in ((False, "RGB"), (True, "RGBA")):
            glb = mdl_glb._Glb()
            glb.gltf.update(images=[], textures=[])
            textures = mdl_glb._Textures(glb, {}.get, 64, [], web=True)
            mime, data, named = textures._source(image, see_through)
            self.assertEqual(mime, "image/webp")
            self.assertEqual(Image.open(io.BytesIO(data)).mode, mode)
            self.assertEqual(named(3), {"extensions": {"EXT_texture_webp": {"source": 3}}})

    def test_web_gives_unused_materials_no_texture(self):
        read = {"materials/models/body.vmt": VMT}.get
        warnings = []
        textures = mdl_glb._Textures(None, read, 64, warnings, web=True)
        mdl_glb._material("body", ["models"], read, textures, [], drawn=False)
        self.assertEqual(warnings, [])
        mdl_glb._material("body", ["models"], read, textures, [])
        self.assertEqual(warnings, ["missing texture models/test/body"])

    def test_material_and_extras(self):
        mat, = self.gltf["materials"]
        self.assertEqual(mat["name"], "models/test/body")
        self.assertEqual(mat["extras"]["shader"], "vertexlitgeneric")
        self.assertEqual(mat["extras"]["kv"]["$phong"], "1")
        self.assertEqual(self.warnings, ["missing texture models/test/body"])
        extras = self.gltf["extras"]
        self.assertEqual(extras["source"], "test.mdl")
        self.assertEqual(extras["skins"], [[0], [0]])
        self.assertEqual(extras["bodygroups"], [{"name": "body", "choices": ["tri.dmx", ""]}])
        self.assertEqual(extras["attachments"][0]["name"], "eyes")
        prim = self.gltf["meshes"][0]["primitives"][0]
        self.assertEqual(prim["extras"], {"skinref": 0})
        self.assertEqual(self.gltf["accessors"][prim["attributes"]["POSITION"]]["max"], [4, 12, 0])


if __name__ == "__main__":
    unittest.main()
