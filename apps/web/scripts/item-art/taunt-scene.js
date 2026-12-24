// The custom taunts that are more than a prop (titan#1696): TF2's own class
// model, as titan.tf serves it (tools/tf-assets), caught in one moment of the
// dance. taunt-poses.json holds that moment: the class, the way to its hips and
// the turn of every bone the dance moves, as "bone x y z w" with commas between
// the bones (public/art/taunts has the whole dances).
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { pack } from "./cash-piles-scene.js";
import poses from "./taunt-poses.json";

const CLASSES = "/remote/titan.tf/assets/tf/classes";

async function dancer(slug) {
	const { class: name, hips, turns } = poses[slug];
	const turnOf = new Map(
		turns.split(", ").map((turn) => {
			const [bone, ...xyzw] = turn.split(" ");
			return [bone, xyzw.map(Number)];
		})
	);
	const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
	const { scene } = await loader.loadAsync(`${CLASSES}/${name}.glb`);
	const spare = [];
	scene.traverse((part) => {
		// Choice 0 is what a class wears without an item.
		if (Number(part.userData.choice ?? 0) > 0) {
			spare.push(part);
		}
		if (turnOf.has(part.name)) {
			part.quaternion.set(...turnOf.get(part.name)).normalize();
		}
		if (part.name === "bip_pelvis") {
			part.position.set(...hips);
		}
	});
	for (const part of spare) {
		part.removeFromParent();
	}
	return scene;
}

/** How far each dancer is turned away from the front. */
const TURNED = {
	armpump: -0.35,
	bodyroll: -0.45,
	burpees: -0.35,
	charleston: 0.35,
	dab: -0.2,
	disco: 0.3,
	drums: -0.4,
	fistpump: -0.35,
	guitar: -0.4,
	jacks: -0.2,
	moonwalk: 0.7,
	ninjarun: 0.7,
	twostep: -0.35,
};

/** A dancer who reaches the edge of the picture stands further away. */
const FIT = { charleston: 0.86, drums: 0.84, moonwalk: 0.88, ninjarun: 0.84 };

/** One picture per taunt: "taunt-moonwalk" and so on. */
export const tauntDancers = Object.fromEntries(
	Object.entries(TURNED).map(([slug, y]) => [
		`taunt-${slug}`,
		pack(() => dancer(slug), {
			fit: FIT[slug] ?? 0.92,
			pose: { x: 0.08, y, z: 0 },
		}),
	])
);
