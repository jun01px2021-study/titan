// The Juggernaut Disc (titan#946, #1685), built in code like the currency
// coins (src/components/core/coin): no model files and no image model. It is
// the set's worn game disc (mode-disc.js) with an armour plate for a label:
//
//   plate  a gunmetal ring with ten hex bolts (the "juggernaut" armour)
//   ring   a brass bead between the plate and the face
//   face   enamel split corner to corner in TF2's team colours, RED and BLU
//          (from the TF2 wiki), with a raised brass Dodgeball rocket riding
//          the seam between them: one player against both teams. The disc's
//          hole is the rocket's porthole. A few chips near the edge show the
//          steel under the enamel.
//
// The shared item stage (item-art-stage.js) lights and frames it.
import {
	CanvasTexture,
	CylinderGeometry,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	NoColorSpace,
	RingGeometry,
	SRGBColorSpace,
	TorusGeometry,
	Vector2,
} from "three";
import {
	buildModeDisc,
	discGeometry,
	MODE_DISC,
	MODE_DISC_VIEW,
} from "./mode-disc.js";

/** The plate's proportions (the disc's radius is 1). */
const PLATE = {
	bolts: 10,
	/** Where the bolts sit, and how thick the plate is. */
	boltR: 0.748,
	thick: 0.03,
	/** The enamel face and the brass bead round it. */
	faceR: 0.67,
	ringTube: 0.02,
};

/** TF2 team colours (TF2 wiki, "Team colors"): RED and BLU. */
export const TEAM = {
	blu: [0x58, 0x85, 0xa2],
	red: [0xb8, 0x38, 0x3b],
};

const STEEL = 0x5c_61_68;
const BRASS = 0xb0_83_3a;

/** A stable 0..1 noise, so every render of the disc wears the same way. */
function noise(seed) {
	const M = 4_294_967_296;
	let s = ((seed % M) + M) % M;
	return () => {
		// Exact in doubles: s < 2^32, so s * 1_664_525 stays under 2^53.
		s = (s * 1_664_525 + 1_013_904_223) % M;
		return s / M;
	};
}

/**
 * The Dodgeball rocket, pointing up, drawn in white into a 1000-unit box
 * centred on the origin. `grow` widens it for the emboss shoulders.
 */
function drawRocket(ctx, grow) {
	ctx.lineJoin = "round";
	ctx.lineCap = "round";
	ctx.lineWidth = 10 + grow;
	const shape = (p) => {
		ctx.fill(p);
		ctx.stroke(p);
	};
	// Flame: two tongues behind the tail.
	const flame = new Path2D();
	flame.moveTo(-50, 268);
	flame.bezierCurveTo(-60, 330, -30, 380, 0, 430);
	flame.bezierCurveTo(30, 380, 60, 330, 50, 268);
	flame.closePath();
	shape(flame);
	// Fins, under the body.
	const fins = new Path2D();
	fins.moveTo(-58, 90);
	fins.lineTo(-150, 230);
	fins.lineTo(-150, 268);
	fins.lineTo(-58, 228);
	fins.closePath();
	fins.moveTo(58, 90);
	fins.lineTo(150, 230);
	fins.lineTo(150, 268);
	fins.lineTo(58, 228);
	fins.closePath();
	shape(fins);
	// Body with an ogive nose.
	const body = new Path2D();
	body.moveTo(0, -400);
	body.bezierCurveTo(40, -360, 66, -270, 68, -180);
	body.lineTo(68, 220);
	body.lineTo(48, 252);
	body.lineTo(-48, 252);
	body.lineTo(-68, 220);
	body.lineTo(-68, -180);
	body.bezierCurveTo(-66, -270, -40, -360, 0, -400);
	body.closePath();
	shape(body);
}

/** The rocket's cut lines, drawn black on top: the porthole and its bands. */
function cutRocket(ctx) {
	ctx.lineWidth = 16;
	ctx.beginPath();
	ctx.arc(0, 10, 50, 0, Math.PI * 2);
	ctx.stroke();
	ctx.beginPath();
	ctx.moveTo(-70, -110);
	ctx.lineTo(70, -110);
	ctx.moveTo(-70, 150);
	ctx.lineTo(70, 150);
	ctx.stroke();
	ctx.beginPath();
	ctx.moveTo(-74, -205);
	ctx.quadraticCurveTo(0, -225, 74, -205);
	ctx.stroke();
}

/** Draws the rocket (and its cuts) across a `size` canvas, tipped 45°. */
function drawMark(ctx, size, grow, cuts) {
	ctx.save();
	const k = (size * 0.97) / 1000;
	ctx.translate(size / 2, size / 2);
	ctx.scale(k, k);
	ctx.rotate(Math.PI / 4);
	ctx.translate(0, -10);
	ctx.fillStyle = "#fff";
	ctx.strokeStyle = "#fff";
	drawRocket(ctx, grow);
	if (cuts) {
		ctx.strokeStyle = "#000";
		cutRocket(ctx);
	}
	ctx.restore();
}

function canvas2d(size) {
	const c = document.createElement("canvas");
	c.width = size;
	c.height = size;
	return [c, c.getContext("2d", { willReadFrequently: true })];
}

/**
 * The face maps: a height map of the rocket turned into a normal map, a
 * colour map (RED/BLU enamel, brass rocket, a little grime), and a
 * roughness/metalness map (G: roughness, B: metalness).
 */
// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one pixel pass fills three maps; splitting it triples the loop over 4 million pixels.
function faceMaps(size) {
	const [, h] = canvas2d(size);
	h.fillStyle = "#000";
	h.fillRect(0, 0, size, size);
	h.filter = `blur(${size / 110}px)`;
	h.globalAlpha = 0.5;
	drawMark(h, size, 26, false);
	h.filter = `blur(${size / 500}px)`;
	h.globalAlpha = 1;
	drawMark(h, size, 0, true);
	h.filter = "none";
	const src = h.getImageData(0, 0, size, size).data;

	const [, mk] = canvas2d(size);
	mk.fillStyle = "#000";
	mk.fillRect(0, 0, size, size);
	mk.filter = `blur(${size / 800}px)`;
	drawMark(mk, size, 4, false);
	const mask = mk.getImageData(0, 0, size, size).data;

	const [normal, n] = canvas2d(size);
	const out = n.createImageData(size, size);
	const [rough, r] = canvas2d(size);
	const ro = r.createImageData(size, size);
	const [color, c] = canvas2d(size);
	const co = c.createImageData(size, size);
	const at = (x, y) =>
		src[
			(Math.min(size - 1, Math.max(0, y)) * size +
				Math.min(size - 1, Math.max(0, x))) *
				4
		] / 255;
	const strength = (size / 512) * 7;
	const brass = [0xc8, 0x96, 0x46];
	const rand = noise(946);
	// Low-frequency grime: a few soft blobs, darker enamel where dirt sits.
	const blobs = Array.from({ length: 14 }, () => [
		rand() * size,
		rand() * size,
		(0.08 + rand() * 0.18) * size,
		0.05 + rand() * 0.09,
	]);
	// Chips knocked out of the enamel near the rim, where the disc is held.
	const chips = Array.from({ length: 6 }, () => {
		const a = rand() * Math.PI * 2;
		const d = (0.86 + rand() * 0.1) * (size / 2);
		return [
			size / 2 + Math.cos(a) * d,
			size / 2 + Math.sin(a) * d,
			(0.02 + rand() * 0.022) * size,
			rand() * Math.PI,
		];
	});
	const chipAt = (x, y) => {
		for (const [cx, cy, cr, ca] of chips) {
			const ux = x - cx;
			const uy = y - cy;
			// A squashed, ragged blob.
			const u = ux * Math.cos(ca) + uy * Math.sin(ca);
			const w = (-ux * Math.sin(ca) + uy * Math.cos(ca)) * 1.8;
			const ragged = 1 + 0.25 * Math.sin(Math.atan2(w, u) * 5 + ca * 3);
			if (Math.hypot(u, w) < cr * ragged) {
				return 1;
			}
		}
		return 0;
	};
	const bare = [0x7a, 0x7e, 0x84];
	for (let y = 0; y < size; y += 1) {
		for (let x = 0; x < size; x += 1) {
			const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
			const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
			const len = Math.hypot(dx, dy, 1);
			const o = (y * size + x) * 4;
			out.data[o] = ((-dx / len) * 0.5 + 0.5) * 255;
			out.data[o + 1] = ((dy / len) * 0.5 + 0.5) * 255;
			out.data[o + 2] = ((1 / len) * 0.5 + 0.5) * 255;
			out.data[o + 3] = 255;
			const m = mask[o] / 255;
			const cut = m > 0.5 && at(x, y) < 0.35 ? 1 : 0;
			// RED above the line from bottom left to top right, BLU below.
			const side = (x + y - size) / (size * 0.004);
			const blu = Math.min(1, Math.max(0, side * 0.5 + 0.5));
			const dr = Math.hypot(x - size / 2, y - size / 2) / (size / 2);
			let grime = 0;
			for (const [bx, by, br, bk] of blobs) {
				const d = Math.hypot(x - bx, y - by) / br;
				if (d < 1) {
					grime += bk * (1 - d * d);
				}
			}
			const speck = (rand() - 0.5) * 0.06;
			// Enamel pools darker towards the rim and beside the rocket.
			const shade =
				1 -
				(0.3 * Math.max(0, dr - 0.72)) / 0.28 -
				0.22 * at(x, y) * (1 - m) -
				grime +
				speck;
			// The seam between the colours: a thin dark line in the enamel.
			const seam = Math.max(0, 1 - Math.abs(side) / 2.2) * 0.45;
			const brassShade = 1 - 0.5 * cut - grime * 0.6 + speck;
			const chip = m > 0 ? 0 : chipAt(x, y);
			for (let i = 0; i < 3; i += 1) {
				const enamel =
					(TEAM.red[i] * (1 - blu) + TEAM.blu[i] * blu) * shade * (1 - seam);
				const field = chip ? bare[i] * (1 - grime) : enamel;
				co.data[o + i] = Math.max(
					0,
					Math.min(255, brass[i] * brassShade * m + field * (1 - m))
				);
			}
			co.data[o + 3] = 255;
			ro.data[o] = 0;
			ro.data[o + 1] =
				(0.42 + 0.12 * m + grime * 0.8 + 0.2 * cut + 0.1 * chip) * 255;
			ro.data[o + 2] = Math.max(m * (1 - cut * 0.6), chip) * 255;
			ro.data[o + 3] = 255;
		}
	}
	n.putImageData(out, 0, 0);
	r.putImageData(ro, 0, 0);
	c.putImageData(co, 0, 0);
	const normalMap = new CanvasTexture(normal);
	const roughnessMap = new CanvasTexture(rough);
	for (const t of [normalMap, roughnessMap]) {
		t.colorSpace = NoColorSpace;
		t.anisotropy = 8;
	}
	const map = new CanvasTexture(color);
	map.colorSpace = SRGBColorSpace;
	map.anisotropy = 8;
	return { map, metalnessMap: roughnessMap, normalMap, roughnessMap };
}

/** The armour plate with its enamel face, lying on z = 0. */
function buildPlate(mapSize) {
	const plate = new Group();
	const steel = new MeshPhysicalMaterial({ color: STEEL, metalness: 0.4 });
	plate.add(
		new Mesh(
			discGeometry(() => MODE_DISC.label, PLATE.thick, 0.008),
			steel
		)
	);
	const face = new Mesh(
		new RingGeometry(MODE_DISC.hole, PLATE.faceR, 160, 1),
		new MeshPhysicalMaterial({
			...faceMaps(mapSize),
			color: 0xff_ff_ff,
			metalness: 1,
			normalScale: new Vector2(1, 1),
			roughness: 1,
			specularIntensity: 0.25,
		})
	);
	face.position.z = PLATE.thick + 0.002;
	const bead = new Mesh(
		new TorusGeometry(PLATE.faceR + 0.008, PLATE.ringTube, 24, 192),
		new MeshPhysicalMaterial({ color: BRASS, metalness: 0.4 })
	);
	bead.position.z = PLATE.thick;
	plate.add(face, bead);
	const boltGeo = new CylinderGeometry(0.036, 0.041, 0.028, 6);
	const boltMat = new MeshPhysicalMaterial({ color: 0x7e_83_8a });
	for (let i = 0; i < PLATE.bolts; i += 1) {
		const a = (i / PLATE.bolts) * Math.PI * 2 + 0.31;
		const bolt = new Mesh(boltGeo, boltMat);
		bolt.position.set(
			Math.sin(a) * PLATE.boltR,
			Math.cos(a) * PLATE.boltR,
			PLATE.thick + 0.01
		);
		bolt.rotation.set(Math.PI / 2, a + 0.2, 0);
		plate.add(bolt);
	}
	return plate;
}

export const juggernautDisc = {
	build: () => buildModeDisc(buildPlate(2048), PLATE.thick),
	...MODE_DISC_VIEW,
};
