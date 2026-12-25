// A thing the merc wears on his back: any TF2 model, hung on his class
// model's "flag" attachment, where the game puts the Intelligence and
// titan.tf's Backblings (game/tf/.../titan-effects/backbling.sp). It rides
// that bone, so it moves with every pose, clip and jump.

import type * as Three from "three";

import type { Vec3 } from "./camera";
import { ITEM_MARK } from "./dress";
import { paintItem } from "./materials";
import { disposeTree, eachBone, eachMesh, materialsOf } from "./tree";

/** A paint over the whole model, as the game's render colour does it. */
export interface BackPaint {
	/** As 0xRRGGBB. More than one: it runs through them, and back to the
	 * first. */
	colors: readonly number[];
	/** Of one loop through them all. */
	seconds: number;
}

export interface BackItem {
	/** Pitch and yaw in degrees, turned as the game does it (AngleMatrix). */
	angles: readonly [pitch: number, yaw: number];
	paint?: BackPaint;
	/** In game units on the attachment: x is his left, y is down, z is away
	 * from his back. */
	position: Vec3;
	/** Of the model's own size. */
	scale: number;
	/** A turn of the model itself, as x, y, z, w, before the angles: some
	 * lie down at rest, and the game's animation of them stands them up. */
	turn?: readonly [number, number, number, number];
	/** Where its GLB is, as tools/tf-assets (mdl_glb.py) makes them. */
	url: string;
}

export interface WornBack {
	/** Runs a paint of more than one colour; seconds since the stage
	 * started. */
	shine: (seconds: number) => void;
	takeOff: () => void;
}

/** An attachment as the converter writes it: a bone, and the place on it as
 * the first three rows of a matrix, in game units. */
interface Attachment {
	bone: string;
	local: readonly number[];
	name: string;
}

/** Marks a mesh of the thing on his back: it hangs, so he never stands on
 * it. */
export const BACK_MARK = "stageBack";

const FLAG = "flag";
/** The converted models are in metres. */
const UNIT = 0.0254;

/** The place on his back, as an object on its bone; null without one. */
function flagOf(
	THREE: typeof Three,
	merc: Three.Object3D
): Three.Object3D | null {
	const all = merc.userData.attachments as readonly Attachment[] | undefined;
	const flag = all?.find(({ name }) => name === FLAG);
	const bone = flag && merc.getObjectByName(flag.bone);
	if (!(bone && flag.local.length === 12)) {
		return null;
	}
	const place = new THREE.Object3D();
	new THREE.Matrix4()
		.fromArray([...flag.local, 0, 0, 0, 1])
		.transpose()
		.decompose(place.position, place.quaternion, place.scale);
	bone.add(place);
	return place;
}

/** The colour `seconds` into the loop, plain steps between neighbours. */
export function backPaintAt(
	THREE: typeof Three,
	{ colors, seconds: loop }: BackPaint,
	seconds: number
): Three.Color {
	const count = colors.length;
	const at = count > 1 && loop > 0 ? ((seconds / loop) % 1) * count : 0;
	const from = colors[Math.floor(at) % count] ?? 0xff_ff_ff;
	const to = colors[(Math.floor(at) + 1) % count] ?? from;
	const part = at % 1;
	const channel = (shift: number) => {
		const a = Math.floor(from / 2 ** shift) % 256;
		const b = Math.floor(to / 2 ** shift) % 256;
		return (a + (b - a) * part) / 255;
	};
	return new THREE.Color().setRGB(
		channel(16),
		channel(8),
		channel(0),
		THREE.SRGBColorSpace
	);
}

/** The game shows choice 0 of every body group: a Gargoyle has four mouths. */
function showFirstChoices(prop: Three.Object3D) {
	const others: Three.Object3D[] = [];
	prop.traverse((part) => {
		if (Number(part.userData.choice ?? 0) > 0) {
			others.push(part);
		}
	});
	for (const part of others) {
		part.removeFromParent();
	}
}

/** Lays a paint over every material's own colour. */
function painter(THREE: typeof Three, prop: Three.Object3D, paint: BackPaint) {
	const coats = new Map<Three.MeshStandardMaterial, Three.Color>();
	eachMesh(prop, (mesh) => {
		for (const material of materialsOf(mesh)) {
			const standard = material as Three.MeshStandardMaterial;
			if (standard.color) {
				coats.set(standard, standard.color.clone());
			}
		}
	});
	return (seconds: number) => {
		const tint = backPaintAt(THREE, paint, seconds);
		for (const [material, own] of coats) {
			material.color.copy(own).multiply(tint);
		}
	};
}

/**
 * Hangs a model on the merc's back (`noteRestPose` and `attachments` first).
 * Null when his model has no place for it, as a robot's, or when it does not
 * load: he then stands there without.
 */
export async function wearBack(
	THREE: typeof Three,
	load: (url: string) => Promise<{ scene: Three.Object3D }>,
	merc: Three.Object3D,
	{ angles: [pitch, yaw], paint, position, scale, turn, url }: BackItem
): Promise<WornBack | null> {
	const prop = await load(url).then(
		({ scene }) => scene,
		() => null
	);
	const place = prop && flagOf(THREE, merc);
	if (!(prop && place)) {
		return null;
	}
	showFirstChoices(prop);
	paintItem(THREE, prop);
	eachMesh(prop, (mesh) => {
		mesh.userData[ITEM_MARK] = true;
		mesh.userData[BACK_MARK] = true;
	});
	// A sword's bone is named as the one in his hand: his clips move that.
	eachBone(prop, (bone) => {
		bone.name = "";
	});
	prop.position.set(...position);
	prop.rotation.set(
		0,
		THREE.MathUtils.degToRad(pitch),
		THREE.MathUtils.degToRad(yaw),
		"ZYX"
	);
	if (turn) {
		prop.quaternion.multiply(new THREE.Quaternion(...turn));
	}
	prop.scale.setScalar(scale / UNIT);
	place.add(prop);
	const coat = paint && painter(THREE, prop, paint);
	coat?.(0);
	const runs = (paint?.colors.length ?? 0) > 1;
	return {
		shine(seconds) {
			if (runs) {
				coat?.(seconds);
			}
		},
		takeOff() {
			place.removeFromParent();
			disposeTree(THREE, prop);
		},
	};
}
