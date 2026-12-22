// The Red Packet (titan#187, #1428), built in code on the shared item stage
// (item-art-stage.js): the envelope of the festival banner
// (components/lunar-new-year/red-packet-art.tsx) as a real object.
//
//   envelope  a stuffed red paper envelope, a printed gold frame low on the
//             front
//   flap      the pointed flap folded down over it, in a darker red
//   seal      a brass coin with a square hole holding the flap shut
import {
	ExtrudeGeometry,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	Path,
	Shape,
} from "three";
import { canvas2d, colorTexture, noise } from "./item-art-stage.js";

/** Envelope half width, half height, thickness and corner radius. */
const PACK = { d: 0.16, hh: 1, hw: 0.72, r: 0.09 };
/** Where the flap's straight sides end and its tip. */
const FLAP = { side: 0.5, tip: -0.02 };
const COIN = { hole: 0.085, r: 0.25, y: 0.02 };

function envelopeShape() {
	const { hh, hw, r } = PACK;
	const s = new Shape();
	s.moveTo(-hw + r, -hh);
	s.lineTo(hw - r, -hh);
	s.quadraticCurveTo(hw, -hh, hw, -hh + r);
	s.lineTo(hw, hh - r);
	s.quadraticCurveTo(hw, hh, hw - r, hh);
	s.lineTo(-hw + r, hh);
	s.quadraticCurveTo(-hw, hh, -hw, hh - r);
	s.lineTo(-hw, -hh + r);
	s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
	return s;
}

function flapShape() {
	const { hh, hw, r } = PACK;
	const s = new Shape();
	s.moveTo(-hw + r, hh);
	s.quadraticCurveTo(-hw, hh, -hw, hh - r);
	s.lineTo(-hw, FLAP.side);
	s.quadraticCurveTo(-0.1, FLAP.tip, 0, FLAP.tip);
	s.quadraticCurveTo(0.1, FLAP.tip, hw, FLAP.side);
	s.lineTo(hw, hh - r);
	s.quadraticCurveTo(hw, hh, hw - r, hh);
	s.closePath();
	return s;
}

/** Paper: `base` with soft creases and rubbed edges; `print` draws on it. */
function paper(base, seed, print) {
	const w = 720;
	const h = 1000;
	const [canvas, c] = canvas2d(w, h);
	c.fillStyle = base;
	c.fillRect(0, 0, w, h);
	const rand = noise(seed);
	c.filter = "blur(14px)";
	for (let i = 0; i < 46; i += 1) {
		c.fillStyle = i % 2 ? "rgba(255, 190, 160, 0.09)" : "rgba(50, 4, 4, 0.13)";
		c.beginPath();
		c.ellipse(
			rand() * w,
			rand() * h,
			30 + rand() * 120,
			12 + rand() * 40,
			rand() * 3,
			0,
			7
		);
		c.fill();
	}
	c.filter = "none";
	print?.(c, w, h);
	const map = colorTexture(canvas);
	// Extruded shapes carry their x/y as uv: spread the canvas over them.
	map.repeat.set(1 / (2 * PACK.hw), 1 / (2 * PACK.hh));
	map.offset.set(0.5, 0.5);
	return new MeshPhysicalMaterial({ map, roughness: 0.85 });
}

/** The printed gold frame with two lines, low on the envelope. */
function frame(c, w, h) {
	c.strokeStyle = "#d3a044";
	c.lineWidth = 13;
	c.lineJoin = "round";
	c.lineCap = "round";
	c.strokeRect(w * 0.13, h * 0.66, w * 0.74, h * 0.26);
	c.lineWidth = 19;
	c.beginPath();
	c.moveTo(w * 0.28, h * 0.755);
	c.lineTo(w * 0.72, h * 0.755);
	c.moveTo(w * 0.35, h * 0.83);
	c.lineTo(w * 0.65, h * 0.83);
	c.stroke();
}

/** `shape` as a slab `depth` thick with soft edges, its front at +Z. */
function slab(shape, depth, bevel) {
	return new ExtrudeGeometry(shape, {
		bevelEnabled: true,
		bevelSegments: 4,
		bevelSize: bevel,
		bevelThickness: bevel,
		curveSegments: 32,
		depth,
	});
}

function buildCoin() {
	const { hole, r } = COIN;
	const brass = new MeshPhysicalMaterial({
		color: 0xd9_a4_40,
		metalness: 0.4,
		roughness: 0.62,
	});
	const square = (s, half) => {
		s.moveTo(-half, -half);
		s.lineTo(-half, half);
		s.lineTo(half, half);
		s.lineTo(half, -half);
		s.closePath();
		return s;
	};
	const ring = (outer, inner) => {
		const s = new Shape().absarc(0, 0, outer, 0, Math.PI * 2, false);
		s.holes.push(inner);
		return s;
	};
	const coin = new Group();
	coin.add(
		new Mesh(slab(ring(r, square(new Path(), hole)), 0.03, 0.008), brass)
	);
	// The raised outer rim and the raised edge of the square hole.
	const rim = new Mesh(
		slab(
			ring(r, new Path().absarc(0, 0, r - 0.045, 0, Math.PI * 2, true)),
			0.055,
			0.008
		),
		brass
	);
	const lip = square(new Shape(), hole + 0.03);
	lip.holes.push(square(new Path(), hole));
	coin.add(rim, new Mesh(slab(lip, 0.05, 0.006), brass));
	return coin;
}

export const redPacket = {
	build() {
		const packet = new Group();
		const body = new Mesh(
			slab(envelopeShape(), PACK.d, 0.03),
			paper("#b32a2a", 187, frame)
		);
		const flap = new Mesh(
			slab(flapShape(), 0.02, 0.012),
			paper("#8f1f22", 188)
		);
		flap.position.z = PACK.d + 0.035;
		const coin = buildCoin();
		coin.position.set(0, COIN.y, PACK.d + 0.075);
		packet.add(body, flap, coin);
		return packet;
	},
	fit: 0.86,
	pose: { x: -0.22, y: 0.5, z: -0.16 },
};
