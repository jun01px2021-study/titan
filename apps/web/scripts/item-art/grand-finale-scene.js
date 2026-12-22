// The Grand Finale (titan#1382), built in code on the shared item stage
// (item-art-stage.js).
//
//   rocket    a fat firework rocket: striped paper tube, gold foil bands, a
//             red nose cone with a gold tip, a wooden guide stick and a nozzle
import {
	ConeGeometry,
	CylinderGeometry,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	SphereGeometry,
	TorusGeometry,
} from "three";
import { canvas2d, colorTexture } from "./item-art-stage.js";

const TUBE = { length: 1.05, radius: 0.27 };
const NOSE = 0.52;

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

export const grandFinale = {
	build: buildRocket,
	fit: 0.74,
	pose: { x: 0.28, y: -0.35, z: -0.5 },
};
