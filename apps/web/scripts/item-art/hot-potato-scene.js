// The Hot Potato (titan#935), built in code on the shared item stage
// (item-art-stage.js).
//
//   potato   a lumpy brown potato with eyes and spots in its skin
//   timer    a black timer box taped on with two strips of grey tape,
//            reading "0:30" in red, with a red and a blue wire into the
//            potato
//   fuse     a short fuse on top
import {
	BoxGeometry,
	CatmullRomCurve3,
	CylinderGeometry,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	PlaneGeometry,
	SphereGeometry,
	TorusGeometry,
	TubeGeometry,
	Vector3,
} from "three";
import {
	canvas2d,
	colorTexture,
	noise,
	normalFromHeight,
} from "./item-art-stage.js";

/** Potato half sizes (it is an ellipsoid with lumps). */
const SPUD = { x: 0.72, y: 0.46, z: 0.48 };
const FUSE_TIP = new Vector3(0.5, 0.82, 0.05);

const paint = (color, extra = {}) =>
	new MeshPhysicalMaterial({
		clearcoat: 0.3,
		clearcoatRoughness: 0.5,
		color,
		roughness: 0.6,
		...extra,
	});

const tape = paint(0x9a_9a_96, { clearcoat: 0.6, roughness: 0.35 });

/** Potato skin: warm brown, darker spots and little eyes, plus bumps. */
function skinTextures() {
	const w = 1024;
	const h = 512;
	const [color, c] = canvas2d(w, h);
	const [height, hc] = canvas2d(w, h);
	c.fillStyle = "#b6844a";
	c.fillRect(0, 0, w, h);
	hc.fillStyle = "#808080";
	hc.fillRect(0, 0, w, h);
	const rand = noise(4003);
	for (let i = 0; i < 900; i += 1) {
		const x = rand() * w;
		const y = rand() * h;
		const r = 2 + rand() * 9;
		c.fillStyle = `rgba(${90 + rand() * 40}, ${55 + rand() * 25}, 25, ${0.12 + rand() * 0.2})`;
		c.beginPath();
		c.ellipse(x, y, r * 1.6, r, rand() * 3, 0, Math.PI * 2);
		c.fill();
		hc.fillStyle =
			rand() < 0.5 ? "rgba(60, 60, 60, 0.25)" : "rgba(200, 200, 200, 0.25)";
		hc.beginPath();
		hc.arc(x, y, r, 0, Math.PI * 2);
		hc.fill();
	}
	// Eyes: small dark dimples.
	for (let i = 0; i < 14; i += 1) {
		const x = rand() * w;
		const y = h * 0.15 + rand() * h * 0.7;
		c.fillStyle = "rgba(70, 40, 18, 0.8)";
		c.beginPath();
		c.ellipse(x, y, 9, 5, rand() * 3, 0, Math.PI * 2);
		c.fill();
		hc.fillStyle = "#202020";
		hc.beginPath();
		hc.ellipse(x, y, 9, 5, 0, 0, Math.PI * 2);
		hc.fill();
	}
	return {
		map: colorTexture(color),
		normalMap: normalFromHeight(height, 3, true),
	};
}

/** The timer face: a red seven-segment style "0:30" on black. */
function timerTexture(font) {
	const [canvas, c] = canvas2d(512, 256);
	c.fillStyle = "#151417";
	c.fillRect(0, 0, 512, 256);
	c.fillStyle = "#2a0a0a";
	c.fillRect(36, 36, 440, 184);
	c.fillStyle = "#ff4a32";
	c.textAlign = "center";
	c.textBaseline = "middle";
	c.font = `150px ${font || "monospace"}`;
	c.fillText("0:30", 256, 136, 400);
	return colorTexture(canvas);
}

function buildPotato() {
	const geo = new SphereGeometry(1, 96, 64);
	const pos = geo.getAttribute("position");
	const v = new Vector3();
	for (let i = 0; i < pos.count; i += 1) {
		v.fromBufferAttribute(pos, i);
		// A few soft lumps so it is not a perfect egg.
		const lump =
			1 +
			0.08 * Math.sin(v.x * 3.1 + 0.4) * Math.cos(v.y * 2.3) +
			0.06 * Math.sin(v.z * 4.2 + v.x * 1.3) +
			0.03 * Math.cos(v.y * 5.1 + v.z * 2.2);
		pos.setXYZ(
			i,
			v.x * SPUD.x * lump,
			v.y * SPUD.y * lump,
			v.z * SPUD.z * lump
		);
	}
	geo.computeVertexNormals();
	return new Mesh(geo, paint(0xff_ff_ff, { ...skinTextures() }));
}

function buildTimer(font) {
	const timer = new Group();
	const box = new Mesh(
		new BoxGeometry(0.42, 0.22, 0.14),
		paint(0x1c_1b_1f, { roughness: 0.4 })
	);
	timer.add(box);
	const face = new Mesh(
		new PlaneGeometry(0.4, 0.2),
		paint(0xff_ff_ff, {
			clearcoat: 1,
			emissive: 0xff_ff_ff,
			emissiveIntensity: 0.35,
			emissiveMap: timerTexture(font),
			map: timerTexture(font),
		})
	);
	face.position.z = 0.071;
	timer.add(face);
	// Two little bolts.
	for (const x of [-0.17, 0.17]) {
		const bolt = new Mesh(
			new CylinderGeometry(0.018, 0.018, 0.02, 16),
			paint(0xb0_b0_b0, { metalness: 0.8, roughness: 0.3 })
		);
		bolt.rotation.x = Math.PI / 2;
		bolt.position.set(x, 0.085, 0.07);
		timer.add(bolt);
	}
	return timer;
}

function wire(points, color) {
	return new Mesh(
		new TubeGeometry(
			new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z))),
			40,
			0.016,
			10
		),
		paint(color, { clearcoat: 0.8, roughness: 0.3 })
	);
}

export const hotPotato = {
	build(font) {
		const item = new Group();
		item.add(buildPotato());
		// The timer sits on the front of the potato.
		const timer = buildTimer(font);
		timer.position.set(-0.05, 0.02, SPUD.z + 0.04);
		timer.rotation.set(-0.05, 0, 0.06);
		item.add(timer);
		// Tape: two flat bands round the potato either side of the timer.
		for (const x of [-0.31, 0.21]) {
			// Flat: thin across the skin, wide along the potato.
			const fit = Math.sqrt(1 - (x / SPUD.x) ** 2) * 1.07;
			const band = new Mesh(new TorusGeometry(1, 0.04, 8, 96), tape);
			band.rotation.y = Math.PI / 2;
			band.scale.set(SPUD.z * fit, SPUD.y * fit, 1.5);
			band.position.x = x;
			item.add(band);
		}
		// Wires from the timer into the skin.
		item.add(
			wire(
				[
					[0.14, -0.08, SPUD.z + 0.1],
					[0.32, -0.18, SPUD.z + 0.12],
					[0.44, -0.24, SPUD.z - 0.2],
				],
				0xd0_3a_32
			),
			wire(
				[
					[0.14, -0.04, SPUD.z + 0.1],
					[0.36, 0.0, SPUD.z + 0.08],
					[0.48, -0.04, SPUD.z - 0.22],
				],
				0x3a_64_b0
			)
		);
		// The fuse, sticking out of the top.
		item.add(
			wire(
				[
					[0.36, SPUD.y - 0.06, 0.02],
					[0.42, SPUD.y + 0.14, 0.04],
					[0.38, SPUD.y + 0.26, 0.06],
					[FUSE_TIP.x, FUSE_TIP.y, FUSE_TIP.z],
				],
				0xe6_d8_b0
			)
		);
		return item;
	},
	fit: 0.8,
	pose: { x: 0.2, y: -0.3, z: 0.12 },
};
