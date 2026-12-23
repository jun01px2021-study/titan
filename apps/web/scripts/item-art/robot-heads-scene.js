// The robot heads kept in Mann vs. Machine (titan#1718): each picture is the
// game's own model of that head, the one lying on the ground in game, as
// titan.tf serves it converted by tools/tf-assets/mdl_glb.py. In BLU colours,
// like the robots. A giant's head fills more of the frame than a normal one.
import {
	ROBOT_HEAD_LOOKS,
	ROBOT_HEAD_MODEL_DIR,
} from "@hype/contracts/robot-heads";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { pack } from "./cash-piles-scene.js";

/** The skin table's row of the BLU team; a model with one row has one look. */
const BLU = 1;

/** Seen from the front and a little above, like the shop's other items. */
const FACING = { x: 0.12, y: -0.5, z: 0 };

/** The Engineer robot's dome lies on its back in its file: stood up here. */
const POSES = {
	"models__bots__bot_worker__bot_worker_head_gib.glb": {
		x: -0.95,
		y: -0.25,
		z: 1.05,
	},
};

/** The head with its BLU materials, never culled on stale bounds. */
async function loadHead(file) {
	const gltf = await new GLTFLoader().loadAsync(
		`/remote/titan.tf${ROBOT_HEAD_MODEL_DIR}${file}`
	);
	const skins = gltf.parser.json.extras?.skins ?? [];
	const row = skins[Math.min(BLU, skins.length - 1)] ?? [];
	const meshes = [];
	gltf.scene.traverse((o) => {
		if (o.isMesh) {
			meshes.push(o);
		}
	});
	await Promise.all(
		meshes.map(async (mesh) => {
			mesh.frustumCulled = false;
			const index = row[mesh.geometry.userData.skinref];
			if (index !== undefined) {
				mesh.material = await gltf.parser.getDependency("material", index);
			}
		})
	);
	return gltf.scene;
}

/** One item per head picture, by the picture's name. */
export const robotHeads = Object.fromEntries(
	ROBOT_HEAD_LOOKS.map(({ giant, model, name }) => [
		name,
		pack(() => loadHead(model), {
			// Above 0.86 the camera's perspective cuts the chins off.
			fit: giant ? 0.86 : 0.68,
			pose: POSES[model] ?? FACING,
		}),
	])
);
