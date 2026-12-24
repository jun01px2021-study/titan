"""The game's materials as Blender shaders, for stage.py."""

import os
import tempfile

import bpy

SOLID_FLAT = (0.35, 0.33, 0.3)


def _linear(value):
    return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4


def _hex(text):
    return tuple(_linear(int(text[i : i + 2], 16) / 255) for i in (1, 3, 5))


class Shaders:
    """One Blender material for each material of a pack, made when asked for."""

    def __init__(self):
        self.made = {}
        self.pictures = {}
        self.folder = tempfile.mkdtemp(prefix="theme-textures-")

    def picture(self, pack, number):
        key = (pack.name, number)
        if number < 0:
            return None
        if key not in self.pictures:
            image = pack.picture(number)
            if image is None:
                self.pictures[key] = None
            else:
                path = os.path.join(self.folder, f"{pack.name}-{number}.png")
                image.save(path, compress_level=1)
                loaded = bpy.data.images.load(path)
                loaded.alpha_mode = "CHANNEL_PACKED"
                self.pictures[key] = loaded
        return self.pictures[key]

    def get(self, pack, number):
        key = (pack.name, number)
        if key not in self.made:
            self.made[key] = self._make(pack, pack.materials[number], f"{pack.name}:{number}")
        return self.made[key]

    def _make(self, pack, source, name):
        material = bpy.data.materials.new(name)
        material.use_nodes = True
        tree = material.node_tree
        tree.nodes.clear()
        nodes = Nodes(tree)
        colour, alpha = self._colour(pack, source, nodes)
        glows = source["glow"] or source["alpha"] == "add"
        if source["alpha"] == "add":
            shader = nodes.add(nodes.emission(colour, 1.0), nodes.clear())
        else:
            shader = nodes.principled(colour, 0.08 if source.get("water") else 0.85)
            if glows:
                # The game keeps what lights up in the picture's alpha.
                shine = 1.0 if source["shader"] == "unlitgeneric" or alpha is None else alpha
                shader = nodes.add(shader, nodes.emission(colour, shine))
            if alpha is not None and source["alpha"] != "solid":
                seen = nodes.math("GREATER_THAN", alpha, 0.5) if source["alpha"] == "cut" else alpha
                shader = nodes.mix(seen, nodes.clear(), shader)
        if not source["two"] and source["alpha"] != "add":
            # The game draws one side of a face: the camera looks through the
            # back of it, light does not.
            back = nodes.math("MULTIPLY", nodes.out("ShaderNodeNewGeometry", "Backfacing"), nodes.camera_ray())
            shader = nodes.mix(back, shader, nodes.clear())
        nodes.finish(shader)
        return material

    def _colour(self, pack, source, nodes):
        """(the colour, its alpha): a socket or a plain value each."""
        base = self.picture(pack, source["base"])
        if base is None:
            flat = source["flat"] or SOLID_FLAT
            return (*flat, 1.0), None
        first = nodes.image(base)
        colour, alpha = first.outputs["Color"], first.outputs["Alpha"]
        blend = self.picture(pack, source["blend"])
        if blend is not None:
            second = nodes.image(blend)
            amount = nodes.attribute("blend")
            colour = nodes.mix_colour("MIX", amount, colour, second.outputs["Color"])
            alpha = None
        if source["tint"]:
            colour = nodes.mix_colour("MULTIPLY", 1.0, colour, (*_hex(source["tint"]), 1.0))
        return colour, alpha


class Nodes:
    """Short words for the shader nodes in use here."""

    def __init__(self, tree):
        self.tree = tree

    def new(self, kind):
        return self.tree.nodes.new(kind)

    def plug(self, value, socket):
        if hasattr(value, "is_output"):
            self.tree.links.new(value, socket)
        else:
            socket.default_value = value

    def out(self, kind, name):
        return self.new(kind).outputs[name]

    def camera_ray(self):
        return self.out("ShaderNodeLightPath", "Is Camera Ray")

    def attribute(self, name):
        node = self.new("ShaderNodeAttribute")
        node.attribute_name = name
        return node.outputs["Fac"]

    def image(self, picture):
        node = self.new("ShaderNodeTexImage")
        node.image = picture
        return node

    def math(self, operation, one, two):
        node = self.new("ShaderNodeMath")
        node.operation = operation
        self.plug(one, node.inputs[0])
        self.plug(two, node.inputs[1])
        return node.outputs[0]

    def mix_colour(self, how, amount, one, two):
        node = self.new("ShaderNodeMixRGB")
        node.blend_type = how
        self.plug(amount, node.inputs[0])
        self.plug(one, node.inputs[1])
        self.plug(two, node.inputs[2])
        return node.outputs[0]

    def principled(self, colour, roughness):
        node = self.new("ShaderNodeBsdfPrincipled")
        self.plug(colour, node.inputs["Base Color"])
        node.inputs["Roughness"].default_value = roughness
        node.inputs["Specular IOR Level"].default_value = 0.3
        return node.outputs[0]

    def emission(self, colour, strength):
        node = self.new("ShaderNodeEmission")
        self.plug(colour, node.inputs["Color"])
        self.plug(strength, node.inputs["Strength"])
        return node.outputs[0]

    def clear(self):
        return self.new("ShaderNodeBsdfTransparent").outputs[0]

    def mix(self, amount, one, two):
        node = self.new("ShaderNodeMixShader")
        self.plug(amount, node.inputs[0])
        self.tree.links.new(one, node.inputs[1])
        self.tree.links.new(two, node.inputs[2])
        return node.outputs[0]

    def add(self, one, two):
        node = self.new("ShaderNodeAddShader")
        self.tree.links.new(one, node.inputs[0])
        self.tree.links.new(two, node.inputs[1])
        return node.outputs[0]

    def finish(self, shader):
        node = self.new("ShaderNodeOutputMaterial")
        self.tree.links.new(shader, node.inputs["Surface"])
