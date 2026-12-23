// The Contract Booster (titan#1066), built in code on the shared item stage
// (item-art-stage.js).
//
//   board    a wooden clipboard with a steel clip holding a contract sheet:
//            "CONTRACT" in the display font, three tasks with ticks and
//            progress bars
//   stamp    a red "x2" stamp on the sheet
//   bolt     a gold lightning bolt across the lower right corner
//
// Laid rising to the right like the tickets.
import {
	BoxGeometry,
	CylinderGeometry,
	ExtrudeGeometry,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	Shape,
	TorusGeometry,
	Vector2,
} from "three";
import { canvas2d, colorTexture } from "./item-art-stage.js";

/** Board and sheet size (x/y), in model units. */
const BOARD = { d: 0.05, h: 1.4, w: 1.04 };
const SHEET = { h: 1.18, w: 0.9 };

const paint = (color, extra = {}) =>
	new MeshPhysicalMaterial({
		clearcoat: 0.5,
		clearcoatRoughness: 0.3,
		color,
		roughness: 0.45,
		...extra,
	});

const steel = paint(0xc4_cc_d4, { metalness: 0.9, roughness: 0.28 });
const gold = paint(0xf2_bc_44, {
	emissive: 0x7a_44_06,
	emissiveIntensity: 0.45,
	metalness: 0.8,
	roughness: 0.28,
});

/** Wood grain for the board. */
function woodTexture() {
	const w = 256;
	const h = 512;
	const [canvas, c] = canvas2d(w, h);
	c.fillStyle = "#a8743e";
	c.fillRect(0, 0, w, h);
	c.strokeStyle = "rgba(90, 50, 20, 0.35)";
	c.lineWidth = 3;
	for (let x = 6; x < w; x += 14) {
		c.beginPath();
		c.moveTo(x, 0);
		for (let y = 0; y <= h; y += 32) {
			c.lineTo(x + Math.sin(y / 60 + x) * 4, y);
		}
		c.stroke();
	}
	return colorTexture(canvas);
}

/** The contract sheet: title, three tasks, and the x2 stamp. */
function sheetTexture(font) {
	const w = 720;
	const h = Math.round((w * SHEET.h) / SHEET.w);
	const [canvas, c] = canvas2d(w, h);
	c.fillStyle = "#f6efdf";
	c.fillRect(0, 0, w, h);
	const ink = "#3b2618";
	c.fillStyle = ink;
	c.textAlign = "center";
	c.textBaseline = "middle";
	c.font = `92px ${font || "sans-serif"}`;
	c.fillText("CONTRACT", w / 2, 190, w * 0.84);
	c.fillRect(w * 0.08, 250, w * 0.84, 8);
	// Three tasks: a box (two ticked) and a progress bar.
	const fills = [1, 1, 0.45];
	fills.forEach((fill, i) => {
		const y = 340 + i * 150;
		c.lineWidth = 9;
		c.strokeStyle = ink;
		c.strokeRect(w * 0.08, y - 36, 72, 72);
		if (fill >= 1) {
			c.strokeStyle = "#2e8a3e";
			c.lineWidth = 16;
			c.lineCap = "round";
			c.beginPath();
			c.moveTo(w * 0.08 + 14, y);
			c.lineTo(w * 0.08 + 32, y + 22);
			c.lineTo(w * 0.08 + 66, y - 30);
			c.stroke();
		}
		const x = w * 0.08 + 110;
		const bw = w * 0.92 - x;
		c.fillStyle = "#d9cfb9";
		c.fillRect(x, y - 18, bw, 36);
		c.fillStyle = fill >= 1 ? "#2e8a3e" : "#e0a02a";
		c.fillRect(x, y - 18, bw * fill, 36);
	});
	// The stamp: a red ring with "x2", turned a little.
	c.save();
	c.translate(w * 0.64, h * 0.8);
	c.rotate(-0.22);
	c.strokeStyle = "rgba(200, 40, 40, 0.92)";
	c.fillStyle = "rgba(200, 40, 40, 0.92)";
	c.lineWidth = 16;
	c.beginPath();
	c.arc(0, 0, 130, 0, Math.PI * 2);
	c.stroke();
	c.lineWidth = 6;
	c.beginPath();
	c.arc(0, 0, 104, 0, Math.PI * 2);
	c.stroke();
	c.font = `150px ${font || "sans-serif"}`;
	c.fillText("x2", 0, 10, 190);
	c.restore();
	return colorTexture(canvas);
}

function buildBoard(font) {
	const board = new Group();
	const wood = paint(0xff_ff_ff, { map: woodTexture(), roughness: 0.6 });
	// A rounded board.
	const shape = new Shape();
	const r = 0.08;
	const hw = BOARD.w / 2;
	const hh = BOARD.h / 2;
	shape.moveTo(-hw + r, -hh);
	shape.lineTo(hw - r, -hh);
	shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
	shape.lineTo(hw, hh - r);
	shape.quadraticCurveTo(hw, hh, hw - r, hh);
	shape.lineTo(-hw + r, hh);
	shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
	shape.lineTo(-hw, -hh + r);
	shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
	const geo = new ExtrudeGeometry(shape, {
		bevelEnabled: true,
		bevelSegments: 3,
		bevelSize: 0.015,
		bevelThickness: 0.015,
		curveSegments: 16,
		depth: BOARD.d,
	});
	geo.translate(0, 0, -BOARD.d);
	const pos = geo.getAttribute("position");
	const uv = geo.getAttribute("uv");
	for (let i = 0; i < uv.count; i += 1) {
		uv.setXY(i, (pos.getX(i) + hw) / BOARD.w, (pos.getY(i) + hh) / BOARD.h);
	}
	board.add(new Mesh(geo, wood));
	// The sheet, just in front of the board.
	const sheet = new Mesh(new BoxGeometry(SHEET.w, SHEET.h, 0.006), [
		paint(0xf6_ef_df),
		paint(0xf6_ef_df),
		paint(0xf6_ef_df),
		paint(0xf6_ef_df),
		paint(0xff_ff_ff, {
			clearcoat: 0.1,
			map: sheetTexture(font),
			roughness: 0.75,
		}),
		paint(0xf6_ef_df),
	]);
	sheet.position.set(0, -0.06, 0.02);
	board.add(sheet);
	// The clip at the top.
	const clip = new Mesh(new BoxGeometry(0.42, 0.14, 0.05), steel);
	clip.position.set(0, hh - 0.06, 0.05);
	const roll = new Mesh(new CylinderGeometry(0.035, 0.035, 0.46, 24), steel);
	roll.rotation.z = Math.PI / 2;
	roll.position.set(0, hh - 0.0, 0.07);
	const loop = new Mesh(new TorusGeometry(0.09, 0.018, 12, 40), steel);
	loop.scale.set(1.4, 1, 1);
	loop.position.set(0, hh + 0.05, 0.04);
	board.add(clip, roll, loop);
	return board;
}

/** A chunky lightning bolt, extruded and bevelled. */
function buildBolt() {
	const pts = [
		[0.06, 0.5],
		[-0.24, -0.04],
		[-0.02, -0.04],
		[-0.12, -0.5],
		[0.26, 0.1],
		[0.03, 0.1],
		[0.16, 0.5],
	].map(([x, y]) => new Vector2(x, y));
	const geo = new ExtrudeGeometry(new Shape(pts), {
		bevelEnabled: true,
		bevelSegments: 4,
		bevelSize: 0.025,
		bevelThickness: 0.03,
		depth: 0.06,
	});
	const bolt = new Mesh(geo, gold);
	bolt.position.set(0.5, -0.42, 0.06);
	bolt.rotation.z = -0.25;
	return bolt;
}

export const contractBooster = {
	build(font) {
		const item = new Group();
		item.add(buildBoard(font), buildBolt());
		return item;
	},
	fit: 0.8,
	pose: { x: -0.2, y: 0.3, z: -0.3 },
};
