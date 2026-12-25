// The Buddy Bond (titan#935), built in code on the shared item stage
// (item-art-stage.js): two friendship bracelets that hang in each other like
// two links of a chain, one red and one blue.
//
//   bracelet   a cord of three plaited strands
//   clasp      a gold sleeve with two raised ends
import {
	CatmullRomCurve3,
	CylinderGeometry,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	TorusGeometry,
	TubeGeometry,
	Vector3,
} from "three";

const RADIUS = 0.78;
const STRANDS = 3;
const TWISTS = 9;

const paint = (color, extra = {}) =>
	new MeshPhysicalMaterial({
		clearcoat: 0.2,
		clearcoatRoughness: 0.6,
		color,
		roughness: 0.7,
		...extra,
	});

/** One strand: around the ring, and `TWISTS` times around the cord's middle. */
function strand(material, offset) {
	const points = Array.from({ length: 180 }, (_, i) => {
		const around = (i / 180) * Math.PI * 2;
		const twist = around * TWISTS + offset;
		const r = RADIUS + Math.cos(twist) * 0.095;
		return new Vector3(
			Math.cos(around) * r,
			Math.sin(around) * r,
			Math.sin(twist) * 0.095
		);
	});
	const curve = new CatmullRomCurve3(points, true);
	return new Mesh(new TubeGeometry(curve, 720, 0.1, 18, true), material);
}

/** The gold sleeve over the cord at `angle` of the ring. */
function buildClasp(angle) {
	const clasp = new Group();
	const gold = paint(0xe0_ae_44, { metalness: 0.85, roughness: 0.32 });
	const sleeve = new Mesh(new CylinderGeometry(0.225, 0.225, 0.4, 64), gold);
	clasp.add(sleeve);
	for (const end of [-1, 1]) {
		const lip = new Mesh(new TorusGeometry(0.215, 0.045, 20, 64), gold);
		lip.rotation.x = Math.PI / 2;
		lip.position.y = end * 0.2;
		clasp.add(lip);
	}
	clasp.position.set(Math.cos(angle) * RADIUS, Math.sin(angle) * RADIUS, 0);
	clasp.rotation.z = angle; // along the ring
	return clasp;
}

function buildBracelet(colors, claspAt) {
	const bracelet = new Group();
	for (const [i, color] of colors.entries()) {
		bracelet.add(strand(paint(color), (i / STRANDS) * Math.PI * 2));
	}
	bracelet.add(buildClasp(claspAt));
	return bracelet;
}

export const buddyBond = {
	build() {
		const pair = new Group();
		const red = buildBracelet([0xb0_38_34, 0xc8_50_44, 0xe8_d8_b8], 2.5);
		red.position.set(-0.5, 0.2, 0);
		red.rotation.set(0.1, 0.45, 0);
		// Turned across the red one, so each passes through the other.
		const blue = buildBracelet([0x35_67_96, 0x4c_84_b4, 0xe8_d8_b8], -0.7);
		blue.position.set(0.5, -0.2, 0);
		blue.rotation.set(-0.2, -0.75, 0);
		pair.add(red, blue);
		return pair;
	},
	fit: 0.9,
	pose: { x: 0.12, y: -0.1, z: -0.08 },
};
