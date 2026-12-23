// The Weather Machine (titan#1064), built in code on the shared item stage
// (item-art-stage.js).
//
//   base     a riveted brass-and-teal machine with a dial, two knobs, a red
//            lever and a little antenna with a bulb
//   dome     a glass dome on top with a white cloud inside and snow falling
//            from it onto a little snow drift
import {
	BoxGeometry,
	CylinderGeometry,
	DoubleSide,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	SphereGeometry,
	TorusGeometry,
} from "three";
import { canvas2d, colorTexture, noise } from "./item-art-stage.js";

/** The base box (centred on x/z) and the dome on top of it. */
const BASE = { d: 0.8, h: 0.62, w: 1.15 };
const DOME = { r: 0.5, y: BASE.h / 2 + 0.08 };

const paint = (color, extra = {}) =>
	new MeshPhysicalMaterial({
		clearcoat: 0.6,
		clearcoatRoughness: 0.25,
		color,
		roughness: 0.4,
		...extra,
	});

const brass = paint(0xd8_a6_48, {
	emissive: 0x4a_2a_04,
	emissiveIntensity: 0.3,
	metalness: 0.85,
	roughness: 0.3,
});
const snow = paint(0xf4_fa_ff, { clearcoat: 0.1, roughness: 0.85 });

/** Front panel: teal paint, a dial with a snowflake, two rivet rows. */
function panelTexture() {
	const w = 512;
	const h = 288;
	const [canvas, c] = canvas2d(w, h);
	c.fillStyle = "#2f7f86";
	c.fillRect(0, 0, w, h);
	const shade = c.createLinearGradient(0, 0, 0, h);
	shade.addColorStop(0, "rgba(255, 255, 255, 0.12)");
	shade.addColorStop(1, "rgba(0, 20, 30, 0.3)");
	c.fillStyle = shade;
	c.fillRect(0, 0, w, h);
	c.fillStyle = "#d8a648";
	for (let x = 24; x < w; x += 58) {
		for (const y of [18, h - 18]) {
			c.beginPath();
			c.arc(x, y, 7, 0, Math.PI * 2);
			c.fill();
		}
	}
	// The dial: white face, blue snowflake, needle on the snow mark.
	const cx = w * 0.32;
	const cy = h * 0.52;
	const r = h * 0.3;
	c.fillStyle = "#f6efe0";
	c.beginPath();
	c.arc(cx, cy, r, 0, Math.PI * 2);
	c.fill();
	c.lineWidth = 10;
	c.strokeStyle = "#d8a648";
	c.stroke();
	c.strokeStyle = "#3f88c8";
	c.lineCap = "round";
	c.lineWidth = 7;
	for (let i = 0; i < 6; i += 1) {
		const a = (i * Math.PI) / 3;
		const x1 = cx + Math.cos(a) * r * 0.62;
		const y1 = cy + Math.sin(a) * r * 0.62;
		c.beginPath();
		c.moveTo(cx, cy);
		c.lineTo(x1, y1);
		const mx = cx + Math.cos(a) * r * 0.4;
		const my = cy + Math.sin(a) * r * 0.4;
		for (const side of [-1, 1]) {
			c.moveTo(mx, my);
			c.lineTo(
				mx + Math.cos(a + side * 0.8) * r * 0.18,
				my + Math.sin(a + side * 0.8) * r * 0.18
			);
		}
		c.stroke();
	}
	c.strokeStyle = "#c8352e";
	c.lineWidth = 9;
	c.beginPath();
	c.moveTo(cx, cy);
	c.lineTo(cx + r * 0.75, cy - r * 0.45);
	c.stroke();
	return colorTexture(canvas);
}

function buildBase() {
	const base = new Group();
	const body = new Mesh(
		new BoxGeometry(BASE.w, BASE.h, BASE.d),
		paint(0x2f_7f_86, { roughness: 0.45 })
	);
	base.add(body);
	// The painted front panel just proud of the box.
	const panel = new Mesh(new BoxGeometry(BASE.w * 0.92, BASE.h * 0.8, 0.02), [
		paint(0x2f_7f_86),
		paint(0x2f_7f_86),
		paint(0x2f_7f_86),
		paint(0x2f_7f_86),
		paint(0xff_ff_ff, { map: panelTexture() }),
		paint(0x2f_7f_86),
	]);
	panel.position.z = BASE.d / 2 + 0.01;
	base.add(panel);
	// Brass trim top and bottom, and four feet.
	for (const y of [BASE.h / 2, -BASE.h / 2]) {
		const trim = new Mesh(
			new BoxGeometry(BASE.w + 0.06, 0.07, BASE.d + 0.06),
			brass
		);
		trim.position.y = y;
		base.add(trim);
	}
	for (const x of [-1, 1]) {
		for (const z of [-1, 1]) {
			const foot = new Mesh(new SphereGeometry(0.07, 20, 12), brass);
			foot.position.set(
				x * (BASE.w / 2 - 0.08),
				-BASE.h / 2 - 0.06,
				z * (BASE.d / 2 - 0.08)
			);
			base.add(foot);
		}
	}
	// Two knobs on the right of the panel.
	for (const [i, color] of [0xc8_35_2e, 0xf0_bc_4c].entries()) {
		const knob = new Mesh(
			new CylinderGeometry(0.065, 0.075, 0.07, 32),
			paint(color)
		);
		knob.rotation.x = Math.PI / 2;
		knob.position.set(0.3, 0.1 - i * 0.2, BASE.d / 2 + 0.05);
		base.add(knob);
	}
	// The lever on the right side, pulled down.
	const pivot = new Mesh(new CylinderGeometry(0.06, 0.06, 0.06, 24), brass);
	pivot.rotation.z = Math.PI / 2;
	pivot.position.set(BASE.w / 2 + 0.03, 0, 0.1);
	const arm = new Mesh(new CylinderGeometry(0.025, 0.025, 0.38, 16), brass);
	arm.position.set(BASE.w / 2 + 0.07, -0.12, 0.24);
	arm.rotation.x = 0.9;
	const grip = new Mesh(new SphereGeometry(0.07, 24, 16), paint(0xc8_35_2e));
	grip.position.set(BASE.w / 2 + 0.07, -0.24, 0.39);
	base.add(pivot, arm, grip);
	// The antenna with a bulb, back left.
	const mast = new Mesh(new CylinderGeometry(0.018, 0.018, 0.5, 12), brass);
	mast.position.set(-BASE.w / 2 + 0.12, BASE.h / 2 + 0.25, -BASE.d / 2 + 0.12);
	const bulb = new Mesh(
		new SphereGeometry(0.06, 24, 16),
		paint(0x9a_e0_ff, { roughness: 0.6 })
	);
	bulb.position.set(-BASE.w / 2 + 0.12, BASE.h / 2 + 0.52, -BASE.d / 2 + 0.12);
	base.add(mast, bulb);
	return base;
}

function buildDome() {
	const dome = new Group();
	// The brass ring the glass sits in.
	const ring = new Mesh(
		new CylinderGeometry(DOME.r + 0.05, DOME.r + 0.07, 0.1, 64),
		brass
	);
	ring.position.y = DOME.y - 0.03;
	dome.add(ring);
	// A snow drift on the floor of the dome.
	const drift = new Mesh(new SphereGeometry(DOME.r * 0.92, 48, 16), snow);
	drift.scale.set(1, 0.16, 1);
	drift.position.y = DOME.y + 0.03;
	dome.add(drift);
	// The cloud: a bunch of white puffs.
	const cloud = paint(0xf6_f8_fc, { clearcoat: 0, roughness: 0.9 });
	const puffs = [
		[0, 0, 0, 0.17],
		[-0.15, -0.03, 0.02, 0.13],
		[0.16, -0.02, -0.02, 0.14],
		[0.07, 0.08, 0.05, 0.12],
		[-0.07, 0.07, -0.06, 0.12],
	];
	for (const [x, y, z, r] of puffs) {
		const puff = new Mesh(new SphereGeometry(r, 32, 20), cloud);
		puff.position.set(x, DOME.y + 0.36 + y, z);
		dome.add(puff);
	}
	// Snowflakes falling under the cloud.
	const rand = noise(1064);
	const flake = new SphereGeometry(0.022, 10, 8);
	for (let i = 0; i < 26; i += 1) {
		const a = rand() * Math.PI * 2;
		const d = Math.sqrt(rand()) * DOME.r * 0.7;
		const piece = new Mesh(flake, snow);
		piece.position.set(
			Math.cos(a) * d,
			DOME.y + 0.08 + rand() * 0.2,
			Math.sin(a) * d
		);
		dome.add(piece);
	}
	// The glass last, so it reads as a thin shell over everything.
	const glass = new Mesh(
		new SphereGeometry(DOME.r, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2),
		new MeshPhysicalMaterial({
			clearcoat: 1,
			clearcoatRoughness: 0.05,
			color: 0xdc_f2_ff,
			depthWrite: false,
			metalness: 0,
			opacity: 0.22,
			roughness: 0.05,
			side: DoubleSide,
			transparent: true,
		})
	);
	glass.position.y = DOME.y;
	const rim = new Mesh(new TorusGeometry(DOME.r, 0.02, 12, 64), brass);
	rim.rotation.x = Math.PI / 2;
	rim.position.y = DOME.y;
	dome.add(glass, rim);
	return dome;
}

export const weatherMachine = {
	build() {
		const item = new Group();
		item.add(buildBase(), buildDome());
		return item;
	},
	fit: 0.78,
	pose: { x: 0.32, y: -0.5, z: 0 },
};
