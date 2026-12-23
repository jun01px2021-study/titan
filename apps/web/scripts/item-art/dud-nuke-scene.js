// The Dud Nuke (titan#1063), built in code on the shared item stage
// (item-art-stage.js).
//
//   bomb     a fat olive-drab bomb with a yellow-and-black hazard band, a
//            radiation sign and four tail fins
//   dud      the nose has popped open: a little party flag on a stick
//            comes out instead of a blast
//
// Pointing up and to the right.
import {
	BoxGeometry,
	CylinderGeometry,
	DoubleSide,
	Group,
	LatheGeometry,
	Mesh,
	MeshPhysicalMaterial,
	PlaneGeometry,
	SphereGeometry,
	TorusGeometry,
	Vector2,
	Vector3,
} from "three";
import { canvas2d, colorTexture, noise } from "./item-art-stage.js";

/** The bomb along +Y: body radius, nose top and tail bottom. */
const BOMB = { nose: 0.62, r: 0.36, tail: -0.86 };
const NOSE = new Vector3(0, BOMB.nose, 0);

const paint = (color, extra = {}) =>
	new MeshPhysicalMaterial({
		clearcoat: 0.5,
		clearcoatRoughness: 0.3,
		color,
		roughness: 0.45,
		...extra,
	});

const steel = paint(0x8c_96_88, { metalness: 0.7, roughness: 0.35 });

/** Body paint: olive drab, a hazard band and two radiation signs. */
function bodyTexture() {
	const w = 1024;
	const h = 512;
	const [canvas, c] = canvas2d(w, h);
	c.fillStyle = "#5f6b3a";
	c.fillRect(0, 0, w, h);
	// The hazard band round the middle.
	// Canvas top is the nose (uv.y follows the height, see buildBomb).
	const top = h * 0.28;
	const bottom = h * 0.36;
	c.save();
	c.beginPath();
	c.rect(0, top, w, bottom - top);
	c.clip();
	c.fillStyle = "#f2c230";
	c.fillRect(0, top, w, bottom - top);
	c.fillStyle = "#1c1a16";
	for (let x = -64; x < w + 64; x += 64) {
		c.beginPath();
		c.moveTo(x, bottom);
		c.lineTo(x + 32, bottom);
		c.lineTo(x + 32 + (bottom - top), top);
		c.lineTo(x + (bottom - top), top);
		c.closePath();
		c.fill();
	}
	c.restore();
	// Radiation signs under the band, front (u = 0, the seam) and back,
	// widened so they come out round on the body.
	for (const u of [0, 0.5, 1]) {
		c.save();
		c.translate(w * u, h * 0.5);
		c.scale(1.2, 1);
		const cx = 0;
		const cy = 0;
		const r = h * 0.08;
		c.fillStyle = "#f2c230";
		c.beginPath();
		c.arc(cx, cy, r * 1.25, 0, Math.PI * 2);
		c.fill();
		c.fillStyle = "#1c1a16";
		for (let i = 0; i < 3; i += 1) {
			const a = -Math.PI / 2 + (i * Math.PI * 2) / 3;
			c.beginPath();
			c.moveTo(cx, cy);
			c.arc(cx, cy, r, a - 0.52, a + 0.52);
			c.closePath();
			c.fill();
		}
		c.fillStyle = "#f2c230";
		c.beginPath();
		c.arc(cx, cy, r * 0.28, 0, Math.PI * 2);
		c.fill();
		c.fillStyle = "#1c1a16";
		c.beginPath();
		c.arc(cx, cy, r * 0.18, 0, Math.PI * 2);
		c.fill();
		c.restore();
	}
	// A little weathering.
	const rand = noise(1063);
	for (let i = 0; i < 160; i += 1) {
		c.fillStyle = `rgba(30, 30, 10, ${0.05 + rand() * 0.08})`;
		c.beginPath();
		c.arc(rand() * w, rand() * h, 2 + rand() * 10, 0, Math.PI * 2);
		c.fill();
	}
	return colorTexture(canvas);
}

/** The flag: red and gold stripes with "POP!" in the display font. */
function flagTexture(font) {
	const w = 512;
	const h = 320;
	const [canvas, c] = canvas2d(w, h);
	c.fillStyle = "#f4e4bf";
	c.fillRect(0, 0, w, h);
	c.fillStyle = "#c8352e";
	for (let y = 0; y < h; y += 80) {
		c.fillRect(0, y, w, 40);
	}
	c.fillStyle = "rgba(244, 228, 191, 0.85)";
	c.fillRect(w * 0.06, h * 0.2, w * 0.88, h * 0.6);
	c.fillStyle = "#c8352e";
	c.textAlign = "center";
	c.textBaseline = "middle";
	c.font = `150px ${font || "sans-serif"}`;
	c.fillText("POP!", w / 2, h / 2 + 8, w * 0.82);
	return colorTexture(canvas);
}

function buildBomb() {
	const bomb = new Group();
	// One lathe from the tail cone to the shoulder under the open nose.
	const profile = [
		[0.0, BOMB.tail + 0.12],
		[0.16, BOMB.tail + 0.14],
		[0.3, -0.5],
		[BOMB.r, -0.2],
		[BOMB.r, 0.25],
		[0.3, 0.45],
		[0.2, BOMB.nose - 0.06],
		[0.19, BOMB.nose],
		[0.16, BOMB.nose],
		[0.17, BOMB.nose - 0.06],
	].map(([x, y]) => new Vector2(x, y));
	const shell = new LatheGeometry(profile, 72);
	// uv.y by height (not by profile point), so the paint keeps its place.
	const pos = shell.getAttribute("position");
	const uv = shell.getAttribute("uv");
	const low = BOMB.tail + 0.12;
	for (let i = 0; i < uv.count; i += 1) {
		uv.setY(i, (pos.getY(i) - low) / (BOMB.nose - low));
	}
	bomb.add(
		new Mesh(shell, paint(0xff_ff_ff, { map: bodyTexture(), side: DoubleSide }))
	);
	// A steel lip round the popped-open nose.
	const lip = new Mesh(new TorusGeometry(0.18, 0.03, 16, 48), steel);
	lip.rotation.x = Math.PI / 2;
	lip.position.copy(NOSE);
	bomb.add(lip);
	// Tail: a ring and four fins.
	const ring = new Mesh(new TorusGeometry(0.2, 0.035, 16, 48), steel);
	ring.rotation.x = Math.PI / 2;
	ring.position.y = BOMB.tail + 0.04;
	bomb.add(ring);
	for (let i = 0; i < 4; i += 1) {
		const fin = new Mesh(new BoxGeometry(0.03, 0.42, 0.24), steel);
		const a = (i * Math.PI) / 2 + Math.PI / 4;
		fin.position.set(Math.cos(a) * 0.14, BOMB.tail + 0.16, Math.sin(a) * 0.14);
		fin.rotation.y = -a;
		bomb.add(fin);
	}
	return bomb;
}

function buildDud(font) {
	const dud = new Group();
	// The flag on its stick, leaning out of the nose.
	const stick = new Mesh(
		new CylinderGeometry(0.02, 0.02, 0.62, 12),
		paint(0x8a_5a_30)
	);
	stick.position.set(0, BOMB.nose + 0.2, 0);
	const knob = new Mesh(
		new SphereGeometry(0.04, 16, 12),
		paint(0xf0_bc_4c, { metalness: 0.8, roughness: 0.3 })
	);
	knob.position.set(0, BOMB.nose + 0.52, 0);
	const flag = new Mesh(
		new PlaneGeometry(0.5, 0.31),
		paint(0xff_ff_ff, {
			clearcoat: 0,
			map: flagTexture(font),
			roughness: 0.8,
			side: DoubleSide,
		})
	);
	flag.position.set(0.26, BOMB.nose + 0.35, 0);
	const holder = new Group();
	holder.add(stick, knob, flag);
	holder.rotation.z = 0.12;
	dud.add(holder);
	return dud;
}

export const dudNuke = {
	build(font) {
		const item = new Group();
		item.add(buildBomb(), buildDud(font));
		return item;
	},
	fit: 0.82,
	pose: { x: 0.25, y: 0.2, z: -0.55 },
};
