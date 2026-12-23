// The MvM Cash Pack (titan#1074, #1130): the real Mann vs. Machine cash
// pickup, models/items/currencypack_large.mdl, as titan.tf serves it
// converted to glTF with its own texture (tools/tf-assets). load() fetches
// it through render-item-art.ts (/remote/<host>/<path>); the shared item
// stage (item-art-stage.js) lights and frames it like the other items.
//
// The orange specks on the bill edges are in the game too: cash_bundle.vmt
// has $selfillum, so the texture's alpha marks where they glow, not a
// cut-out (#1188). The shop picture is a cleaner look by choice: load()
// paints them out of the texture before rendering: orange pixels are found
// by hue and filled from their nearest non-orange neighbours, leaning along
// the bill stack.
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { canvas2d } from "./item-art-stage.js";

const MODEL = "/remote/titan.tf/assets/tf/models/items/currencypack_large.glb";

let model = null;

/** Hue in degrees, saturation and value (0..1) of one RGB pixel. */
function hsv(r, g, b) {
	const max = Math.max(r, g, b);
	const c = max - Math.min(r, g, b);
	if (max === 0 || c === 0) {
		return [0, 0, max / 255];
	}
	let h = (r - g) / c + 4;
	if (max === r) {
		h = (((g - b) / c) % 6) + 6;
	} else if (max === g) {
		h = (b - r) / c + 2;
	}
	return [(h * 60) % 360, c / max, max / 255];
}

/** A clear orange speck pixel (not the red bands, the blue band or a bill). */
function speck(r, g, b) {
	const [h, s, v] = hsv(r, g, b);
	return h >= 15 && h <= 45 && s >= 0.5 && v >= 0.4;
}

/** The faint orange-brown edge round a speck. */
function fringe(r, g, b) {
	const [h, s] = hsv(r, g, b);
	return h >= 5 && h <= 50 && s >= 0.15;
}

/** Marks the specks, then grows the mark over their fringes. */
function speckMask(px, w, h) {
	let mask = new Uint8Array(w * h);
	for (let i = 0; i < w * h; i += 1) {
		mask[i] = speck(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) ? 1 : 0;
	}
	for (let pass = 0; pass < 6; pass += 1) {
		const next = mask.slice();
		for (let i = 0; i < w * h; i += 1) {
			if (
				!mask[i] &&
				touches(mask, i, w, h) &&
				fringe(px[i * 4], px[i * 4 + 1], px[i * 4 + 2])
			) {
				next[i] = 1;
			}
		}
		mask = next;
	}
	return mask;
}

/** Whether pixel i has a marked 8-neighbour. */
function touches(mask, i, w, h) {
	const x = i % w;
	const y = (i - x) / w;
	for (let dy = -1; dy <= 1; dy += 1) {
		for (let dx = -1; dx <= 1; dx += 1) {
			const xx = x + dx;
			const yy = y + dy;
			if (xx >= 0 && xx < w && yy >= 0 && yy < h && mask[yy * w + xx]) {
				return true;
			}
		}
	}
	return false;
}

/** Neighbour offsets for the fill, weighted to follow the horizontal stack. */
const REACH = [];
for (let dy = -2; dy <= 2; dy += 1) {
	for (let dx = -4; dx <= 4; dx += 1) {
		if (dx !== 0 || dy !== 0) {
			REACH.push([dx, dy, 1 / (dx * dx + 9 * dy * dy)]);
		}
	}
}

/** Fills pixel i from its known neighbours; false when it has none yet. */
function fillPixel(px, left, i, w, h) {
	const x = i % w;
	const y = (i - x) / w;
	const sum = [0, 0, 0];
	let total = 0;
	for (const [dx, dy, weight] of REACH) {
		const xx = x + dx;
		const yy = y + dy;
		const j = yy * w + xx;
		if (xx >= 0 && xx < w && yy >= 0 && yy < h && !left[j]) {
			sum[0] += px[j * 4] * weight;
			sum[1] += px[j * 4 + 1] * weight;
			sum[2] += px[j * 4 + 2] * weight;
			total += weight;
		}
	}
	if (!total) {
		return false;
	}
	px[i * 4] = Math.round(sum[0] / total);
	px[i * 4 + 1] = Math.round(sum[1] / total);
	px[i * 4 + 2] = Math.round(sum[2] / total);
	return true;
}

/** Fills the marked pixels from the outside in, a ring per pass. */
function fillMask(px, mask, w, h) {
	let left = mask;
	for (let pass = 0; pass < 64; pass += 1) {
		const next = left.slice();
		let filled = 0;
		for (let i = 0; i < w * h; i += 1) {
			if (left[i] && fillPixel(px, left, i, w, h)) {
				next[i] = 0;
				filled += 1;
			}
		}
		left = next;
		if (!filled) {
			return;
		}
	}
}

/** Paints the orange specks out of a texture in place (same texture object). */
function cleanSpecks(texture) {
	const { image } = texture;
	const w = image.width;
	const h = image.height;
	const [canvas, ctx] = canvas2d(w, h);
	ctx.drawImage(image, 0, 0);
	const data = ctx.getImageData(0, 0, w, h);
	fillMask(data.data, speckMask(data.data, w, h), w, h);
	ctx.putImageData(data, 0, 0);
	// Same Texture, so its colour space, flipY and sampler stay as loaded.
	texture.image = canvas;
	texture.needsUpdate = true;
}

/** Gets a cash model ready: its specks painted out, and never culled. */
export function cleanModel(scene) {
	const maps = new Set();
	scene.traverse((o) => {
		// The pickup is a skinned mesh: never cull it on stale bounds.
		o.frustumCulled = false;
		if (o.material?.map) {
			maps.add(o.material.map);
		}
	});
	for (const map of maps) {
		cleanSpecks(map);
	}
}

export const mvmCashPack = {
	build() {
		if (!model) {
			throw new Error("mvm-cash-pack: load() first");
		}
		return model;
	},
	fit: 0.84,
	async load() {
		const gltf = await new GLTFLoader().loadAsync(MODEL);
		model = gltf.scene;
		cleanModel(model);
	},
	pose: { x: 0.5, y: -0.5, z: 0.08 },
	real: true,
};
