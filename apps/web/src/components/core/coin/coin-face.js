// The faces of the coins: the looks (gold, enamels) and the maps that
// strike a mark into a face. A mark is drawn white on a canvas; from it
// come a height map (so the mark stands up), a roughness map (a polished
// mark on a satin field) and a colour map. Used by coin-scene.js.
import {
	CanvasTexture,
	MeshPhysicalMaterial,
	NoColorSpace,
	SRGBColorSpace,
	Vector2,
} from "three";

/**
 * Gold looks: body colour, the satin face, the polished rim, and the mark,
 * which is struck dark (`markTone` of the gold's own colour) and polished.
 */
export const GOLD = {
	color: 0xff_b4_2e,
	emboss: 0.035,
	fieldRoughness: 0.4,
	markRoughness: 0.12,
	markTone: 0.14,
	rimRoughness: 0.1,
};

/** How strongly the coins reflect their studio. */
const STUDIO_POWER = 1;

/** The lucky coin's enamel. */
export const ENAMEL = {
	/** The colour as 0..255 channels, for the colour map. */
	rgb: [0x05, 0x4a, 0x1c],
	color: 0x05_4a_1c,
	markRoughness: 0.28,
	roughness: 0.3,
	/** How much of the studio the enamel mirrors; more and it glares white. */
	gloss: 0.15,
};

/**
 * The coinflip coin's enamels, one per team: struck deep, so the studio's
 * light brings them up to the site's RED and BLU.
 */
export const TEAM_ENAMEL = {
	blu: { ...ENAMEL, rgb: [0x0c, 0x44, 0x9c] },
	red: { ...ENAMEL, rgb: [0xa2, 0x0a, 0x1c] },
};

/** Pixel rows of a face map worked out in one step. */
const STEP_ROWS = 16;

/** Runs a build made of steps to its end and returns what it built. */
export function finish(steps) {
	let step = steps.next();
	while (!step.done) {
		step = steps.next();
	}
	return step.value;
}

function canvas2d(size) {
	const c = document.createElement("canvas");
	c.width = size;
	c.height = size;
	return [c, c.getContext("2d", { willReadFrequently: true })];
}

/** The fine ring just inside a coin's field edge (a path to stroke). */
function traceRing(ctx, size) {
	ctx.arc(size / 2, size / 2, size * 0.455, 0, Math.PI * 2);
}

/**
 * The face maps: a height map of the mark (blurred so the emboss has
 * shoulders) turned into a normal map, a roughness map with a polished
 * mark on a satin field, and a colour map: a dark mark on gold, or with
 * `enamel` (ENAMEL, or a team's) a gold mark on that enamel, which also
 * gets a metalness map (enamel is not metal). `traceLine` traces the fine line
 * that runs inside the edge. Drawn once per stage and face, in short steps
 * (a generator), so a page can do it in idle time.
 */
function* faceMapSteps(size, drawMark, enamel = null, traceLine = traceRing) {
	const [, h] = canvas2d(size);
	h.fillStyle = "#000";
	h.fillRect(0, 0, size, size);
	// Wide soft shoulders, then the crisp top of the mark.
	h.filter = `blur(${size / 90}px)`;
	h.globalAlpha = 0.55;
	drawMark(h, size, 30);
	yield;
	h.filter = `blur(${size / 400}px)`;
	h.globalAlpha = 1;
	drawMark(h, size, 0);
	h.filter = "none";
	// A fine line just inside the field edge, as struck coins have.
	h.strokeStyle = "rgba(255,255,255,0.5)";
	h.lineWidth = size / 260;
	h.beginPath();
	traceLine(h, size);
	h.stroke();
	yield;
	const src = h.getImageData(0, 0, size, size).data;
	yield;

	// A crisp mask of the mark (with a hair of its shoulder) for the colours.
	const [, mk] = canvas2d(size);
	mk.fillStyle = "#000";
	mk.fillRect(0, 0, size, size);
	mk.filter = `blur(${size / 700}px)`;
	drawMark(mk, size, enamel ? 10 : 0);
	if (enamel) {
		mk.strokeStyle = "#fff";
		mk.lineWidth = size / 200;
		mk.beginPath();
		traceLine(mk, size);
		mk.stroke();
	}
	yield;
	const mask = mk.getImageData(0, 0, size, size).data;
	yield;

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
	const strength = (size / 512) * 5.5;
	const gold = [0xff, 0xc2, 0x3c];
	const paint = enamel ? enamel.rgb : null;
	for (let y = 0; y < size; y += 1) {
		if (y % STEP_ROWS === 0) {
			yield;
		}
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
			if (enamel) {
				// G: roughness, B: metalness (three.js reads those channels).
				const g =
					(enamel.roughness + (enamel.markRoughness - enamel.roughness) * m) *
					255;
				ro.data[o] = 0;
				ro.data[o + 1] = g;
				ro.data[o + 2] = m * 255;
				// Enamel pools darker towards the mark and the rim.
				const dr = Math.hypot(x - size / 2, y - size / 2) / (size / 2);
				const shade =
					1 - (0.25 * Math.max(0, dr - 0.7)) / 0.3 - 0.18 * at(x, y) * (1 - m);
				for (let i = 0; i < 3; i += 1) {
					co.data[o + i] = gold[i] * m + paint[i] * shade * (1 - m);
				}
			} else {
				const g =
					(GOLD.fieldRoughness +
						(GOLD.markRoughness - GOLD.fieldRoughness) * m) *
					255;
				ro.data[o] = g;
				ro.data[o + 1] = g;
				ro.data[o + 2] = g;
				// The material's gold tints this: white field, dark mark.
				const tone = (1 - (1 - GOLD.markTone) * m) * 255;
				co.data[o] = tone;
				co.data[o + 1] = tone;
				co.data[o + 2] = tone;
			}
			co.data[o + 3] = 255;
			ro.data[o + 3] = 255;
		}
	}
	n.putImageData(out, 0, 0);
	r.putImageData(ro, 0, 0);
	const normalMap = new CanvasTexture(normal);
	const roughnessMap = new CanvasTexture(rough);
	for (const t of [normalMap, roughnessMap]) {
		t.colorSpace = NoColorSpace;
		t.anisotropy = 4;
	}
	c.putImageData(co, 0, 0);
	const map = new CanvasTexture(color);
	map.colorSpace = SRGBColorSpace;
	map.anisotropy = 4;
	if (!enamel) {
		return { map, normalMap, roughnessMap };
	}
	return { map, metalnessMap: roughnessMap, normalMap, roughnessMap };
}

/** The coins' gold, reflecting the environment map `studio` (else the scene's own). */
export function goldLook(studio) {
	return {
		color: GOLD.color,
		envMap: studio ?? null,
		envMapIntensity: STUDIO_POWER,
		metalness: 1,
	};
}

/**
 * One face: the mark struck in gold, plain or on `enamel`, with a fine line
 * inside its edge (a ring, unless `traceLine` traces another path). In
 * steps: `finish` runs them all, or run them in idle time.
 */
export function* faceMaterialSteps(mapSize, drawMark, enamel, gold, traceLine) {
	const maps = yield* faceMapSteps(mapSize, drawMark, enamel, traceLine);
	return new MeshPhysicalMaterial({
		...gold,
		...(enamel
			? {
					clearcoat: 0.12,
					clearcoatRoughness: 0.1,
					color: 0xff_ff_ff,
					specularIntensity: enamel.gloss,
				}
			: {}),
		...maps,
		normalScale: new Vector2(1, 1),
		roughness: 1,
	});
}
