// The Grand Finale (titan#1382), built in code on the shared item stage
// (item-art-stage.js).
//
//   rocket    a fat firework rocket: striped paper tube, gold foil bands, a
//             red nose cone with a gold tip, a wooden guide stick and a nozzle
//   bursts    three firework bursts in the sky behind it (drawn under the
//             model), and the rainbow spark trail RTD's Firework perk leaves
import {
	ConeGeometry,
	CylinderGeometry,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	SphereGeometry,
	TorusGeometry,
	Vector3,
} from "three";
import { canvas2d, colorTexture, noise, sparkle } from "./item-art-stage.js";

const TUBE = { length: 1.05, radius: 0.27 };
const NOSE = 0.52;
const TAIL = new Vector3(0, -TUBE.length / 2 - 0.12, 0);
const TRAIL = [
	"255, 96, 84",
	"255, 176, 64",
	"255, 236, 110",
	"110, 230, 130",
	"96, 170, 255",
	"206, 120, 255",
];

const paint = (color, extra = {}) =>
	new MeshPhysicalMaterial({
		clearcoat: 0.7,
		clearcoatRoughness: 0.25,
		color,
		roughness: 0.42,
		...extra,
	});

/** Red and cream spiral stripes, seamless round the tube. */
function wrapper() {
	const w = 1024;
	const h = 640;
	const [canvas, c] = canvas2d(w, h);
	c.fillStyle = "#f6e8c8";
	c.fillRect(0, 0, w, h);
	const band = w / 8;
	const slant = w / 4;
	c.fillStyle = "#c62f2b";
	for (let i = -8; i < 16; i += 2) {
		const x = i * band;
		c.beginPath();
		c.moveTo(x, h);
		c.lineTo(x + band, h);
		c.lineTo(x + band + slant, 0);
		c.lineTo(x + slant, 0);
		c.closePath();
		c.fill();
	}
	return colorTexture(canvas);
}

function buildRocket() {
	const rocket = new Group();
	const half = TUBE.length / 2;
	const foil = paint(0xf0_be_4a, { metalness: 0.9, roughness: 0.26 });
	const tube = new Mesh(
		new CylinderGeometry(TUBE.radius, TUBE.radius, TUBE.length, 96, 1),
		paint(0xff_ff_ff, { map: wrapper() })
	);
	rocket.add(tube);
	for (const y of [half, -half]) {
		const ring = new Mesh(
			new TorusGeometry(TUBE.radius + 0.005, 0.04, 20, 96),
			foil
		);
		ring.rotation.x = Math.PI / 2;
		ring.position.y = y;
		rocket.add(ring);
	}
	const nose = new Mesh(
		new ConeGeometry(TUBE.radius + 0.09, NOSE, 96),
		paint(0xd2_30_2c)
	);
	nose.position.y = half + 0.03 + NOSE / 2;
	const tip = new Mesh(new SphereGeometry(0.055, 32, 24), foil);
	tip.position.y = half + 0.03 + NOSE;
	const nozzle = new Mesh(
		new CylinderGeometry(0.12, 0.18, 0.14, 48),
		paint(0x3a_34_38, { metalness: 0.6 })
	);
	nozzle.position.y = -half - 0.07;
	const stick = new Mesh(
		new CylinderGeometry(0.035, 0.035, 1.75, 20),
		paint(0xb0_7a_44, { clearcoat: 0.1, roughness: 0.8 })
	);
	stick.position.set(TUBE.radius + 0.045, -0.72, 0);
	rocket.add(nose, tip, nozzle, stick);
	return rocket;
}

/** A burst's outer and inner streaks; the inner ones sit half a step round. */
const BURST_RINGS = [
	{ count: 20, reach: 0.88, turn: 0 },
	{ count: 12, reach: 0.55, turn: 0.5 },
];

/** One firework burst: tapered streaks with a bright bead at the end of each. */
function burst(ctx, x, y, r, color, seed) {
	const rand = noise(seed);
	ctx.save();
	ctx.globalCompositeOperation = "lighter";
	const core = ctx.createRadialGradient(x, y, 0, x, y, r * 0.7);
	core.addColorStop(0, `rgba(${color}, 0.55)`);
	core.addColorStop(1, `rgba(${color}, 0)`);
	ctx.fillStyle = core;
	ctx.fillRect(x - r, y - r, r * 2, r * 2);
	ctx.lineCap = "round";
	for (const ring of BURST_RINGS) {
		for (let i = 0; i < ring.count; i += 1) {
			const a = ((i + ring.turn) / ring.count) * Math.PI * 2;
			const reach = r * ring.reach * (0.9 + rand() * 0.2);
			const [dx, dy] = [Math.cos(a), Math.sin(a)];
			const line = ctx.createLinearGradient(
				x,
				y,
				x + dx * reach,
				y + dy * reach
			);
			line.addColorStop(0.15, `rgba(${color}, 0)`);
			line.addColorStop(1, `rgba(${color}, 1)`);
			ctx.strokeStyle = line;
			ctx.lineWidth = r * 0.035;
			ctx.beginPath();
			ctx.moveTo(x + dx * r * 0.12, y + dy * r * 0.12);
			ctx.lineTo(x + dx * reach, y + dy * reach);
			ctx.stroke();
			ctx.fillStyle = "rgba(255, 250, 230, 0.95)";
			ctx.beginPath();
			ctx.arc(x + dx * reach, y + dy * reach, r * 0.034, 0, Math.PI * 2);
			ctx.fill();
		}
	}
	ctx.restore();
}

/** The rainbow exhaust: soft coloured bands, then loose sparks. */
function trail(ctx, at, size) {
	const [x, y] = at(TAIL);
	const [nx, ny] = at(TAIL.clone().add(new Vector3(0, -1, 0)));
	const len = Math.hypot(nx - x, ny - y);
	const [dx, dy] = [(nx - x) / len, (ny - y) / len];
	const reach = size * 0.3;
	const rand = noise(1382);
	ctx.save();
	ctx.globalCompositeOperation = "lighter";
	ctx.lineCap = "round";
	TRAIL.forEach((color, i) => {
		const side = (i - (TRAIL.length - 1) / 2) * size * 0.02;
		const [ex, ey] = [
			x + dx * reach - dy * side * 2,
			y + dy * reach + dx * side * 2,
		];
		const fade = ctx.createLinearGradient(x, y, ex, ey);
		fade.addColorStop(0, `rgba(${color}, 0.95)`);
		fade.addColorStop(1, `rgba(${color}, 0)`);
		ctx.strokeStyle = fade;
		ctx.lineWidth = size * 0.024;
		ctx.beginPath();
		ctx.moveTo(x - dy * side * 0.5, y + dx * side * 0.5);
		ctx.lineTo(ex, ey);
		ctx.stroke();
	});
	for (let i = 0; i < 36; i += 1) {
		const t = 0.2 + rand() * 0.85;
		const off = (rand() - 0.5) * size * 0.2 * t;
		ctx.fillStyle = `rgba(${TRAIL[i % TRAIL.length]}, ${1.05 - t * 0.7})`;
		ctx.beginPath();
		ctx.arc(
			x + dx * reach * t - dy * off,
			y + dy * reach * t + dx * off,
			size * (0.003 + rand() * 0.004),
			0,
			Math.PI * 2
		);
		ctx.fill();
	}
	ctx.restore();
}

export const grandFinale = {
	build: buildRocket,
	fit: 0.74,
	glow: [255, 181, 46],
	overlay(ctx, at, size) {
		const [x, y] = at(new Vector3(-0.12, 0.42, TUBE.radius));
		sparkle(ctx, x, y, size * 0.05);
		sparkle(ctx, size * 0.88, size * 0.6, size * 0.035);
		sparkle(ctx, size * 0.14, size * 0.52, size * 0.03);
	},
	pose: { x: 0.28, y: -0.35, z: -0.5 },
	underlay(ctx, at, size) {
		burst(ctx, size * 0.27, size * 0.27, size * 0.23, "96, 176, 255", 11);
		burst(ctx, size * 0.79, size * 0.74, size * 0.17, "214, 116, 255", 23);
		burst(ctx, size * 0.8, size * 0.22, size * 0.17, "255, 190, 70", 37);
		trail(ctx, at, size);
	},
};
