import { describe, expect, test } from "bun:test";

import {
	frameEnds,
	frameIndexAt,
	type StudioSource,
	withSource,
} from "./source";

describe("frames of a moving picture", () => {
	test("each frame ends after its own time", () => {
		expect(frameEnds([40, 60, 100])).toEqual([40, 100, 200]);
	});

	test("a frame without a time shows for a tenth of a second", () => {
		expect(frameEnds([0, 10, 20])).toEqual([100, 200, 220]);
	});

	test("finds the frame that shows at a moment", () => {
		const ends = [40, 100, 200];
		expect(frameIndexAt(ends, 0)).toBe(0);
		expect(frameIndexAt(ends, 40)).toBe(1);
		expect(frameIndexAt(ends, 199)).toBe(2);
		expect(frameIndexAt(ends, 5000)).toBe(2);
		expect(frameIndexAt([], 10)).toBe(0);
	});
});

describe("withSource", () => {
	test("runs one work at a time, and holds the file for each", async () => {
		const source = { locked: false } as StudioSource;
		const log: string[] = [];
		const work = (name: string) => async () => {
			log.push(`${name} starts ${source.locked}`);
			await Promise.resolve();
			log.push(`${name} ends ${source.locked}`);
			return name;
		};
		const both = [
			withSource(source, work("cut")),
			withSource(source, work("still")),
		];
		expect(await Promise.all(both)).toEqual(["cut", "still"]);
		expect(log).toEqual([
			"cut starts true",
			"cut ends true",
			"still starts true",
			"still ends true",
		]);
		expect(source.locked).toBe(false);
	});

	test("work that fails lets the next one in", async () => {
		const source = { locked: false } as StudioSource;
		const failed = withSource(source, () => Promise.reject(new Error("stop")));
		const next = withSource(source, () => Promise.resolve("next"));
		await expect(failed).rejects.toThrow("stop");
		expect(await next).toBe("next");
		expect(source.locked).toBe(false);
	});
});
