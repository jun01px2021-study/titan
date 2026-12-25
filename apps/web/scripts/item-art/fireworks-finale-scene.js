// The Fireworks Finale (titan#935), built in code on the shared item stage
// (item-art-stage.js): three firework rockets in a bundle.
//
//   rocket   a paper tube with stripes, a pointed cap, two gold paper rings, a
//            wooden stick and a short fuse
//   ribbon   a cream band around the three with a knot in front
import {
	CapsuleGeometry,
	CatmullRomCurve3,
	ConeGeometry,
	CylinderGeometry,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	SphereGeometry,
	TorusGeometry,
	TubeGeometry,
	Vector3,
} from "three";
import { canvas2d, colorTexture } from "./item-art-stage.js";

const TUBE = { length: 1.25, r: 0.25 };

/** Where each rocket stands, how it leans, and its colours. */
const ROCKETS = [
	{ at: [-0.36, -0.08, 0], cap: 0x9c_28_28, lean: 0.17, paper: "#b8383b" },
	{ at: [0.36, -0.08, 0], cap: 0x2c_56_80, lean: -0.17, paper: "#4a7fa8" },
	{ at: [0, 0.2, 0.3], cap: 0xc0_82_24, lean: 0, paper: "#d9a23a" },
];

const paint = (color, extra = {}) =>
	new MeshPhysicalMaterial({
		clearcoat: 0.3,
		clearcoatRoughness: 0.5,
		color,
		roughness: 0.6,
		...extra,
	});

/** Paper with cream stripes that wind around the tube. */
function stripes(color) {
	const size = 512;
	const [canvas, c] = canvas2d(size, size);
	c.fillStyle = color;
	c.fillRect(0, 0, size, size);
	c.fillStyle = "#efe2c4";
	const step = size / 4;
	for (let x = -size; x < size * 2; x += step) {
		c.beginPath();
		c.moveTo(x, 0);
		c.lineTo(x + step * 0.36, 0);
		c.lineTo(x + step * 0.36 + size, size);
		c.lineTo(x + size, size);
		c.closePath();
		c.fill();
	}
	return colorTexture(canvas);
}

function buildRocket({ at, cap, lean, paper }) {
	const rocket = new Group();
	const { length, r } = TUBE;
	const gold = paint(0xdc_ac_48, { metalness: 0.8, roughness: 0.35 });
	const tube = new Mesh(
		new CylinderGeometry(r, r, length, 72),
		paint(0xff_ff_ff, { map: stripes(paper) })
	);
	const nose = new Mesh(new ConeGeometry(r * 1.24, 0.56, 72), paint(cap));
	nose.position.y = length / 2 + 0.28;
	const tip = new Mesh(new SphereGeometry(0.035, 24, 16), paint(cap));
	tip.position.y = length / 2 + 0.55;
	rocket.add(tube, nose, tip);
	for (const y of [-length / 2 + 0.05, length / 2 - 0.05]) {
		const ring = new Mesh(new TorusGeometry(r, 0.035, 16, 72), gold);
		ring.rotation.x = Math.PI / 2;
		ring.position.y = y;
		rocket.add(ring);
	}
	const stick = new Mesh(
		new CapsuleGeometry(0.045, 1.5, 8, 20),
		paint(0xb0_7c_4a)
	);
	stick.position.set(0, -length / 2 - 0.62, -r + 0.08);
	const fuse = new Mesh(
		new TubeGeometry(
			new CatmullRomCurve3([
				new Vector3(0, -length / 2, 0.06),
				new Vector3(0.03, -length / 2 - 0.16, 0.1),
				new Vector3(0.12, -length / 2 - 0.28, 0.08),
				new Vector3(0.14, -length / 2 - 0.42, 0.14),
			]),
			40,
			0.024,
			12
		),
		paint(0x5a_50_46)
	);
	rocket.add(stick, fuse);
	rocket.position.set(...at);
	rocket.rotation.z = lean;
	return rocket;
}

function buildRibbon() {
	const ribbon = new Group();
	const cloth = paint(0xe9_dc_c0, { clearcoat: 0.1, roughness: 0.8 });
	// Around the outside of the three tubes.
	const path = [
		[-0.62, 0.06],
		[-0.46, -0.24],
		[0, -0.3],
		[0.46, -0.24],
		[0.62, 0.06],
		[0.34, 0.44],
		[0, 0.6],
		[-0.34, 0.44],
	].map(([x, z]) => new Vector3(x, 0, z));
	const band = new Mesh(
		new TubeGeometry(new CatmullRomCurve3(path, true), 200, 0.045, 14, true),
		cloth
	);
	band.scale.y = 2.6;
	const knot = new Mesh(new SphereGeometry(0.1, 40, 28), cloth);
	knot.position.set(0, 0, 0.62);
	ribbon.add(band, knot);
	for (const side of [-1, 1]) {
		const loop = new Mesh(new TorusGeometry(0.14, 0.045, 16, 48), cloth);
		loop.scale.set(1.25, 0.75, 1);
		loop.position.set(side * 0.22, 0.05, 0.62);
		loop.rotation.z = side * 0.35;
		ribbon.add(loop);
	}
	ribbon.position.y = -0.18;
	return ribbon;
}

export const fireworksFinale = {
	build() {
		const bundle = new Group();
		for (const rocket of ROCKETS) {
			bundle.add(buildRocket(rocket));
		}
		bundle.add(buildRibbon());
		return bundle;
	},
	fit: 0.92,
	pose: { x: 0.1, y: -0.35, z: -0.3 },
};
