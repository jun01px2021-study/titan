// The Piñata (titan#935), built in code on the shared item stage
// (item-art-stage.js).
//
//   donkey   the classic donkey piñata in rows of paper fringe (pink, gold,
//            teal, orange, purple), with ears, eyes and a paper tail,
//            hanging from a rope
//   loot     gems, gold coins and an XP badge spilling out under it
import {
	CapsuleGeometry,
	ConeGeometry,
	CylinderGeometry,
	DoubleSide,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	OctahedronGeometry,
	PlaneGeometry,
	SphereGeometry,
	TorusGeometry,
	Vector3,
} from "three";
import {
	canvas2d,
	colorTexture,
	noise,
	normalFromHeight,
} from "./item-art-stage.js";

const ROWS = ["#e8508e", "#f2b83a", "#2fb5a8", "#f07a2a", "#8a4fc0"];
/** Top of the rope. */
const ROPE_TOP = new Vector3(0.05, 1.05, 0);

const paint = (color, extra = {}) =>
	new MeshPhysicalMaterial({
		clearcoat: 0.3,
		clearcoatRoughness: 0.5,
		color,
		roughness: 0.6,
		...extra,
	});

/**
 * Paper fringe: rows of colour, each cut into strips with a shaded lower
 * edge, as colour and height (for the normal map). `rows` per texture.
 */
function fringe(rows, seed) {
	const w = 512;
	const h = 512;
	const [color, c] = canvas2d(w, h);
	const [height, hc] = canvas2d(w, h);
	const rand = noise(seed);
	const rowH = h / rows;
	for (let r = 0; r < rows; r += 1) {
		const y = r * rowH;
		const tint = ROWS[(r + seed) % ROWS.length];
		c.fillStyle = tint;
		c.fillRect(0, y, w, rowH + 1);
		const fade = hc.createLinearGradient(0, y, 0, y + rowH);
		fade.addColorStop(0, "#404040");
		fade.addColorStop(1, "#e0e0e0");
		hc.fillStyle = fade;
		hc.fillRect(0, y, w, rowH + 1);
		// A darker lip where the row above overlaps this one.
		c.fillStyle = "rgba(40, 10, 30, 0.22)";
		c.fillRect(0, y, w, rowH * 0.18);
		// The cuts: thin dark slits, slightly uneven.
		for (let x = 0; x < w; x += 9 + rand() * 4) {
			const len = rowH * (0.55 + rand() * 0.35);
			c.fillStyle = "rgba(40, 10, 30, 0.35)";
			c.fillRect(x, y + rowH - len, 1.6, len);
			hc.fillStyle = "#303030";
			hc.fillRect(x, y + rowH - len, 1.6, len);
		}
	}
	return {
		map: colorTexture(color),
		normalMap: normalFromHeight(height, 4),
	};
}

function part(geometry, skin) {
	return new Mesh(geometry, paint(0xff_ff_ff, skin));
}

function buildDonkey() {
	const donkey = new Group();
	const skin = fringe(10, 1);
	const small = fringe(5, 3);
	// Body along X, head to the right.
	const body = part(new CapsuleGeometry(0.3, 0.62, 12, 48), skin);
	body.rotation.z = Math.PI / 2;
	donkey.add(body);
	const neck = part(new CapsuleGeometry(0.15, 0.3, 10, 32), small);
	neck.position.set(0.5, 0.3, 0);
	neck.rotation.z = -0.55;
	donkey.add(neck);
	const head = part(new CapsuleGeometry(0.16, 0.26, 10, 32), small);
	head.position.set(0.72, 0.5, 0);
	head.rotation.z = Math.PI / 2 + 0.45;
	donkey.add(head);
	// A cream snout and dark nostrils.
	const snout = new Mesh(new SphereGeometry(0.14, 32, 20), paint(0xf4_e4_bf));
	snout.scale.set(1, 0.85, 1);
	snout.position.set(0.92, 0.42, 0);
	donkey.add(snout);
	for (const z of [-0.06, 0.06]) {
		const nostril = new Mesh(
			new SphereGeometry(0.022, 12, 8),
			paint(0x2a_1a_22)
		);
		nostril.position.set(1.04, 0.45, z);
		donkey.add(nostril);
	}
	// Eyes with a highlight.
	for (const z of [-0.13, 0.13]) {
		const eye = new Mesh(
			new SphereGeometry(0.04, 16, 12),
			paint(0x14_10_14, { clearcoat: 1, roughness: 0.15 })
		);
		eye.position.set(0.74, 0.6, z);
		donkey.add(eye);
	}
	// Tall ears.
	for (const z of [-0.08, 0.08]) {
		const ear = part(new ConeGeometry(0.07, 0.34, 24), small);
		ear.position.set(0.64, 0.82, z);
		ear.rotation.set(z * 2, 0, 0.35);
		donkey.add(ear);
	}
	// Four legs.
	for (const x of [-0.42, 0.36]) {
		for (const z of [-0.15, 0.15]) {
			const leg = part(new CapsuleGeometry(0.085, 0.36, 8, 24), small);
			leg.position.set(x, -0.42, z);
			donkey.add(leg);
		}
	}
	// A paper tail: a few loose strips.
	for (let i = 0; i < 5; i += 1) {
		const strip = new Mesh(
			new PlaneGeometry(0.05, 0.36),
			paint(ROWS[i], { side: DoubleSide })
		);
		strip.position.set(-0.66 - i * 0.012, -0.05, -0.04 + i * 0.02);
		strip.rotation.set(0, 0.4, -0.35 + i * 0.12);
		donkey.add(strip);
	}
	// The rope from a loop on its back.
	const rope = new Mesh(
		new CylinderGeometry(0.018, 0.018, ROPE_TOP.y - 0.28, 12),
		paint(0xc8_a0_68, { clearcoat: 0, roughness: 0.9 })
	);
	rope.position.set(ROPE_TOP.x, (ROPE_TOP.y + 0.28) / 2, 0);
	donkey.add(rope);
	const loop = new Mesh(
		new TorusGeometry(0.05, 0.016, 10, 24),
		paint(0xc8_a0_68, { clearcoat: 0, roughness: 0.9 })
	);
	loop.position.set(ROPE_TOP.x, 0.3, 0);
	donkey.add(loop);
	return donkey;
}

function buildLoot() {
	const loot = new Group();
	const rand = noise(4001);
	const gem = (color) =>
		paint(color, {
			clearcoat: 1,
			metalness: 0.1,
			roughness: 0.08,
		});
	const coin = paint(0xf2_bc_44, {
		emissive: 0x5a_34_04,
		emissiveIntensity: 0.25,
		metalness: 0.85,
		roughness: 0.28,
	});
	const drops = [
		["gem", 0x3a_9a_f0, -0.32, -0.75, 0.2],
		["coin", 0, 0.08, -0.7, 0.25],
		["gem", 0x6c_d8_4a, 0.36, -0.86, 0.1],
		["coin", 0, -0.12, -1.0, 0.15],
		["gem", 0xb0_4a_e0, 0.14, -1.12, 0.2],
		["coin", 0, -0.48, -1.08, 0.05],
	];
	for (const [kind, color, x, y, z] of drops) {
		const mesh =
			kind === "gem"
				? new Mesh(new OctahedronGeometry(0.08), gem(color))
				: new Mesh(new CylinderGeometry(0.075, 0.075, 0.02, 32), coin);
		if (kind === "gem") {
			mesh.scale.set(1, 1.35, 1);
		}
		mesh.position.set(x, y, z);
		mesh.rotation.set(rand() * 6.3, rand() * 6.3, rand() * 6.3);
		loot.add(mesh);
	}
	return loot;
}

export const pinata = {
	build() {
		const item = new Group();
		item.add(buildDonkey(), buildLoot());
		return item;
	},
	fit: 0.84,
	pose: { x: 0.12, y: -0.45, z: 0.05 },
};
