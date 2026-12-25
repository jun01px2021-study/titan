// Is it an mp4 with a picture in it (./videos-mp4.ts)? Pure.
import { describe, expect, test } from "bun:test";

import { box, mp4 } from "./testing/mp4";
import { readMp4, startsLikeMp4 } from "./videos-mp4";

/** Reads `file` as the bucket would, and counts the reads. */
async function look(file: Uint8Array, size = file.length) {
	let reads = 0;
	const info = await readMp4(async (start, length) => {
		await Promise.resolve();
		reads += 1;
		return file.slice(start, start + length);
	}, size);
	return { info, reads };
}

describe("readMp4", () => {
	test("takes an mp4 with a video track and reads its length", async () => {
		expect((await look(mp4({ seconds: 65 }))).info).toEqual({ seconds: 65 });
	});

	test("finds the tracks behind the pictures in a few small reads", async () => {
		const { info, reads } = await look(
			mp4({ moovLast: true, size: 3 * 1024 * 1024 })
		);
		expect(info).toEqual({ seconds: 65 });
		expect(reads).toBeLessThan(5);
	});

	test("takes one that does not say how long it is", async () => {
		expect((await look(mp4({ seconds: 0 }))).info).toEqual({ seconds: null });
	});

	test("refuses sound only, a QuickTime film and a cut off file", async () => {
		expect((await look(mp4({ handler: "soun" }))).info).toBeNull();
		expect((await look(mp4({ brand: "qt  " }))).info).toBeNull();
		const whole = mp4({ moovLast: true });
		expect((await look(whole.slice(0, 1000))).info).toBeNull();
	});

	test("refuses anything else, whatever it is called", async () => {
		const page = new TextEncoder().encode("<html><script>alert(1)</script>");
		expect((await look(page)).info).toBeNull();
		expect((await look(new Uint8Array(100))).info).toBeNull();
		expect((await look(new Uint8Array())).info).toBeNull();
		// The right boxes, but not at the start.
		expect((await look(box("free", mp4()))).info).toBeNull();
	});
});

test("startsLikeMp4 looks at the first box only", () => {
	expect(startsLikeMp4(mp4())).toBe(true);
	expect(startsLikeMp4(new TextEncoder().encode("GIF89a..ftyp"))).toBe(false);
	expect(startsLikeMp4(new Uint8Array(4))).toBe(false);
});
