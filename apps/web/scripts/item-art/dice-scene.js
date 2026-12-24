// The Roll the Dice items (titan#1428), built in code on the shared item
// stage (item-art-stage.js): chunky painted wooden dice with drilled pips and
// worn edges.
//
//   chaos-rtd  four dice in four TF2 paints, tumbled in a heap, each showing
//              something else: everybody rolls their own effect
//   same-rtd   three matching cream dice in a stack, all on six: everybody
//              gets the same effect
import { Group, Mesh, MeshPhysicalMaterial, Vector2 } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
	canvas2d,
	colorTexture,
	noise,
	normalFromHeight,
} from "./item-art-stage.js";

const L = 0.25;
const M = 0.5;
const H = 0.75;
/** Pip centres per face value, as shares of the face. */
const PIPS = {
	1: [[M, M]],
	2: [
		[L, L],
		[H, H],
	],
	3: [
		[L, L],
		[M, M],
		[H, H],
	],
	4: [
		[L, L],
		[H, L],
		[L, H],
		[H, H],
	],
	5: [
		[L, L],
		[H, L],
		[M, M],
		[L, H],
		[H, H],
	],
	6: [
		[L, L],
		[L, M],
		[L, H],
		[H, L],
		[H, M],
		[H, H],
	],
};
const FACE = 512;

/** Wear: the paint rubbed lighter along the edges, and a few scratches. */
function wear(c, rand) {
	const edge = FACE * 0.08;
	for (let i = 0; i < 260; i += 1) {
		const along = rand() * FACE;
		const off = rand() ** 2 * edge;
		const [x, y] = [
			[along, off],
			[along, FACE - off],
			[off, along],
			[FACE - off, along],
		][i % 4];
		c.fillStyle = `rgba(255, 244, 220, ${0.05 + rand() * 0.14})`;
		c.beginPath();
		c.ellipse(
			x,
			y,
			4 + rand() * 16,
			2 + rand() * 5,
			i % 4 < 2 ? 0 : 1.57,
			0,
			7
		);
		c.fill();
	}
}

/** One face: paint, pips and wear, with the pips drilled in. */
function faceMaterial(value, paint, pip, seed) {
	const rand = noise(seed);
	const [color, c] = canvas2d(FACE, FACE);
	const [height, hc] = canvas2d(FACE, FACE);
	c.fillStyle = paint;
	c.fillRect(0, 0, FACE, FACE);
	const shade = c.createLinearGradient(0, 0, 0, FACE);
	shade.addColorStop(0, "rgba(255, 246, 226, 0.12)");
	shade.addColorStop(1, "rgba(30, 14, 8, 0.2)");
	c.fillStyle = shade;
	c.fillRect(0, 0, FACE, FACE);
	wear(c, rand);
	hc.fillStyle = "#fff";
	hc.fillRect(0, 0, FACE, FACE);
	hc.filter = "blur(5px)";
	const r = FACE * 0.095;
	for (const [x, y] of PIPS[value]) {
		c.fillStyle = pip;
		c.beginPath();
		c.arc(x * FACE, y * FACE, r, 0, 7);
		c.fill();
		hc.fillStyle = "#000";
		hc.beginPath();
		hc.arc(x * FACE, y * FACE, r, 0, 7);
		hc.fill();
	}
	return new MeshPhysicalMaterial({
		map: colorTexture(color),
		normalMap: normalFromHeight(height, 5),
		normalScale: new Vector2(1, 1),
		roughness: 0.75,
	});
}

/** A die of side 1. `up`, `front` and `side` are the values on +Y, +Z, +X. */
export function die({ front, paint, pip = "#f1e6cd", side, up }, seed) {
	const faces = [side, 7 - side, up, 7 - up, front, 7 - front];
	return new Mesh(
		new RoundedBoxGeometry(1, 1, 1, 5, 0.12),
		faces.map((value, i) => faceMaterial(value, paint, pip, seed * 10 + i))
	);
}

/** Dice at their places: [die, position, rotation]. */
function heap(dice) {
	const group = new Group();
	dice.forEach(([look, at, turn], i) => {
		const mesh = die(look, 1428 + i);
		mesh.position.set(...at);
		mesh.rotation.set(...turn);
		group.add(mesh);
	});
	return group;
}

/** TF2's team RED and BLU, Mann Co. orange and a drab olive. */
const TEAM_RED = "#a83a32";
const TEAM_BLU = "#4f7c9c";
const ORANGE = "#c9752f";
const OLIVE = "#6f7f45";

export const chaosRtd = {
	build: () =>
		heap([
			[
				{ front: 3, paint: TEAM_BLU, side: 1, up: 5 },
				[-0.62, 0, 0.1],
				[0, 0.2, 0],
			],
			[
				{ front: 6, paint: TEAM_RED, side: 5, up: 4 },
				[0.56, 0, 0.28],
				[0, -0.35, 0],
			],
			[
				{ front: 2, paint: OLIVE, side: 4, up: 1 },
				[0.1, 0, -0.95],
				[0, 0.6, 0],
			],
			[
				{ front: 5, paint: ORANGE, side: 3, up: 6 },
				[-0.04, 1.02, -0.12],
				[0.14, 0.5, -0.12],
			],
		]),
	fit: 0.84,
	pose: { x: 0.42, y: -0.4, z: 0 },
};

const cream = {
	front: 6,
	paint: "#e2d3ae",
	pip: "#8f2f2a",
	side: 6,
	up: 6,
};

export const sameRtd = {
	build: () =>
		heap([
			[cream, [-0.56, 0, 0.1], [0, 0.16, 0]],
			[cream, [0.56, 0, 0], [0, -0.1, 0]],
			[cream, [0.02, 1.0, 0.02], [0, 0.32, 0]],
		]),
	fit: 0.84,
	pose: { x: 0.42, y: -0.4, z: 0 },
};
