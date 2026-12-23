// The MvM Cash Trolley (titan#1625), the biggest of the MvM Cash Packs: a
// flatbed trolley with a wall of cash, bundle on bundle, and more heaped on
// top. The cash is TF2's own small pickup, as in cash-piles-scene.js. The game
// has no trolley of its own, so that is built here, in the wheelbarrow's
// red paint, grey tube and dark rubber.
import {
	Box3,
	BoxGeometry,
	CatmullRomCurve3,
	CylinderGeometry,
	Group,
	Mesh,
	MeshStandardMaterial,
	TubeGeometry,
	Vector3,
} from "three";
import { cash, heap, pack, put } from "./cash-piles-scene.js";
import { noise } from "./item-art-stage.js";

const paint = (color, metalness = 0) =>
	new MeshStandardMaterial({ color, metalness, roughness: 0.72 });
const RED = paint(0x7d_1f_1a);
const TUBE = paint(0x6b_5f_58, 0.3);
const RUBBER = paint(0x26_24_24);
const HUB = paint(0x9a_92_88, 0.3);
const WOOD = [paint(0x8a_62_3f), paint(0x7c_56_37), paint(0x94_6b_47)];

/** Height of the deck's top over the floor, its size, and a wheel's radius. */
const DECK = 0.42;
const LONG = 2.3;
const WIDE = 1.26;
const WHEEL = 0.17;

const box = (w, h, d, material, at) => {
	const mesh = new Mesh(new BoxGeometry(w, h, d), material);
	mesh.position.set(...at);
	return mesh;
};

const roller = (radius, width, material, at) => {
	const mesh = new Mesh(
		new CylinderGeometry(radius, radius, width, 40),
		material
	);
	mesh.rotation.x = Math.PI / 2;
	mesh.position.set(...at);
	return mesh;
};

/** One wheel in its fork under the deck. */
function wheel(x, z) {
	const group = new Group();
	group.add(
		roller(WHEEL, 0.1, RUBBER, [0, WHEEL, 0]),
		roller(WHEEL * 0.55, 0.112, HUB, [0, WHEEL, 0]),
		roller(0.03, 0.18, TUBE, [0, WHEEL, 0]),
		box(0.09, 0.24, 0.02, TUBE, [0, WHEEL + 0.08, 0.075]),
		box(0.09, 0.24, 0.02, TUBE, [0, WHEEL + 0.08, -0.075]),
		box(0.2, 0.03, 0.2, TUBE, [0, DECK - 0.12, 0])
	);
	group.position.set(x, 0, z);
	return group;
}

/** A bent tube through `points`; each corner is given as two close points. */
const tube = (points, radius) =>
	new Mesh(
		new TubeGeometry(
			new CatmullRomCurve3(
				points.map((p) => new Vector3(...p)),
				false,
				"catmullrom",
				0.18
			),
			160,
			radius,
			16
		),
		TUBE
	);

/** The empty trolley, its push handle at the right end. */
function trolley() {
	const group = new Group();
	const planks = 5;
	const plank = (WIDE - 0.1) / planks;
	for (let i = 0; i < planks; i += 1) {
		group.add(
			box(LONG - 0.08, 0.05, plank - 0.012, WOOD[i % WOOD.length], [
				0,
				DECK - 0.025,
				(i - (planks - 1) / 2) * plank,
			])
		);
	}
	// The steel frame round the planks.
	for (const side of [-1, 1]) {
		group.add(
			box(LONG, 0.12, 0.05, RED, [0, DECK - 0.05, (side * WIDE) / 2]),
			box(0.05, 0.12, WIDE, RED, [(side * LONG) / 2, DECK - 0.05, 0])
		);
		for (const end of [-1, 1]) {
			group.add(wheel(end * (LONG / 2 - 0.28), side * (WIDE / 2 - 0.14)));
		}
	}
	const x = LONG / 2 - 0.03;
	const z = WIDE / 2 - 0.09;
	const top = 1.5;
	const lean = 0.34;
	group.add(
		tube(
			[
				[x, DECK - 0.04, -z],
				[x + 0.02, DECK + 0.3, -z],
				[x + lean, top - 0.1, -z],
				[x + lean + 0.03, top, -z + 0.1],
				[x + lean + 0.03, top, z - 0.1],
				[x + lean, top - 0.1, z],
				[x + 0.02, DECK + 0.3, z],
				[x, DECK - 0.04, z],
			],
			0.04
		),
		tube(
			[
				[x + 0.17, 0.95, -z],
				[x + 0.17, 0.95, z],
			],
			0.028
		)
	);
	return group;
}

/** Bundles side by side in full layers; the ones nobody can see are left out. */
function wall(piece, { columns, layers, rows, seed }) {
	const size = new Box3().setFromObject(piece).getSize(new Vector3());
	const rand = noise(seed);
	const jitter = (most) => (rand() - 0.5) * most;
	const step = [size.x * 0.94, size.y * 0.9, size.z * 0.94];
	const pile = new Group();
	for (let y = 0; y < layers; y += 1) {
		for (let x = 0; x < columns; x += 1) {
			for (let z = 0; z < rows; z += 1) {
				const inside =
					y < layers - 1 && x > 0 && x < columns - 1 && z > 0 && z < rows - 1;
				if (inside) {
					continue;
				}
				pile.add(
					put(
						piece,
						[
							(x - (columns - 1) / 2) * step[0] + jitter(0.03),
							y * step[1],
							(z - (rows - 1) / 2) * step[2] + jitter(0.03),
						],
						[0, jitter(0.16) + (rand() > 0.5 ? Math.PI : 0), 0]
					)
				);
			}
		}
	}
	return { height: layers * step[1], pile };
}

export const mvmCashTrolley = pack(
	async () => {
		const small = await cash("small", 0.36, true);
		const size = new Box3().setFromObject(small).getSize(new Vector3());
		const { height, pile } = wall(small, {
			columns: Math.floor((LONG - 0.1) / (size.x * 0.94)),
			layers: Math.ceil(0.95 / (size.y * 0.9)),
			rows: Math.floor((WIDE - 0.04) / (size.z * 0.94)),
			seed: 1625,
		});
		pile.position.y = DECK;
		const top = heap(small, {
			count: 60,
			layers: 5,
			rise: 0.13,
			rx: 0.78,
			rz: 0.36,
			seed: 1626,
		});
		top.position.y = DECK + height - 0.03;
		const group = new Group();
		group.add(
			trolley(),
			pile,
			top,
			put(small, [-0.95, 0, 1.02], [0, 0.4, 0]),
			put(small, [-0.55, 0, 1.12], [0, -0.3, 0]),
			put(small, [-0.76, 0.15, 1.06], [0, 0.9, 0])
		);
		return group;
	},
	{ fit: 0.95, pose: { x: 0.36, y: -0.5, z: 0 } }
);
