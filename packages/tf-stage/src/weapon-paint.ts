// War paints and weapon skins on the weapon in a merc's hands. The converted
// models carry the plain weapon; the paint of one is laid together in the
// browser from TF2's recipe (paint-plan.ts, paint-layers.ts) and takes the
// place of the weapon's own picture, as in the game.

import type * as Three from "three";

import { fetchJsonOnce, paintTextureUrl, paintUrl } from "./assets";
import type { PaintPick } from "./paint-kits";
import { layPaint } from "./paint-layers";
import { paintLayers, paintPictures, paintSchema } from "./paint-plan";
import type { TeamId } from "./team";
import { eachMesh, materialsOf } from "./tree";

/** A picture's numbers as they are in the file. */
async function loadPicture(url: string): Promise<ImageBitmap> {
	const answer = await fetch(url);
	if (!answer.ok) {
		throw new Error(`${url}: ${answer.status}`);
	}
	return createImageBitmap(await answer.blob(), {
		colorSpaceConversion: "none",
		premultiplyAlpha: "none",
	});
}

async function paintedPicture(
	base: string,
	pick: PaintPick,
	team: TeamId
): Promise<HTMLCanvasElement | null> {
	const raw = await fetchJsonOnce<unknown>(paintUrl(base, pick.kit));
	const layer = paintLayers(paintSchema.parse(raw), pick, team);
	if (!layer) {
		return null;
	}
	const pictures = new Map(
		await Promise.all(
			paintPictures(layer).map(
				async (path) =>
					[path, await loadPicture(paintTextureUrl(base, path))] as const
			)
		)
	);
	try {
		return layPaint(layer, pictures);
	} finally {
		for (const picture of pictures.values()) {
			picture.close();
		}
	}
}

/** Puts the picture on a weapon in place of its own. */
export function coverWeapon(root: Three.Object3D, picture: Three.Texture) {
	eachMesh(root, (mesh) => {
		for (const material of materialsOf(mesh)) {
			const standard = material as Three.MeshStandardMaterial;
			standard.map?.dispose();
			standard.map = picture.clone();
			standard.color.set(0xff_ff_ff);
			// The paint covers the whole weapon; nothing of it is see-through.
			standard.alphaTest = 0;
			standard.transparent = false;
			standard.depthWrite = true;
			standard.needsUpdate = true;
		}
	});
}

/**
 * Lays a weapon's paint and answers the step that puts it on, or null when
 * there is none, it does not go on the weapon or could not be laid (the weapon
 * stays plain then).
 */
export async function paintFor(
	THREE: typeof Three,
	base: string,
	pick: PaintPick | undefined,
	team: TeamId
): Promise<((root: Three.Object3D) => void) | null> {
	if (!pick) {
		return null;
	}
	try {
		const canvas = await paintedPicture(base, pick, team);
		if (!canvas) {
			return null;
		}
		const picture = new THREE.CanvasTexture(canvas);
		picture.colorSpace = THREE.SRGBColorSpace;
		// As glTF lays its textures: not flipped, repeating.
		picture.flipY = false;
		picture.wrapS = THREE.RepeatWrapping;
		picture.wrapT = THREE.RepeatWrapping;
		return (root) => coverWeapon(root, picture);
	} catch {
		return null;
	}
}
