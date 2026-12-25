// The Time Capsule (titan#935), built in code on the shared item stage
// (item-art-stage.js): a steel capsule that is locked until its dial has gone
// round.
//
//   body   a painted cylinder with round steel ends, brass bands and bolts
//   dial   a clock face with seven marks, one for each day, and one hand
//   wheel  a hatch wheel on the top
import {
	CapsuleGeometry,
	CircleGeometry,
	CylinderGeometry,
	Group,
	LatheGeometry,
	Mesh,
	MeshPhysicalMaterial,
	SphereGeometry,
	TorusGeometry,
	Vector2,
} from "three";
import { canvas2d, colorTexture } from "./item-art-stage.js";

const BODY = { h: 1.5, r: 0.72 };
const DAYS = 7;
const DAYS_GONE = 5;

const paint = (color, extra = {}) =>
	new MeshPhysicalMaterial({
		clearcoat: 0.4,
		clearcoatRoughness: 0.35,
		color,
		roughness: 0.5,
		...extra,
	});

const metal = (color, roughness) => paint(color, { metalness: 0.9, roughness });

/** The dial: a mark for each day, the days that are gone filled in. */
function dialMap() {
	const size = 1024;
	const mid = size / 2;
	const [canvas, c] = canvas2d(size, size);
	c.fillStyle = "#f1e7cc";
	c.fillRect(0, 0, size, size);
	c.strokeStyle = "#3a2e22";
	c.lineWidth = 14;
	c.beginPath();
	c.arc(mid, mid, 440, 0, Math.PI * 2);
	c.stroke();
	for (let day = 0; day < DAYS; day += 1) {
		const from = (day / DAYS) * Math.PI * 2 - Math.PI / 2;
		const to = ((day + 1) / DAYS) * Math.PI * 2 - Math.PI / 2;
		c.fillStyle = day < DAYS_GONE ? "#c8541f" : "#d8caa4";
		c.beginPath();
		c.arc(mid, mid, 410, from + 0.05, to - 0.05);
		c.arc(mid, mid, 290, to - 0.07, from + 0.07, true);
		c.closePath();
		c.fill();
	}
	return colorTexture(canvas);
}

function buildDial(brass) {
	const dial = new Group();
	const back = new Mesh(new CylinderGeometry(0.5, 0.54, 0.16, 96), brass);
	back.rotation.x = Math.PI / 2;
	const face = new Mesh(
		new CircleGeometry(0.44, 96),
		paint(0xff_ff_ff, { map: dialMap(), roughness: 0.6 })
	);
	face.position.z = 0.085;
	const rim = new Mesh(new TorusGeometry(0.47, 0.055, 32, 120), brass);
	rim.position.z = 0.08;
	const dark = paint(0x2a_22_1c, { roughness: 0.35 });
	const hand = new Group();
	const bar = new Mesh(new CapsuleGeometry(0.026, 0.3, 12, 24), dark);
	bar.position.y = 0.13;
	hand.add(bar);
	hand.position.z = 0.12;
	hand.rotation.z = -(DAYS_GONE / DAYS) * Math.PI * 2;
	const hub = new Mesh(new SphereGeometry(0.06, 40, 28), brass);
	hub.position.z = 0.12;
	dial.add(back, face, rim, hand, hub);
	dial.position.z = BODY.r + 0.02;
	return dial;
}

/** A round steel end with a step where it meets the body. */
function endGeometry() {
	// The step begins inside the body, so no gap shows between the two.
	const outline = [
		new Vector2(BODY.r - 0.05, 0),
		new Vector2(BODY.r + 0.04, 0),
		new Vector2(BODY.r + 0.05, 0.01),
		new Vector2(BODY.r + 0.05, 0.1),
	];
	for (let i = 0; i <= 32; i += 1) {
		const a = (i / 32) * (Math.PI / 2);
		outline.push(new Vector2(Math.cos(a) * BODY.r, 0.13 + Math.sin(a) * 0.46));
	}
	return new LatheGeometry(outline, 128);
}

function buildBands(brass) {
	const bands = new Group();
	for (const y of [-0.52, 0.52]) {
		const band = new Mesh(
			new CylinderGeometry(BODY.r + 0.04, BODY.r + 0.04, 0.14, 128),
			brass
		);
		band.position.y = y;
		bands.add(band);
		for (let i = 0; i < 14; i += 1) {
			const a = (i / 14) * Math.PI * 2;
			const bolt = new Mesh(new SphereGeometry(0.035, 24, 16), brass);
			bolt.position.set(
				Math.sin(a) * (BODY.r + 0.04),
				y,
				Math.cos(a) * (BODY.r + 0.04)
			);
			bands.add(bolt);
		}
	}
	return bands;
}

function buildWheel(steel, red) {
	const wheel = new Group();
	const stem = new Mesh(new CylinderGeometry(0.08, 0.1, 0.24, 48), steel);
	const ring = new Mesh(new TorusGeometry(0.3, 0.05, 28, 96), red);
	ring.rotation.x = Math.PI / 2;
	ring.position.y = 0.12;
	wheel.add(stem, ring);
	for (let i = 0; i < 3; i += 1) {
		const spoke = new Mesh(new CapsuleGeometry(0.03, 0.56, 12, 24), red);
		spoke.rotation.set(0, (i / 3) * Math.PI, Math.PI / 2);
		spoke.position.y = 0.12;
		wheel.add(spoke);
	}
	wheel.position.y = BODY.h / 2 + 0.68;
	return wheel;
}

export const timeCapsule = {
	build() {
		const item = new Group();
		const brass = metal(0xd2_9c_44, 0.32);
		const steel = metal(0xa9_b0_b6, 0.38);
		const red = paint(0xb0_2e_22);
		const body = new Mesh(
			new CylinderGeometry(BODY.r, BODY.r, BODY.h, 128),
			paint(0x2f_6b_6e)
		);
		const top = new Mesh(endGeometry(), steel);
		top.position.y = BODY.h / 2;
		const bottom = new Mesh(endGeometry(), steel);
		bottom.position.y = -BODY.h / 2;
		bottom.rotation.x = Math.PI;
		item.add(
			body,
			top,
			bottom,
			buildBands(brass),
			buildDial(brass),
			buildWheel(steel, red)
		);
		return item;
	},
	fit: 0.92,
	pose: { x: 0.24, y: -0.4, z: -0.22 },
};
