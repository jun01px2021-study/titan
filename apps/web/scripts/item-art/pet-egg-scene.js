// The Pet Egg (titan#1608): a matte cream egg with a paw print, lying in a
// nest of straw. The nest and the paw keep it apart from the spotted boss eggs
// (boss-egg-scene.js) and the glowing Legend Eggs (legend-egg-scene.js).
import {
	CatmullRomCurve3,
	Group,
	LatheGeometry,
	Mesh,
	MeshStandardMaterial,
	TubeGeometry,
	Vector2,
	Vector3,
} from "three";
import { canvas2d, colorTexture, noise } from "./item-art-stage.js";

/** Egg half height and widest radius. */
const EGG = { h: 1, r: 0.8 };
const PAW = "#8a4a32";
const STRAW = [0xd9_b0_5a, 0xc7_98_42, 0xe6_c4_76, 0xa8_7a_34, 0xb9_8c_3e];

/**
 * The paw as shares of the egg's box, y down: the pad's three lobes, then the
 * four toes as [x, y, rx, ry, turn].
 */
const PAD = [
	[0.5, 0.53, 0.115, 0.1, 0],
	[0.415, 0.59, 0.085, 0.07, -0.5],
	[0.585, 0.59, 0.085, 0.07, 0.5],
];
const TOES = [
	[0.295, 0.455, 0.056, 0.078, -0.45],
	[0.422, 0.345, 0.06, 0.088, -0.12],
	[0.578, 0.345, 0.06, 0.088, 0.12],
	[0.705, 0.455, 0.056, 0.078, 0.45],
];

/** The shell seen from the front: cream, small speckles and the paw. */
function shellTexture() {
	const s = 1024;
	const [canvas, c] = canvas2d(s, s);
	c.fillStyle = "#f2dcb0";
	c.fillRect(0, 0, s, s);
	const rnd = noise(1608);
	const spot = (x, y, rx, ry, turn) => {
		c.beginPath();
		c.ellipse(x * s, y * s, rx * s, ry * s, turn, 0, Math.PI * 2);
		c.fill();
	};
	for (let i = 0; i < 150; i += 1) {
		const r = 0.003 + rnd() ** 3 * 0.011;
		c.fillStyle = `rgba(150, 104, 66, ${0.25 + rnd() * 0.4})`;
		spot(rnd(), rnd(), r, r * (0.7 + rnd() * 0.5), rnd() * 3);
	}
	// A clear ring of shell round the paw, so no speckle touches it.
	for (const [grow, paint] of [
		[0.022, "#f2dcb0"],
		[0, PAW],
	]) {
		c.fillStyle = paint;
		for (const [x, y, rx, ry, turn] of [...PAD, ...TOES]) {
			spot(x, y, rx + grow, ry + grow, turn);
		}
	}
	return colorTexture(canvas);
}

/** The egg, with the paint projected on from the front. */
function buildEgg() {
	const pts = [];
	for (let j = 0; j <= 96; j += 1) {
		const t = (j / 96) * Math.PI;
		const r = EGG.r * Math.sin(t) * (1 + 0.14 * Math.cos(t));
		pts.push(new Vector2(Math.max(r, 1e-4), -Math.cos(t) * EGG.h));
	}
	const geo = new LatheGeometry(pts, 96);
	const pos = geo.getAttribute("position");
	const uv = geo.getAttribute("uv");
	for (let i = 0; i < uv.count; i += 1) {
		uv.setXY(
			i,
			pos.getX(i) / (2 * EGG.r) + 0.5,
			pos.getY(i) / (2 * EGG.h) + 0.5
		);
	}
	const egg = new Mesh(
		geo,
		new MeshStandardMaterial({ map: shellTexture(), roughness: 0.75 })
	);
	egg.rotation.set(0.06, 0, -0.1);
	return egg;
}

/** One bent stalk along the ring, at `angle`. */
function stalk(rnd, paints) {
	const angle = rnd() * Math.PI * 2;
	const length = 0.35 + rnd() * 0.5;
	const lift = rnd();
	const radius = 0.72 + rnd() * 0.24;
	const y = -0.94 + lift * 0.4;
	const lean = (rnd() - 0.5) * (0.12 + lift * 0.2);
	const points = [-1, 0, 1].map((k) => {
		const a = angle + (k * length) / 2 / radius;
		// Ends stick out a little from the ring.
		const r = radius + Math.abs(k) * (rnd() * 0.14 - 0.02);
		return new Vector3(Math.sin(a) * r, y + k * lean, Math.cos(a) * r);
	});
	return new Mesh(
		new TubeGeometry(new CatmullRomCurve3(points), 8, 0.017 + rnd() * 0.013, 6),
		paints[Math.floor(rnd() * paints.length)]
	);
}

function buildNest() {
	const rnd = noise(77);
	const paints = STRAW.map(
		(color) => new MeshStandardMaterial({ color, roughness: 0.9 })
	);
	const nest = new Group();
	for (let i = 0; i < 420; i += 1) {
		nest.add(stalk(rnd, paints));
	}
	return nest;
}

export const petEgg = {
	build() {
		const item = new Group();
		item.add(buildEgg(), buildNest());
		return item;
	},
	fit: 0.83,
	pose: { x: 0.2, y: 0, z: 0 },
	shadows: true,
	// The near edge of the nest hangs lower than the box's middle.
	shift: [0, -0.024],
};
