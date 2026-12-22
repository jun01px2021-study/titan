// The Bank Note and the bigger MvM Cash Packs (titan#1437), each clearly more
// money than the last, all from TF2's own models as titan.tf serves them (tools/tf-assets),
// with the same cash as the MvM Cash Pack (mvm-cash-pack-scene.js):
//
//   note     one small cash pickup: the Bank Note
//   large    three of the big Mann vs. Machine cash pickups stacked together
//   huge     a milk crate filled to the top with cash
//   jackpot  a wheelbarrow heaped with cash
import { Box3, BufferAttribute, Group, Mesh, Vector3 } from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { noise } from "./item-art-stage.js";
import { cleanModel } from "./mvm-cash-pack-scene.js";

const MODELS = "/remote/titan.tf/assets/tf/models";

async function loadModel(path) {
	const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
	return (await loader.loadAsync(`${MODELS}/${path}.glb`)).scene;
}

/**
 * A pickup as plain meshes standing on y = 0 and centred, `width` wide along
 * its longer floor side, so it can be copied (the model itself is skinned).
 * `flat` lays it on its back first.
 */
function baked(scene, width, flat = false) {
	const group = new Group();
	scene.updateMatrixWorld(true);
	const v = new Vector3();
	scene.traverse((o) => {
		if (!o.isMesh) {
			return;
		}
		const geo = o.geometry.clone();
		const from = geo.getAttribute("position");
		const to = new BufferAttribute(new Float32Array(from.count * 3), 3);
		for (let i = 0; i < from.count; i += 1) {
			o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
			to.setXYZ(i, v.x, v.y, v.z);
		}
		geo.setAttribute("position", to);
		if (flat) {
			geo.rotateX(-Math.PI / 2);
		}
		geo.computeVertexNormals();
		group.add(new Mesh(geo, o.material));
	});
	const box = new Box3().setFromObject(group);
	const size = box.getSize(new Vector3());
	const centre = box.getCenter(new Vector3());
	const scale = width / Math.max(size.x, size.z);
	for (const mesh of group.children) {
		mesh.geometry.translate(-centre.x, -box.min.y, -centre.z);
		mesh.geometry.scale(scale, scale, scale);
	}
	return group;
}

/** A copy of `piece` at [x, y, z], turned by [x, y, z] radians. */
function put(piece, at, turn) {
	const copy = piece.clone();
	copy.position.set(...at);
	copy.rotation.set(...turn);
	return copy;
}

/**
 * `count` copies of `piece` heaped in layers: each layer is a smaller oval
 * (`rx` by `rz` at the bottom), `rise` higher than the last.
 */
function heap(piece, { count, layers, rise, rx, rz, seed }) {
	const pile = new Group();
	const rand = noise(seed);
	const total = (layers * (layers + 1)) / 2;
	for (let layer = 0; layer < layers; layer += 1) {
		const share = (layers - layer) / layers;
		const n = Math.max(1, Math.round((count * (layers - layer)) / total));
		for (let i = 0; i < n; i += 1) {
			const a = i * 2.4 + layer;
			const r = Math.sqrt((i + 0.4) / n) * share;
			pile.add(
				put(
					piece,
					[Math.cos(a) * r * rx, layer * rise, Math.sin(a) * r * rz],
					[(rand() - 0.5) * 0.4, rand() * Math.PI * 2, (rand() - 0.5) * 0.4]
				)
			);
		}
	}
	return pile;
}

/** The cash inside a container, under the heap on top. */
const FILLING = { count: 9, layers: 1, rise: 0, rx: 0.26, rz: 0.2, seed: 4021 };

async function cash(name, width, flat) {
	const scene = await loadModel(`items/currencypack_${name}`);
	cleanModel(scene);
	return baked(scene, width, flat);
}

/** An item whose model is made once its parts are fetched. */
function pack(make, look) {
	let model = null;
	return {
		build: () => model,
		async load() {
			model = await make();
		},
		real: true,
		...look,
	};
}

export const bankNote = pack(() => cash("small", 1, true), {
	fit: 0.84,
	pose: { x: 0.5, y: -0.5, z: 0.08 },
});

export const mvmCashPackLarge = pack(
	async () => {
		const big = await cash("large", 1);
		const group = new Group();
		group.add(
			put(big, [-0.62, 0, -0.12], [0, 0.25, 0]),
			put(big, [0.6, 0, -0.2], [0, -0.35, 0]),
			put(big, [0.02, 0, 0.62], [0, 0.05, 0])
		);
		return group;
	},
	{ fit: 0.88, pose: { x: 0.5, y: -0.4, z: 0 } }
);

export const mvmCashPackHuge = pack(
	async () => {
		const [small, crateModel] = await Promise.all([
			cash("small", 0.44, true),
			loadModel("props_forest/milk_crate"),
		]);
		const crate = baked(crateModel, 1);
		const h = new Box3().setFromObject(crate).max.y;
		const filling = heap(small, FILLING);
		filling.position.y = h * 0.3;
		const pile = heap(small, {
			count: 24,
			layers: 4,
			rise: 0.16,
			rx: 0.3,
			rz: 0.27,
			seed: 4022,
		});
		pile.position.y = h * 0.74;
		const group = new Group();
		group.add(
			crate,
			filling,
			pile,
			put(small, [-0.5, 0, 0.72], [0, 0.35, 0]),
			put(small, [0.08, 0, 0.8], [0, -0.2, 0]),
			put(small, [-0.24, 0.2, 0.75], [0, 1.2, 0])
		);
		return group;
	},
	{ fit: 0.86, pose: { x: 0.45, y: -0.5, z: 0 } }
);

export const mvmCashPackJackpot = pack(
	async () => {
		const [small, barrowModel] = await Promise.all([
			cash("small", 0.36, true),
			loadModel("props_forest/wheelbarrow"),
		]);
		const barrow = baked(barrowModel, 1.8);
		const h = new Box3().setFromObject(barrow).max.y;
		const filling = heap(small, FILLING);
		filling.position.set(-0.32, h * 0.5, 0);
		const pile = heap(small, {
			count: 60,
			layers: 6,
			rise: 0.13,
			rx: 0.36,
			rz: 0.27,
			seed: 4023,
		});
		pile.position.set(-0.32, h * 0.72, 0);
		const group = new Group();
		group.add(
			barrow,
			filling,
			pile,
			put(small, [0.3, 0, 0.62], [0, 0.3, 0]),
			put(small, [0.72, 0, 0.5], [0, -0.35, 0]),
			put(small, [0.5, 0.16, 0.55], [0, 0.9, 0])
		);
		return group;
	},
	{ fit: 0.9, pose: { x: 0.4, y: -0.55, z: 0 } }
);
