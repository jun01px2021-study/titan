/// <reference types="bun" />

/** An item sound without a file is remembered once, and its places told (#508). */
import { describe, expect, test } from "bun:test";

import {
	isSoundMissing,
	markSoundMissing,
	subscribeMissingSounds,
} from "./missing-sounds";

describe("missing item sounds", () => {
	test("a sound is there until its file was not found", () => {
		let told = 0;
		const stop = subscribeMissingSounds(() => {
			told += 1;
		});
		const url = "/item-sounds/6/none.mp3";
		expect(isSoundMissing(url)).toBe(false);
		markSoundMissing(url);
		markSoundMissing(url);
		expect(isSoundMissing(url)).toBe(true);
		expect(isSoundMissing("/item-sounds/6/748.mp3")).toBe(false);
		expect(told).toBe(1);
		stop();
		markSoundMissing("/item-sounds/6/none2.mp3");
		expect(told).toBe(1);
	});
});
