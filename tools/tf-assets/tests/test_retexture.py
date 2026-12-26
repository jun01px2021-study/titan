import io
import os
import struct
import tempfile
import unittest

try:
    from PIL import Image
except ImportError:  # retexture.py and vtf.py need Pillow; the rest do not.
    Image = None

if Image is not None:
    import retexture
    import vtf

# The Medical Monarch's red, under alpha 0: TF2 shows it where no paint goes.
RED = (200, 40, 30)


def make_vtf(width, height, mips_smallest_first, fmt=12, flags=0):
    """A version 7.2 VTF with no low-res image."""
    header = bytearray(80)
    header[0:4] = b"VTF\0"
    struct.pack_into("<3I", header, 4, 7, 2, 80)
    struct.pack_into("<HHIH", header, 16, width, height, flags, 1)
    struct.pack_into("<i", header, 52, fmt)
    header[56] = len(mips_smallest_first)
    struct.pack_into("<i", header, 57, -1)
    struct.pack_into("<H", header, 63, 1)
    return bytes(header) + b"".join(mips_smallest_first)


def bgra(colour, alpha, count):
    red, green, blue = colour
    return bytes((blue, green, red, alpha)) * count


def close(a, b, within=12):
    return all(abs(x - y) <= within for x, y in zip(a, b, strict=True))


class FakeGame:
    def __init__(self, files):
        self.files = files

    def read(self, path):
        return self.files.get(path)


def webp(image, **options):
    out = io.BytesIO()
    image.save(out, "WEBP", **options)
    return out.getvalue()


@unittest.skipUnless(Image, "needs Pillow")
class VtfTest(unittest.TestCase):
    def test_reads_the_largest_mip_with_colour_under_alpha_zero(self):
        small = bgra((1, 2, 3), 255, 1)
        large = bgra(RED, 0, 3) + bgra((10, 20, 30), 255, 1)
        image = vtf.load(make_vtf(2, 2, [small, large]))
        self.assertEqual(image.size, (2, 2))
        self.assertEqual(image.getpixel((0, 0)), (*RED, 0))
        self.assertEqual(image.getpixel((1, 1)), (10, 20, 30, 255))

    def test_refuses_what_it_does_not_read(self):
        with self.assertRaises(vtf.VtfError):
            vtf.load(b"PNG!" + bytes(100))
        with self.assertRaises(vtf.VtfError):
            vtf.load(make_vtf(1, 1, [bgra(RED, 0, 1)], flags=0x4000))
        with self.assertRaises(vtf.VtfError):
            vtf.load(make_vtf(1, 1, [bgra(RED, 0, 1)], fmt=99))
        with self.assertRaises(vtf.VtfError):
            vtf.load(make_vtf(4, 4, [bgra(RED, 0, 3)]))

    def test_reads_the_sphere_map_after_the_six_faces(self):
        faces = b"".join(bgra((n, n, n), 255, 4) for n in range(6))
        cube = make_vtf(2, 2, [faces, bgra(RED, 255, 4)], flags=0x4000)
        image = vtf.load_sphere(cube)
        self.assertEqual(image.size, (2, 2))
        self.assertEqual(image.convert("RGB").getpixel((1, 1)), RED)
        with self.assertRaises(vtf.VtfError):
            vtf.load_sphere(make_vtf(2, 2, [bgra(RED, 255, 4)]))


@unittest.skipUnless(Image, "needs Pillow")
class GlbTest(unittest.TestCase):
    def test_swapping_a_view_moves_the_ranges_after_it(self):
        doc = {
            "buffers": [{"byteLength": 12}, {"byteLength": 99, "extensions": {retexture.MESHOPT: {"fallback": True}}}],
            "bufferViews": [
                {"buffer": 0, "byteOffset": 0, "byteLength": 4},
                {"buffer": 0, "byteOffset": 4, "byteLength": 4},
                {"buffer": 1, "byteLength": 99, "extensions": {retexture.MESHOPT: {"buffer": 0, "byteOffset": 8, "byteLength": 4}}},
            ],
        }
        binary = b"AAAABBBBCCCC"
        out = retexture.replace_views(doc, binary, {1: b"bbbbbb"})
        self.assertEqual(out, b"AAAAbbbbbb\0\0CCCC")
        self.assertEqual(doc["bufferViews"][1], {"buffer": 0, "byteOffset": 4, "byteLength": 6})
        self.assertEqual(doc["bufferViews"][2]["extensions"][retexture.MESHOPT]["byteOffset"], 12)
        self.assertEqual(doc["buffers"][0]["byteLength"], 16)
        again_doc, again_binary = retexture.read_glb(retexture.write_glb(doc, out))
        self.assertEqual(again_doc, doc)
        self.assertEqual(again_binary, out)

    def test_puts_back_the_colour_a_webp_encoder_smeared(self):
        smeared = webp(Image.new("RGBA", (4, 4), (0, 0, 0, 0)), quality=90)
        doc = {
            "buffers": [{"byteLength": 4 + len(smeared)}],
            "bufferViews": [
                {"buffer": 0, "byteOffset": 0, "byteLength": 4},
                {"buffer": 0, "byteOffset": 4, "byteLength": len(smeared)},
            ],
            "images": [{"bufferView": 1, "mimeType": "image/webp", "name": "jacket"}],
        }
        game = FakeGame({"materials/models/x/jacket.vtf": make_vtf(8, 8, [bgra(RED, 0, 64)])})
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "item.glb")
            with open(path, "wb") as handle:
                handle.write(retexture.write_glb(doc, b"MESH" + smeared))
            done, missing = retexture.retexture_glb(path, {"jacket": ("models/x/jacket", 0.0)}, game, 90)
            self.assertEqual((done, missing), (1, []))
            with open(path, "rb") as handle:
                new_doc, binary = retexture.read_glb(handle.read())
            self.assertEqual(binary[:4], b"MESH")
            view = new_doc["bufferViews"][1]
            image = Image.open(io.BytesIO(binary[view["byteOffset"] : view["byteOffset"] + view["byteLength"]]))
            self.assertEqual(image.size, (4, 4))
            pixel = image.convert("RGBA").getpixel((2, 2))
            self.assertTrue(close(pixel[:3], RED), pixel)
            self.assertEqual(pixel[3], 0)
            # Again: the texture is already right, and nothing else moves.
            self.assertEqual(retexture.retexture_glb(path, {"jacket": ("models/x/jacket", 0.0)}, game, 90)[1], [])

    def test_whitens_where_the_paint_takes_the_place_of_the_colour(self):
        # The Wet Works: black cloth all under the paint, beside a red band that is not.
        game = FakeGame({"materials/coat.vtf": make_vtf(4, 1, [bgra((0, 0, 0), 255, 2) + bgra(RED, 0, 2)])})
        with Image.open(io.BytesIO(retexture.from_game(game, "coat", (4, 1), 100, 1.0))) as image:
            cloth, band = (image.convert("RGBA").getpixel((x, 0)) for x in (0, 3))
        self.assertTrue(close(cloth, (255, 255, 255, 255), 30), cloth)
        self.assertTrue(close(band[:3], RED, 40), band)
        self.assertEqual(band[3], 0)

    def test_glass_that_shares_a_painted_texture_keeps_its_own_colour(self):
        # The Towering Pillar of Summer Shades: painted rims and black glass, both from one texture.
        shared = webp(Image.new("RGBA", (4, 4), (0, 0, 0, 200)), quality=90)
        slot = {"baseColorTexture": {"index": 0}}
        doc = {
            "buffers": [{"byteLength": len(shared)}],
            "bufferViews": [{"buffer": 0, "byteOffset": 0, "byteLength": len(shared)}],
            "images": [{"bufferView": 0, "mimeType": "image/webp", "name": "glasses"}],
            "textures": [{"extensions": {"EXT_texture_webp": {"source": 0}}, "sampler": 0}],
            "materials": [
                {"extras": {"rn_mask": 1}, "pbrMetallicRoughness": slot},
                {"extras": {"rn_alpha": "blend"}, "pbrMetallicRoughness": {"baseColorTexture": {"index": 0}}},
            ],
        }
        game = FakeGame({"materials/glasses.vtf": make_vtf(4, 4, [bgra((0, 0, 0), 200, 16)])})
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "item.glb")
            with open(path, "wb") as handle:
                handle.write(retexture.write_glb(doc, shared))
            # Twice: the second run finds them split already.
            for expected in (2, 2):
                self.assertEqual(
                    retexture.retexture_glb(path, {"glasses": ("glasses", 1.0)}, game, 90), (expected, [])
                )
            with open(path, "rb") as handle:
                new_doc, binary = retexture.read_glb(handle.read())
        self.assertEqual(len(new_doc["images"]), 2)
        pixels = []
        for material in new_doc["materials"]:
            texture = new_doc["textures"][material["pbrMetallicRoughness"]["baseColorTexture"]["index"]]
            image = new_doc["images"][texture["extensions"]["EXT_texture_webp"]["source"]]
            view = new_doc["bufferViews"][image["bufferView"]]
            data = binary[view["byteOffset"] : view["byteOffset"] + view["byteLength"]]
            pixels.append(Image.open(io.BytesIO(data)).convert("RGBA").getpixel((1, 1)))
        self.assertGreater(min(pixels[0][:3]), 200)
        self.assertEqual(pixels[0][3], 255)
        self.assertTrue(close(pixels[1], (0, 0, 0, 200)), pixels[1])

    def test_names_a_texture_the_game_does_not_have(self):
        smeared = webp(Image.new("RGBA", (4, 4), (0, 0, 0, 0)), quality=90)
        doc = {
            "buffers": [{"byteLength": len(smeared)}],
            "bufferViews": [{"buffer": 0, "byteOffset": 0, "byteLength": len(smeared)}],
            "images": [{"bufferView": 0, "mimeType": "image/webp", "name": "jacket"}],
        }
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "item.glb")
            with open(path, "wb") as handle:
                handle.write(retexture.write_glb(doc, smeared))
            done, missing = retexture.retexture_glb(path, {"jacket": ("models/x/jacket", 0.0)}, FakeGame({}), 90)
        self.assertEqual((done, missing), (0, ["jacket"]))


if __name__ == "__main__":
    unittest.main()
