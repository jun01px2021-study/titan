/**
 * Things that come into a scene while it is played: their shaders and textures
 * go to the graphics card a little at a time before they first show, not
 * inside the frame that shows them, which would stand still for it.
 */
import type * as Three from "three";

import { runInSlices } from "./idle";
import { texturesOf } from "./tree";

export function createWarmUp(
	THREE: typeof Three,
	renderer: Pick<Three.WebGLRenderer, "compile" | "initTexture">,
	scene: Three.Scene,
	camera: Three.Camera
) {
	const sent = new WeakSet<Three.Texture>();
	let gone = false;
	return {
		dispose() {
			gone = true;
		},
		/** Makes everything under `root` ready, also what is hidden now. With
		 * nothing on show yet (`behind` a loading bar) it goes faster. */
		async warm(root: Three.Object3D, behind = false): Promise<void> {
			if (gone) {
				return;
			}
			// The card makes them on its own time. `compileAsync` waits for that, but
			// throws in a timer when the renderer is closed meanwhile.
			renderer.compile(root, camera, scene);
			const fresh = texturesOf(THREE, root).filter(
				(texture) => !sent.has(texture)
			);
			// One a slice while it plays: much of an upload's time is not in the call.
			await runInSlices(
				fresh.map((texture) => () => {
					if (!gone) {
						sent.add(texture);
						renderer.initTexture(texture);
					}
				}),
				behind ? undefined : 1
			);
		},
	};
}
