// The blueprints the weapon kits are made from (titan#1895), on the shared
// item stage (item-art-stage.js): a sheet of blueprint paper, half unrolled,
// with the kit itself drawn on it in white lines, and a tool of that kit to
// hold the paper down. A bulk blueprint has two more rolls behind it.
import {
	BackSide,
	BufferGeometry,
	CylinderGeometry,
	Float32BufferAttribute,
	FrontSide,
	Group,
	Mesh,
	MeshNormalMaterial,
	MeshStandardMaterial,
} from "three";
import { canvas2d, colorTexture, noise, renderItem } from "./item-art-stage.js";
import { paint } from "./text-prop-parts.js";
import {
	armour,
	hexBolt,
	loadTools,
	uprightWrench,
	weaponReinforcementKit,
	weaponRepairKit,
} from "./weapon-kit-scene.js";

const INK = "#2d5f93";
const BACK = "#9fbdd0";

/** The kit's pixels, `px` square, in its own paint or in `flat`. */
function pixels(px, kit, flat) {
	const shot = renderItem(px, "sans-serif", {
		...kit,
		build: () => {
			const model = kit.build();
			model.traverse((o) => {
				if (flat && o.isMesh) {
					o.material = flat;
				}
			});
			return model;
		},
		shadows: false,
	});
	return shot.getContext("2d").getImageData(0, 0, px, px).data;
}

/**
 * The kit in white lines: where its surfaces turn, its outline, and the marks
 * stencilled on it in yellow.
 */
function lineArt(kit) {
	const px = 512;
	const from = pixels(px, kit, new MeshNormalMaterial());
	const own = pixels(px, kit);
	const [out, ctx] = canvas2d(px, px);
	const lines = ctx.createImageData(px, px);
	const step = 2;
	for (let y = step; y < px - step; y += 1) {
		for (let x = step; x < px - step; x += 1) {
			const i = (y * px + x) * 4;
			let turn = 0;
			for (let k = 0; k < 4; k += 1) {
				const dx = from[i + step * 4 + k] - from[i - step * 4 + k];
				const dy = from[i + step * px * 4 + k] - from[i - step * px * 4 + k];
				turn = Math.max(turn, Math.hypot(dx, dy));
			}
			const line = Math.min(1, Math.max(0, (turn - 38) / 50));
			lines.data[i] = 240;
			lines.data[i + 1] = 247;
			lines.data[i + 2] = 250;
			const mark = own[i] - own[i + 2] > 80 && own[i + 1] > 110;
			lines.data[i + 3] = Math.max(
				line * 255,
				from[i + 3] * (mark ? 0.85 : 0.16)
			);
		}
	}
	ctx.putImageData(lines, 0, 0);
	return out;
}

/** The printed side of the paper, `w` by `h` pixels, the drawing at `cx`. */
function printedSheet(kit, w, h) {
	const [canvas, c] = canvas2d(w, h);
	c.fillStyle = INK;
	c.fillRect(0, 0, w, h);
	const rand = noise(1895);
	for (let i = 0; i < 40; i += 1) {
		c.fillStyle =
			rand() > 0.5 ? "rgba(255, 255, 255, 0.035)" : "rgba(8, 20, 48, 0.07)";
		c.fillRect(
			rand() * w - 100,
			rand() * h - 60,
			90 + rand() * 260,
			60 + rand() * 200
		);
	}
	c.strokeStyle = "rgba(214, 232, 244, 0.2)";
	c.lineWidth = 3;
	const cell = h / 10;
	for (let x = cell / 2; x < w; x += cell) {
		c.strokeRect(x, -9, 0, h + 18);
	}
	for (let y = cell / 2; y < h; y += cell) {
		c.strokeRect(-9, y, w + 18, 0);
	}
	const art = lineArt(kit);
	const side = h * 0.96;
	c.drawImage(art, (w - side) / 2, (h - side) / 2, side, side);
	return colorTexture(canvas);
}

const FLAT = 1.95;
const HIGH = 1.9;

/** The paper's cross-section: a roll, the flat sheet, a roll. */
function sheetLine() {
	const half = [[0, 0]];
	const STEPS = 46;
	let [x, z, angle] = [FLAT / 2, 0, 0];
	half.push([x, z]);
	for (let i = 0; i < STEPS; i += 1) {
		// Tighter and tighter, a turn and a quarter in all.
		const radius = 0.18 - (i / STEPS) * 0.07;
		const turn = (Math.PI * 2.5) / STEPS;
		x += Math.cos(angle + turn / 2) * radius * turn;
		z += Math.sin(angle + turn / 2) * radius * turn;
		angle += turn;
		half.push([x, z]);
	}
	const left = half.slice(1).map(([a, b]) => [-a, b]);
	return [...left.reverse(), ...half];
}

/** The half unrolled sheet, facing the viewer. */
function sheet(kit) {
	const line = sheetLine();
	const lengths = [0];
	for (let i = 1; i < line.length; i += 1) {
		lengths.push(
			lengths[i - 1] +
				Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])
		);
	}
	const long = lengths.at(-1);
	const points = [];
	const uv = [];
	const faces = [];
	for (const [i, [x, z]] of line.entries()) {
		points.push(x, -HIGH / 2, z, x, HIGH / 2, z);
		uv.push(lengths[i] / long, 0, lengths[i] / long, 1);
		if (i > 0) {
			const a = i * 2;
			faces.push(a - 2, a, a - 1, a - 1, a, a + 1);
		}
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
	geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
	geometry.setIndex(faces);
	geometry.computeVertexNormals();
	const h = 1024;
	const map = printedSheet(kit, Math.round((h * long) / HIGH), h);
	const g = new Group();
	g.add(
		new Mesh(
			geometry,
			new MeshStandardMaterial({ map, roughness: 0.85, side: FrontSide })
		),
		new Mesh(
			geometry,
			new MeshStandardMaterial({ color: BACK, roughness: 0.9, side: BackSide })
		)
	);
	return g;
}

/** A closed roll, `long` high, with a paper `band` round its upper end. */
function roll(long, band) {
	const r = 0.2;
	const g = new Group();
	const ring = new Mesh(
		new CylinderGeometry(r * 1.05, r * 1.05, 0.2, 36),
		paint(band, 78)
	);
	ring.position.y = long * 0.32;
	g.add(
		new Mesh(
			new CylinderGeometry(r, r, long, 36),
			new MeshStandardMaterial({ color: INK, roughness: 0.9 })
		),
		ring
	);
	return g;
}

/** The wrench across the lower corner of the sheet. */
function wrenchWeight() {
	const tool = uprightWrench(1.75);
	tool.position.set(0.42, -0.6, 0.5);
	tool.rotation.z = -1.05;
	return tool;
}

/** Two big hex bolts on the lower corner of the sheet. */
function boltWeight() {
	const g = new Group();
	const metal = armour("#6f726d", "#b3b5ae", 91, { brush: 0.4 });
	const dark = armour("#d08a30", "#b3b5ae", 92, { brush: 0.6 });
	for (const [x, y, r, turn] of [
		[0.1, -0.66, 0.28, 0.2],
		[0.7, -0.52, 0.36, 0.7],
	]) {
		const bolt = hexBolt(r, metal, dark, turn);
		bolt.position.set(x, y, 0.38);
		g.add(bolt);
	}
	return g;
}

/** One blueprint: the kit it makes, what lies on it, and if it is bulk. */
function blueprint(kit, weight, band, bulk = false) {
	return {
		build: () => {
			const g = new Group();
			g.add(sheet(kit), weight());
			if (bulk) {
				for (const [x, y, turn] of [
					[-0.42, 0.55, 0.42],
					[0.42, 0.6, -0.34],
				]) {
					const one = roll(2.3, band);
					one.position.set(x, y, -0.3);
					one.rotation.z = turn;
					g.add(one);
				}
			}
			return g;
		},
		fit: 0.89,
		load: loadTools,
		pose: { x: -0.3, y: -0.16, z: 0.07 },
		real: true,
		shadows: true,
		// The near, lower corner comes out larger than its share.
		shift: [0, -0.02],
	};
}

const RED = "#b8383b";
const ORANGE = "#d08a30";

export const weaponRepairKitBlueprint = blueprint(
	weaponRepairKit,
	wrenchWeight,
	RED
);
export const weaponReinforcementKitBlueprint = blueprint(
	weaponReinforcementKit,
	boltWeight,
	ORANGE
);
export const weaponRepairKitBlueprintBulk = blueprint(
	weaponRepairKit,
	wrenchWeight,
	RED,
	true
);
export const weaponReinforcementKitBlueprintBulk = blueprint(
	weaponReinforcementKit,
	boltWeight,
	ORANGE,
	true
);
