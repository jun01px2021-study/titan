// The reward ticket in 3D: an admission ticket struck like the coins. One
// solid gold body (reeded edge, raised rim, dark channel, bead) in the shape
// of a ticket, a bite out of each short end, with wine-red enamel on both
// faces and the titan mark raised in gold between two rows of perforations.
// coin-scene.js lights it and turns it with the coins.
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
import {
	mergeVertices,
	toCreasedNormals,
} from "three/addons/utils/BufferGeometryUtils.js";

import { COIN } from "./coin-body.js";
import {
	ENAMEL,
	faceMaterialSteps,
	finish,
	GOLD,
	goldLook,
} from "./coin-face.js";
import { drawLogo } from "./coin-logo.js";

/** Ticket proportions (a coin's radius is 1). Insets count from the edge. */
export const TICKET = {
	/** Where the bead ends and the channel begins. */
	bead: 0.135,
	corner: 0.2,
	/** Inset of the enamel. */
	face: 0.16,
	/** Half the thickness. */
	half: 0.13,
	hh: 0.66,
	hw: 0.95,
	/** Radius of the bite out of each short end. */
	notch: 0.16,
	/** Where the channel ends and the rim begins. */
	rim: 0.085,
	/** How far it leans, so it fills a square icon corner to corner. */
	roll: 0.34,
	/** Inset of the fine gold line on the enamel. */
	trim: 0.2,
};

/** The ticket's enamel: the wallet card's wine red. */
export const TICKET_ENAMEL = { ...ENAMEL, rgb: [0x5e, 0x06, 0x2c] };

/** Points along the outline between two reeds. */
const PER_REED = 4;
/** Length of one reed on the edge: as on the coins. */
const REED = (Math.PI * 2) / COIN.reeds;

/** An arc from angle `a0` to `a1` around (cx, cy), without its last point. */
function arc(out, [cx, cy], r, a0, a1, steps) {
	for (let i = 0; i < steps; i += 1) {
		const a = a0 + ((a1 - a0) * i) / steps;
		out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
	}
}

/** A straight line from `a` to `b`, without its last point. */
function line(out, a, b, steps) {
	for (let i = 0; i < steps; i += 1) {
		const t = i / steps;
		out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
	}
}

/**
 * The right half of the outline, `inset` in from the edge, from the middle
 * of the bottom edge up to the middle of the top. Every inset has the same
 * number of points, so the body can be lofted through them.
 */
function rightHalf(inset) {
	const { corner, hh, hw, notch } = TICKET;
	const step = REED / PER_REED;
	const steps = (length) => Math.max(1, Math.round(length / step));
	const x = hw - corner;
	const y = hh - corner;
	const r = corner - inset;
	const bite = notch + inset;
	const mouth = Math.sqrt(bite ** 2 - inset ** 2);
	const lip = Math.atan2(mouth, -inset);
	const out = [];
	line(out, [0, inset - hh], [x, inset - hh], steps(x));
	arc(out, [x, -y], r, -Math.PI / 2, 0, steps((corner * Math.PI) / 2));
	line(out, [hw - inset, -y], [hw - inset, -mouth], steps(y - notch));
	arc(out, [hw, 0], bite, Math.PI * 2 - lip, lip, steps(notch * Math.PI));
	line(out, [hw - inset, mouth], [hw - inset, y], steps(y - notch));
	arc(out, [x, y], r, 0, Math.PI / 2, steps((corner * Math.PI) / 2));
	line(out, [x, hh - inset], [0, hh - inset], steps(x));
	return out;
}

/** The closed outline, counter-clockwise, `inset` in from the edge. */
export function ticketOutline(inset = 0) {
	const right = rightHalf(inset);
	return [...right, ...right.map(([x, y]) => [-x, -y])];
}

/** The body: the coins' profile (coin-body.js) lofted round the outline. */
function ticketGeometry() {
	const { bead, face, half: h, rim } = TICKET;
	const top = h - COIN.faceDrop;
	const channel = h - COIN.channelDrop;
	// Half profile [inset, height, tone] from the enamel to the edge.
	const side = [
		[face, top, 1],
		[face - 0.006, top + 0.01, 1],
		[bead + 0.008, top + 0.01, 1],
		[bead, channel, COIN.channelTone],
		[rim + 0.01, channel, COIN.channelTone],
		[rim, h, 1],
		[0.045, h, 1],
		[0.022, h - 0.007, 1],
		[0.007, h - 0.02, 1],
		[0, h - 0.038, 1],
		[0, h - 0.055, 1],
		[0, 0, 1, true],
	];
	const profile = [
		...side.map(([inset, z, tone, reed]) => [inset, -z, tone, reed]),
		...side.slice(0, -1).reverse(),
	];
	const edge = ticketOutline(0);
	const cut = ticketOutline(COIN.reedDepth);
	const count = edge.length;
	const reeds = Math.round(count / PER_REED);
	const positions = [];
	const colors = [];
	for (const [inset, z, tone, reed] of profile) {
		const ring = reed ? edge : ticketOutline(inset);
		for (let i = 0; i < count; i += 1) {
			const groove = 0.5 - 0.5 * Math.cos((i / count) * reeds * Math.PI * 2);
			const k = reed ? groove ** 2 : 0;
			const [x, y] = ring[i];
			positions.push(x + (cut[i][0] - x) * k, y + (cut[i][1] - y) * k, z);
			colors.push(tone, tone, tone);
		}
	}
	const index = [];
	for (let j = 0; j < profile.length - 1; j += 1) {
		for (let i = 0; i < count; i += 1) {
			const a = j * count + i;
			const b = j * count + ((i + 1) % count);
			index.push(a, b, b + count, a, b + count, a + count);
		}
	}
	const geo = new BufferGeometry();
	geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
	geo.setAttribute("color", new Float32BufferAttribute(colors, 3));
	geo.setIndex(index);
	return toCreasedNormals(mergeVertices(geo, 1e-5), 0.7);
}

/** The enamel plate; its picture covers the square from -1 to 1. */
function faceGeometry() {
	const shape = new Shape(
		ticketOutline(TICKET.face - 0.002).map(([x, y]) => new Vector2(x, y))
	);
	const geo = new ShapeGeometry(shape);
	const pos = geo.getAttribute("position");
	const uv = geo.getAttribute("uv");
	for (let i = 0; i < pos.count; i += 1) {
		uv.setXY(i, pos.getX(i) / 2 + 0.5, pos.getY(i) / 2 + 0.5);
	}
	return geo;
}

/** The titan mark between two rows of perforations, in white. */
function drawTicketMark(ctx, size, grow) {
	drawLogo(ctx, size, 0.76, grow + 12);
	ctx.save();
	ctx.translate(size / 2, size / 2);
	ctx.scale(size / 2, size / 2);
	ctx.fillStyle = "#fff";
	for (const x of [-0.49, 0.49]) {
		for (const y of [-0.3, -0.1, 0.1, 0.3]) {
			ctx.beginPath();
			ctx.arc(x, y, 0.034 + grow * 0.0004, 0, Math.PI * 2);
			ctx.fill();
		}
	}
	ctx.restore();
}

/** The fine gold line that follows the ticket's edge (a path to stroke). */
function traceTrim(ctx, size) {
	for (const [x, y] of ticketOutline(TICKET.trim)) {
		ctx.lineTo((x / 2 + 0.5) * size, (y / 2 + 0.5) * size);
	}
	ctx.closePath();
}

/** The reward ticket as a group facing +Z (turn it with rotation.y). */
export function buildTicket(mapSize = 512, studio = null) {
	return finish(ticketSteps(mapSize, studio));
}

/** The same ticket built in steps, for idle time. */
export function* ticketSteps(mapSize, studio) {
	const gold = goldLook(studio);
	const body = new Mesh(
		ticketGeometry(),
		new MeshPhysicalMaterial({
			...gold,
			roughness: GOLD.rimRoughness,
			vertexColors: true,
		})
	);
	const plate = faceGeometry();
	const enamel = yield* faceMaterialSteps(
		mapSize,
		drawTicketMark,
		TICKET_ENAMEL,
		gold,
		traceTrim
	);
	const front = new Mesh(plate, enamel);
	front.position.z = TICKET.half - COIN.faceDrop;
	const back = new Mesh(plate, enamel);
	back.rotation.y = Math.PI;
	back.position.z = -front.position.z;
	const lean = new Group();
	lean.add(body, front, back);
	lean.rotation.z = TICKET.roll;
	const ticket = new Group();
	ticket.add(lean);
	return ticket;
}
