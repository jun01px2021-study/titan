// The pixels of a PNG (#1630). Bun.Image reads every picture a player can
// upload and writes it as a PNG, but it does not hand out the pixels, which a
// texture of the game is made from (./vtf). This reads what Bun.Image writes: 8
// bits a channel, not interlaced. Anything else throws.
import { inflateSync } from "node:zlib";

/** A picture as red, green, blue and alpha bytes, row by row from the top. */
export interface RgbaPicture {
	data: Uint8Array;
	height: number;
	width: number;
}

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
/** Bytes a pixel takes, by the PNG's colour type. */
const CHANNELS: Readonly<Record<number, number>> = {
	0: 1,
	2: 3,
	3: 1,
	4: 2,
	6: 4,
};
const PALETTE = 3;
const OPAQUE = 255;

interface PngParts {
	colorType: number;
	height: number;
	/** The palette's red, green and blue bytes (colour type 3). */
	palette: Uint8Array;
	/** The palette's alpha bytes, as far as they are not opaque. */
	paletteAlpha: Uint8Array;
	rows: Uint8Array;
	width: number;
}

function partsOf(bytes: Uint8Array): PngParts {
	if (SIGNATURE.some((byte, place) => bytes[place] !== byte)) {
		throw new Error("not a PNG");
	}
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const found = new Map<string, Uint8Array[]>();
	let at = SIGNATURE.length;
	while (at + 12 <= bytes.length) {
		const length = view.getUint32(at);
		const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
		const body = bytes.subarray(at + 8, at + 8 + length);
		found.set(type, [...(found.get(type) ?? []), body]);
		at += 12 + length;
	}
	const header = found.get("IHDR")?.[0];
	if (header?.length !== 13) {
		throw new Error("a PNG without its header");
	}
	const shape = new DataView(header.buffer, header.byteOffset, header.length);
	const [bits, colorType = -1, , , interlaced] = header.subarray(8);
	if (bits !== 8 || interlaced !== 0 || !CHANNELS[colorType]) {
		throw new Error("a kind of PNG this does not read");
	}
	const none = new Uint8Array();
	return {
		colorType,
		height: shape.getUint32(4),
		palette: found.get("PLTE")?.[0] ?? none,
		paletteAlpha: found.get("tRNS")?.[0] ?? none,
		rows: inflateSync(Buffer.concat(found.get("IDAT") ?? [])),
		width: shape.getUint32(0),
	};
}

/** The PNG's own guess: whichever neighbour is nearest to their sum. */
function paeth(left: number, up: number, corner: number): number {
	const guess = left + up - corner;
	const toLeft = Math.abs(guess - left);
	const toUp = Math.abs(guess - up);
	const toCorner = Math.abs(guess - corner);
	if (toLeft <= toUp && toLeft <= toCorner) {
		return left;
	}
	return toUp <= toCorner ? up : corner;
}

function predicted(
	filter: number,
	left: number,
	up: number,
	corner: number
): number {
	switch (filter) {
		case 0:
			return 0;
		case 1:
			return left;
		case 2:
			return up;
		case 3:
			return Math.floor((left + up) / 2);
		case 4:
			return paeth(left, up, corner);
		default:
			throw new Error("a PNG row this does not read");
	}
}

/** The rows without their filters: the picture's own bytes. */
function unfiltered(rows: Uint8Array, stride: number, step: number) {
	const height = Math.floor(rows.length / (stride + 1));
	const out = new Uint8Array(height * stride);
	for (let y = 0; y < height; y += 1) {
		const filter = rows[y * (stride + 1)] ?? 0;
		const from = y * (stride + 1) + 1;
		const to = y * stride;
		for (let x = 0; x < stride; x += 1) {
			const left = x >= step ? (out[to + x - step] ?? 0) : 0;
			const up = y > 0 ? (out[to + x - stride] ?? 0) : 0;
			const corner =
				x >= step && y > 0 ? (out[to + x - stride - step] ?? 0) : 0;
			// A Uint8Array keeps the lowest eight bits, as a PNG asks.
			out[to + x] = (rows[from + x] ?? 0) + predicted(filter, left, up, corner);
		}
	}
	return out;
}

type Rgba = readonly [red: number, green: number, blue: number, alpha: number];

/** One pixel of any colour type as red, green, blue and alpha. */
function colorOf(
	pixel: Uint8Array,
	{ colorType, palette, paletteAlpha }: PngParts
): Rgba {
	const [a = 0, b = 0, c = 0, d = OPAQUE] = pixel;
	if (colorType === PALETTE) {
		const [red = 0, green = 0, blue = 0] = palette.subarray(a * 3, a * 3 + 3);
		return [red, green, blue, paletteAlpha[a] ?? OPAQUE];
	}
	// One or two channels: grey, with or without alpha.
	if (pixel.length < 3) {
		return [a, a, a, pixel.length === 2 ? b : OPAQUE];
	}
	return [a, b, c, d];
}

export function decodePng(bytes: Uint8Array): RgbaPicture {
	const parts = partsOf(bytes);
	const { colorType, height, rows, width } = parts;
	const step = CHANNELS[colorType] ?? 0;
	const pixels = unfiltered(rows, width * step, step);
	if (pixels.length !== width * height * step) {
		throw new Error("a PNG with rows missing");
	}
	const data = new Uint8Array(width * height * 4);
	for (let i = 0; i < width * height; i += 1) {
		data.set(colorOf(pixels.subarray(i * step, (i + 1) * step), parts), i * 4);
	}
	return { data, height, width };
}
