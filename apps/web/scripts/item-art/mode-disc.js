// The disc every special round item is printed on (titan#1685), so they read
// as one set: a thin black game disc that has been in a lot of hands. Grooves
// run round its rim, the edge is rubbed brown and chipped, and a brass eyelet
// holds the hole. Each item adds its own label, `MODE_DISC.label` wide, on
// top: slender-disc-scene.js and juggernaut-disc-scene.js. The disc faces +Z.
import {
	ExtrudeGeometry,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	Path,
	Shape,
	TorusGeometry,
} from "three";
import { canvas2d, colorTexture, noise } from "./item-art-stage.js";

/** Radius 1: half the thickness, the hole and the label's radius. */
export const MODE_DISC = { half: 0.03, hole: 0.046, label: 0.82 };
/** How every disc of the set stands, and how much of the picture it fills. */
export const MODE_DISC_VIEW = {
	fit: 0.9,
	pose: { x: -0.16, y: -0.44, z: 0.08 },
};

const TURN = Math.PI * 2;
const BEVEL = 0.01;
/** Bites out of the rim: [angle, half its width, depth]. */
const CHIPS = [
	[2.42, 0.05, 0.02],
	[2.53, 0.03, 0.012],
	[0.32, 0.035, 0.012],
	[4.3, 0.045, 0.016],
];

function rimAt(angle) {
	let r = 1;
	for (const [at, half, depth] of CHIPS) {
		const d = Math.abs(angle - at) / half;
		if (d < 1) {
			r -= depth * (1 - d ** 3);
		}
	}
	return r;
}

/** A flat ring of `radius(angle)` with the disc's hole, `depth` thick. */
export function discGeometry(radius, depth, bevel, steps = 360) {
	const shape = new Shape();
	shape.moveTo(radius(0), 0);
	for (let i = 1; i < steps; i += 1) {
		const a = (i / steps) * TURN;
		const r = radius(a);
		shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
	}
	shape.closePath();
	const hole = new Path();
	hole.absarc(0, 0, MODE_DISC.hole, 0, TURN, true);
	shape.holes.push(hole);
	const geo = new ExtrudeGeometry(shape, {
		bevelEnabled: bevel > 0,
		bevelOffset: -bevel,
		bevelSegments: 3,
		bevelSize: bevel,
		bevelThickness: bevel,
		curveSegments: 48,
		depth: depth - bevel * 2,
	});
	geo.translate(0, 0, bevel);
	return geo;
}

/** Stretches a geometry's flat x and y over a texture `half` wide each way. */
export function flatUv(geo, half) {
	const pos = geo.getAttribute("position");
	const uv = geo.getAttribute("uv");
	for (let i = 0; i < pos.count; i += 1) {
		uv.setXY(i, (pos.getX(i) / half + 1) / 2, (pos.getY(i) / half + 1) / 2);
	}
	return geo;
}

/** Soft light and dark patches, as if painted by hand, over a canvas. */
export function patches(c, size, seed, count, tones, alpha) {
	const rand = noise(seed);
	for (let i = 0; i < count; i += 1) {
		const x = rand() * size;
		const y = rand() * size;
		const r = (0.04 + rand() * 0.14) * size;
		const tone = tones[Math.floor(rand() * tones.length)];
		const g = c.createRadialGradient(x, y, 0, x, y, r);
		g.addColorStop(0, `rgba(${tone}, ${alpha * (0.4 + rand() * 0.6)})`);
		g.addColorStop(1, `rgba(${tone}, 0)`);
		c.fillStyle = g;
		c.fillRect(x - r, y - r, r * 2, r * 2);
	}
}

/** The black plastic: grooves, light across them, scuffs and a rubbed rim. */
function plasticTexture() {
	const s = 2048;
	const mid = s / 2;
	const [canvas, c] = canvas2d(s, s);
	c.fillStyle = "#2a2628";
	c.fillRect(0, 0, s, s);
	patches(c, s, 41, 60, ["92, 78, 68", "24, 21, 24", "70, 72, 78"], 0.3);
	const rand = noise(1685);
	for (let r = MODE_DISC.label; r < 0.955; r += 0.0085) {
		const gap = Math.abs(r - 0.885) < 0.005;
		c.strokeStyle = `rgba(12, 10, 12, ${gap ? 0.9 : 0.3 + rand() * 0.35})`;
		c.lineWidth = gap ? 12 : 4.5;
		c.beginPath();
		c.arc(mid, mid, r * mid, 0, TURN);
		c.stroke();
	}
	const sheen = c.createConicGradient(-2.5, mid, mid);
	for (const [at, alpha] of [
		[0, 0.34],
		[0.09, 0],
		[0.42, 0],
		[0.5, 0.2],
		[0.58, 0],
		[0.91, 0],
		[1, 0.34],
	]) {
		sheen.addColorStop(at, `rgba(255, 226, 190, ${alpha})`);
	}
	c.fillStyle = sheen;
	c.fillRect(0, 0, s, s);
	// Scuffs: short strokes that mostly follow the grooves.
	c.lineCap = "round";
	for (let i = 0; i < 90; i += 1) {
		const a = rand() * TURN;
		const r = (0.83 + rand() * 0.15) * mid;
		c.strokeStyle = `rgba(214, 196, 170, ${0.08 + rand() * 0.24})`;
		c.lineWidth = 2 + rand() * 5;
		c.beginPath();
		c.arc(
			mid + (rand() - 0.5) * 50,
			mid + (rand() - 0.5) * 50,
			r,
			a,
			a + 0.03 + rand() * 0.16
		);
		c.stroke();
	}
	// The rim is rubbed down to a dusty brown, most where fingers hold it.
	for (let i = 0; i < 260; i += 1) {
		const a = (i / 260) * TURN;
		const worn = 0.45 + 0.35 * Math.sin(a * 2 + 0.6) + 0.3 * (rand() - 0.5);
		c.strokeStyle = `rgba(150, 122, 94, ${Math.max(0.08, worn) * 0.8})`;
		c.lineWidth = 10 + rand() * 26;
		c.beginPath();
		c.arc(mid, mid, mid * 0.985, a, a + 0.035);
		c.stroke();
	}
	// The label's shadow.
	const from = MODE_DISC.label * 0.97 * mid;
	const shade = c.createRadialGradient(
		mid + 8,
		mid + 14,
		from,
		mid + 8,
		mid + 14,
		from * 1.07
	);
	shade.addColorStop(0, "rgba(6, 5, 7, 0.75)");
	shade.addColorStop(1, "rgba(6, 5, 7, 0)");
	c.fillStyle = shade;
	c.fillRect(0, 0, s, s);
	return colorTexture(canvas);
}

/**
 * The disc with `label` on its face: an Object3D whose back is at z = 0 and
 * that is `thick` thick round the hole, where the eyelet sits.
 */
export function buildModeDisc(label, thick) {
	const { half, hole } = MODE_DISC;
	const disc = new Mesh(flatUv(discGeometry(rimAt, half * 2, BEVEL), 1), [
		new MeshPhysicalMaterial({ map: plasticTexture(), roughness: 0.62 }),
		new MeshPhysicalMaterial({ color: 0x5a_4c_42, roughness: 0.7 }),
	]);
	disc.position.z = -half;
	const eyelet = new Mesh(
		new TorusGeometry(hole + 0.008, 0.013, 16, 64),
		new MeshPhysicalMaterial({ color: 0xb0_83_3a, metalness: 0.4 })
	);
	eyelet.position.z = half + thick;
	label.position.z = half;
	const item = new Group();
	item.add(disc, label, eyelet);
	return item;
}
