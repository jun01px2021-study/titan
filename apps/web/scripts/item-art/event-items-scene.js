// Consumables that start something for everyone or show it bigger (#291,
// #285, #281, #275), on the shared item stage (item-art-stage.js):
//
//   spin-the-wheel  a prize wheel on a wooden stand, a red pointer on top
//   royal-delivery  a crate with a crown under a parachute, red flare smoke
//   loot-radar      a handheld radar with a gem and coins on its round screen
//   emote-enlarger  a magnifying glass that makes a small smiley a big one
import {
	CylinderGeometry,
	Group,
	Mesh,
	MeshStandardMaterial,
	OctahedronGeometry,
	Shape,
	SphereGeometry,
	TorusGeometry,
} from "three";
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
	rod,
	roundedRect,
	steel,
	wood,
} from "./text-prop-parts.js";

/** A round shape. */
export function disc(r) {
	const s = new Shape();
	s.absarc(0, 0, r, 0, Math.PI * 2, false);
	return s;
}

/** A ring lying in the picture plane. */
export const ring = (r, thick, material) =>
	new Mesh(new TorusGeometry(r, thick, 18, 72), material);

const WEDGES = [
	"#b8383b",
	"#e8b53a",
	"#4d86ad",
	"#ecdfc4",
	"#5f9a46",
	"#e07a2c",
	"#7a4f9e",
	"#ecdfc4",
];

/** The coloured wedges, dark lines between them. */
function wedges(c, size) {
	const mid = size / 2;
	const step = (Math.PI * 2) / WEDGES.length;
	c.globalAlpha = 0.93;
	WEDGES.forEach((color, i) => {
		c.fillStyle = color;
		c.beginPath();
		c.moveTo(mid, mid);
		c.arc(mid, mid, size, i * step, (i + 1) * step);
		c.fill();
	});
	c.globalAlpha = 1;
	c.strokeStyle = "#3a2a20";
	c.lineWidth = size * 0.014;
	for (let i = 0; i < WEDGES.length; i += 1) {
		c.beginPath();
		c.moveTo(mid, mid);
		c.lineTo(mid + Math.cos(i * step) * size, mid + Math.sin(i * step) * size);
		c.stroke();
	}
}

export const spinTheWheel = {
	build: () => {
		const g = new Group();
		const gold = brass();
		const bulb = paint("#fff3cf", 2911, {});
		const plank = wood("#8f5c34", 291);
		const wheel = new Group();
		wheel.add(
			put(disc(1.2), 0.18, 0.03, printed(CREAM, 2912, wedges)),
			ring(1.22, 0.13, gold),
			ball(0.24, gold, 0, 0, 0.2, 0.7)
		);
		wheel.children[1].position.z = 0.1;
		for (let i = 0; i < 8; i += 1) {
			const a = (i / 8) * Math.PI * 2;
			wheel.add(
				ball(0.075, bulb, Math.cos(a) * 1.22, Math.sin(a) * 1.22, 0.22)
			);
		}
		wheel.rotation.z = 0.2;
		const pointer = polygon([
			[-0.27, 1.62],
			[0.27, 1.62],
			[0, 0.98],
		]);
		g.add(
			wheel,
			put(pointer, 0.2, 0.05, paint(RED, 2913, {}), 0, 0, 0.26),
			put(roundedRect(0.3, 3, 0.03, 0, -0.1), 0.2, 0.03, plank, 0, 0, -0.26)
		);
		for (const x of [-1, 1]) {
			const leg = put(
				roundedRect(0.24, 1.7, 0.03),
				0.2,
				0.03,
				plank,
				x * 0.5,
				-1.08,
				-0.24
			);
			leg.rotation.z = x * 0.5;
			g.add(leg);
		}
		g.add(
			put(roundedRect(2.2, 0.26, 0.05, 0, -1.8), 0.9, 0.04, plank, 0, 0, -0.5)
		);
		return g;
	},
	fit: 0.9,
	pose: { x: 0.08, y: -0.42, z: 0 },
};

const GORES = 10;

/** The parachute: a dome of puffed gores with a scalloped edge. */
function canopy(r) {
	const geo = new SphereGeometry(r, 160, 32, 0, Math.PI * 2, 0, Math.PI * 0.5);
	const at = geo.attributes.position;
	const { uv } = geo.attributes;
	for (let i = 0; i < at.count; i += 1) {
		const puff = Math.abs(Math.sin(uv.getX(i) * Math.PI * GORES));
		const low = 1 - uv.getY(i);
		const wide = 1 + (puff - 0.6) * 0.1 * low;
		at.setXYZ(
			i,
			at.getX(i) * wide,
			at.getY(i) * 0.78 + puff * low * low * 0.13 * r,
			at.getZ(i) * wide
		);
	}
	geo.computeVertexNormals();
	const cloth = printed("#6b4299", 285, (c, size) => {
		c.fillStyle = CREAM;
		c.globalAlpha = 0.94;
		for (let i = 0; i < GORES; i += 2) {
			c.fillRect((i / GORES) * size, 0, size / GORES, size);
		}
		c.globalAlpha = 1;
		c.fillStyle = "#dfa93c";
		c.fillRect(0, size * 0.9, size, size * 0.1);
	});
	cloth.side = 2;
	return new Mesh(geo, cloth);
}

/** A thin cord between two points in space. */
function cord(material, from, to) {
	const [dx, dy, dz] = to.map((v, i) => v - from[i]);
	const long = Math.hypot(dx, dy, dz);
	const mesh = new Mesh(new CylinderGeometry(0.022, 0.022, long, 8), material);
	mesh.position.set(...from.map((v, i) => v + (to[i] - v) / 2));
	mesh.rotation.set(Math.acos(dy / long), Math.atan2(dx, dz), 0, "YXZ");
	return mesh;
}

/** A crown seen from the front, a ball on every point. */
export function crown(gold) {
	const g = new Group();
	const points = [
		[-0.34, -0.26],
		[0.34, -0.26],
		[0.44, 0.24],
		[0.19, 0.02],
		[0, 0.36],
		[-0.19, 0.02],
		[-0.44, 0.24],
	];
	g.add(put(polygon(points), 0.14, 0.035, gold));
	for (const [x, y] of [points[2], points[4], points[6]]) {
		g.add(ball(0.08, gold, x, y + 0.03, 0.07));
	}
	g.add(
		ball(0.075, paint(RED, 2851, {}), 0, -0.08, 0.14, 0.6),
		ball(0.055, paint("#4d86ad", 2852, {}), -0.21, -0.12, 0.14, 0.6),
		ball(0.055, paint("#4d86ad", 2853, {}), 0.21, -0.12, 0.14, 0.6)
	);
	return g;
}

/** A wooden crate of 1.3, planks with a frame on every side you see. */
function crate() {
	const g = new Group();
	const plank = wood("#a9713f", 2854, { planks: 4 });
	const edge = wood("#7a4c28", 2855);
	g.add(put(roundedRect(1.24, 1.24, 0.03), 1.24, 0.02, plank, 0, 0, -0.62));
	const side = () =>
		frame(
			roundedRect(1.36, 1.36, 0.03),
			roundedRect(1, 1, 0.02),
			0.1,
			0.02,
			edge
		);
	for (const [x, y] of [
		[0, 0],
		[0, Math.PI / 2],
		[0, -Math.PI / 2],
		[-Math.PI / 2, 0],
	]) {
		const one = new Group();
		const face = side();
		face.position.z = 0.59;
		one.add(face);
		one.rotation.set(x, y, 0);
		g.add(one);
	}
	return g;
}

/** The flare's smoke: x, y, z and radius. */
const SMOKE = [
	[0.98, -0.62, 0.5, 0.13],
	[1.05, -0.46, 0.5, 0.19],
	[1.17, -0.24, 0.48, 0.26],
	[1.42, -0.12, 0.42, 0.25],
	[1.32, 0.1, 0.46, 0.33],
	[1.66, 0.22, 0.36, 0.34],
	[1.4, 0.46, 0.36, 0.33],
	[1.94, 0.46, 0.26, 0.27],
	[1.7, 0.66, 0.3, 0.33],
];

export const royalDelivery = {
	build: () => {
		const g = new Group();
		const gold = brass();
		const rope = paint("#e2cfa2", 2856, {});
		const top = canopy(1.5);
		top.position.y = 1.5;
		const box = crate();
		box.position.y = -0.7;
		const emblem = crown(gold);
		emblem.position.set(0, -0.72, 0.66);
		const banner = paint("#5d3a86", 2859, { dark: 0.2, light: 0.15 });
		g.add(
			top,
			box,
			put(
				roundedRect(1.02, 1.02, 0.02, 0, -0.7),
				0.06,
				0.01,
				banner,
				0,
				0,
				0.6
			),
			emblem
		);
		for (let i = 0; i < GORES; i += 1) {
			const a = (i / GORES) * Math.PI * 2;
			const [x, z] = [Math.cos(a), Math.sin(a)];
			g.add(
				cord(
					rope,
					[x * 1.4, 1.52, z * 1.4],
					[Math.sign(x) * 0.5, -0.04, Math.sign(z) * 0.5]
				)
			);
		}
		// Thicker red at the flare, paler the higher it drifts.
		const smoke = ["#b92b28", "#c73c37", "#d2524b"].map((color, i) =>
			paint(color, 2860 + i, { dark: 0.05, light: 0.1 })
		);
		g.add(rod(0.07, paint(RED, 2858, {}), [0.72, -1.12], [0.96, -0.62], 0.5));
		SMOKE.forEach(([x, y, z, r], i) => {
			g.add(ball(r, smoke[Math.floor(i / 3)], x, y, z));
		});
		return g;
	},
	fit: 0.94,
	pose: { x: 0.16, y: -0.42, z: 0.06 },
};

/** The radar's screen: rings, a cross and the bright sweep. */
function sweep(c, size) {
	const mid = size / 2;
	const beam = c.createConicGradient(-1.5, mid, mid);
	beam.addColorStop(0, "rgba(150, 255, 130, 0)");
	beam.addColorStop(0.72, "rgba(150, 255, 130, 0)");
	beam.addColorStop(1, "rgba(150, 255, 130, 0.85)");
	c.fillStyle = beam;
	c.fillRect(0, 0, size, size);
	c.strokeStyle = "#6fcf5c";
	c.lineWidth = size * 0.018;
	for (const r of [0.16, 0.31, 0.46]) {
		c.beginPath();
		c.arc(mid, mid, size * r, 0, 7);
		c.stroke();
	}
	c.beginPath();
	c.moveTo(mid, 0);
	c.lineTo(mid, size);
	c.moveTo(0, mid);
	c.lineTo(size, mid);
	c.stroke();
}

/** A cut gem, its point down. */
function gem(r, color) {
	const material = new MeshStandardMaterial({
		color,
		emissive: color,
		emissiveIntensity: 0.25,
		flatShading: true,
		roughness: 0.7,
	});
	const mesh = new Mesh(new OctahedronGeometry(r, 0), material);
	mesh.scale.set(0.8, 1, 0.5);
	mesh.rotation.y = 0.35;
	return mesh;
}

/** A gold coin facing the viewer. */
function coin(r, gold) {
	const g = new Group();
	g.add(put(disc(r), 0.09, 0.02, gold), ring(r * 0.84, r * 0.12, gold));
	g.children[1].position.z = 0.09;
	return g;
}

export const lootRadar = {
	build: () => {
		const g = new Group();
		const dark = paint("#3c4045", 281, { dark: 0.3, light: 0.25 });
		const shell = paint("#d8862c", 2811, {
			dark: 0.2,
			light: 0.25,
			specks: 60,
		});
		const screen = printed("#17482a", 2812, sweep);
		const gold = paint("#f3bd3a", 2815, { dark: 0.1, light: 0.3 });
		g.add(
			put(roundedRect(2.3, 2.9, 0.42, 0, -0.2), 0.5, 0.1, shell, 0, 0, -0.5),
			put(disc(1), 0.1, 0.02, screen, 0, 0.12, 0),
			ring(1, 0.13, dark)
		);
		g.children[2].position.set(0, 0.12, 0.06);
		// Rubber grips, the aerial, a button and two knobs.
		for (const x of [-1.16, 1.16]) {
			g.add(
				put(roundedRect(0.18, 1.5, 0.06, x, -0.1), 0.6, 0.05, dark, 0, 0, -0.55)
			);
		}
		g.add(
			rod(0.09, dark, [0.78, 1.2], [0.78, 1.62], -0.25),
			rod(0.05, steel(), [0.78, 1.6], [0.78, 2.1], -0.25),
			ball(0.12, paint(RED, 2813, {}), 0.78, 2.14, -0.25)
		);
		const knob = paint(RED, 2814, {});
		for (const [x, material] of [
			[-0.6, knob],
			[0, dark],
			[0.6, dark],
		]) {
			g.add(ball(0.15, material, x, -1.32, 0.02, 0.6));
		}
		const jewel = gem(0.4, "#43c5e8");
		jewel.position.set(-0.36, 0.44, 0.24);
		const big = coin(0.28, gold);
		big.position.set(0.4, -0.14, 0.14);
		const small = coin(0.2, gold);
		small.position.set(-0.28, -0.42, 0.14);
		g.add(jewel, big, small);
		return g;
	},
	fit: 0.92,
	pose: { x: 0.08, y: -0.42, z: -0.12 },
};

/** A smiling yellow face of radius `r`. */
function smiley(r, seed) {
	const face = printed("#f0bd33", seed, (c, size) => {
		const s = size / 100;
		c.fillStyle = "#3a2416";
		for (const x of [35, 65]) {
			c.beginPath();
			c.ellipse(x * s, 37 * s, 6.5 * s, 11 * s, 0, 0, 7);
			c.fill();
		}
		c.beginPath();
		c.moveTo(20 * s, 56 * s);
		c.quadraticCurveTo(50 * s, 66 * s, 80 * s, 56 * s);
		c.quadraticCurveTo(74 * s, 86 * s, 50 * s, 86 * s);
		c.quadraticCurveTo(26 * s, 86 * s, 20 * s, 56 * s);
		c.fill();
		c.fillStyle = "#c8453c";
		c.beginPath();
		c.ellipse(50 * s, 78 * s, 13 * s, 6 * s, 0, 0, 7);
		c.fill();
	});
	return put(disc(r), r * 0.3, r * 0.1, face);
}

export const emoteEnlarger = {
	build: () => {
		const g = new Group();
		const metal = steel();
		const lens = paint("#a9d3dc", 275, { dark: 0.1, light: 0.3 });
		const glass = new Group();
		const big = smiley(0.88, 2751);
		big.position.z = 0.06;
		glass.add(put(disc(1.2), 0.08, 0.02, lens), big, ring(1.2, 0.16, metal));
		glass.children[2].position.z = 0.1;
		glass.add(
			rod(0.13, brass(), [0, -1.3], [0, -1.62], 0.08),
			rod(
				0.2,
				wood("#8a3f2c", 2752, { upright: true }),
				[0, -1.6],
				[0, -2.7],
				0.08
			),
			ball(0.2, brass(), 0, -2.7, 0.08)
		);
		glass.rotation.z = 0.76;
		big.rotation.z = -0.76;
		const small = smiley(0.44, 2753);
		small.position.set(-0.98, -1.44, 0.4);
		g.add(glass, small);
		return g;
	},
	fit: 0.9,
	pose: { x: 0.06, y: -0.34, z: 0 },
};
