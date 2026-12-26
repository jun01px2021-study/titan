import struct
import unittest

import mdl_eyes
from mdl_mesh import Bone, Part

try:
    from PIL import Image
except ImportError:
    Image = None

# The bone of the head stands 10 inches up, so a place on it is 10 less.
HEAD = Bone("head", -1, (0, 0, 10), (0, 0, 0, 1), (1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -10))
MESH = 200
EYEBALL = 400


def eye(ahead=(1, 0, 0), kind=1, inward=0.0):
    """A model with one eye, its middle at (2, 0, 1) on the head."""
    data = bytearray(600)
    struct.pack_into("<2i", data, 100, 1, EYEBALL)
    struct.pack_into("<2i", data, MESH + 24, kind, 0)
    values = (0, 2, 0, 1, inward, 0.5, 0, 0, 1, *ahead, 0, 0, 0.5)
    struct.pack_into("<i3f2f3f3f2if", data, EYEBALL + 4, *values)
    return bytes(data)


def spots(data, *positions):
    found = mdl_eyes.iris_spots(data, 0, MESH, [HEAD], positions)
    return [tuple(round(x, 3) for x in spot) for spot in found]


class IrisPlaceTest(unittest.TestCase):
    FRONT, LEFT, ABOVE = (2.5, 0, 11), (2.4, 0.4, 11), (2.4, 0, 11.4)

    def test_the_iris_is_in_front_of_the_eye(self):
        # From the front, what is on the character's left is on the right.
        self.assertEqual(spots(eye(), self.FRONT, self.LEFT, self.ABOVE), [(0.5, 0.5), (0.7, 0.5), (0.5, 0.3)])

    def test_an_eye_stored_backwards_still_looks_ahead(self):
        places = (self.FRONT, self.LEFT, self.ABOVE)
        self.assertEqual(spots(eye(ahead=(-1, 0, 0)), *places), spots(eye(), *places))

    def test_another_mesh_has_no_iris(self):
        self.assertIsNone(mdl_eyes.iris_spots(eye(kind=0), 0, MESH, [HEAD], [self.FRONT]))


@unittest.skipUnless(Image, "needs Pillow")
class IrisPictureTest(unittest.TestCase):
    WHITE, IRIS = (240, 240, 240), (20, 80, 20)

    def painted(self, iris_spots):
        iris = Image.new("RGBA", (8, 8), (0, 0, 0, 0))
        iris.paste((*self.IRIS, 255), (2, 2, 6, 6))
        square = [(0, 0), (1, 0), (1, 1), (0, 1)]
        part = Part(material=0, uvs=square, indices=[0, 1, 2, 0, 2, 3], iris=iris_spots)
        picture = mdl_eyes.with_iris(Image.new("RGB", (4, 4), self.WHITE), iris, [part])
        self.assertEqual(picture.size, (mdl_eyes.SIZE, mdl_eyes.SIZE))
        return lambda u, v: picture.getpixel((int(u * mdl_eyes.SIZE), int(v * mdl_eyes.SIZE)))

    def test_the_iris_is_painted_where_it_falls(self):
        at = self.painted([(0, 0), (1, 0), (1, 1), (0, 1)])
        self.assertEqual(at(0.5, 0.5), self.IRIS)
        self.assertEqual(at(0.1, 0.5), self.WHITE)
        # Half an eye further: its middle is on the left edge of the white.
        at = self.painted([(0.5, 0), (1.5, 0), (1.5, 1), (0.5, 1)])
        self.assertEqual(at(0.05, 0.5), self.IRIS)
        self.assertEqual(at(0.5, 0.5), self.WHITE)

    def test_without_an_iris_the_white_stays(self):
        self.assertEqual(self.painted(None)(0.5, 0.5), self.WHITE)


if __name__ == "__main__":
    unittest.main()
