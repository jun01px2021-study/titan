"""One theme's scene in Blender: layers of triangles and named lights.

Every light burns white and has a pass of its own, so the colours of day and
night are mixed afterwards (mix.py) without rendering again. Places are in
the game's units; Blender gets them a hundred times smaller.
"""

import math

import bpy
import numpy as np

import packs
from materials import Nodes, Shaders
from tf_places import angles, looking

UNIT = 0.01
GLOW, LAMPS = "glow", "lamps"


class Stage:
    def __init__(self):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.scene = bpy.context.scene
        self.shaders = Shaders()
        self.layers = {}  # name -> objects
        self.groups = []
        self.world_pack = None

    # --- what stands in the scene -------------------------------------------------

    def world(self, name):
        """The map and its far skybox as one mesh; `far` marks the skybox."""
        self.world_pack = packs.load(f"map-{name}")
        near, far = self.world_pack.mesh("near"), self.world_pack.mesh("far")
        arrays = {key: np.concatenate([getattr(near, key), getattr(far, key)]) for key in packs.KEYS}
        mesh = packs.Mesh(self.world_pack, arrays)
        mesh.far = np.arange(len(mesh)) >= len(near)
        return mesh

    def add(self, layer, mesh, at=(0, 0, 0), turn=(0, 0, 0), scale=1.0):
        """Puts triangles into a layer, turned and moved the game's way."""
        lit = np.array([m["glow"] or m["alpha"] == "add" for m in mesh.pack.materials], bool)[mesh.material]
        for part, glows in ((mesh.pick(~lit), False), (mesh.pick(lit), True)):
            if len(part):
                thing = self._object(f"{layer}-{len(self.layers.get(layer, []))}", part)
                place = np.eye(4)
                place[:3, :3] = angles(turn) * scale
                place[:3, 3] = np.array(at, float) * UNIT
                thing.matrix_world = _matrix(place)
                if glows:
                    thing.lightgroup = self._group(GLOW)
                self.layers.setdefault(layer, []).append(thing)

    def _object(self, name, mesh):
        place, normal, uv = mesh.place * UNIT, mesh.normal, mesh.uv
        # Blender calls the side a face winds around its front; the game winds
        # the other way, and models both ways.
        cross = np.cross(place[:, 1] - place[:, 0], place[:, 2] - place[:, 0])
        wrong = (cross * normal.mean(1)).sum(1) < 0
        order = np.where(wrong[:, None], [[0, 2, 1]], [[0, 1, 2]])
        row = np.arange(len(place))[:, None]
        place, normal, uv, blend = place[row, order], normal[row, order], uv[row, order], mesh.blend[row, order]
        count = len(place)
        data = bpy.data.meshes.new(name)
        data.vertices.add(count * 3)
        data.vertices.foreach_set("co", place.astype(np.float32).ravel())
        data.loops.add(count * 3)
        data.loops.foreach_set("vertex_index", np.arange(count * 3, dtype=np.int32))
        data.polygons.add(count)
        data.polygons.foreach_set("loop_start", np.arange(0, count * 3, 3, dtype=np.int32))
        used, slot = np.unique(mesh.material, return_inverse=True)
        for number in used:
            data.materials.append(self.shaders.get(mesh.pack, int(number)))
        data.polygons.foreach_set("material_index", slot.astype(np.int32).ravel())
        spots = data.uv_layers.new(name="uv")
        flipped = np.stack([uv[..., 0], 1 - uv[..., 1]], -1)
        spots.data.foreach_set("uv", flipped.astype(np.float32).ravel())
        shade = data.attributes.new("blend", "FLOAT", "POINT")
        shade.data.foreach_set("value", blend.astype(np.float32).ravel())
        data.update()
        length = np.linalg.norm(normal, axis=-1, keepdims=True)
        data.normals_split_custom_set((normal / np.maximum(length, 1e-6)).reshape(-1, 3))
        thing = bpy.data.objects.new(name, data)
        self.scene.collection.objects.link(thing)
        return thing

    # --- lights --------------------------------------------------------------------

    def _group(self, name):
        if name not in self.groups:
            self.groups.append(name)
            self.scene.view_layers[0].lightgroups.add(name=name)
        return name

    def _light(self, group, kind, strength):
        data = bpy.data.lights.new(group, kind)
        data.energy = strength
        thing = bpy.data.objects.new(group, data)
        thing.lightgroup = self._group(group)
        self.scene.collection.objects.link(thing)
        return thing, data

    def sun(self, group, yaw, pitch, soft=0.5, strength=3.0):
        """Light from far away, shining towards yaw and down by pitch."""
        thing, data = self._light(group, "SUN", strength)
        data.angle = math.radians(soft)
        thing.matrix_world = _matrix(looking((0, 0, 0), yaw, pitch))

    def lamp(self, group, at, strength=1000.0, size=16, colour=(1, 1, 1), reach=None):
        """A round light at a place; watts, size in the game's units."""
        thing, data = self._light(group, "POINT", strength)
        data.color = colour
        data.shadow_soft_size = size * UNIT
        if reach:
            data.use_custom_distance = True
            data.cutoff_distance = reach * UNIT
        thing.location = np.array(at, float) * UNIT

    def spot(self, group, at, yaw, pitch, wide=45, strength=1000.0, size=8, edge=0.3, colour=(1, 1, 1)):
        thing, data = self._light(group, "SPOT", strength)
        data.color = colour
        data.spot_size, data.spot_blend = math.radians(wide), edge
        data.shadow_soft_size = size * UNIT
        thing.matrix_world = _matrix(looking(np.array(at, float) * UNIT, yaw, pitch))

    def map_lamps(self, around=None, reach=6000, strength=0.35, group=LAMPS):
        """The map's own lamps, in their own colours, as the pass "lamps"."""
        for entity in self.world_pack.meta["lights"]:
            if entity["classname"] not in ("light", "light_spot"):
                continue
            at = np.array([float(x) for x in entity["origin"].split()])
            colour = [float(x) for x in entity.get("_light", "").split()]
            if len(colour) < 4 or colour[3] <= 0 or (around and np.linalg.norm(at - around) > reach):
                continue
            tone = tuple((c / 255) ** 2.2 for c in colour[:3])
            watts = colour[3] * strength
            if entity["classname"] == "light":
                self.lamp(group, at, watts, 6, tone)
                continue
            turned = [float(x) for x in entity.get("angles", "0 0 0").split()]
            down = -float(entity.get("pitch") or -turned[0])
            self.spot(group, at, turned[1], down, 2 * float(entity.get("_cone") or 45), watts, 6, 0.5, tone)

    def sky(self, group="sky", top=1.0, side=0.6, below=0.15):
        """Even white light from the whole sky, softer near the ground."""
        world = bpy.data.worlds.new("sky")
        world.use_nodes = True
        tree = world.node_tree
        tree.nodes.clear()
        nodes = Nodes(tree)
        split = nodes.new("ShaderNodeSeparateXYZ")
        nodes.plug(nodes.out("ShaderNodeTexCoord", "Generated"), split.inputs[0])
        ramp = nodes.new("ShaderNodeMapRange")
        nodes.plug(split.outputs["Z"], ramp.inputs[0])
        ramp.inputs[3].default_value, ramp.inputs[4].default_value = side, top
        under = nodes.math("LESS_THAN", split.outputs["Z"], -0.02)
        shade = nodes.mix_colour("MIX", under, ramp.outputs[0], (below, below, below, 1))
        back = nodes.new("ShaderNodeBackground")
        nodes.plug(shade, back.inputs["Color"])
        out = nodes.new("ShaderNodeOutputWorld")
        tree.links.new(back.outputs[0], out.inputs["Surface"])
        self.scene.world = world
        world.lightgroup = self._group(group)

    # --- the camera -------------------------------------------------------------------

    def camera(self, view, over):
        """Looks the way the game does; `over` is how much wider the layers
        are drawn than the picture, so they can shift."""
        data = bpy.data.cameras.new("camera")
        data.sensor_fit = "HORIZONTAL"
        data.angle = 2 * math.atan(math.tan(math.radians(view["fov"]) / 2) * over)
        data.clip_start, data.clip_end = 0.02, 100000
        thing = bpy.data.objects.new("camera", data)
        self.scene.collection.objects.link(thing)
        eye = np.array(view["eye"], float) * UNIT
        thing.matrix_world = _matrix(looking(eye, view["yaw"], view["pitch"]))
        self.scene.camera = thing

    def only(self, layer, shown):
        """The camera sees one layer; the others of this view still throw
        their shadows, and what other views show is not there at all."""
        for name, things in self.layers.items():
            for thing in things:
                thing.hide_render = name not in shown
                thing.visible_camera = name == layer


def _matrix(rows):
    from mathutils import Matrix

    return Matrix([[float(x) for x in row] for row in rows])
