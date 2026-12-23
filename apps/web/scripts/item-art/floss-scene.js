// The Floss taunt (titan#1696), built in code on the shared item stage
// (item-art-stage.js).
//
//   box       a mint dental floss box with a cream label and its hinged lid
//             open
//   cutter    the small steel plate on top, where the thread comes out
//   thread    a long loop of white thread that swings to both sides of the
//             box, as the arms do in the dance
import {
	BoxGeometry,
	CatmullRomCurve3,
	CylinderGeometry,
	DoubleSide,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	PlaneGeometry,
	TubeGeometry,
	Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { canvas2d, colorTexture } from "./item-art-stage.js";

const BOX = { depth: 0.42, height: 1.15, width: 0.92 };
const TOP = BOX.height / 2;

const paint = (color, extra = {}) =>
	new MeshPhysicalMaterial({ color, roughness: 0.6, ...extra });

const mesh = (geometry, material, x, y, z) => {
	const m = new Mesh(geometry, material);
	m.position.set(x, y, z);
	return m;
};

/** The label: a red band with the name and a tooth under it. */
function label(font) {
	const w = 512;
	const h = 640;
	const [canvas, c] = canvas2d(w, h);
	c.fillStyle = "#f3e6c8";
	c.fillRect(0, 0, w, h);
	c.fillStyle = "#b8383b";
	c.fillRect(0, 60, w, 190);
	c.fillStyle = "#e7b53b";
	c.fillRect(0, 250, w, 16);
	c.fillStyle = "#f8efd9";
	c.font = `132px ${font}`;
	c.textAlign = "center";
	c.textBaseline = "middle";
	c.fillText("FLOSS", w / 2, 160, w - 60);
	// The tooth: a crown with two bumps and two roots.
	c.beginPath();
	c.moveTo(256, 338);
	c.bezierCurveTo(200, 296, 140, 318, 142, 392);
	c.bezierCurveTo(144, 452, 172, 470, 180, 540);
	c.bezierCurveTo(186, 598, 222, 596, 228, 540);
	c.bezierCurveTo(234, 484, 278, 484, 284, 540);
	c.bezierCurveTo(290, 596, 326, 598, 332, 540);
	c.bezierCurveTo(340, 470, 368, 452, 370, 392);
	c.bezierCurveTo(372, 318, 312, 296, 256, 338);
	c.closePath();
	c.fillStyle = "#ffffff";
	c.fill();
	c.lineWidth = 14;
	c.lineJoin = "round";
	c.strokeStyle = "#3b6f68";
	c.stroke();
	return colorTexture(canvas);
}

function buildBox(font) {
	const box = new Group();
	const mint = paint(0x5f_b8_a6);
	const dark = paint(0x37_80_74);
	box.add(
		mesh(
			new RoundedBoxGeometry(BOX.width, BOX.height, BOX.depth, 6, 0.1),
			mint,
			0,
			0,
			0
		),
		mesh(
			new PlaneGeometry(BOX.width * 0.78, BOX.height * 0.78),
			paint(0xff_ff_ff, { map: label(font), roughness: 0.75 }),
			0,
			-0.03,
			BOX.depth / 2 + 0.004
		),
		// The seat of the lid, and the steel cutter with its teeth.
		mesh(
			new RoundedBoxGeometry(BOX.width * 0.8, 0.09, BOX.depth * 0.78, 4, 0.03),
			dark,
			0,
			TOP + 0.02,
			0
		),
		mesh(
			new BoxGeometry(0.3, 0.05, 0.16),
			paint(0xb9_bd_c0, { metalness: 0.9, roughness: 0.35 }),
			0.04,
			TOP + 0.08,
			0.02
		)
	);
	// The lid, open to the left.
	const lid = new Group();
	lid.add(
		mesh(
			new RoundedBoxGeometry(BOX.width * 0.9, 0.17, BOX.depth * 0.94, 5, 0.06),
			mint,
			BOX.width * 0.45,
			0.05,
			0
		),
		mesh(
			new BoxGeometry(BOX.width * 0.72, 0.02, BOX.depth * 0.7),
			dark,
			BOX.width * 0.45,
			-0.04,
			0
		)
	);
	lid.position.set(-BOX.width * 0.44, TOP + 0.05, 0);
	lid.rotation.z = 1.95;
	const hinge = mesh(
		new CylinderGeometry(0.045, 0.045, BOX.depth * 0.8, 20),
		dark,
		-BOX.width * 0.44,
		TOP + 0.03,
		0
	);
	hinge.rotation.x = Math.PI / 2;
	box.add(lid, hinge);
	return box;
}

/** Out of the cutter, over to the right, round the front and back up on the left. */
function buildThread() {
	const path = new CatmullRomCurve3(
		[
			[0.04, TOP + 0.08, 0.02],
			[0.08, TOP + 0.32, 0.06],
			[0.34, TOP + 0.5, 0.1],
			[0.68, TOP + 0.3, 0.14],
			[0.82, 0.3, 0.22],
			[0.74, -0.16, 0.38],
			[0.4, -0.5, 0.48],
			[-0.08, -0.62, 0.5],
			[-0.52, -0.5, 0.44],
			[-0.84, -0.2, 0.34],
			[-0.96, 0.12, 0.28],
			[-0.84, 0.34, 0.26],
			[-0.68, 0.2, 0.3],
			[-0.74, -0.04, 0.36],
		].map(([x, y, z]) => new Vector3(x, y, z))
	);
	return new Mesh(
		new TubeGeometry(path, 320, 0.034, 14),
		paint(0xfb_fa_f4, { roughness: 0.8, side: DoubleSide })
	);
}

export const floss = {
	build(font) {
		const item = new Group();
		item.add(buildBox(font), buildThread());
		return item;
	},
	fit: 0.86,
	pose: { x: 0.2, y: -0.38, z: 0.06 },
};
