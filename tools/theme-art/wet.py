"""Hours of rain on the materials of a map."""

from materials import Nodes


def wet(material):
    """Hours of rain: darker, with shine where water runs or stands."""
    tree = material.node_tree
    body = next((node for node in tree.nodes if node.type == "BSDF_PRINCIPLED"), None)
    if body is None:
        return
    nodes = Nodes(tree)

    def ramp(value, low, high, start, end):
        node = nodes.new("ShaderNodeMapRange")
        nodes.plug(value, node.inputs[0])
        for number, one in enumerate((low, high, start, end), 1):
            node.inputs[number].default_value = one
        return node.outputs[0]

    def cloud(stretch, size):
        shape = nodes.new("ShaderNodeVectorMath")
        shape.operation = "MULTIPLY"
        nodes.plug(nodes.out("ShaderNodeNewGeometry", "Position"), shape.inputs[0])
        shape.inputs[1].default_value = stretch
        node = nodes.new("ShaderNodeTexNoise")
        nodes.plug(shape.outputs[0], node.inputs["Vector"])
        node.inputs["Scale"].default_value = size
        node.inputs["Detail"].default_value = 4
        return node.outputs["Fac"]

    colour = body.inputs["Base Color"]
    source = colour.links[0].from_socket if colour.links else tuple(colour.default_value)
    # Streaks run down the walls; on the ground they are only patches.
    runs = ramp(cloud((1, 1, 0.07), 1.6), 0.4, 0.62, 0, 1)
    dark = nodes.mix_colour("MIX", runs, (0.42, 0.44, 0.47, 1), (0.74, 0.76, 0.78, 1))
    nodes.plug(nodes.mix_colour("MULTIPLY", 1.0, source, dark), colour)
    nodes.plug(ramp(runs, 0, 1, 0.24, 0.6), body.inputs["Roughness"])
    split = nodes.new("ShaderNodeSeparateXYZ")
    nodes.plug(nodes.out("ShaderNodeNewGeometry", "Normal"), split.inputs[0])
    flat = ramp(split.outputs["Z"], 0.8, 0.97, 0, 1)
    pools = ramp(cloud((1, 1, 1), 0.7), 0.46, 0.56, 0, 1)
    nodes.plug(nodes.math("MULTIPLY", flat, pools), body.inputs["Coat Weight"])
    body.inputs["Coat Roughness"].default_value = 0.05
