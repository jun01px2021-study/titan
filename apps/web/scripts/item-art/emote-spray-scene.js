// The Emote Spray (titan#1428), built in code on the shared item stage
// (item-art-stage.js): a dented-looking steel spray can with an orange paper
// label, a smiling face stencilled on it, and a red cap with its nozzle.
import {
	CylinderGeometry,
	Group,
	LatheGeometry,
	Mesh,
	MeshPhysicalMaterial,
	Vector2,
} from "three";
import { canvas2d, colorTexture, noise } from "./item-art-stage.js";

/** Can radius, and the label's bottom and top. */
const CAN = { r: 0.46, top: 0.42, under: -0.62 };

const paint = (color, extra = {}) =>
	new MeshPhysicalMaterial({ color, roughness: 0.6, ...extra });

/** A lathe from [radius, height] pairs. */
const lathe = (pairs, material) =>
	new Mesh(
		new LatheGeometry(
			pairs.map(([r, y]) => new Vector2(r, y)),
			72
		),
		material
	);

/** The stencilled face, `r` wide each way, round (x, y). */
function face(c, x, y, r) {
	c.fillStyle = "#f3e6c8";
	c.beginPath();
	c.arc(x, y, r, 0, Math.PI * 2);
	c.fill();
	c.fillStyle = "#4a2414";
	for (const side of [-1, 1]) {
		c.beginPath();
		c.ellipse(
			x + side * r * 0.34,
			y - r * 0.24,
			r * 0.11,
			r * 0.2,
			0,
			0,
			Math.PI * 2
		);
		c.fill();
	}
	c.strokeStyle = "#4a2414";
	c.lineCap = "round";
	c.lineWidth = r * 0.14;
	c.beginPath();
	c.arc(x, y + r * 0.02, r * 0.58, 0.35, Math.PI - 0.35);
	c.stroke();
}

/** The label round the can, with rubbed paint near its edges. */
function label() {
	const w = 2048;
	const h = 740;
	const [canvas, c] = canvas2d(w, h);
	c.fillStyle = "#c8652a";
	c.fillRect(0, 0, w, h);
	c.fillStyle = "#f3e6c8";
	c.fillRect(0, 40, w, 26);
	c.fillRect(0, h - 66, w, 26);
	face(c, w / 2, h / 2, 215);
	const rand = noise(1428);
	for (let i = 0; i < 90; i += 1) {
		const edge = rand() < 0.5 ? rand() * 46 : h - rand() * 46;
		c.fillStyle = "rgba(120, 112, 104, 0.8)";
		c.beginPath();
		c.ellipse(
			rand() * w,
			edge,
			4 + rand() * 22,
			2 + rand() * 6,
			rand(),
			0,
			Math.PI * 2
		);
		c.fill();
	}
	return colorTexture(canvas);
}

function buildCan() {
	const { r, top, under } = CAN;
	const can = new Group();
	const steel = paint(0x8f_8d_8a, { metalness: 0.4 });
	// Rolled bottom seam, body, rolled shoulder seam and the dome.
	const shell = lathe(
		[
			[0, -0.9],
			[r + 0.01, -0.9],
			[r + 0.035, -0.86],
			[r + 0.01, -0.82],
			[r, -0.8],
			[r, 0.56],
			[r + 0.01, 0.58],
			[r + 0.035, 0.62],
			[r + 0.01, 0.66],
			[r - 0.04, 0.72],
			[r - 0.14, 0.8],
			[r - 0.2, 0.83],
			[0, 0.83],
		],
		steel
	);
	const wrap = new Mesh(
		new CylinderGeometry(r + 0.006, r + 0.006, top - under, 96, 1, true),
		paint(0xff_ff_ff, { map: label() })
	);
	wrap.position.y = (top + under) / 2;
	// The label's middle is opposite the cylinder's seam: turn it to +Z.
	wrap.rotation.y = Math.PI;
	const red = paint(0xb8_38_3b);
	const cap = lathe(
		[
			[0.23, 0.82],
			[0.23, 1.02],
			[0.21, 1.05],
			[0.15, 1.06],
			[0.14, 1.2],
			[0.12, 1.23],
			[0, 1.23],
		],
		red
	);
	const nozzle = new Mesh(
		new CylinderGeometry(0.035, 0.035, 0.06, 20),
		paint(0x2c_28_28)
	);
	nozzle.rotation.x = Math.PI / 2;
	nozzle.position.set(0, 1.14, 0.14);
	can.add(shell, wrap, cap, nozzle);
	return can;
}

export const emoteSpray = {
	build: buildCan,
	fit: 0.88,
	pose: { x: 0.3, y: -0.3, z: -0.2 },
};
