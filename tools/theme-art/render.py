"""Renders one theme's scene in Blender (the bpy wheel): every view, layer by
layer, one pass a light, into <out>/<view>/<layer>.npz for the mixing.

  THEME_PACKS=... python render.py skull-island --views page,banner --out passes
  ... --quick    a third of the size and few samples, to look at the camera

A scene is scenes/<slug with _>.py with VIEWS and build(stage).
"""

import argparse
import os
import sys
import time

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import OpenEXR  # noqa: E402

import scenes  # noqa: E402
from stage import Stage  # noqa: E402

SAMPLES = 160
QUICK = 24


def settings(scene, size, samples):
    scene.render.engine = "CYCLES"
    scene.render.resolution_x, scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.use_persistent_data = True
    scene.view_settings.view_transform = "Raw"
    cycles = scene.cycles
    cycles.device = "CPU"
    cycles.samples = samples
    cycles.use_adaptive_sampling = True
    cycles.adaptive_threshold = 0.02
    cycles.use_denoising = False
    cycles.max_bounces, cycles.diffuse_bounces = 6, 3
    cycles.glossy_bounces, cycles.transparent_max_bounces = 2, 24
    cycles.caustics_reflective = cycles.caustics_refractive = False
    cycles.sample_clamp_indirect = 6.0
    layer = scene.view_layers[0]
    layer.use_pass_z = True
    layer.cycles.denoising_store_passes = True


def outputs(scene, groups, path):
    """Every light's pass, cleaned of noise, into one EXR file."""
    scene.use_nodes = True
    tree = scene.node_tree
    tree.nodes.clear()
    source = tree.nodes.new("CompositorNodeRLayers")
    target = tree.nodes.new("CompositorNodeOutputFile")
    target.format.file_format = "OPEN_EXR_MULTILAYER"
    target.format.color_depth = "16"
    target.base_path = path
    target.layer_slots.clear()

    def keep(name, socket):
        target.layer_slots.new(name)
        tree.links.new(socket, target.inputs[name])

    for group in groups:
        clean = tree.nodes.new("CompositorNodeDenoise")
        clean.prefilter = "FAST"
        tree.links.new(source.outputs[f"Combined_{group}"], clean.inputs["Image"])
        tree.links.new(source.outputs["Denoising Normal"], clean.inputs["Normal"])
        tree.links.new(source.outputs["Denoising Albedo"], clean.inputs["Albedo"])
        keep(group, clean.outputs[0])
    keep("whole", source.outputs["Image"])
    keep("depth", source.outputs["Depth"])


def read(path, groups):
    """{"alpha", "depth", a light: its picture} from the EXR file."""
    with OpenEXR.File(path, separate_channels=True) as handle:
        channels = {name.lower(): channel.pixels for name, channel in handle.channels().items()}

    def find(layer, *ends):
        for end in ends:
            for name, pixels in channels.items():
                if name in (f"{layer}.{end}", f"{layer}.combined.{end}"):
                    return pixels.astype(np.float16)
        raise KeyError(f"{layer} {ends} not in {sorted(channels)}")

    out = {group: np.stack([find(group.lower(), c) for c in "rgb"], -1) for group in groups}
    out["alpha"] = find("whole", "a")
    out["depth"] = np.minimum(find("depth", "v", "r", "z", "x").astype(np.float32) * 100, 6e4).astype(np.float16)
    return out


def cut(passes):
    """Only the part of the picture that holds something."""
    rows, columns = np.where(passes["alpha"] > 0.002)
    height, width = passes["alpha"].shape
    if not len(rows):
        return None
    top, bottom, left, right = rows.min(), rows.max() + 1, columns.min(), columns.max() + 1
    out = {key: value[top:bottom, left:right] for key, value in passes.items()}
    out["frame"] = np.array([left, top, width, height])
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("scene")
    parser.add_argument("--views", default="")
    parser.add_argument("--out", default="passes")
    parser.add_argument("--quick", action="store_true")
    parser.add_argument("--samples", type=int, default=SAMPLES)
    args = parser.parse_args()
    theme = scenes.load(args.scene)
    started = time.time()
    stage = Stage()
    theme.build(stage)
    print(f"built in {time.time() - started:.0f} s: {', '.join(stage.layers)}; lights {', '.join(stage.groups)}")
    for name in [view for view in args.views.split(",") if view] or theme.VIEWS:
        view = scenes.view(theme, name, stage.layers)
        size = [max(8, round(side * (0.3 if args.quick else 1))) for side in view["size"]]
        settings(stage.scene, size, QUICK if args.quick else args.samples)
        stage.camera(view, view["over"])
        folder = os.path.join(args.out, name)
        os.makedirs(folder, exist_ok=True)
        for layer in view["layers"]:
            started = time.time()
            # "behind": the view's layers are the same thing at other moments, so
            # each is alone with what is named here.
            shown = [layer, *view["behind"]] if "behind" in view else view["layers"]
            stage.only(layer, shown)
            path = os.path.abspath(os.path.join(folder, f"{layer}-"))
            outputs(stage.scene, stage.groups, path)
            bpy.ops.render.render(scene=stage.scene.name)
            written = next(os.path.join(folder, f) for f in os.listdir(folder) if f.startswith(f"{layer}-") and f.endswith(".exr"))
            passes = cut(read(written, stage.groups))
            os.remove(written)
            if passes is not None:
                np.savez_compressed(os.path.join(folder, f"{layer}.npz"), **passes)
            print(f"{name}/{layer}: {size[0]}x{size[1]}, {time.time() - started:.0f} s", flush=True)


if __name__ == "__main__":
    main()
