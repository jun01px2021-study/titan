// The Backblings (titan#2021): each picture is the game's own model that the
// player wears on the back, as titan.tf serves it converted by
// tools/tf-assets/mdl_glb.py. A new row in BACKBLINGS has its picture here.
import { BACKBLINGS, backblingModelFile } from "@hype/contracts/backblings";
import { Group, Quaternion } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { pack } from "./cash-piles-scene.js";

/** Seen from the front and a little above, like the shop's other items. */
const FACING = { x: 0.2, y: -0.5, z: 0 };

/** The game's axes (z up, front x) to the stage's (y up, front z). */
const TO_STAGE = new Quaternion(-0.5, -0.5, -0.5, 0.5);

/** What does not fit the usual view, by slug. */
const LOOKS = {
	// Its wide foot is near the camera.
	traffic_cone: { fit: 0.78 },
	lantern: { fit: 0.9 },
	// Nearly flat to the viewer, so the dial can be read.
	wall_clock: { fit: 0.8, pose: { x: 0.08, y: -0.35, z: 0 } },
	// From corner to corner, as TF2's own icons lay a sword.
	great_sword: { fit: 0.92, pose: { x: 0, y: -0.3, z: -0.78 } },
};

async function loadBackbling(backbling) {
	const { scene } = await new GLTFLoader().loadAsync(
		`/remote/titan.tf${backblingModelFile(backbling)}`
	);
	const extra = [];
	scene.traverse((o) => {
		if (o.isMesh) {
			o.frustumCulled = false;
		}
		// The game shows choice 0 of every body group.
		if (Number(o.userData.choice ?? 0) > 0) {
			extra.push(o);
		}
	});
	for (const o of extra) {
		o.removeFromParent();
	}
	const model = new Group().add(scene);
	model.quaternion.copy(TO_STAGE);
	if (backbling.turn) {
		model.quaternion.multiply(new Quaternion(...backbling.turn));
	}
	return new Group().add(model);
}

/** One item per Backbling, by the picture's name. */
export const backblings = Object.fromEntries(
	BACKBLINGS.map((one) => [
		`backbling-${one.slug.replaceAll("_", "-")}`,
		pack(() => loadBackbling(one), {
			fit: 0.84,
			pose: FACING,
			...LOOKS[one.slug],
		}),
	])
);
