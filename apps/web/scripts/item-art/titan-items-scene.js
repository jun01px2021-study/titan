// Consumables that bring something huge (#267, #286, #283), on the shared item
// stage (item-art-stage.js):
//
//   armageddon   a mushroom cloud with a skull in its cap
//   royal-titan  the Heavy under a big gold crown
//   mega-hulk    the Heavy with his fists up and green skin
//   bot-spawner  a steel robot on a red teleporter pad
//
// The Heavy and the robot are TF2 Wiki renders (merc-render.js).
import { CylinderGeometry, Group, Mesh } from "three";
import { crown, disc, ring } from "./event-items-scene.js";
import { greenSkin, place, standing, wikiRender } from "./merc-render.js";
import {
	ball,
	brass,
	paint,
	polygon,
	put,
	RED,
	skull,
	steel,
} from "./text-prop-parts.js";

/** The cloud's cap: x, y, z, radius and which of its paints. */
const CAP = [
	[-1.12, 0.28, 0, 0.44, 1],
	[1.12, 0.28, 0, 0.44, 1],
	[-0.86, 0.72, -0.1, 0.52, 0],
	[0.86, 0.72, -0.1, 0.52, 0],
	[-0.34, 1.02, -0.1, 0.58, 0],
	[0.36, 1.04, -0.1, 0.56, 0],
	[0, 0.5, -0.1, 0.84, 1],
	[-0.66, 0.2, 0.34, 0.42, 1],
	[0.66, 0.2, 0.34, 0.42, 1],
	[-0.22, 0.04, 0.42, 0.38, 2],
	[0.24, 0.04, 0.42, 0.38, 2],
];

/** The stem and the dust at its foot, the same way. */
const STEM = [
	[0, -0.34, 0.06, 0.4, 2],
	[0.05, -0.72, 0.04, 0.36, 3],
	[-0.05, -1.08, 0.06, 0.4, 2],
	[-0.5, -1.36, 0.1, 0.36, 1],
	[0.5, -1.36, 0.1, 0.36, 1],
	[0, -1.4, 0.3, 0.42, 2],
	[-0.98, -1.46, 0, 0.27, 0],
	[0.98, -1.46, 0, 0.27, 0],
];

export const armageddon = {
	build: () => {
		const g = new Group();
		const paints = ["#6d3a33", "#a8432d", "#dd7a2b", "#f2b63c"].map(
			(color, i) => paint(color, 2670 + i, { dark: 0.24, light: 0.24 })
		);
		for (const [x, y, z, r, i] of [...CAP, ...STEM]) {
			g.add(ball(r, paints[i], x, y, z));
		}
		const collar = ring(0.62, 0.13, paints[3]);
		collar.rotation.x = Math.PI / 2;
		collar.position.y = -0.5;
		const bone = skull(0.56, paint("#efe3c6", 2675, { dark: 0.2 }));
		bone.position.set(0, 0.62, 0.72);
		bone.rotation.x = -0.05;
		g.add(collar, bone);
		return g;
	},
	fit: 0.92,
	pose: { x: 0.1, y: -0.34, z: 0.05 },
};

let titan = null;

export const royalTitan = {
	build: () => {
		const g = new Group();
		const gold = brass();
		const jewels = crown(gold);
		// The crown sits on his head, tipped a little to the side he looks.
		jewels.scale.setScalar(0.86);
		jewels.position.set(0.13, 3.1, 0.1);
		jewels.rotation.set(0.1, -0.2, -0.06);
		g.add(standing(titan, 3), jewels);
		return g;
	},
	fit: 0.95,
	async load() {
		titan = await wikiRender("0/08/Heavy.png");
	},
	pose: { x: 0, y: 0, z: 0 },
};

let hulk = null;

export const megaHulk = {
	draw(ctx, size) {
		place(ctx, size, hulk, { h: 0.95, w: 0.95, x: 0.025, y: 0.025 }, {});
	},
	async load() {
		hulk = greenSkin(await wikiRender("8/87/Heavy_taunt_halloween.png"));
	},
};

/** The teleporter pad: a steel drum with a lit red top and an arrow on it. */
function pad() {
	const g = new Group();
	const dark = paint("#4b4a49", 2831, { dark: 0.3, light: 0.3 });
	const drum = new Mesh(new CylinderGeometry(1.3, 1.46, 0.34, 48), dark);
	drum.position.y = -0.2;
	const lid = put(disc(1.12), 0.06, 0.02, paint(RED, 2832, {}));
	const rim = ring(1.24, 0.1, steel());
	const arrow = polygon([
		[-0.46, -0.62],
		[0, -1],
		[0.46, -0.62],
	]);
	const mark = put(arrow, 0.05, 0.01, paint("#f2c86a", 2833, {}), 0, 0, 0.06);
	const top = new Group();
	top.add(lid, rim, mark);
	top.rotation.x = -Math.PI / 2;
	g.add(drum, top);
	return g;
}

let robot = null;

export const botSpawner = {
	build: () => {
		const g = new Group();
		const base = pad();
		base.rotation.x = 0.34;
		g.add(base, standing(robot, 2.7, 0, 0.02, 0.1));
		return g;
	},
	fit: 0.86,
	async load() {
		robot = await wikiRender("f/fd/Heavybot_Steel_Gauntlet_Pusher.png");
	},
	pose: { x: 0, y: 0, z: 0 },
	shift: [0, -0.02],
};
