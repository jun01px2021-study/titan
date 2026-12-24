// Consumables that are a power (#292, #293, #278, #269), built in code on the
// shared item stage (item-art-stage.js):
//
//   struck-by-lightning  a storm cloud with one fat bolt under it
//   team-criticals       the "critical hit" burst as a painted sign
//   lucky-rtd            a die that only shows sixes, and a four-leaf clover
//   cash-magnet          a horseshoe magnet with banknotes at its tips
import { Group, Mesh, MeshStandardMaterial, Shape } from "three";
import { die } from "./dice-scene.js";
import { colorTexture } from "./item-art-stage.js";
import {
	ball,
	paint,
	painted,
	polygon,
	put,
	RED,
	rod,
	roundedRect,
	slab,
	steel,
} from "./text-prop-parts.js";

/** A painted material with `print(c, size)` drawn over it. */
export function printed(base, seed, print) {
	const [canvas, c] = painted(base, seed, { specks: 60 });
	print(c, canvas.width);
	return new MeshStandardMaterial({
		map: colorTexture(canvas),
		metalness: 0,
		roughness: 0.8,
	});
}

/** The cloud's puffs: x, y, z and radius. */
const PUFFS = [
	[-0.86, 0, 0, 0.4],
	[-0.4, 0.34, 0, 0.52],
	[0.26, 0.42, -0.05, 0.62],
	[0.86, 0.06, 0, 0.46],
	[-0.42, -0.08, 0.2, 0.42],
	[0.08, -0.04, 0.24, 0.48],
	[0.52, -0.04, 0.2, 0.42],
];

const BOLT = [
	[-0.12, 0.1],
	[0.5, 0.1],
	[0.24, -0.56],
	[0.64, -0.56],
	[-0.3, -1.86],
	[-0.02, -0.92],
	[-0.44, -0.92],
];

export const struckByLightning = {
	build: () => {
		const g = new Group();
		const cloud = paint("#66707f", 292, { dark: 0.3, light: 0.3 });
		for (const [x, y, z, r] of PUFFS) {
			g.add(ball(r, cloud, x, y, z));
		}
		const gold = paint("#edb52f", 293, { dark: 0.14, light: 0.3 });
		g.add(put(polygon(BOLT), 0.3, 0.06, gold, 0, -0.2, 0.05));
		return g;
	},
	fit: 0.9,
	pose: { x: 0.08, y: -0.42, z: -0.08 },
};

/** A comic burst with `n` spikes, long and short in turn. */
function burst(n, long, short, flat) {
	const points = [];
	for (let i = 0; i < n * 2; i += 1) {
		const a = (i / (n * 2)) * Math.PI * 2;
		const r = i % 2 ? short : long * (i % 4 ? 0.9 : 1);
		points.push([Math.cos(a) * r, Math.sin(a) * r * flat]);
	}
	return polygon(points);
}

export const teamCriticals = {
	build: (font) => {
		const words = printed("#f0c43c", 2932, (c, size) => {
			c.fillStyle = "#a02a2c";
			c.textAlign = "center";
			c.textBaseline = "middle";
			c.font = `${size * 0.17}px ${font || "sans-serif"}`;
			c.fillText("TEAM", size / 2, size * 0.36, size * 0.42);
			c.font = `${size * 0.26}px ${font || "sans-serif"}`;
			c.fillText("CRITS!", size / 2, size * 0.57, size * 0.66);
		});
		const g = new Group();
		g.add(
			put(burst(14, 1.5, 1.06, 0.8), 0.24, 0.05, paint(RED, 2931, {})),
			put(burst(14, 1.26, 0.92, 0.8), 0.12, 0.03, words, 0, 0, 0.2)
		);
		return g;
	},
	fit: 0.92,
	pose: { x: 0.08, y: -0.4, z: 0.1 },
};

/** One heart-shaped clover leaf, its point at the origin. */
function leaf() {
	const s = new Shape();
	s.moveTo(0, 0);
	s.bezierCurveTo(-0.2, 0.16, -0.5, 0.34, -0.42, 0.62);
	s.bezierCurveTo(-0.36, 0.84, -0.08, 0.84, 0, 0.62);
	s.bezierCurveTo(0.08, 0.84, 0.36, 0.84, 0.42, 0.62);
	s.bezierCurveTo(0.5, 0.34, 0.2, 0.16, 0, 0);
	return s;
}

function clover() {
	const g = new Group();
	const green = paint("#5c9a3a", 278, { dark: 0.2, light: 0.3 });
	const vein = paint("#a9cf6a", 279, {});
	for (let i = 0; i < 4; i += 1) {
		const one = new Group();
		one.add(
			new Mesh(slab(leaf(), 0.12, 0.04), green),
			rod(0.018, vein, [0, 0.1], [0, 0.5], 0.12)
		);
		one.rotation.z = (i + 0.5) * (Math.PI / 2);
		g.add(one);
	}
	g.add(
		rod(0.05, green, [0, 0], [0.1, -0.6], 0.03),
		rod(0.05, green, [0.1, -0.6], [0.3, -0.98], 0.03),
		ball(0.05, green, 0.1, -0.6, 0.03)
	);
	return g;
}

export const luckyRtd = {
	build: () => {
		const g = new Group();
		const look = { front: 6, paint: "#e6d8b4", pip: "#3f7a2c", side: 6, up: 6 };
		const cube = die(look, 278);
		cube.scale.setScalar(1.5);
		const luck = clover();
		luck.scale.setScalar(0.78);
		luck.position.set(0.5, -0.36, 0.98);
		luck.rotation.set(-0.2, 0.3, -0.16);
		g.add(cube, luck);
		return g;
	},
	fit: 0.86,
	pose: { x: 0.42, y: -0.5, z: 0 },
};

/** The magnet: a U standing on its bend, its arms cut off at `top`. */
function horseshoe(top) {
	const s = new Shape();
	s.moveTo(-0.9, top);
	s.lineTo(-0.9, 0);
	s.absarc(0, 0, 0.9, Math.PI, Math.PI * 2, false);
	s.lineTo(0.9, top);
	s.lineTo(0.4, top);
	s.lineTo(0.4, 0);
	s.absarc(0, 0, 0.4, 0, Math.PI, true);
	s.lineTo(-0.4, top);
	s.closePath();
	return s;
}

function banknote(seed) {
	const face = printed("#7f9b62", seed, (c, size) => {
		c.strokeStyle = "#e4e6c4";
		c.lineWidth = size * 0.035;
		c.strokeRect(size * 0.07, size * 0.12, size * 0.86, size * 0.76);
		c.fillStyle = "#e4e6c4";
		c.beginPath();
		c.ellipse(size / 2, size / 2, size * 0.16, size * 0.29, 0, 0, 7);
		c.fill();
		c.fillStyle = "#4d6b3a";
		c.textAlign = "center";
		c.textBaseline = "middle";
		c.save();
		c.translate(size / 2, size * 0.52);
		c.scale(0.5, 1);
		c.font = `bold ${size * 0.42}px sans-serif`;
		c.fillText("$", 0, 0);
		c.restore();
	});
	return new Mesh(slab(roundedRect(1.1, 0.55, 0.02), 0.05, 0.012), face);
}

/** The banknotes at the tips: x, y, z, then their turn in x, y and z. */
const NOTES = [
	[-0.62, 1.3, 0.1, 0.3, 0.3, 0.2],
	[0.56, 1.34, 0.2, -0.3, -0.2, -0.3],
	[0.02, 1.74, 0, 0.2, 0.4, 0.5],
];

export const cashMagnet = {
	build: () => {
		const g = new Group();
		g.add(
			put(horseshoe(0.62), 0.46, 0.06, paint(RED, 269, { specks: 60 })),
			...[-0.65, 0.65].map((x) =>
				put(roundedRect(0.5, 0.42, 0.03, x, 0.86), 0.46, 0.06, steel())
			)
		);
		NOTES.forEach(([x, y, z, rx, ry, rz], i) => {
			const note = banknote(2690 + i);
			note.position.set(x, y, z + 0.18);
			note.rotation.set(rx, ry, rz);
			g.add(note);
		});
		return g;
	},
	fit: 0.9,
	pose: { x: 0.1, y: -0.42, z: -0.42 },
};
