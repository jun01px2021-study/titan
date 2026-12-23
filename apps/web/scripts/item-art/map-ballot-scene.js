// The Map Ballot (titan#1048), built in code on the shared item stage
// (item-art-stage.js): a thick voting card, bent a little like the tickets.
//
//   face    cream card stock, a red header band with BALLOT in the site's
//           display font, a big printed box with a chunky red tick that
//           sweeps out of it, and two smaller empty rows under it
//   corner  the bottom right corner folded over, showing the map printed
//           on the back of the card, held down by a red map pin
import {
	BufferGeometry,
	ConeGeometry,
	CylinderGeometry,
	ExtrudeGeometry,
	Float32BufferAttribute,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	Shape,
	ShapeGeometry,
	SphereGeometry,
	Vector2,
} from "three";
import { TessellateModifier } from "three/addons/modifiers/TessellateModifier.js";
import {
	mergeVertices,
	toCreasedNormals,
} from "three/addons/utils/BufferGeometryUtils.js";
import {
	canvas2d,
	colorTexture,
	noise,
	normalFromHeight,
} from "./item-art-stage.js";

/** Card proportions: half width, half height, half thickness, fold size. */
const CARD = { bend: 4, fold: 0.46, half: 0.04, hh: 1, hw: 0.75, round: 0.08 };
/** Pixels per unit on the face maps. */
const K = 1024;
/** The big box: centre and half size. */
const BOX = { half: 0.27, x: -0.16, y: 0.0 };
const RED = "#a8302c";

/** Points of the outline (counter-clockwise), the fold corner cut off. */
function outline() {
	const { fold, hh, hw, round } = CARD;
	const corners = [
		[-hw, -hh],
		[hw - fold, -hh],
		[hw, -hh + fold],
		[hw, hh],
		[-hw, hh],
	];
	const p = [];
	corners.forEach(([x, y], i) => {
		const [px, py] = corners[(i + corners.length - 1) % corners.length];
		const [nx, ny] = corners[(i + 1) % corners.length];
		const a = new Vector2(px - x, py - y).normalize();
		const b = new Vector2(nx - x, ny - y).normalize();
		const from = new Vector2(x, y).addScaledVector(a, round);
		const to = new Vector2(x, y).addScaledVector(b, round);
		const at = new Vector2(x, y);
		for (let s = 0; s <= 8; s += 1) {
			const t = s / 8;
			// A quadratic corner through the sharp point.
			p.push(
				from
					.clone()
					.multiplyScalar((1 - t) ** 2)
					.addScaledVector(at, 2 * t * (1 - t))
					.addScaledVector(to, t * t)
			);
		}
	});
	return dense(p);
}

/** The folded-over flap: the cut corner mirrored over the fold line. */
function flapOutline() {
	const { fold, hh, hw } = CARD;
	return dense([
		new Vector2(hw - fold, -hh + 0.004),
		new Vector2(hw - 0.004, -hh + fold),
		new Vector2(hw - fold, -hh + fold),
	]);
}

/** Splits long edges so the faces and walls bend smoothly. */
function dense(points) {
	const out = [];
	points.forEach((q, i) => {
		const next = points[(i + 1) % points.length];
		const steps = Math.max(1, Math.ceil(q.distanceTo(next) / 0.02));
		for (let s = 0; s < steps; s += 1) {
			out.push(q.clone().lerp(next, s / steps));
		}
	});
	return out.filter((q, i) => i === 0 || q.distanceTo(out[i - 1]) > 1e-6);
}

/** The card curls back a little around a cylinder of radius CARD.bend. */
function bendPoint(x, y, z) {
	const t = x / CARD.bend;
	return [
		(CARD.bend + z) * Math.sin(t),
		y,
		(CARD.bend + z) * Math.cos(t) - CARD.bend,
	];
}

function bend(geo) {
	const pos = geo.getAttribute("position");
	for (let i = 0; i < pos.count; i += 1) {
		pos.setXYZ(i, ...bendPoint(pos.getX(i), pos.getY(i), pos.getZ(i)));
	}
	pos.needsUpdate = true;
}

/** A flat face at height z, finely split so it can bend. */
function capGeometry(points, z, facing) {
	let geo = new ShapeGeometry(new Shape(points));
	geo.deleteAttribute("normal");
	geo.deleteAttribute("uv");
	geo = mergeVertices(new TessellateModifier(0.035, 14).modify(geo), 1e-6);
	const pos = geo.getAttribute("position");
	const uv = new Float32Array(pos.count * 2);
	for (let i = 0; i < pos.count; i += 1) {
		uv[i * 2] = (pos.getX(i) + CARD.hw) / (2 * CARD.hw);
		uv[i * 2 + 1] = (pos.getY(i) + CARD.hh) / (2 * CARD.hh);
		pos.setZ(i, z);
	}
	geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
	if (facing < 0) {
		const index = geo.getIndex();
		for (let i = 0; i < index.count; i += 3) {
			const a = index.getX(i + 1);
			index.setX(i + 1, index.getX(i + 2));
			index.setX(i + 2, a);
		}
	}
	bend(geo);
	geo.computeVertexNormals();
	return geo;
}

/** The edge wall between z0 and z1. */
function wallGeometry(points, z0, z1) {
	const positions = [];
	for (const q of points) {
		positions.push(q.x, q.y, z0, q.x, q.y, z1);
	}
	const index = [];
	const n = points.length;
	for (let i = 0; i < n; i += 1) {
		const a = i * 2;
		const b = ((i + 1) % n) * 2;
		index.push(a, b, b + 1, a, b + 1, a + 1);
	}
	const geo = new BufferGeometry();
	geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
	geo.setIndex(index);
	bend(geo);
	return toCreasedNormals(geo, 0.7);
}

/** Card units to face-map pixels. */
const mx = (x) => (x + CARD.hw) * K;
const my = (y) => (CARD.hh - y) * K;

/** Paper fibre speckle over the whole map. */
function speckle(ctx, w, h, seed) {
	const rand = noise(seed);
	for (let i = 0; i < 5000; i += 1) {
		ctx.fillStyle = `rgba(${rand() < 0.5 ? "120, 90, 50" : "255, 250, 235"}, 0.12)`;
		ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 5, 1 + rand() * 2);
	}
}

/** Everything printed on the face, in `ink`, onto a map context. */
function drawPrint(ctx, font, ink, header) {
	const { hh, hw } = CARD;
	ctx.fillStyle = header;
	ctx.beginPath();
	ctx.roundRect(mx(-hw + 0.09), my(hh - 0.09), 1.32 * K, 0.36 * K, 0.04 * K);
	ctx.fill();
	ctx.strokeStyle = ink;
	ctx.lineWidth = 0.018 * K;
	ctx.beginPath();
	ctx.roundRect(mx(-hw + 0.06), my(hh - 0.06), 1.38 * K, 1.88 * K, 0.06 * K);
	ctx.stroke();
	// The big box.
	ctx.lineWidth = 0.05 * K;
	ctx.beginPath();
	ctx.roundRect(
		mx(BOX.x - BOX.half),
		my(BOX.y + BOX.half),
		2 * BOX.half * K,
		2 * BOX.half * K,
		0.04 * K
	);
	ctx.stroke();
	// Two small empty rows with writing lines.
	ctx.lineWidth = 0.028 * K;
	ctx.lineCap = "round";
	for (const y of [-0.46, -0.72]) {
		ctx.strokeRect(mx(-0.6), my(y + 0.09), 0.18 * K, 0.18 * K);
		ctx.beginPath();
		ctx.moveTo(mx(-0.32), my(y + 0.03));
		ctx.lineTo(mx(y < -0.5 ? 0.12 : 0.36), my(y + 0.03));
		ctx.moveTo(mx(-0.32), my(y - 0.06));
		ctx.lineTo(mx(y < -0.5 ? -0.02 : 0.2), my(y - 0.06));
		ctx.stroke();
	}
	if (font) {
		ctx.fillStyle = "#f6ead0";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		ctx.font = `${0.25 * K}px ${font}`;
		ctx.fillText("BALLOT", mx(0), my(hh - 0.27), 1.18 * K);
	}
}

function faceMaterial(font) {
	const w = 2 * CARD.hw * K;
	const h = 2 * CARD.hh * K;
	const [color, c] = canvas2d(w, h);
	const paper = c.createRadialGradient(
		w * 0.4,
		h * 0.4,
		0,
		w / 2,
		h / 2,
		h * 0.75
	);
	paper.addColorStop(0, "#f7ecd2");
	paper.addColorStop(1, "#dcc79c");
	c.fillStyle = paper;
	c.fillRect(0, 0, w, h);
	speckle(c, w, h, 1048);
	// The flap's shadow on the face, along its two free edges.
	c.save();
	c.filter = `blur(${0.03 * K}px)`;
	c.fillStyle = "rgba(60, 35, 10, 0.55)";
	c.beginPath();
	c.moveTo(mx(CARD.hw - CARD.fold - 0.04), my(-CARD.hh));
	c.lineTo(mx(CARD.hw - CARD.fold - 0.04), my(-CARD.hh + CARD.fold + 0.04));
	c.lineTo(mx(CARD.hw), my(-CARD.hh + CARD.fold + 0.04));
	c.closePath();
	c.fill();
	c.restore();
	drawPrint(c, font, "#3b2618", RED);
	const [height, hm] = canvas2d(w, h);
	hm.fillStyle = "#000";
	hm.fillRect(0, 0, w, h);
	hm.filter = "blur(3px)";
	drawPrint(hm, null, "#5a5a5a", "#5a5a5a");
	hm.fillStyle = "#c0c0c0";
	hm.textAlign = "center";
	hm.textBaseline = "middle";
	hm.font = `${0.25 * K}px ${font}`;
	hm.fillText("BALLOT", mx(0), my(CARD.hh - 0.27), 1.18 * K);
	return new MeshPhysicalMaterial({
		clearcoat: 0.25,
		clearcoatRoughness: 0.5,
		map: colorTexture(color),
		normalMap: normalFromHeight(height, 4),
		roughness: 0.7,
	});
}

/** The map printed on the back: land, a river, roads and a dashed route. */
function mapMaterial() {
	const w = 2 * CARD.hw * K;
	const h = 2 * CARD.hh * K;
	const [color, c] = canvas2d(w, h);
	c.fillStyle = "#b9c07a";
	c.fillRect(0, 0, w, h);
	const rand = noise(4);
	for (let i = 0; i < 40; i += 1) {
		c.fillStyle = rand() < 0.5 ? "#8f9e58" : "#d6cc8e";
		c.beginPath();
		c.ellipse(
			rand() * w,
			rand() * h,
			60 + rand() * 160,
			40 + rand() * 120,
			rand() * 3,
			0,
			Math.PI * 2
		);
		c.fill();
	}
	c.lineCap = "round";
	c.strokeStyle = "#5d8fb0";
	c.lineWidth = 70;
	c.beginPath();
	c.moveTo(w * 0.4, 0);
	c.bezierCurveTo(w * 0.9, h * 0.35, w * 0.2, h * 0.65, w, h * 0.95);
	c.stroke();
	c.strokeStyle = "#efe2c0";
	c.lineWidth = 26;
	c.beginPath();
	c.moveTo(0, h * 0.8);
	c.lineTo(w, h * 0.7);
	c.moveTo(w * 0.62, h);
	c.lineTo(w * 0.85, h * 0.5);
	c.stroke();
	c.strokeStyle = "#b02a24";
	c.lineWidth = 16;
	c.setLineDash([34, 26]);
	c.beginPath();
	c.moveTo(w * 0.7, h);
	c.quadraticCurveTo(w * 0.95, h * 0.85, w * 0.82, h * 0.74);
	c.stroke();
	c.setLineDash([]);
	speckle(c, w, h, 7);
	return new MeshPhysicalMaterial({
		clearcoat: 0.2,
		map: colorTexture(color),
		roughness: 0.75,
	});
}

/** The chunky tick, in card units, as a shape. */
function tickShape() {
	const pts = [
		[-0.31, 0.04],
		[-0.19, 0.16],
		[-0.07, 0.03],
		[0.31, 0.46],
		[0.44, 0.35],
		[-0.05, -0.23],
	];
	return new Shape(pts.map(([x, y]) => new Vector2(BOX.x + x, BOX.y + y)));
}

function buildBallot(font) {
	const { half } = CARD;
	const points = outline();
	const flap = flapOutline();
	const edge = new MeshPhysicalMaterial({ color: 0xd2_bd_8e, roughness: 0.8 });
	const map = mapMaterial();
	const ballot = new Group();
	ballot.add(
		new Mesh(capGeometry(points, half, 1), faceMaterial(font)),
		new Mesh(capGeometry(points, -half, -1), map),
		new Mesh(wallGeometry(points, -half, half), edge),
		new Mesh(capGeometry(flap, half * 3, 1), map),
		new Mesh(wallGeometry(flap, half, half * 3), edge)
	);
	const tickGeo = new ExtrudeGeometry(tickShape(), {
		bevelEnabled: true,
		bevelSegments: 4,
		bevelSize: 0.022,
		bevelThickness: 0.022,
		depth: 0.05,
	});
	tickGeo.translate(0, 0, half + 0.03);
	bend(tickGeo);
	tickGeo.computeVertexNormals();
	const red = new MeshPhysicalMaterial({
		clearcoat: 0.8,
		clearcoatRoughness: 0.2,
		color: 0xc2_36_30,
		roughness: 0.4,
	});
	ballot.add(new Mesh(tickGeo, red));
	// The map pin through the flap, leaning back a little.
	const pin = new Group();
	const needle = new Mesh(
		new CylinderGeometry(0.012, 0.012, 0.2, 12),
		new MeshPhysicalMaterial({
			color: 0xc8_c8_cc,
			metalness: 1,
			roughness: 0.25,
		})
	);
	needle.position.y = 0.1;
	const collar = new Mesh(new ConeGeometry(0.06, 0.1, 24), red);
	collar.position.y = 0.22;
	collar.rotation.x = Math.PI;
	const head = new Mesh(new SphereGeometry(0.11, 32, 24), red);
	head.position.y = 0.31;
	pin.add(needle, collar, head);
	const px = CARD.hw - CARD.fold * 0.66;
	const py = -CARD.hh + CARD.fold * 0.66;
	pin.position.set(...bendPoint(px, py, half * 3));
	pin.rotation.set(Math.PI / 2 - 0.35, px / CARD.bend, 0, "YXZ");
	ballot.add(pin);
	return ballot;
}

export const mapBallot = {
	build: buildBallot,
	fit: 0.8,
	pose: { x: -0.5, y: 0.22, z: -0.32 },
};
