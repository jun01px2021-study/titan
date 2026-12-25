// The texture made from a player's picture (#1630), read back with a small
// DXT5 reader of its own: its header, its colours and its see-through parts.
import { describe, expect, test } from "bun:test";

import { Image } from "bun";

import { png } from "../../page-background/testing/pictures";
import { decodePng, type RgbaPicture } from "./png";
import { encodeVtf } from "./vtf";

type Rgba = [red: number, green: number, blue: number, alpha: number];

const HEADER = 80;

function painted(
	side: number,
	at: (x: number, y: number) => Rgba
): RgbaPicture {
	const data = new Uint8Array(side * side * 4);
	for (let y = 0; y < side; y += 1) {
		for (let x = 0; x < side; x += 1) {
			data.set(at(x, y), (y * side + x) * 4);
		}
	}
	return { data, height: side, width: side };
}

const colorOf = (packed: number): number[] => [
	(Math.floor(packed / 2048) * 255) / 31,
	((Math.floor(packed / 32) % 64) * 255) / 63,
	((packed % 32) * 255) / 31,
];

/** What the game shows at a pixel of a texture. */
function pixelAt(vtf: Uint8Array, side: number, x: number, y: number): Rgba {
	const view = new DataView(vtf.buffer, vtf.byteOffset, vtf.byteLength);
	const block = Math.floor(y / 4) * (side / 4) + Math.floor(x / 4);
	const at = HEADER + block * 16;
	const place = (y % 4) * 4 + (x % 4);

	const high = view.getUint8(at);
	const low = view.getUint8(at + 1);
	const half = Math.floor(place / 8);
	const bits =
		view.getUint16(at + 2 + half * 3, true) +
		view.getUint8(at + 4 + half * 3) * 0x1_00_00;
	const alphaCode = Math.floor(bits / 8 ** (place % 8)) % 8;
	const alphas = [
		high,
		low,
		...[1, 2, 3, 4, 5, 6].map((n) => ((7 - n) * high + n * low) / 7),
	];

	const first = colorOf(view.getUint16(at + 8, true));
	const second = colorOf(view.getUint16(at + 10, true));
	const code = Math.floor(view.getUint32(at + 12, true) / 4 ** place) % 4;
	const share = [0, 1, 1 / 3, 2 / 3][code] ?? 0;
	const [red = 0, green = 0, blue = 0] = first.map(
		(value, n) => value + ((second[n] ?? 0) - value) * share
	);
	return [red, green, blue, alphas[alphaCode] ?? 0];
}

function expectNear(shown: Rgba, wanted: Rgba, off: number): void {
	for (const [n, value] of wanted.entries()) {
		expect(Math.abs((shown[n] ?? 0) - value)).toBeLessThanOrEqual(off);
	}
}

describe("encodeVtf", () => {
	test("the header names one DXT5 picture and nothing else", () => {
		const vtf = encodeVtf(painted(16, () => [255, 0, 0, 255]));
		const view = new DataView(vtf.buffer);
		expect(new TextDecoder().decode(vtf.subarray(0, 4))).toBe("VTF\0");
		expect([view.getUint32(4, true), view.getUint32(8, true)]).toEqual([7, 2]);
		expect(view.getUint32(12, true)).toBe(HEADER);
		expect([view.getUint16(16, true), view.getUint16(18, true)]).toEqual([
			16, 16,
		]);
		expect(view.getUint16(24, true)).toBe(1);
		expect(view.getUint32(52, true)).toBe(15);
		expect(vtf[56]).toBe(1);
		expect(vtf.length).toBe(HEADER + 16 * 16);
	});

	test("two colours of a block and its clear part come back", () => {
		const orange: Rgba = [240, 130, 20, 255];
		const blue: Rgba = [30, 60, 200, 255];
		const vtf = encodeVtf(
			painted(8, (x, y) => {
				if (y >= 4) {
					return [0, 0, 0, 0];
				}
				return x % 4 < 2 ? orange : blue;
			})
		);
		expectNear(pixelAt(vtf, 8, 0, 0), orange, 5);
		expectNear(pixelAt(vtf, 8, 7, 3), blue, 5);
		expect(pixelAt(vtf, 8, 2, 6)[3]).toBe(0);
	});

	test("an edge that fades keeps its steps", () => {
		const vtf = encodeVtf(
			painted(4, (x, y) => [200, 200, 200, (y * 4 + x) * 17])
		);
		for (const place of [0, 5, 9, 15]) {
			const [, , , alpha] = pixelAt(vtf, 4, place % 4, Math.floor(place / 4));
			expect(Math.abs(alpha - place * 17)).toBeLessThanOrEqual(19);
		}
	});

	test("only sides the game can use", () => {
		expect(() => encodeVtf(painted(12, () => [0, 0, 0, 255]))).toThrow();
	});
});

describe("decodePng", () => {
	test("reads what the picture library writes, whatever row filter it used", async () => {
		const bytes = await new Image(png(64, 64)).png().bytes();
		const { data, height, width } = decodePng(bytes);
		expect([height, width, data.length]).toEqual([64, 64, 64 * 64 * 4]);
		// The same picture written plainly has the same pixels.
		expect(decodePng(png(64, 64)).data).toEqual(data);
	});

	test("refuses what is not a PNG, and one that is cut short", () => {
		expect(() => decodePng(new Uint8Array(40))).toThrow();
		const whole = png(64, 64);
		expect(() => decodePng(whole.slice(0, whole.length / 2))).toThrow();
	});
});
