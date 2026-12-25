// The prop of a TF2 taunt: the guitar, the scooter, the barrel he hides in
// (tools/tf-assets taunt_props.py makes the files). Most hang on bones of the
// class that the taunt's clip moves, as a weapon does; the others play a scene
// of their own beside him, which is a clip in their file. Valve hides a part
// by leaving it under the floor or throwing it far off, so nothing below the
// floor is drawn.

import type * as Three from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

import type { TeamId } from "./team";
import { eachMesh, materialsOf } from "./tree";

/** Marks a mesh of the prop of his taunt. */
export const PROP_MARK = "stageProp";

/** How far under the floor a prop still shows: a wheel rests on it. */
const BELOW_FLOOR = 0.01;

/** The layer of what the camera does not see. */
const UNSEEN_LAYER = 1;

/** What the loader hands over of a model; a plain item needs its scene only. */
export interface LoadedModel
	extends Partial<Pick<GLTF, "animations" | "parser">> {
	scene: Three.Object3D;
}

export interface TauntProp {
	/** The moves of its own scene; none for one that hangs on his bones. */
	moves: readonly Three.KeyframeTrack[];
	/** The second of the clip in which he takes the prop's place (the Yeti
	 * smashes, then he stands there); 0 for a prop that is there with him. */
	swap: number;
}

/** The materials of a team, by the number each mesh notes (`skinref`), as the
 * file lists them: one row a team. */
function teamRow(gltf: LoadedModel, team: TeamId): readonly number[] {
	const rows = gltf.parser?.json.extras?.skins as number[][] | undefined;
	return (team === "blu" ? rows?.[1] : undefined) ?? [];
}

/** Marks a loaded prop's meshes and puts them in the team's colours. */
export async function readyProp(
	THREE: typeof Three,
	gltf: LoadedModel,
	team: TeamId
): Promise<TauntProp> {
	const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), BELOW_FLOOR);
	const row = teamRow(gltf, team);
	const meshes: Three.Mesh[] = [];
	eachMesh(gltf.scene, (mesh) => meshes.push(mesh));
	await Promise.all(
		meshes.map(async (mesh) => {
			const index = row[mesh.geometry.userData.skinref as number];
			if (index !== undefined) {
				mesh.material = await gltf.parser?.getDependency("material", index);
			}
			for (const material of materialsOf(mesh)) {
				material.clippingPlanes = [floor];
			}
			mesh.frustumCulled = false;
			mesh.userData[PROP_MARK] = true;
		})
	);
	return {
		moves: gltf.animations?.[0]?.tracks ?? [],
		swap: Number(gltf.parser?.json.extras?.swap ?? 0),
	};
}

/** Shows or puts away the prop of his taunt. */
export function showProp(root: Three.Object3D, show: boolean) {
	eachMesh(root, (mesh) => {
		if (mesh.userData[PROP_MARK]) {
			mesh.visible = show;
		}
	});
}

/** Draws the prop alone, him without it, or both (null). The meshes stay
 * visible: which body groups show is told by that. */
export function drawPropAlone(root: Three.Object3D, alone: boolean | null) {
	eachMesh(root, (mesh) => {
		const isProp = Boolean(mesh.userData[PROP_MARK]);
		mesh.layers.set(alone === null || isProp === alone ? 0 : UNSEEN_LAYER);
	});
}
