// The Encore Ticket (titan#928), built in code like the Juggernaut Disc
// (juggernaut-disc-scene.js): no model files and no image model.
//
// A thick enamel ticket in the shape of the other ticket consumables (Entry
// Ticket, Escape Ticket): notched corners, scalloped ends, a raised rim and a
// gold inner line, bent a little as if it had been in a pocket.
//
//   face   deep stage-curtain crimson, faint curtain folds, a raised gold
//          trim line following the edge, ENCORE in raised gold, two
//          music notes and ROUND END MUSIC under it
//   stub   past a row of perforation holes, ADMIT ONE up the stub and a star
//
// The face maps are in encore-ticket-face.js; the shared item stage
// (item-art-stage.js) lights and frames it.
import {
	BufferGeometry,
	Float32BufferAttribute,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	Shape,
	ShapeGeometry,
	Vector2,
} from "three";
import { TessellateModifier } from "three/addons/modifiers/TessellateModifier.js";
import {
	mergeVertices,
	toCreasedNormals,
} from "three/addons/utils/BufferGeometryUtils.js";
import { faceMaps, TICKET } from "./encore-ticket-face.js";

/** Points of an arc around (cx, cy), from angle a0 to a1. */
function arc(out, cx, cy, r, a0, a1, steps) {
	for (let i = 0; i <= steps; i += 1) {
		const a = a0 + ((a1 - a0) * i) / steps;
		out.push(new Vector2(cx + r * Math.cos(a), cy + r * Math.sin(a)));
	}
}

/** Notch centres along a short end, between the corner bites. */
function notchCentres() {
	const { bite, hh, notches } = TICKET;
	const span = 2 * (hh - bite);
	return Array.from(
		{ length: notches },
		(_, i) => -hh + bite + (span * (i + 1)) / (notches + 1)
	);
}

/** The ticket outline, counter-clockwise, as a closed list of points. */
function outline() {
	const { bite, hh, hw, notch } = TICKET;
	const p = [];
	const ys = notchCentres();
	// Bottom edge, then the bottom right bite.
	p.push(new Vector2(-hw + bite, -hh));
	arc(p, hw, -hh, bite, Math.PI, Math.PI / 2, 24);
	// Right end, going up, with its notches.
	for (const y of ys) {
		arc(p, hw, y, notch, -Math.PI / 2, (-3 * Math.PI) / 2, 20);
	}
	arc(p, hw, hh, bite, -Math.PI / 2, -Math.PI, 24);
	// Top edge, then the top left bite.
	arc(p, -hw, hh, bite, 0, -Math.PI / 2, 24);
	// Left end, going down.
	for (const y of [...ys].reverse()) {
		arc(p, -hw, y, notch, Math.PI / 2, -Math.PI / 2, 20);
	}
	arc(p, -hw, -hh, bite, Math.PI / 2, 0, 24);
	// Drop repeated points where arcs meet, and split the long straight edges
	// so the edge wall bends with the faces.
	const kept = p.filter((q, i) => i === 0 || q.distanceTo(p[i - 1]) > 1e-6);
	const out = [];
	kept.forEach((q, i) => {
		const next = kept[(i + 1) % kept.length];
		const steps = Math.max(1, Math.ceil(q.distanceTo(next) / 0.02));
		for (let s = 0; s < steps; s += 1) {
			out.push(q.clone().lerp(next, s / steps));
		}
	});
	return out;
}

/** The ends curl back around a cylinder of radius TICKET.bend. */
function bend(geo) {
	const pos = geo.getAttribute("position");
	const R = TICKET.bend;
	for (let i = 0; i < pos.count; i += 1) {
		const x = pos.getX(i);
		const z = pos.getZ(i);
		const t = x / R;
		pos.setXYZ(
			i,
			(R + z) * Math.sin(t),
			pos.getY(i),
			(R + z) * Math.cos(t) - R
		);
	}
	pos.needsUpdate = true;
}

/** A flat face of the ticket at height z, finely split so it can bend. */
function capGeometry(points, z, facing) {
	let geo = new ShapeGeometry(new Shape(points));
	geo.deleteAttribute("normal");
	geo.deleteAttribute("uv");
	geo = new TessellateModifier(0.035, 14).modify(geo);
	geo = mergeVertices(geo, 1e-6);
	const pos = geo.getAttribute("position");
	const uv = new Float32Array(pos.count * 2);
	for (let i = 0; i < pos.count; i += 1) {
		uv[i * 2] = (pos.getX(i) + TICKET.hw) / (2 * TICKET.hw);
		uv[i * 2 + 1] = (pos.getY(i) + TICKET.hh) / (2 * TICKET.hh);
		pos.setZ(i, z);
	}
	geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
	if (facing < 0) {
		// Turn the back face over so it faces -Z.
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

/** The straight edge wall between the two faces. */
function wallGeometry(points) {
	const n = points.length;
	const h = TICKET.half;
	const positions = [];
	for (const q of points) {
		positions.push(q.x, q.y, -h, q.x, q.y, h);
	}
	const index = [];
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

/** The ticket as a group facing +Z. */
function buildTicket(font, mapSize = 2048) {
	const points = outline();
	const face = new MeshPhysicalMaterial({
		...faceMaps(points, mapSize, font),
		clearcoat: 0.7,
		clearcoatRoughness: 0.25,
		color: 0xff_ff_ff,
		emissive: 0xff_ff_ff,
		emissiveIntensity: 0.12,
		metalness: 1,
		normalScale: new Vector2(1, 1),
		roughness: 1,
	});
	const enamel = new MeshPhysicalMaterial({
		clearcoat: 0.6,
		clearcoatRoughness: 0.3,
		color: 0x5c_0a_17,
		metalness: 0.1,
		roughness: 0.4,
	});
	// The cut edge: the same enamel, but matte, so it does not catch the
	// light as a pale strip.
	const edge = new MeshPhysicalMaterial({
		color: 0x4a_07_12,
		envMapIntensity: 0.35,
		metalness: 0.05,
		roughness: 0.6,
	});
	const ticket = new Group();
	ticket.add(
		new Mesh(capGeometry(points, TICKET.half, 1), face),
		new Mesh(capGeometry(points, -TICKET.half, -1), enamel),
		new Mesh(wallGeometry(points), edge)
	);
	return ticket;
}

export const encoreTicket = {
	build: buildTicket,
	fit: 0.86,
	pose: { x: -0.62, y: -0.18, z: 0.36 },
};
