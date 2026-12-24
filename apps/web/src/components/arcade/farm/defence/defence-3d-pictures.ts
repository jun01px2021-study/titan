/**
 * Farm defence in 3D: the belt's pictures of the crops, taken with the field's
 * own renderer before the map is in the scene.
 */
import {
	DEFENCE_CROP_IDS,
	type DefenceCropId,
} from "@hype/contracts/farm-defence-rules";
import type * as Three from "three";

export type CropPictures = Readonly<Partial<Record<DefenceCropId, string>>>;

/** Pixels, both ways. */
const PICTURE = 224;

/** Takes a picture of each crop alone, as object URLs the caller lets go of. */
export async function takeCropPictures(
	THREE: typeof Three,
	{
		canvas,
		crops,
		hemi,
		renderer,
		scene,
		sun,
	}: {
		canvas: HTMLCanvasElement;
		crops: { alone: (id: DefenceCropId | null) => void };
		hemi: Three.HemisphereLight;
		renderer: Three.WebGLRenderer;
		scene: Three.Scene;
		sun: Three.DirectionalLight;
	}
): Promise<CropPictures> {
	const lens = new THREE.PerspectiveCamera(22, 1, 0.1, 30);
	lens.position.set(1.5, 1.75, 3.3);
	lens.lookAt(0, 0.46, 0);
	renderer.setPixelRatio(1);
	renderer.setSize(PICTURE, PICTURE, false);
	renderer.toneMappingExposure = 1.35;
	hemi.intensity = 1.6;
	sun.intensity = 2.2;
	sun.position.set(3, 6, 4);
	const copies = DEFENCE_CROP_IDS.map((id) => {
		crops.alone(id);
		renderer.render(scene, lens);
		const copy = document.createElement("canvas");
		copy.width = PICTURE;
		copy.height = PICTURE;
		copy.getContext("2d")?.drawImage(canvas, 0, 0);
		return { copy, id };
	});
	crops.alone(null);
	const taken: Partial<Record<DefenceCropId, string>> = {};
	await Promise.all(
		copies.map(async ({ copy, id }) => {
			const blob = await new Promise<Blob | null>((done) => {
				copy.toBlob(done, "image/webp", 0.9);
			});
			if (blob) {
				taken[id] = URL.createObjectURL(blob);
			}
		})
	);
	return taken;
}
