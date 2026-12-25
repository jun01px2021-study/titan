// Writes a texture of the game (#1630): a VTF 7.2 file with one DXT5 picture,
// the format of the site's trails and emotes. One size only, no smaller copies:
// a sprite is drawn by the game at one size. Pure bytes, no library.
import type { RgbaPicture } from "./png";

const HEADER_BYTES = 80;
const BLOCK_BYTES = 16;
/** Pixels along a side of a block. */
const EDGE = 4;
const DXT5 = 15;
const NO_PICTURE = 0xff_ff_ff_ff;
/** No smaller copies (0x100, 0x200) and eight bits of alpha (0x2000). */
const FLAGS = 0x23_00;
/** Pixels fainter than this do not decide a block's colours. */
const VISIBLE = 8;

type Rgb = readonly [red: number, green: number, blue: number];
interface Pixel {
	alpha: number;
	color: Rgb;
}

const distance = (a: Rgb, b: Rgb): number =>
	(a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** A colour in 16 bits: five of red, six of green, five of blue. */
const pack = ([red, green, blue]: Rgb): number =>
	Math.round((red * 31) / 255) * 2048 +
	Math.round((green * 63) / 255) * 32 +
	Math.round((blue * 31) / 255);

const unpack = (packed: number): Rgb => [
	(Math.floor(packed / 2048) * 255) / 31,
	((Math.floor(packed / 32) % 64) * 255) / 63,
	((packed % 32) * 255) / 31,
];

const mix = (a: Rgb, b: Rgb, share: number): Rgb => [
	a[0] + (b[0] - a[0]) * share,
	a[1] + (b[1] - a[1]) * share,
	a[2] + (b[2] - a[2]) * share,
];

/** The place in `options` nearest to what `off` measures. */
function nearest<T>(options: readonly T[], off: (option: T) => number): number {
	let best = 0;
	let least = Number.POSITIVE_INFINITY;
	for (const [at, option] of options.entries()) {
		const distanceTo = off(option);
		if (distanceTo < least) {
			best = at;
			least = distanceTo;
		}
	}
	return best;
}

/** The two colours that are furthest apart: every other lies between them. */
function ends(colors: readonly Rgb[], fallback: Rgb): [Rgb, Rgb] {
	let pair: [Rgb, Rgb] = [colors[0] ?? fallback, colors[0] ?? fallback];
	let widest = 0;
	for (const [at, a] of colors.entries()) {
		for (const b of colors.slice(at + 1)) {
			const apart = distance(a, b);
			if (apart > widest) {
				widest = apart;
				pair = [a, b];
			}
		}
	}
	return pair;
}

/** Bytes 0 to 7: two alphas, then three bits a pixel that pick between them. */
function writeAlpha(out: DataView, at: number, block: readonly Pixel[]): void {
	const alphas = block.map(({ alpha }) => alpha);
	const high = Math.max(...alphas);
	const low = Math.min(...alphas);
	out.setUint8(at, high);
	out.setUint8(at + 1, low);
	if (high === low) {
		return;
	}
	const steps = [
		high,
		low,
		...[1, 2, 3, 4, 5, 6].map((n) => ((7 - n) * high + n * low) / 7),
	];
	// Eight pixels are 24 bits, the lowest first.
	for (const half of [0, 1]) {
		let bits = 0;
		for (const [n, alpha] of alphas.slice(half * 8, half * 8 + 8).entries()) {
			bits += nearest(steps, (step) => Math.abs(step - alpha)) * 8 ** n;
		}
		const to = at + 2 + half * 3;
		out.setUint16(to, bits % 0x1_00_00, true);
		out.setUint8(to + 2, Math.floor(bits / 0x1_00_00));
	}
}

/** Bytes 8 to 15: two colours, then two bits a pixel that pick between them. */
function writeColor(
	out: DataView,
	at: number,
	block: readonly Pixel[],
	fallback: Rgb
): void {
	const seen = block.filter(({ alpha }) => alpha >= VISIBLE);
	const [a, b] = ends(
		seen.map(({ color }) => color),
		fallback
	).map(pack) as [number, number];
	const [first, second] = [Math.max(a, b), Math.min(a, b)];
	out.setUint16(at, first, true);
	out.setUint16(at + 2, second, true);
	if (first === second) {
		return;
	}
	const [from, to] = [unpack(first), unpack(second)];
	const steps = [from, to, mix(from, to, 1 / 3), mix(from, to, 2 / 3)];
	let bits = 0;
	for (const [n, { color }] of block.entries()) {
		bits += nearest(steps, (step) => distance(step, color)) * 4 ** n;
	}
	out.setUint32(at + 4, bits, true);
}

/** The average of what shows: what a block nobody sees is painted in. */
function averageColor({ data }: RgbaPicture): Rgb {
	const sum = [0, 0, 0];
	let weight = 0;
	for (let i = 0; i < data.length; i += 4) {
		const alpha = data[i + 3] ?? 0;
		weight += alpha;
		for (const channel of [0, 1, 2] as const) {
			sum[channel] = (sum[channel] ?? 0) + (data[i + channel] ?? 0) * alpha;
		}
	}
	const [red = 0, green = 0, blue = 0] = sum;
	const by = Math.max(1, weight);
	return [red / by, green / by, blue / by];
}

function blockAt({ data, width }: RgbaPicture, x: number, y: number): Pixel[] {
	const pixels: Pixel[] = [];
	for (let row = y; row < y + EDGE; row += 1) {
		for (let column = x; column < x + EDGE; column += 1) {
			const at = (row * width + column) * 4;
			const [red = 0, green = 0, blue = 0, alpha = 0] = data.subarray(
				at,
				at + 4
			);
			pixels.push({ alpha, color: [red, green, blue] });
		}
	}
	return pixels;
}

function writeHeader(
	out: DataView,
	{ height, width }: RgbaPicture,
	average: Rgb
): void {
	for (const [at, letter] of ["V", "T", "F"].entries()) {
		out.setUint8(at, letter.charCodeAt(0));
	}
	out.setUint32(4, 7, true);
	out.setUint32(8, 2, true);
	out.setUint32(12, HEADER_BYTES, true);
	out.setUint16(16, width, true);
	out.setUint16(18, height, true);
	out.setUint32(20, FLAGS, true);
	// One frame, and the first one is 0.
	out.setUint16(24, 1, true);
	for (const [at, channel] of average.entries()) {
		out.setFloat32(32 + at * 4, channel / 255, true);
	}
	// The scale of a bump map, which it is not.
	out.setFloat32(48, 1, true);
	out.setUint32(52, DXT5, true);
	// One size of the picture, and no small stand-in for it.
	out.setUint8(56, 1);
	out.setUint32(57, NO_PICTURE, true);
	// One layer deep.
	out.setUint16(63, 1, true);
}

/** A texture of `picture`; its sides have to be powers of two. */
export function encodeVtf(picture: RgbaPicture): Uint8Array<ArrayBuffer> {
	const { height, width } = picture;
	for (const side of [height, width]) {
		if (side < EDGE || !Number.isInteger(Math.log2(side))) {
			throw new Error("a texture's sides are powers of two");
		}
	}
	const blocks = (width / EDGE) * (height / EDGE);
	const bytes = new Uint8Array(HEADER_BYTES + blocks * BLOCK_BYTES);
	const out = new DataView(bytes.buffer);
	const average = averageColor(picture);
	writeHeader(out, picture, average);
	let at = HEADER_BYTES;
	for (let y = 0; y < height; y += EDGE) {
		for (let x = 0; x < width; x += EDGE) {
			const block = blockAt(picture, x, y);
			writeAlpha(out, at, block);
			writeColor(out, at + 8, block, average);
			at += BLOCK_BYTES;
		}
	}
	return bytes;
}
