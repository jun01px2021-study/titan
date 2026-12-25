// Moon Boots (titan#935), built in code on the shared item stage
// (item-art-stage.js): a pair of padded astronaut boots, one a little in front
// of the other.
//
//   leg     four padded cream rings over each other, a dark opening on top
//   foot    a padded shoe with a grey toe cap
//   straps  blue bands over the ankle and the foot, with steel buckles
//   sole    a thick dark sole with treads
import {
	BoxGeometry,
	CapsuleGeometry,
	CylinderGeometry,
	ExtrudeGeometry,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	Shape,
	SphereGeometry,
	TorusGeometry,
} from "three";

const RINGS = [0.36, 0.62, 0.88, 1.14];
const LEG = 0.34;

const paint = (color, extra = {}) =>
	new MeshPhysicalMaterial({
		clearcoat: 0.25,
		clearcoatRoughness: 0.55,
		color,
		roughness: 0.65,
		...extra,
	});

const cream = paint(0xe8_e2_d2);
const grey = paint(0x8c_92_98);
const dark = paint(0x36_38_3c, { clearcoat: 0.1, roughness: 0.85 });
const blue = paint(0x3f_78_a4);
const steel = paint(0xc4_c8_cc, { metalness: 0.8, roughness: 0.35 });

function buildLeg() {
	const leg = new Group();
	const core = new Mesh(new CylinderGeometry(LEG, LEG, 1.1, 64), cream);
	core.position.y = 0.72;
	leg.add(core);
	for (const y of RINGS) {
		const ring = new Mesh(new TorusGeometry(LEG - 0.02, 0.14, 28, 80), cream);
		ring.rotation.x = Math.PI / 2;
		ring.position.y = y;
		leg.add(ring);
	}
	const cuff = new Mesh(new TorusGeometry(LEG - 0.04, 0.06, 20, 80), grey);
	cuff.rotation.x = Math.PI / 2;
	cuff.position.y = 1.31;
	const inside = new Mesh(
		new CylinderGeometry(LEG - 0.05, LEG - 0.05, 0.02, 64),
		dark
	);
	inside.position.y = 1.3;
	leg.add(cuff, inside);
	return leg;
}

/** The outline of the sole: a long rounded shape, wider at the toes. */
function soleShape() {
	const p = new Shape();
	p.moveTo(0, -0.52);
	p.bezierCurveTo(0.42, -0.52, 0.44, -0.2, 0.4, 0.1);
	p.bezierCurveTo(0.4, 0.4, 0.5, 0.62, 0.46, 0.86);
	p.bezierCurveTo(0.42, 1.24, -0.42, 1.24, -0.46, 0.86);
	p.bezierCurveTo(-0.5, 0.62, -0.4, 0.4, -0.4, 0.1);
	p.bezierCurveTo(-0.44, -0.2, -0.42, -0.52, 0, -0.52);
	return p;
}

function buildSole() {
	const sole = new Group();
	const slab = new Mesh(
		new ExtrudeGeometry(soleShape(), {
			bevelEnabled: true,
			bevelSegments: 6,
			bevelSize: 0.04,
			bevelThickness: 0.04,
			curveSegments: 48,
			depth: 0.16,
		}),
		grey
	);
	slab.rotation.x = Math.PI / 2; // the toes to the front, the depth down
	slab.position.y = -0.3;
	sole.add(slab);
	for (let i = 0; i < 7; i += 1) {
		const tread = new Mesh(new BoxGeometry(0.86, 0.12, 0.12), dark);
		tread.position.set(0, -0.52, -0.36 + i * 0.22);
		sole.add(tread);
	}
	return sole;
}

function buildFoot() {
	const foot = new Group();
	const shoe = new Mesh(new CapsuleGeometry(0.42, 0.62, 24, 64), cream);
	shoe.rotation.x = Math.PI / 2;
	shoe.scale.z = 0.86; // lower than it is wide
	shoe.position.set(0, -0.02, 0.3);
	const toe = new Mesh(
		new SphereGeometry(0.45, 64, 40, 0, Math.PI * 2, 0, Math.PI / 2),
		grey
	);
	toe.rotation.x = Math.PI / 2;
	toe.scale.set(1, 1, 0.86);
	toe.position.set(0, -0.04, 0.62);
	foot.add(shoe, toe);
	return foot;
}

/** A band and its buckle; `turn` leans it back over the foot. */
function buildStrap(r, at, turn) {
	const strap = new Group();
	const band = new Mesh(new TorusGeometry(r, 0.055, 16, 80), blue);
	band.scale.z = 2;
	band.rotation.x = Math.PI / 2;
	const buckle = new Mesh(new BoxGeometry(0.2, 0.17, 0.07), steel);
	buckle.position.z = r + 0.05;
	strap.add(band, buckle);
	strap.position.set(...at);
	strap.rotation.x = turn;
	return strap;
}

function buildBoot() {
	const boot = new Group();
	boot.add(
		buildLeg(),
		buildFoot(),
		buildSole(),
		buildStrap(LEG + 0.08, [0, 0.49, 0], 0),
		buildStrap(0.43, [0, 0.04, 0.24], 0.95)
	);
	return boot;
}

export const moonBoots = {
	build() {
		const pair = new Group();
		const left = buildBoot();
		left.position.set(-0.56, 0, -0.22);
		left.rotation.y = -0.12;
		const right = buildBoot();
		right.position.set(0.56, 0, 0.16);
		right.rotation.y = 0.16;
		pair.add(left, right);
		return pair;
	},
	fit: 0.88,
	pose: { x: 0.24, y: -0.62, z: 0 },
};
