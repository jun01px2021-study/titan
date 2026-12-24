// Consumables that put something on the map (#289, #277, #268, #284), on the
// shared item stage (item-art-stage.js):
//
//   shield              a quartered shield with a steel rim and a brass boss
//   launchpad           a hazard-striped plate on springs, arrow up
//   call-of-sentry      a grave with TF2's own Sentry Gun (TF2 Wiki) before it
//   rise-from-the-dead  a grave with wings, a halo and a red heart
import {
	CatmullRomCurve3,
	Group,
	Mesh,
	Shape,
	TorusGeometry,
	TubeGeometry,
	Vector3,
} from "three";
import { stone } from "./gravestone-scene.js";
import { place, wikiRender } from "./merc-render.js";
import { printed } from "./power-items-scene.js";
import {
	ball,
	brass,
	CREAM,
	frame,
	paint,
	polygon,
	put,
	RED,
	roundedRect,
	steel,
} from "./text-prop-parts.js";

/** A heater shield's outline, `s` times its size. */
function heater(s) {
	const path = new Shape();
	path.moveTo(-0.95 * s, 1 * s);
	path.quadraticCurveTo(0, 1.22 * s, 0.95 * s, 1 * s);
	path.bezierCurveTo(1.02 * s, -0.2 * s, 0.6 * s, -0.95 * s, 0, -1.35 * s);
	path.bezierCurveTo(-0.6 * s, -0.95 * s, -1.02 * s, -0.2 * s, -0.95 * s, s);
	return path;
}

/** Where the rim's rivets sit (the right half; the left is its mirror). */
const RIVETS = [
	[0.88, 0.94],
	[0.44, 1.05],
	[0.9, 0.3],
	[0.74, -0.34],
	[0.42, -0.86],
];

export const shield = {
	build: () => {
		const g = new Group();
		const face = printed(RED, 289, (c, size) => {
			c.globalAlpha = 0.92;
			c.fillStyle = CREAM;
			c.fillRect(size / 2, 0, size / 2, size * 0.46);
			c.fillRect(0, size * 0.46, size / 2, size * 0.54);
			c.globalAlpha = 1;
		});
		const metal = steel();
		const gold = brass();
		const rim = frame(heater(1), heater(0.82), 0.3, 0.05, metal);
		g.add(put(heater(0.92), 0.18, 0.03, face), rim);
		for (const [x, y] of RIVETS) {
			for (const side of [-1, 1]) {
				g.add(ball(0.055, gold, side * x, y, 0.3, 0.7));
			}
		}
		g.add(
			put(
				roundedRect(0.12, 1.9, 0.02, 0, -0.03),
				0.08,
				0.02,
				metal,
				0,
				0,
				0.16
			),
			put(roundedRect(1.52, 0.12, 0.02, 0, 0.1), 0.08, 0.02, metal, 0, 0, 0.16),
			ball(0.27, gold, 0, 0.1, 0.22, 0.75)
		);
		return g;
	},
	fit: 0.9,
	pose: { x: 0.06, y: -0.5, z: 0.06 },
};

/** A coil spring along z, `long` high. */
function spring(material, x, y, long) {
	const points = [];
	for (let i = 0; i <= 96; i += 1) {
		const a = (i / 96) * Math.PI * 2 * 4;
		points.push(
			new Vector3(
				x + Math.cos(a) * 0.17,
				y + Math.sin(a) * 0.17,
				(i / 96) * long
			)
		);
	}
	const line = new CatmullRomCurve3(points);
	return new Mesh(new TubeGeometry(line, 240, 0.045, 10), material);
}

const ARROW = [
	[0, 0.62],
	[-0.58, 0.02],
	[-0.24, 0.02],
	[-0.24, -0.58],
	[0.24, -0.58],
	[0.24, 0.02],
	[0.58, 0.02],
];

/** Black and yellow stripes along the plate's edge, dark steel inside. */
const hazard = (c, size) => {
	c.save();
	c.fillStyle = "#2c2a28";
	c.translate(size / 2, size / 2);
	c.rotate(Math.PI / 4);
	for (let i = -9; i < 9; i += 1) {
		c.fillRect(i * size * 0.13, -size, size * 0.065, size * 2);
	}
	c.restore();
	c.fillStyle = "#4e5359";
	c.fillRect(size * 0.13, size * 0.13, size * 0.74, size * 0.74);
};

export const launchpad = {
	build: () => {
		const pad = new Group();
		const metal = steel();
		const dark = paint("#4b4f55", 277, { dark: 0.3, light: 0.2 });
		pad.add(put(roundedRect(2, 2, 0.16), 0.16, 0.04, dark));
		for (const x of [-0.7, 0.7]) {
			for (const y of [-0.7, 0.7]) {
				pad.add(spring(metal, x, y, 0.62));
			}
		}
		const top = printed("#e6ac2c", 2771, hazard);
		pad.add(
			put(roundedRect(2.2, 2.2, 0.18), 0.2, 0.05, top, 0, 0, 0.7),
			put(polygon(ARROW), 0.12, 0.03, paint("#f0c43c", 2772, {}), 0, 0, 0.88)
		);
		for (const x of [-0.94, 0.94]) {
			for (const y of [-0.94, 0.94]) {
				pad.add(ball(0.07, metal, x, y, 0.9, 0.7));
			}
		}
		// Built facing the viewer, then laid flat.
		pad.rotation.x = -Math.PI / 2;
		const g = new Group();
		g.add(pad);
		return g;
	},
	fit: 0.92,
	pose: { x: 0.62, y: -0.5, z: 0 },
};

let sentry = null;

export const callOfSentry = {
	build: () =>
		stone({
			material: paint("#9a958c", 268, { dark: 0.32, light: 0.28, specks: 220 }),
			seed: 4,
			top: "round",
		}),
	fit: 0.8,
	async load() {
		sentry = await wikiRender("8/8a/RED_Level_1_Sentry_Gun.png");
	},
	overlay(ctx, size) {
		place(
			ctx,
			size,
			sentry,
			{ h: 0.66, w: 0.6, x: 0.38, y: 0.3 },
			{ shadow: true, side: 1 }
		);
	},
	pose: { x: 0.06, y: -0.3, z: -0.03 },
	shift: [-0.075, -0.02],
};

/** One feather pointing along +x, its root at the origin. */
function feather(long) {
	const s = new Shape();
	s.moveTo(0, -0.09);
	s.bezierCurveTo(long * 0.5, -0.17, long * 0.9, -0.15, long, 0.02);
	s.bezierCurveTo(long * 0.8, 0.16, long * 0.4, 0.16, 0, 0.09);
	s.closePath();
	return s;
}

/** A wing to the right, its root at the origin. */
function wing() {
	const g = new Group();
	const white = paint("#efe6d2", 284, { dark: 0.12, light: 0.2 });
	const FEATHERS = 6;
	for (let i = 0; i < FEATHERS; i += 1) {
		const one = put(
			feather(1.25 - i * 0.12),
			0.12,
			0.035,
			white,
			0,
			-i * 0.13,
			-i * 0.03
		);
		one.rotation.z = 0.72 - i * 0.24;
		g.add(one);
	}
	g.add(put(feather(0.72), 0.16, 0.05, white, -0.02, -0.02, 0.1));
	g.children.at(-1).rotation.z = 0.5;
	return g;
}

/** A heart, its point down. */
function heart() {
	const s = new Shape();
	s.moveTo(0, -0.52);
	s.bezierCurveTo(-0.3, -0.24, -0.62, 0.02, -0.52, 0.3);
	s.bezierCurveTo(-0.42, 0.54, -0.1, 0.52, 0, 0.26);
	s.bezierCurveTo(0.1, 0.52, 0.42, 0.54, 0.52, 0.3);
	s.bezierCurveTo(0.62, 0.02, 0.3, -0.24, 0, -0.52);
	return s;
}

export const riseFromTheDead = {
	build: () => {
		const g = stone({
			material: paint("#a8a298", 2841, { dark: 0.28, light: 0.3, specks: 200 }),
			seed: 8,
			top: "round",
		});
		const right = wing();
		right.position.set(0.86, 1.25, 0.05);
		const left = wing();
		left.position.set(-0.86, 1.25, 0.05);
		left.scale.x = -1;
		const halo = new Mesh(new TorusGeometry(0.46, 0.07, 18, 64), brass());
		halo.position.set(0, 2.42, 0.2);
		halo.rotation.x = 1.2;
		g.add(
			right,
			left,
			halo,
			put(heart(), 0.14, 0.035, paint(RED, 2842, {}), 0, 1.05, 0.36)
		);
		return g;
	},
	fit: 0.95,
	pose: { x: 0.06, y: -0.24, z: -0.02 },
};
