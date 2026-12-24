// Showdown (titan#274), built in code on the shared item stage
// (item-art-stage.js): two dueling pistols crossed over a round badge, half
// RED and half BLU. A fight between two players, so nothing of the Arcade's
// duels: no chips, dice or coins.
import { CylinderGeometry, Group, Mesh, Shape, TorusGeometry } from "three";
import { printed } from "./power-items-scene.js";
import {
	BLU,
	ball,
	brass,
	CREAM,
	paint,
	polygon,
	put,
	RED,
	rod,
	steel,
	wood,
} from "./text-prop-parts.js";

/** The badge's face: RED on the left, BLU on the right, a cream line between. */
function halves(c, size) {
	const mid = size / 2;
	c.globalAlpha = 0.9;
	c.fillStyle = BLU;
	c.fillRect(mid, 0, mid, size);
	c.globalAlpha = 1;
	c.fillStyle = CREAM;
	c.fillRect(mid - size * 0.02, 0, size * 0.04, size);
}

function badge() {
	const g = new Group();
	const face = new Shape();
	face.absarc(0, 0, 1.3, 0, Math.PI * 2, false);
	const gold = brass();
	const rim = new Mesh(new TorusGeometry(1.3, 0.15, 18, 72), gold);
	rim.position.z = 0.12;
	// Its texture's seam goes behind a grip.
	rim.rotation.z = 3.8;
	g.add(put(face, 0.2, 0.03, printed(RED, 2741, halves), 0, 0, -0.04), rim);
	return g;
}

/** The stock from the side: under the barrel, then down into the grip. */
function stock() {
	const s = new Shape();
	s.moveTo(1.02, 0.02);
	s.lineTo(1.02, -0.12);
	s.quadraticCurveTo(0.96, -0.2, 0.84, -0.2);
	s.lineTo(0, -0.24);
	s.bezierCurveTo(-0.3, -0.26, -0.56, -0.44, -0.8, -0.96);
	s.lineTo(-1.14, -0.82);
	s.bezierCurveTo(-1, -0.4, -0.78, 0.02, -0.36, 0.14);
	s.lineTo(-0.1, 0.16);
	s.lineTo(-0.1, 0.02);
	s.closePath();
	return s;
}

/** The cocked hammer, leaning back over the grip. */
const HAMMER = [
	[-0.2, 0],
	[0.02, 0],
	[-0.06, 0.26],
	[0.06, 0.4],
	[-0.02, 0.5],
	[-0.34, 0.42],
	[-0.4, 0.3],
	[-0.22, 0.26],
];

/** A dueling pistol pointing along +x, the middle of its barrel at 0. */
function pistol(seed, team) {
	const g = new Group();
	const gold = brass();
	const metal = steel();
	const barrel = new Mesh(new CylinderGeometry(0.15, 0.18, 2.1, 8), metal);
	barrel.rotation.z = -Math.PI / 2;
	barrel.position.set(0.92, 0.13, 0);
	const guard = new Mesh(new TorusGeometry(0.21, 0.042, 12, 36), gold);
	guard.position.set(0.1, -0.4, 0);
	g.add(
		put(stock(), 0.4, 0.07, wood("#8a4b28", seed), 0, 0, -0.2),
		barrel,
		// The muzzle's ring, its dark bore and the front sight.
		rod(0.2, gold, [1.8, 0.13], [1.98, 0.13]),
		rod(0.09, paint("#1d1916", seed + 1, {}), [1.96, 0.13], [1.995, 0.13]),
		ball(0.05, gold, 1.86, 0.35, 0),
		// A brass lock plate with the hammer on it.
		put(
			polygon([
				[-0.42, -0.14],
				[0.38, -0.14],
				[0.46, 0.02],
				[0.3, 0.12],
				[-0.36, 0.08],
			]),
			0.08,
			0.025,
			gold,
			0,
			0,
			0.2
		),
		put(polygon(HAMMER), 0.14, 0.03, metal, 0, 0, 0.24),
		ball(0.07, metal, -0.1, 0.06, 0.4, 0.6),
		guard,
		rod(0.035, metal, [0.08, -0.22], [0.03, -0.44]),
		// The brass end of the stock, under the barrel.
		put(
			polygon([
				[0.94, -0.21],
				[1.1, -0.17],
				[1.1, 0.04],
				[0.94, 0.04],
			]),
			0.44,
			0.05,
			gold,
			0,
			0,
			-0.22
		)
	);
	// The butt's cap in the team's colour, a brass band over it.
	const cap = ball(0.33, paint(team, seed + 2, {}), -1.03, -1.02, 0);
	cap.scale.y = 0.8;
	cap.rotation.z = -0.39;
	g.add(cap, rod(0.335, gold, [-0.935, -0.8], [-0.99, -0.935]));
	for (const mesh of g.children) {
		mesh.position.x -= 0.58;
	}
	return g;
}

export const showdown = {
	build: () => {
		const g = new Group();
		const red = pistol(2742, RED);
		red.rotation.z = 0.66;
		red.position.z = 0.8;
		const blu = pistol(2752, BLU);
		blu.scale.x = -1;
		blu.rotation.z = -0.66;
		blu.position.z = 0.38;
		const back = badge();
		back.position.set(-0.08, -0.16, 0);
		g.add(back, blu, red);
		return g;
	},
	fit: 0.94,
	pose: { x: 0.1, y: -0.26, z: 0 },
};
