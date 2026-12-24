import { describe, expect, test } from "bun:test";

import { animatedWebp, pictureChunks } from "./webp-anim";

const letters = (text: string) => [...text].map((c) => c.charCodeAt(0));
const le32 = (n: number) => [n % 256, Math.floor(n / 256), 0, 0];

function still(chunks: [string, number[]][]): Uint8Array {
	const body = chunks.flatMap(([name, data]) => [
		...letters(name),
		...le32(data.length),
		...data,
		...(data.length % 2 ? [0] : []),
	]);
	return Uint8Array.from([
		...letters("RIFF"),
		...le32(body.length + 4),
		...letters("WEBP"),
		...body,
	]);
}

const LOSSY = still([["VP8 ", [1, 2, 3]]]);
const CLEAR = still([
	["VP8X", [0x10, 0, 0, 0, 1, 0, 0, 1, 0, 0]],
	["ICCP", [9, 9]],
	["ALPH", [7]],
	["VP8 ", [4, 5]],
	["EXIF", [8, 8]],
]);

/** The chunks of a WebP file: name and data, padding checked. */
function chunksOf(file: Uint8Array): { data: Uint8Array; name: string }[] {
	const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
	expect(view.getUint32(4, true)).toBe(file.length - 8);
	const out: { data: Uint8Array; name: string }[] = [];
	for (let at = 12; at < file.length; ) {
		const length = view.getUint32(at + 4, true);
		out.push({
			data: file.subarray(at + 8, at + 8 + length),
			name: String.fromCharCode(...file.subarray(at, at + 4)),
		});
		at += 8 + length + (length % 2);
	}
	return out;
}

describe("pictureChunks", () => {
	test("keeps the picture and drops what is about the file", () => {
		expect([...pictureChunks(LOSSY).data]).toEqual([
			...letters("VP8 "),
			...le32(3),
			1,
			2,
			3,
			0,
		]);
		expect(pictureChunks(LOSSY).seeThrough).toBe(false);
		const clear = pictureChunks(CLEAR);
		expect(clear.seeThrough).toBe(true);
		const text = String.fromCharCode(...clear.data);
		expect(text).toContain("ALPH");
		expect(text).not.toContain("ICCP");
		expect(text).not.toContain("EXIF");
	});

	test("refuses what is not a WebP picture", () => {
		expect(() => pictureChunks(Uint8Array.from(letters("GIF89a")))).toThrow(
			"not-webp"
		);
		expect(() => pictureChunks(still([["EXIF", [1]]]))).toThrow("no-picture");
	});
});

describe("animatedWebp", () => {
	test("writes a looping animation of the frames in order", () => {
		const file = animatedWebp(
			[
				{ bytes: LOSSY, ms: 66.7 },
				{ bytes: CLEAR, ms: 100 },
			],
			480,
			270
		);
		const chunks = chunksOf(file);
		expect(chunks.map((c) => c.name)).toEqual(["VP8X", "ANIM", "ANMF", "ANMF"]);
		const [header, loop, first, second] = chunks;
		// Animated and see-through; 479 x 269 is one less than the size.
		expect([...(header?.data ?? [])]).toEqual([
			0x12, 0, 0, 0, 0xdf, 1, 0, 0x0d, 1, 0,
		]);
		expect([...(loop?.data ?? [])]).toEqual([0, 0, 0, 0, 0, 0]);
		expect([...(first?.data ?? [])].slice(0, 16)).toEqual([
			0, 0, 0, 0, 0, 0, 0xdf, 1, 0, 0x0d, 1, 0, 67, 0, 0, 0x02,
		]);
		expect(String.fromCharCode(...(second?.data ?? []))).toContain("ALPH");
	});

	test("is not see-through when no frame is", () => {
		const [header] = chunksOf(animatedWebp([{ bytes: LOSSY, ms: 50 }], 2, 2));
		expect(header?.data[0]).toBe(0x02);
	});

	test("needs a frame", () => {
		expect(() => animatedWebp([], 2, 2)).toThrow("no-frames");
	});
});
