// The Party Pack (titan#1065), built in code on the shared item stage
// (item-art-stage.js).
//
//   box      a purple present with gold polka dots, a gold ribbon both ways
//            and a big two-loop bow
//   tag      a cream tag on a string reading "+XP" in the display font
import {
	BoxGeometry,
	CatmullRomCurve3,
	DoubleSide,
	ExtrudeGeometry,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	Shape,
	SphereGeometry,
	TorusGeometry,
	TubeGeometry,
	Vector3,
} from "three";
import { canvas2d, colorTexture } from "./item-art-stage.js";

/** The box (centred) and the lid lifted off it. */
const BOX = { d: 0.95, h: 0.78, lift: 0, lidH: 0.2, w: 0.95 };
const TOP = BOX.h / 2 + BOX.lift + BOX.lidH;

const paint = (color, extra = {}) =>
	new MeshPhysicalMaterial({
		clearcoat: 0.6,
		clearcoatRoughness: 0.25,
		color,
		roughness: 0.4,
		...extra,
	});

const ribbon = paint(0xf2_bc_44, {
	emissive: 0x5a_34_04,
	emissiveIntensity: 0.3,
	metalness: 0.55,
	roughness: 0.3,
});

/** Wrapping paper: purple with gold polka dots. */
function wrapTexture() {
	const s = 512;
	const [canvas, c] = canvas2d(s, s);
	c.fillStyle = "#6a3aa8";
	c.fillRect(0, 0, s, s);
	c.fillStyle = "#f2c25a";
	const step = s / 5;
	for (let row = 0; row < 6; row += 1) {
		for (let col = 0; col < 6; col += 1) {
			const x = col * step + (row % 2 ? step / 2 : 0);
			const y = row * step;
			c.beginPath();
			c.arc(x, y, step * 0.16, 0, Math.PI * 2);
			c.fill();
		}
	}
	return colorTexture(canvas);
}

/** The tag face with "+XP". */
function tagTexture(font) {
	const w = 512;
	const h = 320;
	const [canvas, c] = canvas2d(w, h);
	c.fillStyle = "#f6ead0";
	c.fillRect(0, 0, w, h);
	c.strokeStyle = "#c89a3a";
	c.lineWidth = 14;
	c.strokeRect(18, 18, w - 36, h - 36);
	c.fillStyle = "#6a3aa8";
	c.textAlign = "center";
	c.textBaseline = "middle";
	c.font = `170px ${font || "sans-serif"}`;
	c.fillText("+XP", w / 2 + 20, h / 2 + 10, w * 0.7);
	// The string hole.
	c.fillStyle = "#3a2410";
	c.beginPath();
	c.arc(62, h / 2, 18, 0, Math.PI * 2);
	c.fill();
	return colorTexture(canvas);
}

function buildBox() {
	const box = new Group();
	const wrap = paint(0xff_ff_ff, { map: wrapTexture() });
	box.add(new Mesh(new BoxGeometry(BOX.w, BOX.h, BOX.d), wrap));
	const lid = new Mesh(
		new BoxGeometry(BOX.w + 0.08, BOX.lidH, BOX.d + 0.08),
		wrap
	);
	lid.position.y = BOX.h / 2 + BOX.lift + BOX.lidH / 2;
	lid.rotation.z = -0.08;
	box.add(lid);
	// Ribbons both ways, on the box and on the lid.
	for (const turn of [0, Math.PI / 2]) {
		const band = new Mesh(
			new BoxGeometry(0.16, BOX.h + 0.004, BOX.d + 0.012),
			ribbon
		);
		band.rotation.y = turn;
		const lidBand = new Mesh(
			new BoxGeometry(0.16, BOX.lidH + 0.006, BOX.d + 0.092),
			ribbon
		);
		lidBand.rotation.y = turn;
		lidBand.position.y = 0;
		const lidHolder = new Group();
		lidHolder.add(lidBand);
		lidHolder.position.copy(lid.position);
		lidHolder.rotation.z = lid.rotation.z;
		box.add(band, lidHolder);
	}
	// The bow: two loops, two tails and a knot, on the lid.
	const bow = new Group();
	for (const side of [-1, 1]) {
		const loop = new Mesh(new TorusGeometry(0.17, 0.05, 16, 48), ribbon);
		loop.scale.set(1, 0.75, 0.45);
		loop.rotation.set(0, side * 0.35, side * 0.5);
		loop.position.set(side * 0.17, 0.12, 0);
		const tail = new Mesh(new BoxGeometry(0.1, 0.24, 0.02), ribbon);
		tail.position.set(side * 0.1, -0.02, 0.12);
		tail.rotation.set(0.6, 0, side * 0.7);
		bow.add(loop, tail);
	}
	const knot = new Mesh(new SphereGeometry(0.075, 24, 16), ribbon);
	knot.scale.set(1, 0.85, 0.8);
	knot.position.y = 0.06;
	bow.add(knot);
	bow.position.set(0, TOP, 0);
	bow.rotation.z = lid.rotation.z;
	box.add(bow);
	return box;
}

function buildTag(font) {
	const tag = new Group();
	const shape = new Shape();
	const w = 0.5;
	const h = 0.31;
	const c = 0.1;
	shape.moveTo(-w / 2 + c, -h / 2);
	shape.lineTo(w / 2, -h / 2);
	shape.lineTo(w / 2, h / 2);
	shape.lineTo(-w / 2 + c, h / 2);
	shape.lineTo(-w / 2, h / 2 - c);
	shape.lineTo(-w / 2, -h / 2 + c);
	shape.closePath();
	const geo = new ExtrudeGeometry(shape, {
		bevelEnabled: false,
		depth: 0.015,
	});
	// UVs of the extrude front face follow x/y: map them onto the tag box.
	const pos = geo.getAttribute("position");
	const uv = geo.getAttribute("uv");
	for (let i = 0; i < uv.count; i += 1) {
		uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + h / 2) / h);
	}
	const card = new Mesh(
		geo,
		paint(0xff_ff_ff, {
			clearcoat: 0.2,
			map: tagTexture(font),
			roughness: 0.7,
			side: DoubleSide,
		})
	);
	tag.add(card);
	// The string up to the ribbon on the box.
	const string = new CatmullRomCurve3(
		[
			[-w / 2 + 0.06, 0, 0.01],
			[-w / 2 - 0.08, 0.1, 0.02],
			[-w / 2 - 0.12, 0.28, 0.0],
		].map(([x, y, z]) => new Vector3(x, y, z))
	);
	tag.add(
		new Mesh(
			new TubeGeometry(string, 24, 0.008, 8),
			paint(0xf6_ee_dc, { clearcoat: 0, roughness: 0.8 })
		)
	);
	tag.position.set(0.42, -0.12, BOX.d / 2 + 0.06);
	tag.rotation.set(0, 0, -0.18);
	return tag;
}

export const partyPack = {
	build(font) {
		const item = new Group();
		item.add(buildBox(), buildTag(font));
		return item;
	},
	fit: 0.8,
	pose: { x: 0.3, y: -0.55, z: 0 },
};
