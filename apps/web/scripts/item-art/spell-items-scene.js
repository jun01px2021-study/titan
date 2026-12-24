// Consumables that do something to players for a while (#290, #270, #279,
// #266), built in code on the shared item stage (item-art-stage.js):
//
//   spell-caller     an open Halloween spellbook, a green spark rising from it
//   chain-lightning  a blue bolt that jumps across three steel balls
//   meteor-shower    three burning rocks, falling at an angle
//   air-dive         a brass diver's helmet on a cloud, blowing bubbles
import {
	CatmullRomCurve3,
	CylinderGeometry,
	ExtrudeGeometry,
	Group,
	IcosahedronGeometry,
	Mesh,
	MeshStandardMaterial,
	PlaneGeometry,
	Shape,
	SphereGeometry,
	TorusGeometry,
	TubeGeometry,
	Vector3,
} from "three";
import { printed } from "./power-items-scene.js";
import {
	ball,
	brass,
	CREAM,
	paint,
	polygon,
	put,
	RED,
	roundedRect,
	steel,
} from "./text-prop-parts.js";

/** A paint that shines a little by itself. */
function lit(color, strength) {
	return new MeshStandardMaterial({
		color,
		emissive: color,
		emissiveIntensity: strength,
		roughness: 0.8,
	});
}

const PAGE = { h: 1.6, w: 1.16 };

/** How high the open page lies above the cover, `x` away from the spine. */
const pageHeight = (x) => 0.08 + 0.3 * (1 - Math.exp(-x * 7)) * (1 - x * 0.45);

/** One half of the book: its cover, the stack of pages and the top page. */
function bookHalf(side, leather, gold, print) {
	const g = new Group();
	g.add(
		put(
			roundedRect(PAGE.w + 0.16, PAGE.h + 0.24, 0.08, side * 0.62),
			0.12,
			0.035,
			leather,
			0,
			0,
			-0.06
		)
	);
	for (const y of [-1, 1]) {
		const corner = polygon([
			[side * 1.32, y * 0.94],
			[side * 0.96, y * 0.94],
			[side * 1.32, y * 0.58],
		]);
		g.add(put(corner, 0.17, 0.03, gold, 0, 0, -0.085));
	}
	const edge = new Shape();
	edge.moveTo(0, 0);
	for (let i = 0; i <= 24; i += 1) {
		const x = (i / 24) * PAGE.w;
		edge.lineTo(side * x, pageHeight(x));
	}
	edge.lineTo(side * PAGE.w, 0);
	const stack = new ExtrudeGeometry(edge, {
		bevelEnabled: false,
		depth: PAGE.h,
	});
	stack.rotateX(Math.PI / 2);
	stack.translate(0, PAGE.h / 2, 0.05);
	g.add(new Mesh(stack, paint("#cdb98d", 2901, {})));
	const top = new PlaneGeometry(PAGE.w, PAGE.h, 32, 1);
	const at = top.attributes.position;
	for (let i = 0; i < at.count; i += 1) {
		const x = at.getX(i) + PAGE.w / 2;
		at.setXYZ(
			i,
			side > 0 ? x : x - PAGE.w,
			at.getY(i),
			0.06 + pageHeight(side > 0 ? x : PAGE.w - x)
		);
	}
	top.computeVertexNormals();
	g.add(new Mesh(top, printed(CREAM, 2902 + side, print)));
	return g;
}

/** A grinning pumpkin, printed on the left page. */
function pumpkinPage(c, size) {
	const s = size / 100;
	c.fillStyle = "#d9701f";
	for (const x of [30, 70, 50]) {
		c.beginPath();
		c.ellipse(x * s, 52 * s, 20 * s, 27 * s, 0, 0, 7);
		c.fill();
	}
	c.fillStyle = "#54722c";
	c.fillRect(46 * s, 15 * s, 9 * s, 13 * s);
	c.fillStyle = "#33201a";
	for (const x of [34, 66]) {
		c.beginPath();
		c.moveTo((x - 10) * s, 50 * s);
		c.lineTo((x + 10) * s, 50 * s);
		c.lineTo(x * s, 36 * s);
		c.fill();
	}
	c.beginPath();
	c.moveTo(24 * s, 57 * s);
	c.quadraticCurveTo(50 * s, 66 * s, 76 * s, 57 * s);
	c.quadraticCurveTo(50 * s, 90 * s, 24 * s, 57 * s);
	c.fill();
}

/** A moon and stars in a magic circle, and lines of scrawl under it. */
function circlePage(c, size) {
	const s = size / 100;
	c.strokeStyle = "#6a3f94";
	c.fillStyle = "#6a3f94";
	c.lineCap = "round";
	c.lineWidth = 5 * s;
	c.beginPath();
	c.ellipse(50 * s, 36 * s, 35 * s, 25 * s, 0, 0, 7);
	c.stroke();
	c.beginPath();
	c.moveTo(52 * s, 19 * s);
	c.bezierCurveTo(18 * s, 21 * s, 18 * s, 51 * s, 52 * s, 53 * s);
	c.bezierCurveTo(37 * s, 45 * s, 37 * s, 27 * s, 52 * s, 19 * s);
	c.fill();
	for (const [x, y, r] of [
		[62, 32, 11],
		[63, 48, 6],
	]) {
		c.beginPath();
		for (let i = 0; i < 8; i += 1) {
			const a = (i / 8) * Math.PI * 2;
			const reach = i % 2 ? r * 0.35 : r;
			c.lineTo(
				(x + Math.cos(a) * reach) * s,
				(y + Math.sin(a) * reach * 0.75) * s
			);
		}
		c.fill();
	}
	c.strokeStyle = "#5b4a3c";
	for (const [y, long] of [
		[74, 70],
		[86, 46],
	]) {
		c.beginPath();
		c.moveTo(15 * s, y * s);
		c.lineTo((15 + long) * s, y * s);
		c.stroke();
	}
}

/** A star with long and short points in turn. */
function star(r, material, x, y, z) {
	const points = Array.from({ length: 16 }, (_, i) => {
		const a = (i / 16) * Math.PI * 2;
		const long = i % 4 ? r * 0.5 : r;
		const reach = i % 2 ? r * 0.27 : long;
		return [Math.cos(a) * reach, Math.sin(a) * reach];
	});
	return put(polygon(points), r * 0.34, r * 0.08, material, x, y, z);
}

/** The magic winding up out of the book, widest halfway. */
function magic(material) {
	const points = Array.from({ length: 60 }, (_, i) => {
		const t = i / 59;
		const a = t * Math.PI * 4;
		const r = Math.sin(t * Math.PI) * 0.36;
		return new Vector3(Math.cos(a) * r, t * 1.05, Math.sin(a) * r);
	});
	return new Mesh(
		new TubeGeometry(new CatmullRomCurve3(points), 200, 0.06, 10),
		material
	);
}

export const spellCaller = {
	build: () => {
		const leather = paint("#5d3a86", 290, { dark: 0.3, light: 0.25 });
		const gold = brass();
		const book = new Group();
		book.add(
			bookHalf(-1, leather, gold, pumpkinPage),
			bookHalf(1, leather, gold, circlePage)
		);
		book.rotation.x = -0.86;
		const green = lit("#35b52c", 0.3);
		const pale = lit("#c9f78c", 0.4);
		const swirl = magic(green);
		swirl.position.set(0, 0.25, 0.1);
		const g = new Group();
		g.add(
			book,
			swirl,
			star(0.72, green, 0, 1.62, 0.1),
			star(0.42, pale, 0, 1.62, 0.3),
			star(0.24, green, -0.78, 1.24, 0.2),
			star(0.2, green, 0.8, 1.5, 0.1)
		);
		return g;
	},
	fit: 0.86,
	pose: { x: 0.06, y: -0.26, z: 0 },
};

/** A jagged bolt from one point to another, `w` wide in the middle. */
function jag([x1, y1], [x2, y2], w) {
	const long = Math.hypot(x2 - x1, y2 - y1);
	const [ux, uy] = [(x2 - x1) / long, (y2 - y1) / long];
	// Along the way and across it, as shares of the length and the width.
	const path = [
		[0, 0],
		[0.38, 1.7],
		[0.43, 0.35],
		[0.68, 1.15],
		[1, 0],
		[0.62, -1.7],
		[0.57, -0.35],
		[0.32, -1.15],
	];
	return polygon(
		path.map(([along, across]) => [
			x1 + ux * along * long - uy * across * w,
			y1 + uy * along * long + ux * across * w,
		])
	);
}

/** Where the balls of the chain hang: x, y and radius. */
const CHAIN = [
	[-1.12, 1.06, 0.46],
	[1.14, 0.3, 0.5],
	[-0.86, -1.1, 0.46],
];

/** The two jumps, from the edge of one ball to the edge of the next. */
const JUMPS = [
	[
		[-0.76, 0.98],
		[0.76, 0.42],
	],
	[
		[0.8, 0.02],
		[-0.58, -0.86],
	],
];

export const chainLightning = {
	build: () => {
		const g = new Group();
		const metal = paint("#767c86", 2701, { dark: 0.2, light: 0.12 });
		const shine = lit("#eef4f8", 0.2);
		const blue = lit("#1f7be0", 0.3);
		const white = lit("#d6f3ff", 0.55);
		for (const [x, y, r] of CHAIN) {
			const glint = ball(r * 0.2, shine, x - r * 0.36, y + r * 0.46, r * 0.76);
			glint.scale.set(1.5, 1, 0.4);
			glint.rotation.set(-0.5, -0.4, 0.6);
			g.add(ball(r, metal, x, y, 0), glint);
		}
		for (const [from, to] of JUMPS) {
			g.add(
				put(jag(from, to, 0.3), 0.18, 0.05, blue, 0, 0, 0.36),
				put(jag(from, to, 0.15), 0.08, 0.02, white, 0, 0, 0.53)
			);
		}
		return g;
	},
	fit: 0.9,
	pose: { x: 0.1, y: -0.3, z: 0 },
};

/** The fire round a rock and behind it: `w` its half width, `long` its tail. */
function fire(w, long) {
	const s = new Shape();
	s.moveTo(0, w);
	s.absarc(0, 0, w, Math.PI / 2, Math.PI * 1.5, false);
	s.quadraticCurveTo(long * 0.4, -w * 1.05, long * 0.66, -w * 0.72);
	s.quadraticCurveTo(long * 0.52, -w * 0.62, long * 0.48, -w * 0.36);
	s.quadraticCurveTo(long * 0.8, -w * 0.3, long, w * 0.12);
	s.quadraticCurveTo(long * 0.74, w * 0.04, long * 0.56, w * 0.3);
	s.quadraticCurveTo(long * 0.68, w * 0.5, long * 0.8, w * 0.98);
	s.quadraticCurveTo(long * 0.4, w * 1.1, 0, w);
	return s;
}

/** A lumpy burnt rock, glowing in its cracks. */
function rock(r, seed) {
	const geo = new IcosahedronGeometry(r, 3);
	const at = geo.attributes.position;
	for (let i = 0; i < at.count; i += 1) {
		const v = new Vector3().fromBufferAttribute(at, i);
		const n = v.clone().multiplyScalar(4 / r);
		const lump =
			Math.sin(n.x + seed) * Math.sin(n.y * 0.9 + seed * 2) +
			Math.sin(n.z * 1.1 - seed) * 0.6;
		v.multiplyScalar(1 + lump * 0.09);
		at.setXYZ(i, v.x, v.y, v.z);
	}
	geo.computeVertexNormals();
	const crust = paint("#5a4740", 2660 + seed, { dark: 0.35, light: 0.3 });
	crust.flatShading = true;
	const g = new Group();
	g.add(new Mesh(geo, crust));
	const hot = lit("#ff8a1e", 0.6);
	for (const [x, y, s] of [
		[-0.36, 0.3, 0.2],
		[0.16, -0.08, 0.26],
		[-0.4, -0.38, 0.15],
		[0.3, 0.52, 0.13],
	]) {
		const z = Math.sqrt(1 - x * x - y * y) * 0.93;
		const pit = new Mesh(new SphereGeometry(s * r, 16, 12), hot);
		pit.position.set(x * r, y * r, z * r);
		pit.lookAt(x * 9, y * 9, z * 9);
		pit.scale.z = 0.5;
		g.add(pit);
	}
	return g;
}

/** One meteor of radius `r` at (x, y), its tail `long`. */
function meteor(x, y, r, long, seed) {
	const g = new Group();
	const layers = [
		["#c33a1c", 1.28, long],
		["#ee7a1f", 1.08, long * 0.78],
		["#ffce4a", 0.86, long * 0.56],
	];
	layers.forEach(([color, w, tail], i) => {
		g.add(
			put(
				fire(w * r, tail),
				0.24 * r,
				0.07 * r,
				lit(color, 0.25),
				0,
				0,
				(i * 0.2 - 0.5) * r
			)
		);
	});
	g.add(rock(r, seed));
	g.rotation.z = 0.86;
	g.position.set(x, y, 0);
	return g;
}

export const meteorShower = {
	build: () => {
		const g = new Group();
		g.add(
			meteor(-0.3, -0.5, 0.62, 2.5, 1),
			meteor(-1.25, 0.72, 0.34, 1.35, 2),
			meteor(1.02, -0.9, 0.34, 1.35, 5)
		);
		return g;
	},
	fit: 0.92,
	pose: { x: 0.08, y: -0.22, z: 0 },
};

/** A round window with a bolted frame, facing +z. */
function porthole(r, gold, glass) {
	const g = new Group();
	const pane = new Mesh(new SphereGeometry(r, 40, 24), glass);
	pane.scale.z = 0.3;
	g.add(pane, new Mesh(new TorusGeometry(r, r * 0.22, 18, 48), gold));
	const bolt = steel();
	for (let i = 0; i < 8; i += 1) {
		const a = ((i + 0.5) / 8) * Math.PI * 2;
		g.add(ball(r * 0.1, bolt, Math.cos(a) * r, Math.sin(a) * r, r * 0.2));
	}
	return g;
}

/** The cloud under the helmet: x, y, z and radius. */
const CLOUD = [
	[-1.12, -1.08, 0, 0.36],
	[-0.66, -0.96, 0.36, 0.48],
	[0, -1.06, 0.66, 0.54],
	[0.66, -0.96, 0.4, 0.5],
	[1.14, -1.08, 0, 0.38],
	[0, -1, -0.3, 0.6],
];

/** The bubbles: x, y, z and radius. */
const BUBBLES = [
	[1.16, 0.02, 0.3, 0.17],
	[1.34, 0.52, 0.2, 0.24],
	[1.04, 1.04, 0.1, 0.19],
	[1.36, 1.42, 0, 0.13],
];

export const airDive = {
	build: () => {
		const g = new Group();
		const gold = brass();
		const glass = paint("#2f6f8f", 2791, { dark: 0.3, light: 0.3 });
		const shell = new Mesh(new SphereGeometry(0.92, 56, 40), gold);
		shell.position.y = 0.28;
		const collar = new Mesh(new CylinderGeometry(0.74, 0.96, 0.4, 56), gold);
		collar.position.y = -0.66;
		const ring = new Mesh(new TorusGeometry(0.78, 0.1, 16, 56), steel());
		ring.rotation.x = Math.PI / 2;
		ring.position.y = -0.48;
		const front = porthole(0.46, gold, glass);
		front.position.set(0, 0.3, 0.88);
		const side = porthole(0.28, gold, glass);
		side.position.set(0.84, 0.36, 0.2);
		side.rotation.y = 1.35;
		const valve = new Mesh(
			new CylinderGeometry(0.14, 0.18, 0.24, 32),
			paint(RED, 279, {})
		);
		valve.position.y = 1.26;
		g.add(shell, collar, ring, front, side, valve);
		const shine = lit("#d9f1f7", 0.3);
		const glint = ball(0.1, shine, -0.17, 0.48, 0.99, 0.3);
		glint.scale.y = 1.5;
		glint.rotation.z = -0.7;
		g.add(glint);
		const white = paint("#e6eaec", 2792, { dark: 0.08, light: 0.2 });
		for (const [x, y, z, r] of CLOUD) {
			g.add(ball(r, white, x, y, z));
		}
		const air = paint("#6dbbd9", 2793, { dark: 0.04, light: 0.12 });
		for (const [x, y, z, r] of BUBBLES) {
			g.add(
				ball(r, air, x, y, z),
				ball(r * 0.3, shine, x - r * 0.42, y + r * 0.45, z + r * 0.72, 0.5)
			);
		}
		return g;
	},
	fit: 0.9,
	pose: { x: 0.12, y: -0.3, z: 0 },
};
