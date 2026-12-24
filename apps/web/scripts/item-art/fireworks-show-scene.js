// The Fireworks Show (titan#1979), built in code on the shared item stage
// (item-art-stage.js).
//
//   box       a firework battery: a dark red box with gold stars and gold foil
//             edges, nine striped paper tubes out of its top and a fuse
//   sky       three bursts over it, each a ball of straight trails with a
//             bright spark at every end, and the trails that carried them up
import {
	BoxGeometry,
	CatmullRomCurve3,
	CylinderGeometry,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	SphereGeometry,
	TorusGeometry,
	TubeGeometry,
	Vector3,
} from "three";
import { canvas2d, colorTexture, noise } from "./item-art-stage.js";

const BOX = { height: 0.62, side: 1.12 };
const TUBE = { length: 0.4, radius: 0.15, step: 0.34 };
const UP = new Vector3(0, 1, 0);

/** The bursts: where, how big, how many trails, and their colours. */
const BURSTS = [
	{
		at: [0, 1.32, 0],
		color: 0xf6_c0_42,
		end: 0xff_ec_a8,
		size: 0.62,
		trails: 46,
	},
	{
		at: [-0.74, 0.86, 0.12],
		color: 0xd8_36_30,
		end: 0xff_b0_98,
		size: 0.42,
		trails: 34,
	},
	{
		at: [0.76, 0.92, 0.08],
		color: 0x46_8c_dc,
		end: 0xc0_e4_ff,
		size: 0.44,
		trails: 34,
	},
];

const paint = (color, extra = {}) =>
	new MeshPhysicalMaterial({
		clearcoat: 0.6,
		clearcoatRoughness: 0.3,
		color,
		roughness: 0.45,
		...extra,
	});

const foil = () => paint(0xf0_be_4a, { metalness: 0.9, roughness: 0.28 });

function star(c, x, y, radius) {
	c.beginPath();
	for (let i = 0; i < 10; i += 1) {
		const r = i % 2 === 0 ? radius : radius * 0.42;
		const angle = (i * Math.PI) / 5 - Math.PI / 2;
		c.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
	}
	c.closePath();
	c.fill();
}

/** A side of the box: deep red paper with one big gold star and small ones. */
function paper() {
	const w = 1024;
	const h = 568;
	const [canvas, c] = canvas2d(w, h);
	const red = c.createLinearGradient(0, 0, 0, h);
	red.addColorStop(0, "#a8241f");
	red.addColorStop(1, "#6d1213");
	c.fillStyle = red;
	c.fillRect(0, 0, w, h);
	c.fillStyle = "#f2bf4a";
	star(c, w / 2, h / 2 + 12, 190);
	for (const [x, y, r] of [
		[150, 150, 58],
		[874, 150, 58],
		[170, 420, 44],
		[854, 420, 44],
		[300, 90, 26],
		[724, 90, 26],
		[300, 490, 26],
		[724, 490, 26],
	]) {
		star(c, x, y, r);
	}
	return colorTexture(canvas);
}

/** Cream and blue bands round a tube. */
function bands() {
	const [canvas, c] = canvas2d(256, 256);
	c.fillStyle = "#f6e8c8";
	c.fillRect(0, 0, 256, 256);
	c.fillStyle = "#3f78b4";
	for (let y = 20; y < 256; y += 96) {
		c.fillRect(0, y, 256, 48);
	}
	return colorTexture(canvas);
}

function buildBox() {
	const box = new Group();
	const { height, side } = BOX;
	box.add(
		new Mesh(
			new BoxGeometry(side, height, side),
			paint(0xff_ff_ff, { map: paper() })
		),
		// The lid is plain: the tubes stand in it.
		new Mesh(
			new BoxGeometry(side * 0.98, 0.02, side * 0.98).translate(
				0,
				height / 2 + 0.005,
				0
			),
			paint(0x5a_12_14, { roughness: 0.7 })
		)
	);
	for (const y of [height / 2, -height / 2]) {
		for (const turn of [0, 1, 2, 3]) {
			const edge = new Mesh(
				new CylinderGeometry(0.035, 0.035, side + 0.06, 20),
				foil()
			);
			edge.rotation.z = Math.PI / 2;
			edge.position.set(0, y, side / 2);
			const arm = new Group();
			arm.add(edge);
			arm.rotation.y = (turn * Math.PI) / 2;
			box.add(arm);
		}
	}
	const wrap = paint(0xff_ff_ff, { map: bands(), roughness: 0.6 });
	const dark = paint(0x24_18_18, { clearcoat: 0, roughness: 0.95 });
	for (const x of [-1, 0, 1]) {
		for (const z of [-1, 0, 1]) {
			const tube = new Group();
			const { length, radius } = TUBE;
			const mouth = new Mesh(new TorusGeometry(radius, 0.022, 14, 48), foil());
			mouth.rotation.x = Math.PI / 2;
			mouth.position.y = length / 2;
			const hole = new Mesh(
				new CylinderGeometry(radius * 0.86, radius * 0.86, 0.012, 48),
				dark
			);
			hole.position.y = length / 2 + 0.004;
			tube.add(
				new Mesh(new CylinderGeometry(radius, radius, length, 48), wrap),
				mouth,
				hole
			);
			tube.position.set(
				x * TUBE.step,
				height / 2 + length / 2 - 0.08,
				z * TUBE.step
			);
			box.add(tube);
		}
	}
	const fuse = new CatmullRomCurve3(
		[
			[0.5, -0.05, 0.56],
			[0.62, 0.02, 0.64],
			[0.7, -0.14, 0.7],
			[0.84, -0.1, 0.7],
		].map(([x, y, z]) => new Vector3(x, y, z))
	);
	const spark = new Mesh(
		new SphereGeometry(0.06, 24, 16),
		paint(0xff_c0_50, { emissive: 0xff_80_20, emissiveIntensity: 0.9 })
	);
	spark.position.set(0.86, -0.09, 0.7);
	box.add(
		new Mesh(
			new TubeGeometry(fuse, 40, 0.022, 12),
			paint(0xe8_dc_c0, { clearcoat: 0, roughness: 0.9 })
		),
		spark
	);
	return box;
}

/** A straight trail from `from` to `to`, thinner at its start. */
function trail(from, to, width, material) {
	const way = new Vector3().subVectors(to, from);
	const mesh = new Mesh(
		new CylinderGeometry(width, width * 0.3, way.length(), 10),
		material
	);
	mesh.position.addVectors(from, to).multiplyScalar(0.5);
	mesh.quaternion.setFromUnitVectors(UP, way.normalize());
	return mesh;
}

/** One burst: trails evenly over a ball, a spark at the end of each. */
function buildBurst({ at, color, end, size, trails }, random) {
	const burst = new Group();
	const line = paint(color, { emissive: color, emissiveIntensity: 0.45 });
	const tip = paint(end, { emissive: end, emissiveIntensity: 0.6 });
	const golden = Math.PI * (3 - Math.sqrt(5));
	for (let i = 0; i < trails; i += 1) {
		const y = 1 - (2 * (i + 0.5)) / trails;
		const flat = Math.sqrt(1 - y * y);
		const way = new Vector3(
			Math.cos(golden * i) * flat,
			y,
			Math.sin(golden * i) * flat
		);
		const reach = size * (0.82 + random() * 0.18);
		const to = way.clone().multiplyScalar(reach);
		const spark = new Mesh(new SphereGeometry(size * 0.055, 14, 10), tip);
		spark.position.copy(to);
		burst.add(
			trail(way.multiplyScalar(size * 0.2), to, size * 0.026, line),
			spark
		);
	}
	burst.position.set(...at);
	return burst;
}

function buildShow() {
	const show = new Group();
	const box = buildBox();
	box.position.y = -0.62;
	show.add(box);
	const random = noise(1979);
	const smoke = paint(0xff_dc_94, {
		emissive: 0xff_b0_40,
		emissiveIntensity: 0.35,
	});
	for (const burst of BURSTS) {
		const [x, y, z] = burst.at;
		show.add(
			buildBurst(burst, random),
			trail(
				new Vector3(Math.sign(x) * TUBE.step, -0.02, 0),
				new Vector3(x * 0.9, y - burst.size * 0.55, z),
				0.022,
				smoke
			)
		);
	}
	return show;
}

export const fireworksShow = {
	build: buildShow,
	fit: 0.9,
	pose: { x: 0.3, y: -0.5, z: 0 },
};
