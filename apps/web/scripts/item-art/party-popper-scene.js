// The Party Popper (titan#1051), built in code on the shared item stage
// (item-art-stage.js).
//
//   cone      a chunky paper cone with spiral stripes in red, gold and blue,
//             a gold foil rim round the mouth and a pull string with a ring
//             hanging from the tip
//   burst     confetti (strips and dots) and curly streamers coming out
//             of the mouth
import {
	BackSide,
	BufferGeometry,
	CatmullRomCurve3,
	CylinderGeometry,
	DoubleSide,
	Float32BufferAttribute,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	SphereGeometry,
	TorusGeometry,
	TubeGeometry,
	Vector3,
} from "three";
import { canvas2d, colorTexture, noise } from "./item-art-stage.js";

/** Cone: mouth and tip radius, and length along +Y (centred). */
const CONE = { length: 1.3, mouth: 0.42, tip: 0.07 };
const MOUTH = new Vector3(0, CONE.length / 2, 0);
const PALETTE = [0xd0_3a_32, 0xf2_b8_3a, 0x4f_86_c0, 0x6c_b8_4a, 0xe8_6a_b0];

const paint = (color, extra = {}) =>
	new MeshPhysicalMaterial({
		clearcoat: 0.6,
		clearcoatRoughness: 0.3,
		color,
		roughness: 0.45,
		side: DoubleSide,
		...extra,
	});

/** Spiral stripes that wrap seamlessly round the cone. */
function stripes() {
	const w = 1024;
	const h = 512;
	const [canvas, c] = canvas2d(w, h);
	const colors = [
		"#c8352e",
		"#f4e4bf",
		"#f0b43a",
		"#f4e4bf",
		"#3f78b4",
		"#f4e4bf",
	];
	const band = w / 12;
	const slant = w / 2;
	for (let i = -12; i < 24; i += 1) {
		c.fillStyle = colors[((i % 6) + 6) % 6];
		const x = i * band;
		c.beginPath();
		c.moveTo(x, h);
		c.lineTo(x + band + 1, h);
		c.lineTo(x + band + 1 + slant, 0);
		c.lineTo(x + slant, 0);
		c.closePath();
		c.fill();
	}
	// Painted shading: a little darker towards the tip.
	const shade = c.createLinearGradient(0, 0, 0, h);
	shade.addColorStop(0, "rgba(0, 0, 0, 0)");
	shade.addColorStop(1, "rgba(40, 10, 0, 0.35)");
	c.fillStyle = shade;
	c.fillRect(0, 0, w, h);
	return colorTexture(canvas);
}

function buildCone() {
	const cone = new Group();
	const geo = new CylinderGeometry(
		CONE.mouth,
		CONE.tip,
		CONE.length,
		72,
		16,
		true
	);
	cone.add(
		new Mesh(
			geo,
			new MeshPhysicalMaterial({
				clearcoat: 0.5,
				clearcoatRoughness: 0.35,
				map: stripes(),
				roughness: 0.55,
			})
		),
		new Mesh(
			geo,
			paint(0x3a_1c_10, { clearcoat: 0, roughness: 0.9, side: BackSide })
		)
	);
	const foil = paint(0xf0_c0_50, { metalness: 0.85, roughness: 0.3 });
	const rim = new Mesh(new TorusGeometry(CONE.mouth, 0.045, 20, 96), foil);
	rim.rotation.x = Math.PI / 2;
	rim.position.copy(MOUTH);
	const cap = new Mesh(new SphereGeometry(CONE.tip * 1.3, 24, 16), foil);
	cap.position.y = -CONE.length / 2;
	cone.add(rim, cap);
	// The pull string and its ring.
	const string = new CatmullRomCurve3(
		[
			[0, -0.66, 0],
			[0.04, -0.8, 0.02],
			[-0.06, -0.92, 0.04],
			[0.02, -1.02, 0.02],
		].map(([x, y, z]) => new Vector3(x, y, z))
	);
	const cord = paint(0xf6_ee_dc, { clearcoat: 0, roughness: 0.8 });
	cone.add(new Mesh(new TubeGeometry(string, 32, 0.016, 10), cord));
	const ring = new Mesh(new TorusGeometry(0.06, 0.018, 12, 32), foil);
	ring.position.set(0.02, -1.08, 0.02);
	cone.add(ring);
	return cone;
}

/** Two unit vectors at right angles to `d`. */
function basis(d) {
	const up = Math.abs(d.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
	const e1 = new Vector3().crossVectors(d, up).normalize();
	return [e1, new Vector3().crossVectors(d, e1).normalize()];
}

/** A curled ribbon (a flat strip along a helix) leaving the mouth. */
function streamer(phi, tilt, length, turns, width) {
	const d = new Vector3(
		Math.sin(tilt) * Math.cos(phi),
		Math.cos(tilt),
		Math.sin(tilt) * Math.sin(phi)
	);
	const [e1, e2] = basis(d);
	const n = 140;
	const pts = [];
	const radial = [];
	for (let i = 0; i <= n; i += 1) {
		const t = i / n;
		const a = turns * Math.PI * 2 * t + phi;
		const r = 0.03 + 0.1 * Math.sqrt(t);
		const out = e1
			.clone()
			.multiplyScalar(Math.cos(a))
			.addScaledVector(e2, Math.sin(a));
		pts.push(
			MOUTH.clone()
				.addScaledVector(d, length * t)
				.addScaledVector(out, r)
		);
		radial.push(out);
	}
	const positions = [];
	const index = [];
	pts.forEach((p, i) => {
		const next = pts[Math.min(n, i + 1)];
		const prev = pts[Math.max(0, i - 1)];
		const tangent = next.clone().sub(prev).normalize();
		const side = new Vector3()
			.crossVectors(tangent, radial[i])
			.normalize()
			.multiplyScalar(width / 2);
		positions.push(...p.clone().add(side), ...p.clone().sub(side));
		if (i < n) {
			const a = i * 2;
			index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
		}
	});
	const geo = new BufferGeometry();
	geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
	geo.setIndex(index);
	geo.computeVertexNormals();
	return geo;
}

function buildBurst() {
	const burst = new Group();
	const rand = noise(1051);
	const streamers = [
		[0.2, 0.42, 0.85, 1.8, 0.1],
		[1.9, 0.5, 0.75, 1.5, 0.1],
		[3.6, 0.38, 0.9, 1.7, 0.1],
	];
	streamers.forEach(([phi, tilt, len, turns, w], i) => {
		burst.add(
			new Mesh(
				streamer(phi, tilt, len, turns, w),
				paint(PALETTE[i % PALETTE.length])
			)
		);
	});
	const strip = new CylinderGeometry(1, 1, 1, 4, 1);
	const dot = new CylinderGeometry(1, 1, 1, 20, 1);
	for (let i = 0; i < 16; i += 1) {
		const phi = rand() * Math.PI * 2;
		const tilt = Math.sqrt(rand()) * 0.75;
		const dist = 0.2 + rand() * 0.6;
		const d = new Vector3(
			Math.sin(tilt) * Math.cos(phi),
			Math.cos(tilt),
			Math.sin(tilt) * Math.sin(phi)
		);
		const isDot = rand() < 0.35;
		const piece = new Mesh(
			isDot ? dot : strip,
			paint(PALETTE[Math.floor(rand() * PALETTE.length)])
		);
		const size = 0.07 + rand() * 0.03;
		if (isDot) {
			piece.scale.set(size, 0.008, size);
		} else {
			piece.scale.set(size * 0.6, 0.008, size * 1.6);
		}
		piece.position.copy(MOUTH).addScaledVector(d, dist);
		piece.rotation.set(rand() * 6.3, rand() * 6.3, rand() * 6.3);
		burst.add(piece);
	}
	return burst;
}

export const partyPopper = {
	build() {
		const popper = new Group();
		popper.add(buildCone(), buildBurst());
		return popper;
	},
	fit: 0.84,
	pose: { x: 0.35, y: 0, z: -0.62 },
};
