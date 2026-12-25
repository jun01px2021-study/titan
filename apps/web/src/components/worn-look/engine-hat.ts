// A mini hat (#1998) on a pet or a building, and a pet alone (#2037), for the
// worn look viewer (engine.ts, which loads this file only for these). They are
// the game's own models as TF2's files on titan.tf have them (/assets/tf): most
// lie on their back, are packed with meshopt, and have other notes on their
// materials than the class models. A pet's file (pet_models.py) already stands.
import {
	Box3,
	Color,
	DataTexture,
	Group,
	type MeshStandardMaterial,
	Object3D,
	SRGBColorSpace,
	Vector3,
} from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { figureLoader } from "./engine-loader";
import { isMesh, type Owned, prepare } from "./engine-materials";
import { placeHat } from "./hat-place";
import type { WornModels } from "./look";

/** What those files note on a material. */
interface FileNotes {
	/** How its alpha is drawn; none is solid. */
	rn_alpha?: string;
	/** Its alpha says where the tint goes, not what is see-through. */
	rn_mask?: unknown;
	/** "#rrggbb" */
	rn_tint?: string;
}

function whitePixel(): DataTexture {
	const texture = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
	texture.colorSpace = SRGBColorSpace;
	texture.needsUpdate = true;
	return texture;
}

/** The file's notes as the ones the viewer's own shading reads. */
function readNotes(material: MeshStandardMaterial): void {
	const { rn_alpha, rn_mask, rn_tint } = material.userData as FileNotes;
	material.transparent = !rn_mask && rn_alpha === "blend";
	if (!rn_mask && rn_alpha === "test") {
		material.alphaTest = 0.5;
	}
	const { b, g, r } = material.color
		.clone()
		.multiply(new Color(rn_tint ?? "#ffffff"))
		.getRGB({ b: 1, g: 1, r: 1 }, SRGBColorSpace);
	material.userData.kv = {
		$blendtintbybasealpha: "1",
		$color2: `[${[r, g, b].map((part) => part.toFixed(4)).join(" ")}]`,
		$halflambert: "1",
	};
	// Only a tint and no picture: the shading tints a picture.
	material.map ??= whitePixel();
}

/** What stands most of these models on their feet: a turn around x. */
const ON_ITS_BACK = Math.PI / 2;

/** The model on its feet, facing the viewer. */
async function standUp(
	gltf: GLTF,
	owned: Owned,
	{ skin, wash }: Omit<NonNullable<WornModels["pet"]>, "scale"> = { skin: 1 },
	upright = ON_ITS_BACK
): Promise<Group> {
	const materials = new Set<MeshStandardMaterial>();
	gltf.scene.traverse((o) => {
		if (isMesh(o)) {
			materials.add(o.material as MeshStandardMaterial);
		}
	});
	for (const material of materials) {
		// Some of them have the class models' notes already.
		if (!material.userData.kv) {
			readNotes(material);
		}
	}
	await prepare(gltf, skin, {}, undefined, owned, wash);
	gltf.scene.rotation.x = upright;
	const stood = new Group().add(gltf.scene);
	stood.updateMatrixWorld(true);
	return stood;
}

/** The box around every point of a model that is not above `top`. */
function boxOf(model: Object3D, top = Number.POSITIVE_INFINITY): Box3 {
	const box = new Box3();
	const point = new Vector3();
	model.traverse((o) => {
		if (!isMesh(o)) {
			return;
		}
		const { count } = o.geometry.getAttribute("position");
		for (let i = 0; i < count; i += 1) {
			o.getVertexPosition(i, point).applyMatrix4(o.matrixWorld);
			if (point.y <= top) {
				box.expandByPoint(point);
			}
		}
	});
	return box;
}

/**
 * The stand with the hat on it, turning around the stand's own middle. An
 * Unusual hat's effect plays at `anchor`, the middle of the hat, at the size
 * it has in the game.
 */
export async function loadHatFigure(
	{ fit, stand, url }: NonNullable<WornModels["hat"]>,
	standUrl: string,
	owned: Owned
): Promise<{ anchor: Object3D; group: Group; player: GLTF }> {
	const loader = figureLoader().setMeshoptDecoder(MeshoptDecoder);
	const [player, worn] = await Promise.all([
		loader.loadAsync(standUrl),
		loader.loadAsync(url),
	]);
	const [under, hat] = await Promise.all([
		standUp(player, owned),
		standUp(worn, owned),
	]);
	const whole = boxOf(hat);
	const middle = whole.getCenter(new Vector3()).y;
	const low = boxOf(hat, middle).getCenter(new Vector3());
	const { position, scale } = placeHat(
		{
			ahead: low.z,
			base: whole.min.y,
			height: whole.max.y - whole.min.y,
			side: low.x,
		},
		fit,
		stand
	);
	hat.position.set(...position);
	hat.scale.setScalar(scale);
	const anchor = new Object3D();
	anchor.position
		.set(low.x, middle, low.z)
		.multiplyScalar(scale)
		.add(hat.position);

	const axis = boxOf(under).getCenter(new Vector3());
	const content = new Group().add(under, hat, anchor);
	content.position.set(-axis.x, 0, -axis.z);
	return { anchor, group: new Group().add(content), player };
}

/**
 * A pet alone, as big as it is in the game, standing on the floor and turning
 * around its own middle. An Unusual pet's effect plays at `anchor`, the top of
 * the pet, as the game places it (pets_tf2/title.sp).
 */
export async function loadPetFigure(
	{ scale, ...look }: NonNullable<WornModels["pet"]>,
	url: string,
	owned: Owned
): Promise<{ anchor: Object3D; group: Group; player: GLTF }> {
	const player = await figureLoader()
		.setMeshoptDecoder(MeshoptDecoder)
		.loadAsync(url);
	const pet = await standUp(player, owned, look, 0);
	const box = boxOf(pet);
	const middle = box.getCenter(new Vector3());
	const anchor = new Object3D();
	anchor.position.set(0, (box.max.y - box.min.y) * scale, 0);
	pet.scale.setScalar(scale);
	pet.position.set(-middle.x * scale, -box.min.y * scale, -middle.z * scale);
	return { anchor, group: new Group().add(pet, anchor), player };
}
