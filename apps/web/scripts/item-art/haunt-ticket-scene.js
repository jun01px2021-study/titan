// The Haunt Ticket (titan#935), built in code on the shared item stage
// (item-art-stage.js): an old admission ticket with a small ghost standing up
// from it.
//
//   ticket  worn purple card with notched ends, a printed cream border, a row
//           of holes and a stub
//   ghost   a smooth cream sheet with a wavy hem, two dark eyes, an open mouth
//           and two short arms
import {
	CapsuleGeometry,
	DoubleSide,
	ExtrudeGeometry,
	Group,
	LatheGeometry,
	Mesh,
	MeshPhysicalMaterial,
	PlaneGeometry,
	Shape,
	SphereGeometry,
	Vector2,
} from "three";
import { canvas2d, colorTexture } from "./item-art-stage.js";

const CARD = { depth: 0.08, h: 1.15, notch: 0.16, w: 2.4 };

const paint = (color, extra = {}) =>
	new MeshPhysicalMaterial({
		clearcoat: 0.2,
		clearcoatRoughness: 0.6,
		color,
		roughness: 0.7,
		...extra,
	});

/** The card: a rectangle with a round bite out of each short end. */
function cardShape() {
	const { h, notch, w } = CARD;
	const x = w / 2;
	const y = h / 2;
	const p = new Shape();
	p.moveTo(-x, -y);
	p.lineTo(x, -y);
	p.lineTo(x, -notch);
	p.absarc(x, 0, notch, -Math.PI / 2, Math.PI / 2, true);
	p.lineTo(x, y);
	p.lineTo(-x, y);
	p.lineTo(-x, notch);
	p.absarc(-x, 0, notch, Math.PI / 2, -Math.PI / 2, true);
	p.closePath();
	return p;
}

/** The print: a double border, the holes of the stub and two rows of bars. */
function print() {
	const w = 1536;
	const h = Math.round((w * (CARD.h - 0.16)) / (CARD.w - 0.5));
	const [canvas, c] = canvas2d(w, h);
	c.fillStyle = "#5b3f73";
	c.fillRect(0, 0, w, h);
	c.strokeStyle = "#e6d6ae";
	c.lineWidth = 16;
	c.strokeRect(26, 26, w - 52, h - 52);
	c.lineWidth = 6;
	c.strokeRect(58, 58, w - 116, h - 116);
	c.fillStyle = "#2a1c38";
	for (let y = 96; y < h - 80; y += 62) {
		c.beginPath();
		c.arc(w * 0.76, y, 14, 0, Math.PI * 2);
		c.fill();
	}
	c.fillStyle = "#e6d6ae";
	c.textAlign = "center";
	c.textBaseline = "middle";
	c.save();
	c.translate(w * 0.87, h / 2);
	c.rotate(-Math.PI / 2);
	c.font = `bold ${Math.round(h * 0.15)}px Georgia, serif`;
	c.fillText("ADMIT ONE", 0, 0, h * 0.74);
	c.restore();
	return colorTexture(canvas);
}

function buildCard() {
	const card = new Group();
	const slab = new Mesh(
		new ExtrudeGeometry(cardShape(), {
			bevelEnabled: true,
			bevelSegments: 4,
			bevelSize: 0.015,
			bevelThickness: 0.015,
			curveSegments: 40,
			depth: CARD.depth,
		}),
		paint(0x4a_31_60)
	);
	slab.position.z = -CARD.depth;
	const face = new Mesh(
		new PlaneGeometry(CARD.w - 0.5, CARD.h - 0.16),
		paint(0xff_ff_ff, { map: print() })
	);
	face.position.z = 0.02;
	card.add(slab, face);
	card.rotation.x = -Math.PI / 2 + 0.12; // lies on the ground, tilted to the view
	return card;
}

/** The sheet: a round head that widens to a hem with waves. */
function sheetGeometry() {
	const outline = [];
	for (let i = 0; i <= 24; i += 1) {
		const a = (i / 24) * (Math.PI / 2);
		outline.push(new Vector2(Math.sin(a) * 0.42, 0.72 + Math.cos(a) * 0.42));
	}
	for (let i = 1; i <= 24; i += 1) {
		const t = i / 24;
		outline.push(new Vector2(0.42 + t * t * 0.16, 0.72 - t * 0.92));
	}
	const geo = new LatheGeometry(outline, 160);
	const pos = geo.getAttribute("position");
	for (let i = 0; i < pos.count; i += 1) {
		const x = pos.getX(i);
		const y = pos.getY(i);
		const z = pos.getZ(i);
		const low = Math.max(0, (0.6 - y) / 0.8);
		const wave = Math.sin(Math.atan2(z, x) * 7) * low * low;
		const wide = 1 + wave * 0.12;
		pos.setXYZ(i, x * wide, y + wave * 0.07, z * wide);
	}
	geo.computeVertexNormals();
	return geo;
}

function buildGhost() {
	const ghost = new Group();
	const sheet = paint(0xee_ea_e0, { roughness: 0.8, side: DoubleSide });
	const dark = paint(0x26_22_2c, { clearcoat: 0.6, roughness: 0.35 });
	ghost.add(new Mesh(sheetGeometry(), sheet));
	for (const side of [-1, 1]) {
		const eye = new Mesh(new SphereGeometry(0.075, 40, 28), dark);
		eye.scale.set(0.85, 1.25, 0.5);
		eye.position.set(side * 0.15, 0.82, 0.385);
		eye.rotation.y = side * 0.35;
		const arm = new Mesh(new CapsuleGeometry(0.095, 0.22, 16, 40), sheet);
		arm.position.set(side * 0.47, 0.52, 0.16);
		arm.rotation.set(-0.7, 0, side * 0.95);
		ghost.add(eye, arm);
	}
	const mouth = new Mesh(new SphereGeometry(0.08, 40, 28), dark);
	mouth.scale.set(0.8, 1.1, 0.4);
	mouth.position.set(0, 0.6, 0.42);
	ghost.add(mouth);
	ghost.position.set(-0.3, 0.3, 0);
	return ghost;
}

export const hauntTicket = {
	build() {
		const item = new Group();
		item.add(buildCard(), buildGhost());
		return item;
	},
	fit: 0.9,
	pose: { x: 0.32, y: -0.42, z: 0 },
};
