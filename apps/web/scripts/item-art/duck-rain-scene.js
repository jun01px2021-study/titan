// The Duck Rain (titan#935), built in code on the shared item stage
// (item-art-stage.js).
//
//   duck       a yellow rubber duck: round body with a turned up tail, wings,
//              head, orange beak and black eyes
//   umbrella   red and cream panels on a steel stick with a wooden hook, held
//              over the duck's head
import {
	CapsuleGeometry,
	CylinderGeometry,
	DoubleSide,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	SphereGeometry,
	TorusGeometry,
} from "three";
import { canvas2d, colorTexture } from "./item-art-stage.js";

const PANELS = 8;
const CANOPY = { angle: Math.PI * 0.4, flat: 0.78, r: 1.18, y: 0.82 };
const STICK = { x: 0.62, z: 0.12 };

const paint = (color, extra = {}) =>
	new MeshPhysicalMaterial({
		clearcoat: 0.35,
		clearcoatRoughness: 0.45,
		color,
		roughness: 0.55,
		...extra,
	});

const ball = new SphereGeometry(1, 64, 48);

/** An egg-shaped lump at `at`, `size` from its centre to each side. */
function lump(material, at, size, turn = [0, 0, 0]) {
	const mesh = new Mesh(ball, material);
	mesh.position.set(...at);
	mesh.scale.set(...size);
	mesh.rotation.set(...turn);
	return mesh;
}

function buildDuck() {
	const duck = new Group();
	const yellow = paint(0xf4_c4_30);
	const shade = paint(0xe2_a8_20);
	const orange = paint(0xe0_74_24);
	const black = paint(0x1c_1a_18, { clearcoat: 0.8, roughness: 0.25 });
	const white = paint(0xf4_ee_e0);
	duck.add(
		lump(yellow, [0, -0.62, 0], [0.7, 0.54, 0.88]),
		lump(yellow, [0, -0.36, -0.78], [0.3, 0.2, 0.42], [0.75, 0, 0]),
		lump(yellow, [0, 0.14, 0.42], [0.47, 0.46, 0.47]),
		lump(yellow, [0, -0.24, 0.36], [0.4, 0.3, 0.4]),
		lump(orange, [0, 0.1, 0.9], [0.25, 0.07, 0.26], [-0.12, 0, 0]),
		lump(orange, [0, 0.01, 0.84], [0.2, 0.05, 0.2], [0.12, 0, 0])
	);
	for (const side of [-1, 1]) {
		duck.add(
			lump(
				shade,
				[side * 0.62, -0.52, -0.08],
				[0.14, 0.3, 0.5],
				[0.25, 0, side * -0.25]
			),
			lump(white, [side * 0.2, 0.28, 0.78], [0.11, 0.13, 0.08]),
			lump(black, [side * 0.21, 0.28, 0.84], [0.065, 0.08, 0.045])
		);
	}
	return duck;
}

/** Red and cream panels, with a darker seam between two of them. */
function panels() {
	const w = 1024;
	const [canvas, c] = canvas2d(w, 256);
	const step = w / PANELS;
	for (let i = 0; i < PANELS; i += 1) {
		c.fillStyle = i % 2 === 0 ? "#b8383b" : "#efe0bd";
		c.fillRect(i * step, 0, step, 256);
		c.fillStyle = "rgba(60,24,16,0.45)";
		c.fillRect(i * step - 3, 0, 6, 256);
	}
	return colorTexture(canvas);
}

function buildUmbrella() {
	const umbrella = new Group();
	const steel = paint(0xb8_bc_c0, { metalness: 0.8, roughness: 0.35 });
	const wood = paint(0x8a_52_2c);
	const top = CANOPY.y + CANOPY.r * CANOPY.flat;
	const canopy = new Mesh(
		new SphereGeometry(CANOPY.r, 96, 40, 0, Math.PI * 2, 0, CANOPY.angle),
		paint(0xff_ff_ff, { map: panels(), roughness: 0.75, side: DoubleSide })
	);
	canopy.scale.y = CANOPY.flat;
	canopy.position.y = CANOPY.y;
	const rim = new Mesh(
		new TorusGeometry(CANOPY.r * Math.sin(CANOPY.angle), 0.02, 12, 96),
		paint(0x8a_26_2a)
	);
	rim.rotation.x = Math.PI / 2;
	rim.position.y = CANOPY.y + CANOPY.r * Math.cos(CANOPY.angle) * CANOPY.flat;
	const tip = new Mesh(new CapsuleGeometry(0.035, 0.12, 8, 20), steel);
	tip.position.y = top + 0.06;
	const length = top + 0.62;
	const stick = new Mesh(new CylinderGeometry(0.03, 0.03, length, 24), steel);
	stick.position.y = top - length / 2;
	const hook = new Mesh(new TorusGeometry(0.12, 0.045, 16, 48, Math.PI), wood);
	hook.rotation.z = Math.PI;
	hook.position.set(0.12, -0.62, 0);
	const grip = new Mesh(new CapsuleGeometry(0.05, 0.24, 8, 24), wood);
	grip.position.y = -0.48;
	umbrella.add(canopy, rim, tip, stick, hook, grip);
	umbrella.position.set(STICK.x, 0, STICK.z);
	umbrella.rotation.z = 0.24;
	return umbrella;
}

export const duckRain = {
	build() {
		const item = new Group();
		item.add(buildDuck(), buildUmbrella());
		return item;
	},
	fit: 0.9,
	pose: { x: 0.14, y: -0.55, z: 0 },
};
