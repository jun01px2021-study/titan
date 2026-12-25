// The Kill Feed Glow (titan#935), built in code on the shared item stage
// (item-art-stage.js): a kill feed line as a thick enamel sign.
//
//   sign    a dark rounded plate with a raised gold rim and four rivets
//   crown   the kill icon in the middle, in gold with three round tips
//   names   a red bar on the left and a blue one on the right, where the feed
//           has the two names
import {
	CapsuleGeometry,
	CylinderGeometry,
	ExtrudeGeometry,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	Path,
	Shape,
	SphereGeometry,
} from "three";

const SIGN = { corner: 0.24, depth: 0.16, h: 1.06, w: 2.7 };

const paint = (color, extra = {}) =>
	new MeshPhysicalMaterial({
		clearcoat: 0.35,
		clearcoatRoughness: 0.45,
		color,
		roughness: 0.55,
		...extra,
	});

const gold = paint(0xe0_ae_44, { metalness: 0.85, roughness: 0.32 });

/** A rounded rectangle around the middle, on a Shape or a Path. */
function roundedRect(p, w, h, r) {
	const x = w / 2;
	const y = h / 2;
	p.moveTo(-x + r, -y);
	p.lineTo(x - r, -y);
	p.quadraticCurveTo(x, -y, x, -y + r);
	p.lineTo(x, y - r);
	p.quadraticCurveTo(x, y, x - r, y);
	p.lineTo(-x + r, y);
	p.quadraticCurveTo(-x, y, -x, y - r);
	p.lineTo(-x, -y + r);
	p.quadraticCurveTo(-x, -y, -x + r, -y);
	return p;
}

const solid = (shape, depth, bevel, material) =>
	new Mesh(
		new ExtrudeGeometry(shape, {
			bevelEnabled: true,
			bevelSegments: 6,
			bevelSize: bevel,
			bevelThickness: bevel,
			curveSegments: 32,
			depth,
		}),
		material
	);

function buildSign() {
	const sign = new Group();
	const { corner, depth, h, w } = SIGN;
	const plate = solid(
		roundedRect(new Shape(), w, h, corner),
		depth,
		0.03,
		paint(0x33_31_35)
	);
	plate.position.z = -depth;
	const frame = roundedRect(new Shape(), w + 0.12, h + 0.12, corner + 0.05);
	frame.holes.push(roundedRect(new Path(), w - 0.14, h - 0.14, corner - 0.06));
	const rim = solid(frame, depth + 0.08, 0.025, gold);
	rim.position.z = -depth;
	sign.add(plate, rim);
	for (const x of [-1, 1]) {
		for (const y of [-1, 1]) {
			const rivet = new Mesh(new SphereGeometry(0.05, 32, 20), gold);
			rivet.scale.z = 0.6;
			rivet.position.set(x * (w / 2 - 0.22), y * (h / 2 - 0.2), 0.04);
			sign.add(rivet);
		}
	}
	return sign;
}

function buildCrown() {
	const crown = new Group();
	const p = new Shape();
	p.moveTo(-0.32, -0.2);
	p.lineTo(0.32, -0.2);
	p.lineTo(0.42, 0.2);
	p.lineTo(0.18, 0.02);
	p.lineTo(0, 0.3);
	p.lineTo(-0.18, 0.02);
	p.lineTo(-0.42, 0.2);
	p.closePath();
	crown.add(solid(p, 0.14, 0.03, gold));
	for (const [x, y] of [
		[-0.42, 0.24],
		[0, 0.36],
		[0.42, 0.24],
	]) {
		const tip = new Mesh(new SphereGeometry(0.075, 40, 28), gold);
		tip.position.set(x, y, 0.07);
		crown.add(tip);
	}
	const band = new Mesh(new CapsuleGeometry(0.055, 0.62, 12, 32), gold);
	band.rotation.z = Math.PI / 2;
	band.position.set(0, -0.22, 0.12);
	crown.add(band);
	for (const x of [-0.2, 0, 0.2]) {
		const jewel = new Mesh(
			new CylinderGeometry(0.045, 0.055, 0.05, 32),
			paint(0xb8_38_3b, { clearcoat: 0.8, roughness: 0.25 })
		);
		jewel.rotation.x = Math.PI / 2;
		jewel.position.set(x, -0.08, 0.19);
		crown.add(jewel);
	}
	crown.position.z = 0.03;
	return crown;
}

/** A name of the line: a long bar and a short one under it. */
function buildName(side, color) {
	const name = new Group();
	const enamel = paint(color);
	const long = new Mesh(new CapsuleGeometry(0.085, 0.42, 16, 40), enamel);
	const short = new Mesh(new CapsuleGeometry(0.06, 0.24, 16, 40), enamel);
	for (const bar of [long, short]) {
		bar.rotation.z = Math.PI / 2;
	}
	long.position.y = 0.09;
	short.position.set(-side * 0.09, -0.13, 0);
	name.add(long, short);
	name.position.set(side * 0.82, 0, 0.05);
	return name;
}

export const killFeedGlow = {
	build() {
		const line = new Group();
		line.add(
			buildSign(),
			buildCrown(),
			buildName(-1, 0xc4_45_45),
			buildName(1, 0x4f_88_b4)
		);
		return line;
	},
	fit: 0.92,
	pose: { x: -0.12, y: -0.42, z: 0.1 },
};
