// The Golden Key (titan#1050), built in code on the shared item stage
// (item-art-stage.js): an ornate golden skeleton key.
//
//   bow    a chunky three-lobed bow with a round hole in each lobe and a
//          ruby set in a raised gold bezel in the middle
//   shaft  a round shaft with two collar rings by the bow and a knob at
//          the tip
//   bit    a toothed bit hanging under the tip
//
// Laid rising to the right like the tickets.
import {
	CylinderGeometry,
	ExtrudeGeometry,
	Group,
	LatheGeometry,
	Mesh,
	MeshPhysicalMaterial,
	Path,
	Shape,
	SphereGeometry,
	TorusGeometry,
	Vector2,
} from "three";

/** Key layout along +X, in model units. */
const KEY = {
	/** Bow centre (x) and radius. */
	bowX: -0.72,
	bowR: 0.44,
	/** Shaft: from the bow to the tip, and its radius. */
	tip: 0.95,
	shaftR: 0.075,
	/** Half the bow and bit thickness, without the bevel. */
	half: 0.05,
};

const gold = new MeshPhysicalMaterial({
	clearcoat: 0.4,
	clearcoatRoughness: 0.3,
	color: 0xf2_b4_44,
	emissive: 0x78_40_06,
	emissiveIntensity: 0.35,
	metalness: 0.85,
	roughness: 0.3,
});
// Darker, older gold for the shaft rings, so they read as separate parts.
const deepGold = new MeshPhysicalMaterial({
	clearcoat: 0.3,
	color: 0xc8_8c_2a,
	emissive: 0x4a_28_04,
	emissiveIntensity: 0.3,
	metalness: 0.85,
	roughness: 0.35,
});
const ruby = new MeshPhysicalMaterial({
	clearcoat: 1,
	clearcoatRoughness: 0.05,
	color: 0xd0_14_34,
	emissive: 0x5a_02_10,
	emissiveIntensity: 0.6,
	flatShading: true,
	metalness: 0.1,
	roughness: 0.08,
});

/** An extruded, rounded slab of a shape, centred on z = 0. */
function slab(shape, bevel = 0.035) {
	const geo = new ExtrudeGeometry(shape, {
		bevelEnabled: true,
		bevelSegments: 5,
		bevelSize: bevel,
		bevelThickness: bevel,
		curveSegments: 72,
		depth: KEY.half * 2,
		steps: 1,
	});
	geo.translate(0, 0, -KEY.half);
	return geo;
}

/** The three-lobed bow, the shaft side in its valley at angle 0. */
function bowShape() {
	const { bowR, bowX } = KEY;
	const shape = new Shape();
	const steps = 180;
	for (let i = 0; i <= steps; i += 1) {
		const a = (i / steps) * Math.PI * 2;
		const r = bowR * (0.8 - 0.2 * Math.cos(3 * a));
		const x = bowX + r * Math.cos(a);
		const y = r * Math.sin(a);
		if (i === 0) {
			shape.moveTo(x, y);
		} else {
			shape.lineTo(x, y);
		}
	}
	for (const a of [Math.PI / 3, Math.PI, -Math.PI / 3]) {
		const hole = new Path();
		hole.absarc(
			bowX + bowR * 0.68 * Math.cos(a),
			bowR * 0.68 * Math.sin(a),
			bowR * 0.17,
			0,
			Math.PI * 2,
			true
		);
		shape.holes.push(hole);
	}
	return shape;
}

/** The toothed bit under the tip. */
function bitShape() {
	const pts = [
		[0.52, 0.02],
		[0.52, -0.4],
		[0.6, -0.4],
		[0.6, -0.29],
		[0.67, -0.29],
		[0.67, -0.4],
		[0.78, -0.4],
		[0.78, -0.22],
		[0.84, -0.22],
		[0.84, 0.02],
	];
	return new Shape(pts.map(([x, y]) => new Vector2(x, y)));
}

/** A brilliant-cut gem facing +Z: crown, table and a short pavilion. */
function gemGeometry(r) {
	const profile = [
		[0, -r * 0.35],
		[r, 0],
		[r, r * 0.12],
		[r * 0.62, r * 0.5],
		[0, r * 0.5],
	].map(([x, y]) => new Vector2(x, y));
	const geo = new LatheGeometry(profile, 10);
	geo.rotateX(Math.PI / 2);
	return geo;
}

function buildKey() {
	const { bowR, bowX, half, shaftR, tip } = KEY;
	const face = half + 0.035;
	const key = new Group();
	key.add(new Mesh(slab(bowShape()), gold));
	// The bezel and its ruby in the middle of the bow.
	const bezel = new Mesh(new TorusGeometry(bowR * 0.3, 0.04, 20, 64), gold);
	bezel.position.set(bowX, 0, face);
	const seat = new Mesh(
		new CylinderGeometry(bowR * 0.3, bowR * 0.3, 0.04, 48),
		deepGold
	);
	seat.rotation.x = Math.PI / 2;
	seat.position.set(bowX, 0, face);
	const gem = new Mesh(gemGeometry(bowR * 0.27), ruby);
	gem.position.set(bowX, 0, face + 0.02);
	key.add(bezel, seat, gem);
	// The shaft, from inside the bow to the tip.
	const start = bowX + bowR * 0.5;
	const shaft = new Mesh(
		new CylinderGeometry(shaftR, shaftR, tip - start, 40),
		gold
	);
	shaft.rotation.z = Math.PI / 2;
	shaft.position.x = (start + tip) / 2;
	key.add(shaft);
	for (const x of [bowX + bowR * 0.78, bowX + bowR * 1.02]) {
		const ring = new Mesh(
			new TorusGeometry(shaftR * 1.05, 0.035, 20, 48),
			deepGold
		);
		ring.rotation.y = Math.PI / 2;
		ring.position.x = x;
		key.add(ring);
	}
	const knob = new Mesh(new SphereGeometry(shaftR * 1.25, 32, 24), gold);
	knob.position.x = tip;
	key.add(knob, new Mesh(slab(bitShape(), 0.025), gold));
	return key;
}

export const goldenKey = {
	build: buildKey,
	fit: 0.8,
	pose: { x: -0.5, y: -0.25, z: 0.55 },
};
